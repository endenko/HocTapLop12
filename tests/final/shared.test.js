'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {grade}=require('../../lib/shared/grading');
const {aggregate,latestPractice}=require('../../lib/shared/analytics');
const {normalizeQuestion,toStudentQuestion}=require('../../lib/shared/question-schema');
test('Giữ chỉ số gốc, không lộ đáp án; bỏ trống khác Sai',()=>{
  const q=normalizeQuestion({id:'tf',type:'tf',score:1,scenario:'Mẫu',statements:['a','b','c','d'].map(label=>({label,text:label,answer:false,competency:'NLc',level:'VD'}))});
  const m=normalizeQuestion({id:'mc',type:'mcq',score:.25,question:'Mẫu',options:['A','B','C','D'],answer:0,level:'NB'});
  assert.deepEqual(toStudentQuestion(m,[3,0,1,2]).options[1],{value:0,text:'A'});
  assert.equal(toStudentQuestion(m).answer,undefined);
  const result=grade({questions:[q,m],answers:{tf:{a:false,b:null,c:false},mc:0}});
  assert.equal(result.raw,.5);
  assert.equal(result.score,4);
  assert.equal(result.units[1].correct,false);
  assert.equal(aggregate(result.units).matrix.NLc.VD.percent,50);
  assert.equal(aggregate([]).competencies.NLa.percent,null);
  assert.deepEqual(latestPractice([{lessonId:1,finishedAt:1},{lessonId:1,finishedAt:2},{lessonId:null,finishedAt:3}]),[{lessonId:1,finishedAt:2}]);
});
