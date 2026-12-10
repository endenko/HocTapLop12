'use strict';
const {LEVELS,COMPETENCIES}=require('./question-schema');
const {timestamp}=require('../core/repository');
const titles=new Map(require('../grade-course').allLessons.map(l=>[l.id,l.title]));
function summarize(rows) {
  const total=rows.length,correct=rows.filter(u=>u.correct).length;
  return {total,correct,percent:total?100*correct/total:null,lowSample:total>0 && total<3};
}
function groups(units,key,keys) {
  const entries=new Map(keys?.map(value=>[value,[]]));
  for (const unit of units) {
    const value=unit[key];
    if (value==null || keys && !entries.has(value)) continue;
    if (!entries.has(value)) entries.set(value,[]);
    entries.get(value).push(unit);
  }
  return Object.fromEntries([...entries].map(([value,rows])=>[value,summarize(rows)]));
}
function aggregate(units) {
  return {levels:groups(units,'level',LEVELS),competencies:groups(units,'competency',COMPETENCIES),
    matrix:Object.fromEntries(COMPETENCIES.map(key=>[key,groups(units.filter(u=>u.competency===key),'level',LEVELS)])),
    topics:groups(units,'topic'),lessons:groups(units,'lesson')};
}
function latestPractice(attempts) {
  const recent=new Map();
  for (const row of attempts) {
    if (row.lessonId==null || row.status && row.status!=='submitted') continue;
    const prior=recent.get(row.lessonId);
    if (!prior || timestamp(prior.finishedAt)<timestamp(row.finishedAt)) recent.set(row.lessonId,row);
  }
  return [...recent.values()];
}
function suggestReview(units) {
  const wrong=new Map();
  for (const u of units) if (!u.correct && u.lesson!=null) {
    const id=Number(u.lesson);
    wrong.set(id,(wrong.get(id)||0)+1);
  }
  return [...wrong].map(([lessonId,count])=>({lessonId,title:titles.get(lessonId)||'Ôn lại bài',wrong:count}))
    .sort((a,b)=>b.wrong-a.wrong);
}
module.exports={aggregate,latestPractice,suggestReview};
