'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {postgres}=require('./postgres-support.cjs');
const {fixtures}=require('../demo-fixtures.cjs');
const management=require('../../lib/management/actions').actions;
const learning=require('../../lib/learning/actions').actions;

test('PostgreSQL cục bộ chạy migration v3–v7, RPC theo vai trò, CAS và ghi nhận lượt luyện',async t=>{
  const {pg,db}=await postgres(t,fixtures());
  const ctx=async(id,data)=>({db,user:await db('get','users',id),now:Date.now(),data,session:{}});
  const admin=await ctx('qtv-demo',{name:'12B2'});
  const c=(await management.classSave(admin)).class;
  const assigned=await management.classOwner({...admin,data:{classId:c.id,ownerId:'gv-demo',version:c.version}});
  assert.equal(assigned.class.ownerId,'gv-demo');
  await assert.rejects(()=>management.classOwner({...admin,data:{classId:c.id,ownerId:'gv-hai',version:c.version}}),e=>e.code==='PT409');
  const teacher=await ctx('gv-demo',{classId:'c12',lessonId:1,title:'Ví dụ SQL',body:'Một đoạn học liệu.'});
  const material=(await learning.materialSave(teacher)).material;
  assert.equal(material.version,1);
  await assert.rejects(()=>db('p1_write','materials',material.id,{actor:'gv-hai',sessionVersion:'demo-gv-hai',
    doc:{id:material.id,ownerId:'gv-hai',classNames:['12A1']}},1),e=>e.code==='42501');
  const student=await ctx('hs01',{grade:12,lessonId:1});
  const attempt=await learning.startPractice(student);
  await learning.savePracticeAnswer({...student,data:{attemptId:attempt.attemptId,questionId:attempt.questions[0].id,value:0}});
  const result=await learning.submitPractice({...student,data:{attemptId:attempt.attemptId}});
  assert.ok(Number.isFinite(result.result.score));
  await learning.markLessonRead(student);
  assert.ok((await learning.getLesson(student)).materials.some(m=>m.id===material.id));
  // Keep minimal legacy-shaped fixtures to verify the v6 persistence contract.
  const write=async(who,col,doc,version=null)=>db('p1_write',col,doc.id,{actor:who,sessionVersion:'demo-'+who,doc},version);
  const exam={id:'exam-local',ownerId:'gv-hai',schemaVersion:2,sharedTeacherIds:['gv-demo']};
  await write('gv-hai','exams',exam);
  const room={id:'room-local',schemaVersion:2,classId:'c12',className:'12A1',ownerId:'gv-demo',examId:exam.id,
    status:'waiting',approvedUserIds:['hs01'],pendingUserIds:[]};
  await write('gv-demo','assignments',room);
  await write('hs02','assignments',{...room,pendingUserIds:['hs02']},1);
  await assert.rejects(()=>write('hs02','assignments',{...room,approvedUserIds:['hs02']},2),e=>e.code==='42501');
  const off={id:'official-local',mode:'official',schemaVersion:2,roomId:room.id,classId:'c12',className:'12A1',userId:'hs01'};
  await write('hs01','attempts',off);
  await assert.rejects(()=>write('hs02','attempts',{...off,id:'other',userId:'hs02'}),e=>e.code==='42501');
  await assert.rejects(()=>write('gv-hai','assignments',{...room,ownerId:'gv-hai'},2),e=>e.code==='42501');
  assert.ok(!(await learning.getPracticeResults(student)).attempts.some(a=>a.id===off.id));
  await assert.rejects(()=>db('get','users','hs01',{},null,'wrong'),e=>e.code==='42501');
  await assert.rejects(()=>pg.query('select * from ict12_private.documents'),e=>e.code==='42501');
});
