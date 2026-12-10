'use strict';

const content = require('./grade-content.json');
const existing = require('./lessons.json');
const labels = () => require('./curriculum').resolve().topicLabels;
const topics = {
  10: {
    A:'Máy tính và xã hội tri thức', B:'Mạng máy tính và Internet',
    C:'Đạo đức, pháp luật và văn hóa số', D:'Ứng dụng tin học và đồ họa',
    E:'Giải quyết vấn đề bằng Python', F:'Hướng nghiệp với tin học'
  },
  11: {
    A:'Máy tính và xã hội tri thức', B:'Lưu trữ, tìm kiếm và trao đổi thông tin',
    C:'Giao tiếp an toàn trong môi trường số', D:'Giới thiệu các hệ cơ sở dữ liệu',
    E:'Hướng nghiệp với tin học', F:'Thực hành tạo và khai thác cơ sở dữ liệu',
    G:'Chỉnh sửa ảnh và làm video'
  }
};
const limits = {10:[7,10,11,15,32,34],11:[5,8,9,15,16,24,31]};
const gradeOf = name => Number(/^(?:lớp\s*)?(10|11|12)(?!\d)/i.exec(String(name||'').trim())?.[1]||12);
const numberOf = id => id >= 1000 ? id % 100 : id;
const gradeOfLesson = id => id >= 1000 ? Math.floor(id/100) : 12;
const course = {};
const levels = ['NB','TH','VD'];

function question(lesson, suffix, level, prompt, correct, distractors, explanation) {
  return {id:'g'+lesson.id+'-'+suffix,type:'mcq',lesson:lesson.id,topic:lesson.topic,level,
    question:prompt,options:[correct,...distractors],answer:0,explanation};
}
const scenarios = {
  1004: l=>Array.from({length:8},(_,i)=>{
    const n=9+i*3;
    return question(l,'bin'+i,'VD','Số nhị phân '+n.toString(2)+' bằng bao nhiêu trong hệ thập phân?',String(n),
      [String(n-1),String(n+1),String(n+2)],'Cộng các lũy thừa của 2 ứng với các bit bằng 1 để được '+n+'.');
  }),
  1020: l=>Array.from({length:8},(_,i)=>{
    const a=i+2,b=a+3+i%3,total=(a+b-1)*(b-a)/2;
    return question(l,'for'+i,'VD','Giá trị của sum(range('+a+', '+b+')) trong Python là bao nhiêu?',String(total),
      [String(total-a),String(total+b),String(total+1)],'range bắt đầu ở '+a+' và dừng trước '+b+'. Cộng các số này được '+total+'.');
  }),
  1022: l=>Array.from({length:8},(_,i)=>{
    const vals=[2+i*3,4+i*3,7+i*3,12+i*3],k=i%4;
    return question(l,'list'+i,'VD','Với a = ['+vals.join(', ')+'], biểu thức a['+k+'] cho kết quả nào?',String(vals[k]),
      vals.filter((_,j)=>j!==k).map(String),'Python đánh số từ 0. Chỉ số '+k+' là phần tử thứ '+(k+1)+'.');
  }),
  1114: l=>Array.from({length:8},(_,i)=>{
    const m=6+i;
    return question(l,'sql'+i,'VD','Lọc danh sách để chỉ giữ các hàng có Diem từ '+m+' trở lên bằng điều kiện nào?',
      'WHERE Diem >= '+m,['WHERE Diem > '+m,'WHERE Diem <= '+m,'WHERE Diem = '+m],
      'Dấu >= giữ điểm bằng ngưỡng và mọi điểm cao hơn.');
  }),
  1123: l=>Array.from({length:8},(_,i)=>{
    const match=i+2,other=(i%3)+2,missing=(i%2)+1;
    return question(l,'join'+i,'VD','Bảng A có '+match+' hàng khớp đúng một hàng B và '+missing+' hàng không khớp. B còn '+other+' hàng không khớp. A LEFT JOIN B trả bao nhiêu hàng?',String(match+missing),
      [String(match),String(match+missing+other),String(match+missing+1)],
      'LEFT JOIN giữ tất cả hàng A. Có '+match+' hàng ghép được và '+missing+' hàng có phần B rỗng.');
  })
};

function build(grade, rows) {
  const keys=Object.keys(topics[grade]);
  const lessons=rows.map(({title},i)=>({
    id:grade*100+i+1,number:i+1,grade,title,topic:keys[limits[grade].findIndex(end=>i<end)],
    pages:'',semester:i < (grade===10?18:16) ? '1':'2'
  }));
  const facts=rows.flatMap((row,i)=>row.facts.map(([term,definition],j)=>({term,definition,i,j})));
  const byLesson=new Map(lessons.map((l,i)=>[l.id,rows[i].facts.flatMap(([term,definition],j)=>{
    const nearby=facts.filter(x=>x.i!==i&&x.term!==term&&x.definition!==definition&&lessons[x.i].topic===l.topic);
    const pool=[...nearby,...facts.filter(x=>x.i!==i)];
    const distinct=(key,target)=>[...new Set(pool.map(x=>x[key]).filter(x=>x!==target))];
    const terms=distinct('term',term),definitions=distinct('definition',definition);
    const pick=(xs)=>xs.slice(j,j+3);
    return [
      question(l,j+'a','NB','Trong bài “'+l.title+'”, nội dung nào mô tả '+term+'?',definition,pick(definitions),definition),
      question(l,j+'b','TH','“'+definition+'” là mô tả của nội dung nào?',term,pick(terms),term+': '+definition)
    ];
  }).concat(scenarios[l.id]?.(l)||[])]));
  const theory=lessons.map((l,i)=>{
    const facts=rows[i].facts;
    return {...l,goals:facts.map(([term])=>'Trình bày và nhận diện '+term+' trong tình huống phù hợp.'),
      sections:facts.map(([term,definition],j)=>({id:'s'+(j+1),title:term,blocks:[{t:'p',text:definition}]})),
      remember:facts.map(([term,definition])=>term+': '+definition),
      mistakes:[],terms:facts.map(([term,def])=>({term,def})),
      cards:facts.map(([term,definition])=>({front:'Mô tả '+term,back:definition})),
      checks:byLesson.get(l.id).filter(q=>q.level!=='NB').slice(0,5).map(q=>({
        q:q.question,options:q.options,answer:q.answer,explanation:q.explanation
      }))};
  });
  const exams=[];
  const make=(id,title,kind,selection,mcq,variant,semester,termKey)=>({
    id:'grade-'+grade+'-'+id,grade,title,kind,topics:[...new Set(selection.map(l=>l.topic))],
    variant,semester,scopeLessons:selection.map(l=>l.number),termKey,mcq,tf:[],
    open:true,showAnswers:true,attemptLimit:5,maxViolations:3,seconds:40
  });
  for(const l of lessons){
    const pool=byLesson.get(l.id);
    for(let v=0;v<5;v++){
      const ordered=pool.slice(v).concat(pool.slice(0,v));
      exams.push(make('lesson-'+l.number+'-'+(v+1),'Bài '+l.number+' · '+l.title+' · Đề '+(v+1),'lesson',[l],ordered.slice(0,Math.min(pool.length-1,10)),v+1,l.semester));
    }
  }
  function representative(selection,variant,count){
    const lists=selection.map(l=>{
      const a=byLesson.get(l.id),n=variant%a.length;
      return a.slice(n).concat(a.slice(0,n));
    });
    const result=[];
    for(let depth=0;result.length<count&&lists.some(a=>a.length>depth);depth++){
      for(const a of lists){if(a[depth])result.push(a[depth]);if(result.length===count)break;}
    }
    return result;
  }
  for(const key of keys){
    const ls=lessons.filter(l=>l.topic===key);
    for(let v=0;v<2;v++)exams.push(make('topic-'+key+'-'+(v+1),'Ôn '+topics[grade][key]+' · Đề '+(v+1),'topic',ls,representative(ls,v,18),v+1,'all'));
  }
  for(const semester of ['1','2']){
    for(const kind of ['midterm','final']){
      const termKey=kind+'-'+semester,candidates=lessons.filter(l=>l.semester===semester);
      const ls=kind==='midterm'?candidates.slice(0,Math.ceil(candidates.length/2)):candidates;
      for(let v=0;v<2;v++)exams.push(make(termKey+'-'+(v+1),(kind==='midterm'?'Giữa kỳ':'Cuối kỳ')+' '+semester+' · Đề '+(v+1),'terms',ls,representative(ls,v,24),v+1,semester,termKey));
    }
  }
  return {lessons,theory,exams};
}
for(const grade of [10,11])course[grade]=build(grade,content[grade]);

const allLessons=[...existing,...course[10].lessons,...course[11].lessons];
const lessonsFor = grade => course[grade]?.lessons || existing.filter(l=>l.id<=28);
const topicsFor = grade => topics[grade] || labels();
const gradeExams=[...course[10].exams,...course[11].exams];
const gradeIndex=Object.fromEntries(Object.values(course).flatMap(x=>x.theory.map(l=>[l.id,{
  sections:l.sections.length,cards:l.cards.length,checks:l.checks.length,answers:l.checks.map(q=>q.answer)
}])));
const theoryFor = grade => ({grade,topics:topicsFor(grade),lessons:(course[grade]?.theory||[]).map(l=>({
  ...l,checks:l.checks.map(({answer,...q})=>q)
}))});
const examFits=(exam,grade)=>!exam||exam.ownerId&&!exam.grade||(exam.grade||12)===grade;
module.exports={gradeOf,gradeOfLesson,numberOf,allLessons,lessonsFor,topicsFor,gradeExams,gradeIndex,theoryFor,examFits};
