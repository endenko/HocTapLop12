'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {assessmentDiagnostics,assessment,studentReport}=require('../lib/report');
const {radarRows}=require('../lib/radar');

for(const row of assessmentDiagnostics()){
 test(row.name,()=>assert.equal(row.actual,row.expected));
}

test('Báo cáo học sinh tách điểm bài làm khỏi chi tiết chưa được công bố',()=>{
 const student={id:'student',name:'Bình',className:'12A1'};
 const attempts=[{
  id:'private',status:'submitted',userId:student.id,className:student.className,
  startedAt:'2026-09-01T00:00:00Z',finishedAt:'2026-09-01T00:05:00Z',
  result:{score:6,answers:[{topic:'A',lesson:1,type:'mcq',level:'NB',correct:false,selected:2}]}
 }];
 const report=studentReport({student,attempts,self:true,matrixAttempts:[]});
 assert.equal(report.summary.average,6);
 assert.equal(report.matrix[0].total,0);
 assert.equal(report.lessons[0].total,0);
 assert.deepEqual(report.reviewLessons,[]);
 assert.equal(report.missedCount,0);
});

test('Radar A–F tính cả bỏ trống và phân biệt 0% với dưới ba câu',()=>{
 const options={studentId:'student',grade:10};
 const answers=[
  {topic:'A',correct:true,selected:0},{topic:'A',correct:false,selected:1},
  {topic:'A',correct:false,selected:null},{topic:'A',correct:false,selected:null},
  {topic:'B',correct:false,selected:0},{topic:'B',correct:false,selected:0},{topic:'B',correct:false,selected:0},
  {topic:'C',correct:true,selected:0},{topic:'C',correct:true,selected:0}
 ].map(answer=>({type:'mcq',lesson:1001,...answer}));
 const attempt={status:'submitted',userId:'student',result:{answers}};
 const rows=radarRows({...options,attempts:[attempt,{...attempt,userId:'other'},{...attempt,practice:true}]});
 assert.deepEqual(rows.map(row=>[row.topic,row.total,row.blank,row.accuracy]),[
  ['A',4,2,25],['B',3,0,0],['C',2,0,null],['D',0,0,null],['E',0,0,null],['F',0,0,null]
 ]);
 assert.deepEqual(radarRows({...options,attempts:[attempt],grade:13}),[]);
});

test('Radar trắc nghiệm loại câu đúng/sai và cập nhật khi kết quả thay đổi',()=>{
 const attempt={status:'submitted',userId:'student',result:{answers:[
  ...Array.from({length:3},()=>({topic:'A',type:'mcq',lesson:1001,correct:true,selected:0})),
  {topic:'A',type:'tf',lesson:1001,correct:false,selected:false},
  {topic:'A',type:'mcq',lesson:1101,correct:false,selected:0}
 ]}};
 const input={attempts:[attempt],studentId:'student',grade:10};
 assert.equal(radarRows(input)[0].accuracy,100);
 attempt.result.answers[0].correct=false;
 assert.equal(radarRows(input)[0].accuracy,66.7);
});

test('Radar khớp công thức độc lập ở 136 cặp tổng và số đúng',()=>{
 for(let total=0;total<=15;total++){
  for(let correct=0;correct<=total;correct++){
   const answers=Array.from({length:total},(_,index)=>({topic:'A',type:'mcq',lesson:1001,correct:index<correct,selected:0}));
   const [row]=radarRows({studentId:'student',grade:10,attempts:[{status:'submitted',userId:'student',result:{answers}}]});
   const expected=total<3?null:Number((2000n*BigInt(correct)+BigInt(total))/(2n*BigInt(total)))/10;
   assert.equal(row.accuracy,expected,`${correct}/${total}`);
  }
 }
});

test('Chủ đề và gợi ý ôn tập dùng dữ liệu của câu hỏi thực tế',()=>{
 const result=assessment([{status:'submitted',result:{answers:[
  {topic:'D',lesson:7,level:'TH',correct:false,selected:0},
  {topic:'D',lesson:8,level:'VD',correct:false,selected:null},
  {topic:'N11',lesson:111,level:'NB',correct:true,selected:1},
  {lesson:1,level:'NB',correct:true,selected:0}
 ]}}],{D:'Thiết kế trang web'});
 const topic=result.matrix.find(row=>row.topic==='D');
 assert.equal(topic.name,'Thiết kế trang web');
 assert.deepEqual([topic.cells.TH.wrong,topic.cells.VD.blank],[1,1]);
 assert.equal(result.matrix.find(row=>row.topic==='N11').total,1);
 assert.equal(result.matrix.find(row=>row.topic==='A').correct,1);
 assert.deepEqual(result.review.map(row=>[row.lesson,row.wrong,row.blank]),[[7,1,0],[8,0,1]]);
});


test('Khối 11 dùng nhãn chủ đề của khối 11 và nhận câu riêng theo lớp',()=>{
 const attempts=[{status:'submitted',className:'11A1',customExam:{grade:11},result:{answers:[
  {topic:'B',lesson:1106,level:'NB',correct:false,selected:0},
  {topic:'B',lesson:0,level:'VD',correct:false,selected:null},
  {topic:'B',lesson:4,level:'TH',correct:true,selected:0}
 ]}}];
 const report=assessment(attempts,{B:'Nhãn khối 12'},false,11);
 const topic=report.matrix.find(row=>row.topic==='B');
 assert.equal(topic.name,'Lưu trữ, tìm kiếm và trao đổi thông tin');
 assert.deepEqual([topic.total,topic.correct,topic.wrong,topic.blank],[2,0,1,1]);
 assert.deepEqual(report.review.map(row=>[row.lesson,row.number,row.hasTheory]),[[1106,6,true]]);
});
