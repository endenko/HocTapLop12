'use strict';
const G=require('./grade-course');

function radarRows({attempts,studentId,grade,topicLabels}){
 if(![10,11,12].includes(grade))return [];
 const labels=grade===12&&topicLabels?topicLabels:G.topicsFor(grade);
 const rows=new Map(Object.entries(labels).filter(([topic])=>/^[A-F]$/.test(topic))
  .sort(([a],[b])=>a.localeCompare(b))
  .map(([topic,name])=>[topic,{topic,name,total:0,correct:0,wrong:0,blank:0}]));
 for(const attempt of attempts){
  if(attempt.userId!==studentId||attempt.status!=='submitted'||attempt.practice)continue;
  for(const answer of attempt.result?.answers||[]){
   const questionGrade=answer.lesson>0?G.gradeOfLesson(answer.lesson):attempt.customExam?.grade||G.gradeOf(attempt.className);
   const row=rows.get(answer.topic);
   if(!row||answer.type!=='mcq'||questionGrade!==grade)continue;
   row.total++;
   if(answer.correct===true)row.correct++;
   else if(answer.selected==null)row.blank++;
   else row.wrong++;
  }
 }
 return [...rows.values()].map(row=>({...row,accuracy:row.total<3?null:Math.round(1000*row.correct/row.total)/10}));
}

module.exports={radarRows};
