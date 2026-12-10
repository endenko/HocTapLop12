'use strict';
function grade({questions,answers}) {
  let raw=0,max=0;
  const units=[];
  for (const q of questions) {
    const tf=q.type==='tf';
    let correctCount=0;
    max+=q.score;
    const given=Object.hasOwn(answers,q.id)?answers[q.id]:null;
    for (const part of tf?q.statements:[q]) {
      const selected=(tf?given?.[part.label]:given) ?? null;
      const correct=selected!==null && selected===part.answer;
      correctCount+=Number(correct);
      units.push({questionId:q.id,type:q.type,label:part.label,lesson:q.lesson,topic:q.topic,level:part.level,
        competency:part.competency ?? null,correct,selected,answer:part.answer,options:q.options,
        question:tf?q.scenario+' — '+part.label+') '+part.text:q.question,explanation:part.explanation || q.explanation || ''});
    }
    raw+=q.score*(tf?[0,.1,.25,.5,1][correctCount]:correctCount);
  }
  return {score:max?10*raw/max:0,raw,max,units};
}
module.exports={grade};
