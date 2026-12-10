'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {app,fixtures}=require('./support.cjs');
const {getPracticePool}=require('../../lib/learning/catalog');
const G=require('../../lib/grade-course');

test('93 bài theo đúng khối, có câu luyện cho mỗi bài và ghi nhận bài đã đọc',async t => {
  const {call,login}=await app(t);
  for (const [id,g,count] of [['hs10',10,34],['hs11',11,31],['hs01',12,28]]) {
    const u=await login(id), {lessons}=await call(u,'getLessons',{grade:g});
    assert.equal(lessons.length,count);
    assert.ok(lessons.every(l=>getPracticePool(g,l.id).length>0));
    const d=await call(u,'getLesson',{grade:g,lessonId:lessons[0].id});
    assert.ok(d.theory.sections.length);assert.equal(d.theory.checks,undefined);
    await call(u,'markLessonRead',{grade:g,lessonId:lessons[0].id});
    assert.equal((await call(u,'getLessons',{grade:g})).lessons[0].read,true);
    await call(u,'getLessons',{grade:g===12?11:12},403);
  }
});
test('Giáo viên thêm/sửa/xóa học liệu, đọc được dữ liệu cũ và giới hạn theo lớp',async t => {
  const {call,login}=await app(t);
  const [gv,other,s,elsewhere,admin]=await Promise.all(['gv-demo','gv-hai','hs01','hs10','qtv-demo'].map(id=>login(id)));
  assert.equal((await call(s,'listMaterials')).materials[0].bodyFormat,'html');
  const data={classId:'c12',lessonId:1,title:'Đề cương',body:'Nội dung cá nhân đã soạn',url:'https://example.edu/bai-1'};
  const m=(await call(gv,'materialSave',data)).material;
  assert.ok((await call(s,'getLesson',{grade:12,lessonId:1})).materials.some(x=>x.id===m.id));
  assert.ok(!(await call(elsewhere,'listMaterials')).materials.some(x=>x.id===m.id));
  await call(other,'materialDelete',{id:m.id},403);
  await call(gv,'materialSave',{...data,lessonId:1001},404);
  await call(gv,'materialSave',{...data,id:m.id,title:'Mới',version:m.version});
  await call(gv,'materialSave',{...data,id:m.id,version:m.version},409);
  await call(gv,'materialDelete',{id:m.id});
  assert.ok(!(await call(s,'listMaterials')).materials.some(x=>x.id===m.id));
  const n=(await call(gv,'materialSave',data)).material;
  await call(admin,'classOwner',{classId:'c12',ownerId:'gv-hai'});
  await call(gv,'materialDelete',{id:n.id},403);
});
test('Luyện tập cá nhân giữ thứ tự khi mở lại, phân biệt false/null, tính điểm và nộp lặp',async t => {
  const {call,login,db}=await app(t),s=await login('hs01'),other=await login('hs02');
  const start=await call(s,'startPractice',{grade:12,lessonId:1,requestId:'learn-once-123'});
  const again=await call(s,'startPractice',{grade:12,lessonId:1,requestId:'learn-once-123'});
  assert.equal(again.attemptId,start.attemptId);
  assert.deepEqual(again.questions,start.questions);
  assert.doesNotMatch(JSON.stringify(start.questions),/"(?:answer|explanation|correct)":/);
  await call(other,'getPracticeAttempt',{attemptId:start.attemptId},404);
  const raw=await db('get','attempts',start.attemptId);
  let revision=start.revision;
  for (const q of raw.questions) {
    const value=q.type==='mcq'?q.answer:Object.fromEntries(q.statements.map(s=>[s.label,s.answer]));
    const saved=await call(s,'savePracticeAnswer',{attemptId:start.attemptId,questionId:q.id,value,revision});
    revision=saved.revision;
  }
  const resumed=await call(s,'getPracticeAttempt',{attemptId:start.attemptId});
  assert.deepEqual(resumed.questions,start.questions);
  await call(s,'savePracticeAnswer',{attemptId:start.attemptId,questionId:raw.questions[0].id,value:null,revision:start.revision},409);
  const [one,two]=await Promise.all([1,2].map(()=>call(s,'submitPractice',{attemptId:start.attemptId,revision})));
  assert.equal(one.result.score,10);assert.deepEqual(one,two);assert.ok(one.review.some(u=>u.selected===false));
  await call(s,'savePracticeAnswer',{attemptId:start.attemptId,questionId:raw.questions[0].id,value:0},409);
  assert.deepEqual((await call(s,'getPracticeResults',{grade:12})).reviewSuggestions,[]);
  const retry=await call(s,'startPractice',{grade:12,lessonId:1});
  const blank=await call(s,'submitPractice',{attemptId:retry.attemptId});
  assert.equal(blank.result.score,0);assert.ok(blank.review.every(u=>u.selected===null&&!u.correct));
  const topic=await call(s,'startPractice',{grade:12,topic:'A'});await call(s,'submitPractice',{attemptId:topic.attemptId});
  const results=await call(s,'getPracticeResults',{grade:12});
  assert.equal(results.attempts.length,3);assert.equal(results.summary.lessons,1);assert.equal(results.summary.average,0);
  assert.equal(results.topicResults.length,1);assert.ok(results.reviewSuggestions.length);
  assert.equal(results.assessment.competencies.NLa.percent,null);
});
test('Lịch sử cá nhân cũ đọc được, tách lượt thi/phòng/đề riêng và chống lẫn dữ liệu giữa các khối',async t => {
  const seed=fixtures();
  const exam=G.gradeExams.find(q=>q.grade===10&&q.kind==='lesson');
  const old={id:'old',examId:exam.id,userId:'hs10',className:'10A1',status:'submitted',customExam:exam,
    startedAt:'2024-02-10T09:00:00Z',finishedAt:'2024-02-10T09:10:00Z',result:{score:5,raw:1,max:2,answers:[]},_version:1};
  seed.attempts=[old,{...old,id:'official',assignmentId:'room-1',practice:true},{...old,id:'private',customExam:{...exam,ownerId:'gv-demo'}},
    {...old,id:'ongoing',status:'active',result:null}];
  const {call,login,db}=await app(t,seed),s=await login('hs10');
  const history=await call(s,'getPracticeResults',{grade:10});
  assert.deepEqual(history.attempts.map(x=>x.id).sort(),['old','ongoing']);
  await call(s,'getPracticeAttempt',{attemptId:'official'},404);
  await call(s,'getPracticeAttempt',{attemptId:'private'},404);
  const resumed=await call(s,'getPracticeAttempt',{attemptId:'ongoing'});assert.notEqual(resumed.attemptId,'ongoing');
  await call(s,'submitPractice',{attemptId:resumed.attemptId});assert.equal((await db('get','attempts','ongoing')).status,'active');
  assert.equal((await call(s,'getPracticeResults',{grade:10})).attempts.length,2);
  await call(s,'startPractice',{grade:10,lessonId:1},404);
});
test('Năng lực lấy lượt gần nhất theo bài; tách chủ đề, nhãn trống và năm trục',async t=>{
  const seed=fixtures();
  const units=Array.from({length:20},(_,i)=>({questionId:'u'+i,lesson:1,topic:'A',level:'NB',competency:'NLc',correct:i<14,selected:i<14?0:null}));
  const history=(id,at,items,extra={})=>({id,schemaVersion:2,mode:'practice',userId:'hs01',className:'12A1',grade:12,
    lessonId:1,title:'Bài 1',topic:null,status:'submitted',startedAt:at-100,finishedAt:at,result:{raw:1,max:2,score:5,units:items},_version:1,...extra});
  seed.attempts=[history('one',200,[]),history('new',500,[...units,{questionId:'none',level:'TH',lesson:1,competency:null,correct:false}]),
    history('topic',600,units,{lessonId:null,topic:'A'}),history('test',700,units,{mode:'official',roomId:'room'})];
  const {call,login}=await app(t,seed),s=await login('hs01');
  const {assessment,attempts,topicResults,reviewSuggestions}=await call(s,'getPracticeResults',{grade:12});
  assert.equal(attempts.length,3);assert.equal(topicResults.length,1);
  assert.equal(assessment.competencies.NLc.total,20);assert.equal(assessment.matrix.NLc.NB.percent,70);
  assert.equal(assessment.competencies.NLa.percent,null);assert.equal(assessment.levels.TH.percent,0);
  assert.equal(reviewSuggestions[0].wrong,7);
});
test('Thang điểm đúng/sai và câu bỏ trống dùng cùng quy tắc với đề gốc',async t=>{
  const {call,login,db}=await app(t),s=await login('hs01');
  for (let right=0;right<=4;right++) {
    const a=await call(s,'startPractice',{grade:12,lessonId:1});
    const q=(await db('get','attempts',a.attemptId)).questions.find(q=>q.type==='tf');
    const value=Object.fromEntries(q.statements.map((p,i)=>[p.label,i<right?p.answer:null]));
    await call(s,'savePracticeAnswer',{attemptId:a.attemptId,questionId:q.id,value});
    const {result}=await call(s,'submitPractice',{attemptId:a.attemptId});
    assert.equal(result.raw,[0,.1,.25,.5,1][right]*q.score);
  }
});
