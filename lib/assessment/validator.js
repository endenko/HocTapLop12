'use strict';
const {LEVELS,COMPETENCIES}=require('../shared/question-schema');
const course=require('../grade-course');
function validateExam(questions,{official=false,grade}={}) {
  const errors=[],seen=new Set(),counts={mcq:0,tf:0};
  const report=(section,question,code,message,label)=>errors.push({section,question,code,message,...(label?{label}:{})});
  const text=(s,max=3000)=>typeof s==='string' && !!s.trim() && s.length<=max;
  if (!Array.isArray(questions) || !questions.length || questions.length>120)
    return {valid:false,errors:[{code:'INVALID_QUESTIONS',message:'Đề cần từ 1 đến 120 câu.'}],totalScore:0};
  let totalScore=0;
  for (const [i,q] of questions.entries()) {
    const type=q?.type,section=type==='mcq'?'I':type==='tf'?'II':null;
    const number=section?++counts[type]:i+1;
    const error=(code,message,label)=>report(section,number,code,message,label);
    if (!section) {error('INVALID_TYPE','Dạng câu hỏi không hợp lệ.');continue;}
    if (typeof q.id!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(q.id) || seen.has(q.id))
      error('DUPLICATE_QUESTION','Mã câu bị trùng hoặc không hợp lệ.');
    seen.add(q.id);
    if (typeof q.score!=='number' || !Number.isFinite(q.score) || q.score<=0 || q.score>10)
      error('INVALID_SCORE','Điểm của câu phải lớn hơn 0 và tối đa 10.');
    else totalScore+=q.score;
    if (grade && (q.topic!=null && !Object.hasOwn(course.topicsFor(grade),q.topic) ||
        q.lesson!=null && !course.lessonsFor(grade).some(l=>l.id===q.lesson && (q.topic==null || l.topic===q.topic))))
      error('INVALID_LESSON','Chủ đề hoặc bài học không khớp khối.');
    const labels=(part,label)=>{
      if (!LEVELS.includes(part.level)) error('INVALID_LEVEL','Mức độ phải là NB, TH hoặc VD.',label);
      if (!(part.competency==null && !official) && !COMPETENCIES.includes(part.competency))
        error('MISSING_COMPETENCY','Năng lực phải thuộc NLa đến NLe.',label);
    };
    if (type==='mcq') {
      if (!text(q.question)) error('MISSING_TEXT','Thiếu nội dung câu hỏi hoặc nội dung quá dài.');
      if (!Array.isArray(q.options) || q.options.length!==4 || !q.options.every(o=>text(o,1200)))
        error('INVALID_OPTIONS','Cần bốn phương án A, B, C, D.');
      if (!Number.isInteger(q.answer) || q.answer<0 || q.answer>3) error('MISSING_ANSWER','Cần một đáp án A–D.');
      labels(q);
    } else {
      if (!text(q.scenario)) error('MISSING_TEXT','Thiếu tình huống hoặc nội dung quá dài.');
      if (!Array.isArray(q.statements) || q.statements.length!==4) error('INVALID_STATEMENTS','Cần đủ bốn ý a–d.');
      for (const [j,s] of (Array.isArray(q.statements)?q.statements:[]).entries()) {
        const label='abcd'[j];
        if (!s || s.label!==label || !text(s.text,1200) || typeof s.answer!=='boolean')
          error('INVALID_STATEMENT','Kiểm tra nhãn, nội dung và đáp án Đ/S của ý.',label);
        if (s) labels(s,label);
      }
    }
  }
  if (official && (!counts.mcq || !counts.tf)) report(null,null,'MISSING_SECTION','Đề cần cả Phần I và Phần II.');
  if (official && Math.abs(totalScore-10)>1e-8) report(null,null,'INVALID_TOTAL','Tổng điểm đề chính thức phải bằng 10.');
  return {valid:!errors.length,errors,totalScore:Number(totalScore.toFixed(8))};
}
module.exports={validateExam};
