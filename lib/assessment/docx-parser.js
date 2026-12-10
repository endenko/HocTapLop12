'use strict';
const Zip=require('adm-zip');
const {XMLParser,XMLValidator}=require('fast-xml-parser');
const {validateExam}=require('./validator');
const {COMPETENCIES}=require('../shared/question-schema');
const maxXml=8*1024*1024;
const children=(nodes,key)=>(nodes||[]).filter(n=>Object.hasOwn(n,key));
function readParagraphs(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length>1024*1024) throw Error('Tệp Word phải không quá 1 MiB.');
  const entries=new Zip(bytes).getEntries();
  if (entries.length>100 || new Set(entries.map(e=>e.entryName)).size!==entries.length ||
    entries.reduce((sum,e)=>sum+e.header.size,0)>maxXml ||
    entries.some(e=>/vbaProject|^word\/(?:media|embeddings)\//i.test(e.entryName)))
    throw Error('Tệp Word phải chỉ chứa văn bản, không có ảnh, tệp nhúng hoặc macro.');
  const document=entries.find(e=>e.entryName==='word/document.xml');
  if (!document || !entries.some(e=>e.entryName==='[Content_Types].xml')) throw Error('Tệp không có cấu trúc DOCX.');
  const xml=document.getData().toString('utf8');
  if (Buffer.byteLength(xml)>maxXml || /<!\s*(?:DOCTYPE|ENTITY)|<(?:[\w.-]+:)?(?:drawing|pict|object|oMath|oMathPara|tbl|altChunk|ins|del)\b/i.test(xml) ||
      XMLValidator.validate(xml)!==true) throw Error('XML của Word không hợp lệ hoặc có nội dung ngoài văn bản.');
  const tree=new XMLParser({preserveOrder:true,removeNSPrefix:true,ignoreAttributes:false,parseTagValue:false,trimValues:false}).parse(xml);
  const body=children(children(tree,'document')[0]?.document,'body')[0]?.body;
  if (!body) throw Error('Không tìm thấy nội dung văn bản Word.');
  return children(body,'p').map(({p},index)=>{
    const runs=children(p,'r').map(({r})=>{
      const color=children(children(r,'rPr')[0]?.rPr,'color')[0]?.[':@'];
      const value=r.map(node=>node.t?.map(x=>x['#text']??'').join('') ?? (node.tab?' ':'')).join('');
      return {value,red:color?.['@_val']?.toUpperCase()==='FF0000' && !color['@_themeColor']};
    });
    // Formatting/section metadata is allowed. Nested text containers are excluded to avoid invisible content.
    if (p.some(node=>!['r','pPr','bookmarkStart','bookmarkEnd','proofErr'].some(key=>Object.hasOwn(node,key))))
      throw Error('Đoạn '+(index+1)+' chứa nội dung Word không được hỗ trợ.');
    return {text:runs.map(r=>r.value).join('').trim().normalize('NFC'),red:runs.some(r=>r.red && /[\p{L}\p{N}]/u.test(r.value)),paragraph:index+1};
  }).filter(p=>p.text);
}
const competency=value=>COMPETENCIES.find(code=>code.toLowerCase()===value?.trim().toLowerCase()) ?? null;
const numeric=value=>/^\d+(?:[,.]\d+)?\s*(?:đ|điểm)?$/i.test(value??'')?Number(value.replace(',','.').match(/^\d+(?:\.\d+)?/)[0]):null;
function parseDocx(bytes) {
  let rows;
  try {rows=readParagraphs(bytes);} catch (error) {
    return {valid:false,questions:[],totalScore:0,errors:[{code:'INVALID_DOCX',message:error.message}]};
  }
  const errors=[],questions=[],blocks=[],seen=new Set();
  let section=null,block=null;
  function add(code,message,paragraph,label) {
    errors.push({section,question:block?.number??null,paragraph,code,message,...(label?{label}:{})});
  }
  for (const row of rows) {
    const heading=/^PHẦN\s+(II|I)\s*[.:\-]\s*(TRẮC NGHIỆM|ĐÚNG\s*\/\s*SAI)$/i.exec(row.text);
    if (heading) {
      section=heading[1].toUpperCase();block=null;
      if ((section==='I')!==(/^TRẮC/i.test(heading[2])) || seen.has(section) || section==='II' && !seen.has('I'))
        add('INVALID_SECTION','Kiểm tra tên và thứ tự hai phần.',row.paragraph);
      seen.add(section);continue;
    }
    const head=/^Câu\s+(\d+)[.:]\s*(?:\((.*)\))?$/i.exec(row.text);
    if (section && head) {
      const number=Number(head[1]),id=section.toLowerCase()+'-'+number;
      block={section,number,id,paragraph:row.paragraph,meta:head[2]||'',rows:[]};
      if (number<1 || seen.has(id)) add('DUPLICATE_QUESTION','Số câu đã dùng hoặc không hợp lệ.',row.paragraph);
      seen.add(id);blocks.push(block);
    } else if (block) block.rows.push(row);
    else add('UNEXPECTED_PARAGRAPH','Cần tiêu đề phần hoặc dòng Câu … trước nội dung.',row.paragraph);
  }
  for (block of blocks) {
    section=block.section;
    const tf=section==='II', meta=block.meta.split(/\s+[-–—]\s+/), lines=[], parts=new Map();
    const q={id:block.id,type:tf?'tf':'mcq',topic:null,lesson:null,score:numeric(meta[tf?0:2])};
    for (const row of block.rows) {
      const option=(tf?/^([a-d])\)\s*(.*)$/i:/^([A-D])\.\s*(.*)$/i).exec(row.text);
      if (option) {
        const label=option[1].toLowerCase();
        if (parts.has(label)) add('DUPLICATE_LABEL','Nhãn đã xuất hiện.',row.paragraph,label);
        else parts.set(label,{...row,value:option[2]});
      } else if (!parts.size) lines.push(row.text);
      else add('UNEXPECTED_PARAGRAPH','Mỗi phương án hoặc nhận định cần đúng nhãn trên một đoạn.',row.paragraph);
    }
    if (tf) {
      q.scenario=lines.join('\n');
      q.statements=[...'abcd'].map(label=>{
        const row=parts.get(label);
        const match=/^\((.*?)\)\s*(.*?)\s*\[\s*([ĐS])\s*\]$/i.exec(row?.value??'');
        const [level,nl]=(match?.[1]??'').split(/\s+[-–—]\s+/);
        if (!match) add('INVALID_STATEMENT','Dùng (mức độ - năng lực) nội dung [Đ] hoặc [S].',row?.paragraph??block.paragraph,label);
        if (!competency(nl)) add('MISSING_COMPETENCY','Thiếu nhãn năng lực NLa–NLe.',row?.paragraph??block.paragraph,label);
        return {label,text:match?.[2]??row?.value??'',answer:match?match[3].toUpperCase()==='Đ':null,level:level.toUpperCase(),competency:competency(nl)};
      });
    } else {
      q.question=lines.join('\n');
      q.options=[...'abcd'].map(label=>parts.get(label)?.value??'');
      q.level=meta[0].trim().toUpperCase();q.competency=competency(meta[1]);
      const answers=[...'abcd'].map((label,i)=>parts.get(label)?.red?i:null).filter(i=>i!==null);
      q.answer=answers.length===1?answers[0]:null;
      if (answers.length>1) add('MULTIPLE_ANSWERS','Chỉ tô đỏ một phương án đúng.',block.paragraph);
      if (!answers.length) add('MISSING_ANSWER','Tô đỏ trực tiếp FF0000 cho phương án đúng.',block.paragraph);
    }
    questions.push(q);
  }
  const check=validateExam(questions,{official:true});
  for (const error of check.errors) {
    const origin=blocks.filter(b=>b.section===error.section)[error.question-1];
    if (!errors.some(e=>e.section===error.section && e.question===origin?.number && e.label===error.label && e.code===error.code) &&
        !(error.code==='MISSING_ANSWER' && errors.some(e=>e.section===error.section && e.question===origin?.number && e.code==='MULTIPLE_ANSWERS')))
      errors.push({...error,...(origin?{question:origin.number,paragraph:origin.paragraph}:{})});
  }
  return {valid:!errors.length,questions,errors,totalScore:check.totalScore};
}
module.exports={parseDocx};
