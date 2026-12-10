'use strict';
const LEVELS=['NB','TH','VD'], COMPETENCIES=['NLa','NLb','NLc','NLd','NLe'];
function normalizeQuestion(q) {
  const type=q.type ?? (Array.isArray(q.statements)?'tf':'mcq');
  const common={id:q.id,type,topic:q.topic ?? null,lesson:q.lesson ?? null,score:q.score ?? (type==='tf'?1:.25),explanation:q.explanation ?? q.review ?? ''};
  if (type==='tf') return {...common,scenario:q.scenario,statements:q.statements?.map((s,i)=>({
    label:s.label ?? 'abcd'[i],text:s.text,answer:s.answer,level:s.level,competency:s.competency ?? null,explanation:s.explanation ?? s.review
  }))};
  return {...common,question:q.question,options:q.options,answer:q.answer,level:q.level,competency:q.competency ?? null};
}
function normalizeLegacyExam(exam) {
  return {...exam,questions:(exam.questions ?? [...(exam.mcq||[]),...(exam.tf||[])]).map(normalizeQuestion)};
}
function toStudentQuestion(q,order=[0,1,2,3]) {
  const basic={id:q.id,type:q.type,topic:q.topic,lesson:q.lesson,score:q.score};
  return q.type==='tf'
    ? {...basic,scenario:q.scenario,statements:q.statements.map(({label,text})=>({label,text}))}
    : {...basic,question:q.question,options:order.map(value=>({value,text:q.options[value]}))};
}
function validAnswer(q,value) {
  if (q.type==='mcq') return value===null || Number.isInteger(value) && value>=0 && value<q.options.length;
  return !!value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).length>0 &&
    Object.entries(value).every(([label,v])=>q.statements.some(s=>s.label===label) && (v===null || typeof v==='boolean'));
}
module.exports={normalizeQuestion,normalizeLegacyExam,toStudentQuestion,validAnswer,LEVELS,COMPETENCIES};
