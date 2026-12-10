'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {app,password}=require('./support.cjs');
const {workbook}=require('../../lib/xlsx');

test('Ba vai trò đăng nhập, lọc phạm vi và danh sách giáo viên tối thiểu',async t => {
  const {call,login}=await app(t);
  const [admin,gv,hs]=await Promise.all(['qtv-demo','gv-demo','hs01'].map(id => login(id)));
  assert.deepEqual(await call(admin,'adminOverview'),{teachers:2,students:4,classes:3});
  assert.equal((await call(gv,'listClasses')).classes.length,2);
  assert.deepEqual((await call(hs,'listClasses')).classes.map(c => c.id),['c12']);
  await call(gv,'listClassStudents',{classId:'c11'},403);
  await call(hs,'listClassStudents',{classId:'c12'},403);
  assert.deepEqual(Object.keys((await call(gv,'listTeachers')).teachers[0]).sort(),['id','name']);
  await call(gv,'studentsImport',{classId:'c12',rows:[{name:'Minh'}]},403);
  await call(hs,'adminOverview',{role:'admin'},403);
  await call(gv,'studentReset',{userId:'hs01'},403);
  await call(hs,'saveExam',{},404);
});
test('Quản trị tạo lớp, phân công, chuyển học sinh, xử lý tên trùng và lưu trữ',async t => {
  const {call,login}=await app(t);
  const [admin,gv,hs]=await Promise.all(['qtv-demo','gv-demo','hs01'].map(id => login(id)));
  const created=await call(admin,'teacherCreate',{username:'gv-moi',name:'Giáo viên mới',password});
  assert.equal(created.user.role,'teacher');assert.equal('password' in created.user,false);
  const outcome=await Promise.all([1,2].map(() => fetchClass()));
  async function fetchClass(){try{return await call(admin,'classSave',{name:'12A9'});}catch(e){return null;}}
  assert.equal(outcome.filter(Boolean).length,1);
  const c=outcome.find(Boolean).class;
  await call(admin,'classOwner',{classId:c.id,ownerId:'gv-demo',version:c.version});
  await call(admin,'classOwner',{classId:c.id,ownerId:'gv-moi',version:c.version},409);
  await call(admin,'studentMove',{userId:'hs01',classId:c.id});
  await call(hs,'me',{},401);
  assert.equal((await call(gv,'listClassStudents',{classId:c.id})).students[0].id,'hs01');
  await call(admin,'classOwner',{classId:c.id,ownerId:'gv-moi'});
  await call(gv,'listClassStudents',{classId:c.id},403);
  await call(admin,'classArchive',{classId:c.id});
  assert.ok((await call(admin,'listClasses')).classes.find(x=>x.id===c.id).disabled);
  await call(admin,'studentMove',{userId:'hs01',classId:'c12'});
});
test('CSV/XLSX xem trước, kiểm trùng khi nhập và chỉ trả mật khẩu lúc cấp',async t => {
  const {call,login}=await app(t),admin=await login('qtv-demo');
  const csv='Họ tên,Tài khoản\nHọc sinh Mới,moi01\nTên trùng,moi01\nTên có sẵn,hs01\nTự tạo,';
  const p=await call(admin,'studentsPreview',{classId:'c12',text:csv});
  assert.equal(p.rows.length,2);assert.equal(p.errors.length,2);
  const created=await call(admin,'studentsImport',{classId:'c12',rows:p.rows});
  assert.equal(created.created.length,2);
  assert.ok(await login('moi01',created.created[0].temporaryPassword));
  assert.equal((await call(admin,'studentsImport',{classId:'c12',rows:p.rows})).created.length,0);
  const users=(await call(admin,'listUsers',{role:'student'})).users;
  assert.ok(users.every(u=>!('temporaryPassword' in u)&&!('password' in u)));
  const name=username=>'Học sinh thử '+username;
  const xlsx=workbook([{name:'Lớp',rows:[['Họ tên','Tài khoản'],[name('xlsx01'),'xlsx01']]}]);
  const read=await call(admin,'studentsPreview',{classId:'c12',filename:'lop.xlsx',base64:xlsx.toString('base64')});
  assert.equal(read.rows[0].username,'xlsx01');
  await call(admin,'studentsImport',{classId:'c12',rows:Array(201).fill({name:'A'})},400);
});
test('Đổi mật khẩu, khóa, mở khóa và reset vô hiệu phiên cũ',async t => {
  const {call,login,request}=await app(t),admin=await login('qtv-demo'),hs=await login('hs01');
  await call(hs,'changePassword',{oldPassword:password,password:'Mat-khau-moi-123'});
  await call(hs,'me',{},401);
  const fresh=await login('hs01','Mat-khau-moi-123');
  await call(admin,'studentLock',{userId:'hs01',locked:true});await call(fresh,'me',{},401);
  assert.equal((await request('login',{username:'hs01',password:'Mat-khau-moi-123'})).status,401);
  await call(admin,'studentLock',{userId:'hs01',locked:false});
  const old=await login('hs01','Mat-khau-moi-123'), reset=await call(admin,'studentReset',{userId:'hs01'});
  await call(old,'me',{},401);
  const active=await login('hs01',reset.temporaryPassword);
  await call(active,'logout');await call(active,'me',{},401);
});
