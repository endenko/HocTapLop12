'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {app}=require('./support.cjs');
test('Admin phân lớp, GV đăng học liệu, HS đọc và luyện, kết quả tách khỏi thi',async t => {
  const {login,call}=await app(t),admin=await login('qtv-demo'),teacher=await login('gv-demo');
  const c=(await call(admin,'classSave',{name:'11B5'})).class;
  await call(admin,'classOwner',{classId:c.id,ownerId:'gv-demo'});
  const p=await call(admin,'studentsPreview',{classId:c.id,text:'Họ tên,Tài khoản\nNguyễn Mai,mai11'});
  const {created}=await call(admin,'studentsImport',{classId:c.id,rows:p.rows});
  const student=await login('mai11',created[0].temporaryPassword);
  assert.deepEqual((await call(teacher,'listClassStudents',{classId:c.id})).students.map(u=>u.id),['mai11']);
  await call(teacher,'materialSave',{classId:c.id,lessonId:1101,title:'Ôn hệ điều hành',body:'Đọc và nêu chức năng.'});
  assert.equal((await call(student,'getLesson',{grade:11,lessonId:1101})).materials[0].title,'Ôn hệ điều hành');
  await call(student,'markLessonRead',{grade:11,lessonId:1101});
  const a=await call(student,'startPractice',{grade:11,lessonId:1101});
  const q=a.questions[0];await call(student,'savePracticeAnswer',{attemptId:a.attemptId,questionId:q.id,value:q.options[0].value});
  await call(student,'submitPractice',{attemptId:a.attemptId});
  const history=await call(student,'getPracticeResults',{grade:11,lessonId:1101});
  assert.equal(history.summary.completed,1);assert.equal(history.attempts[0].status,'submitted');
  assert.ok(!(await call(student,'me')).modules.assessmentActions.includes('getExamSummary'));
});
test('Giới hạn JSON/Word, mã lỗi, cookie phiên và asset theo hợp đồng',async t => {
  const {base,login,call,request}=await app(t),teacher=await login('gv-demo');
  const r=await request('login',{username:'hs01',password:'ICT12-Local-2026'});
  assert.match(r.headers.get('set-cookie'),/HttpOnly/);assert.match(r.headers.get('set-cookie'),/SameSite=Strict/);
  await call(teacher,'listClasses',{text:'a'.repeat(200001)},413);
  await call(teacher,'importExamWord',{fileName:'sample.docx',fileBase64:Buffer.alloc(1048577).toString('base64')},413);
  await call(teacher,'importExamWord',{fileName:'sample.docx',fileBase64:Buffer.alloc(260000).toString('base64')},404);
  const response=await fetch(base+'/api',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'});
  assert.equal(response.status,400);assert.equal((await response.json()).code,'BAD_REQUEST');
  for (const route of ['/','/admin','/teacher','/student','/common/router.js','/learning/student-lessons.js','/fonts/BeVietnamPro-Regular.woff'])
    assert.equal((await fetch(base+route)).status,200,route);
  assert.equal((await fetch(base+'/lib/mcq-v3.json')).status,404);
  assert.equal((await fetch(base+'/api')).status,405);
});
test('Bộ điều phối truyền đúng danh tính và cấu trúc dữ liệu cho API bàn giao từ Người 2',async t=>{
  const {fixtures}=require('./support.cjs');
  const stub={getExamSummary:async ctx=>{
    assert.equal(typeof ctx.now,'number');assert.equal(typeof ctx.db,'function');
    assert.equal(ctx.session.userId,ctx.user.id);
    return {rooms:[{id:'room-demo',title:'Lịch minh họa',startsAt:1,endsAt:2,status:'scheduled'}],recentResults:[]};
  }};
  const {login,call}=await app(t,fixtures(),{assessment:stub}),s=await login('hs01');
  assert.deepEqual((await call(s,'me')).modules.assessmentActions,['getExamSummary']);
  assert.equal((await call(s,'getExamSummary',{userId:'qtv-demo'})).rooms[0].id,'room-demo');
});
