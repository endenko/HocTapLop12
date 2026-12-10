'use strict';
// v3 teacher portal API. Every action is scoped server-side: a teacher only ever reads data of classes whose ownerId is
// the teacher, and every teacher write goes through the database's scoped_put (ownership re-checked in Postgres).
const crypto=require('crypto'),{db,password,clean}=require('./db'),E=require('./engine'),R=require('./report'),AI=require('./ai'),RO=require('./roster'),M=require('./mix'),{workbook}=require('./xlsx'),lessons=require('./lessons.json');
const G=require('./grade-course');
const {radarRows}=require('./radar');
const fail=(m,s=400)=>{const e=Error(m);e.status=s;throw e};
const now=()=>Date.now(),iso=()=>new Date().toISOString();
const ACTIONS=new Set(['adminOverview','teachingOverview','assignmentProgress','reviewQueue','assessmentDiagnostics','portalData','liveStatus','classSave','classArchive','classOwner','studentsPreview','studentsImport','studentReset','studentMove','studentLock','studentRename','studentReport','attemptDetail','noteAdd','noteDelete','classStats','classCompare','classExport','assignmentSave','assignmentClose','examBuild','aiExamReview','teachingDraft','teachingPublish','examDelete','bankList','bankImport','bankDelete','announce','announceDelete','teacherList','teacherCreate','teacherUpdate','teacherReport']);
const ADMIN_ONLY=new Set(['adminOverview','classOwner','teacherList','teacherCreate','teacherUpdate','teacherReport']);
const HEAVY=new Set(['classStats','classCompare','classExport','teacherList','teacherReport','studentsImport','studentReport']);
const pub=s=>({id:s.id,username:s.username,name:s.name,className:s.className||'',role:s.role,locked:!!s.locked,createdAt:s.createdAt});
const str=(v,max,label)=>{const s=String(v??'').replace(/\s+/g,' ').trim();if(!s||s.length>max)fail(`${label} cần từ 1–${max} kí tự.`);return s};
async function put(u,coll,doc){const d=clean(doc),version=doc._version??null;if(u.role==='admin')return db('put',coll,d.id,d,version);return db('scoped_put',coll,d.id,{actor:u.id,doc:d},version)}
async function log(u,action,detail){if(u.role!=='teacher')return;try{await put(u,'activity',{id:crypto.randomUUID(),userId:u.id,at:iso(),action,detail:String(detail||'').slice(0,200)})}catch{}}
async function scope(u){const classes=await db('list','classes');
 if(u.role==='admin'){const users=await db('list','users');return{admin:true,classes,students:users.filter(x=>x.role==='student'),teachers:users.filter(x=>x.role==='teacher'),names:null}}
 const own=classes.filter(c=>c.ownerId===u.id||Array.isArray(c.reportViewerIds)&&c.reportViewerIds.includes(u.id)),names=new Set(own.map(c=>c.name));const students=names.size?(await db('list_in','users','className',{values:[...names]})).filter(s=>s.role==='student'):[];return{admin:false,classes:own,students,names,teacherId:u.id}}
function inScope(sc,student){return!!student&&student.role==='student'&&(sc.admin||sc.names.has(student.className))}
function inAttemptScope(sc,student,attempt){
  return inScope(sc,student)&&(sc.admin||student.className===attempt.className);
}
function canManage(sc,c){return sc.admin||c.ownerId===sc.teacherId}
function managedClass(sc,id,active=true){
 const c=classIn(sc,id,active);
 if(!canManage(sc,c))fail('Bạn chỉ có quyền xem báo cáo của lớp này.',403);
 return c;
}
function canManageStudent(sc,s){return sc.admin||sc.classes.some(c=>c.name===s.className&&!c.disabled&&canManage(sc,c))}
async function studentIn(sc,id,write=false){const s=await db('get','users',String(id||''));if(!inScope(sc,s))fail('Không tìm thấy học sinh trong lớp của bạn.',404);if(write&&!canManageStudent(sc,s))fail('Bạn không có quyền quản lý học sinh của lớp này.',403);return s}
function classIn(sc,id,active=true){const c=sc.classes.find(c=>c.id===String(id||''));if(!c||(active&&c.disabled))fail('Không tìm thấy lớp của bạn.',404);return c}
async function scopedAttempts(sc){
 const ids=sc.students.map(student=>student.id);
 if(sc.admin)return db('list','attempts');
 if(!ids.length)return [];
 const byId=new Map(sc.students.map(s=>[s.id,s]));
 return (await db('list_in','attempts','userId',{values:ids})).filter(attempt=>byId.get(attempt.userId)?.className===attempt.className);
}
async function scopedViolations(sc,attempts){
 if(!attempts.length)return [];
 const attemptIds=new Set(attempts.map(attempt=>attempt.id));
 const userIds=[...new Set(attempts.map(attempt=>attempt.userId))];
 return (await db('list_in','violations','userId',{values:userIds})).filter(row=>attemptIds.has(row.attemptId));
}
async function scopedAssignments(sc){if(sc.admin)return(await db('list','assignments')).map(clean);return sc.names.size?(await db('list_in','assignments','className',{values:[...sc.names]})).map(clean):[]}
function titleMap(all){const m=new Map(all.map(e=>[e.id,e.title]));return a=>({...a,title:a.title||m.get(a.examId)||a.examId})}
function visibleExams(u,all){return all.filter(e=>u.role==='admin'||!e.ownerId||e.ownerId===u.id)}
let bankCache=null;function bank(){if(bankCache)return bankCache;const mcq=new Map(),tf=new Map();for(const e of [...E.exams,...G.gradeExams]){for(const q of e.mcq)if(!mcq.has(q.id))mcq.set(q.id,q);for(const q of e.tf)if(!tf.has(q.id))tf.set(q.id,q)}return bankCache={mcq:[...mcq.values()],tf:[...tf.values()]}}
async function ownQuestions(u){return(await db('list','questions',u.id)).filter(q=>!q.deleted).map(clean)}
function presenceInfo(p,active){const seen=p?.lastSeen||0;return{lastSeen:seen?new Date(seen).toISOString():null,online:now()-seen<120000,inExam:!!active,examTitle:active?.customExam?.title||null,progress:active?`${active.index}/${active.steps?.length}`:null}}
async function assignmentProgress(sc, classes, { recent = false } = {}) {
 const allowed=new Map(classes.map(c=>[c.name,c]));
 const assignments=(await scopedAssignments(sc)).filter(a=>{
  const cls=allowed.get(a.className);
  return !a.disabled&&cls&&(!a.classId||a.classId===cls.id);
 }).sort((a,b)=>b.opensAt-a.opensAt||String(b.createdAt).localeCompare(String(a.createdAt)));
 const studentSets=new Map();
 for(const student of sc.students){
  if(!allowed.has(student.className)||student.locked)continue;
  if(!studentSets.has(student.className))studentSets.set(student.className,new Set());
  studentSets.get(student.className).add(student.id);
 }
 const assignmentsById=new Map(assignments.map(a=>[a.id,a]));
 const submitted=new Map();
 if(assignments.length){
  const values=[...new Set(assignments.map(a=>a.className))];
  const attempts=await db('list_in','attempts','className',{values});
  for(const a of attempts){
   const assigned=assignmentsById.get(a.assignmentId);
   if(a.status!=='submitted'||a.practice||!assigned||assigned.className!==a.className||!studentSets.get(a.className)?.has(a.userId))continue;
   if(!submitted.has(assigned.id))submitted.set(assigned.id,new Set());
   submitted.get(assigned.id).add(a.userId);
  }
 }
 const reported=assignments.map(a=>({
  id:a.id,examId:a.examId,classId:allowed.get(a.className).id,className:a.className,
  title:a.title||a.examId,opensAt:a.opensAt,closesAt:a.closesAt,
  submitted:submitted.get(a.id)?.size||0,eligible:studentSets.get(a.className)?.size||0
 }));
 return {count:reported.length,submitted:reported.reduce((total,a)=>total+a.submitted,0),assignments:recent?reported.slice(0,5):reported};
}
async function reviewQueue(sc, classes, onlyCount=false) {
 const allowed=new Map(classes.filter(c=>canManage(sc,c)).map(c=>[c.name,c.id]));
 const names=[...allowed.keys()];
 if(!names.length)return {total:0,items:[]};
 const [notices,works]=await Promise.all([
  db('list_in','announcements','className',{values:names}),
  db('list_in','preferences','className',{values:names})
 ]);
 const materials=new Map(notices.filter(n=>!n.deleted&&n.materialKind==='exercise'&&allowed.get(n.className)===n.classId).map(n=>[n.id,n]));
 const pending=new Map();
 let total=0;
 for(const work of works){
  const material=materials.get(work.materialId);
  if(!material||work.className!==material.className||!work.userId||!work.submittedAt||work.feedback?.trim())continue;
  total++;
  pending.set(material.id,(pending.get(material.id)||0)+1);
 }
 return {total,items:onlyCount?[]:[...pending].map(([id,count])=>{
  const {title,className}=materials.get(id);
  return {id,title,className,count};
 }).sort((a,b)=>a.className.localeCompare(b.className,'vi',{numeric:true})||a.title.localeCompare(b.title,'vi'))};
}

async function handle(ctx,u,action,data,res){
 const send=x=>res.status(200).json(x);if(ADMIN_ONLY.has(action)&&u.role!=='admin')fail('Chỉ quản trị viên được dùng chức năng này.',403);
 if(HEAVY.has(action))await ctx.throttle(res,'heavy:'+u.id,30,60000);
 if(action==='assessmentDiagnostics')return send({cases:R.assessmentDiagnostics()});
 const sc=await scope(u);
 if(['teachingOverview','assignmentProgress','reviewQueue'].includes(action)){
  const classes=sc.classes.filter(c=>!c.disabled&&(action!=='teachingOverview'||canManage(sc,c)));
  if(action==='assignmentProgress')return send(await assignmentProgress(sc,classes));
  if(action==='reviewQueue')return send(await reviewQueue(sc,classes));
  const [progress,queue]=await Promise.all([assignmentProgress(sc,classes,{recent:true}),reviewQueue(sc,classes,true)]);
  return send({classCount:classes.length,progress,pending:queue.total});
 }
 if(action==='adminOverview'){
  const students=sc.students.filter(s=>!s.locked&&!/^TEST/i.test(s.className||'')&&!/^test[_.-]/i.test(s.id));
  const classes=sc.classes.filter(c=>!c.disabled&&!/^TEST/i.test(c.name));
  const eligibleTeachers=new Set(sc.teachers.filter(t=>!t.locked).map(t=>t.id));
  const membership=new Map();
  for(const student of students)membership.set(student.className,(membership.get(student.className)||0)+1);
  const byGrade=[10,11,12].map(grade=>{
   const rows=classes.filter(c=>Number(/^(?:lớp\s*)?(10|11|12)(?!\d)/i.exec(c.name.trim())?.[1])===grade);
   return {grade,classes:rows.length,students:rows.reduce((total,c)=>total+(membership.get(c.name)||0),0)};
  });
  const missing=classes.filter(c=>!eligibleTeachers.has(c.ownerId)).sort((a,b)=>a.name.localeCompare(b.name,'vi',{numeric:true}));
  return send({counts:{students:students.length,teachers:eligibleTeachers.size,classes:classes.length,missingOwners:missing.length},
   byGrade,missingOwners:missing.slice(0,8).map(c=>({id:c.id,name:c.name,students:membership.get(c.name)||0}))});
 }
 if(action==='portalData'){const all=await ctx.settings(),assignments=await scopedAssignments(sc),tm=titleMap(all);const ann=sc.admin?(await db('list','announcements')):(sc.names.size?await db('list_in','announcements','className',{values:[...sc.names]}):[]);
  return send({me:pub(u),role:u.role,classes:sc.classes.map(({reportViewerIds,_version,...c})=>({...c,accessVersion:sc.admin?_version:undefined,reportViewerIds:sc.admin?reportViewerIds||[]:undefined,canManage:canManage(sc,c),students:sc.students.filter(s=>s.className===c.name).length})),students:sc.students.map(s=>({...pub(s),canManage:canManageStudent(sc,s)})),teachers:sc.admin?sc.teachers.map(pub):undefined,assignments:assignments.map(tm).sort((a,b)=>b.closesAt-a.closesAt),exams:visibleExams(u,all).map(e=>({...ctx.meta(e),ownerId:e.ownerId||null})),announcements:ann.filter(a=>!a.deleted&&!a.forum).map(clean).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),lessons:G.allLessons,topicLabels:R.TOPIC,bankSize:{mcq:bank().mcq.length,tf:bank().tf.length}})}
 if(action==='liveStatus'){const ids=sc.students.map(s=>s.id);const pres=ids.length?(sc.admin?await db('list','presence'):await db('list_in','presence','userId',{values:ids})):[];const atts=(await scopedAttempts(sc)).filter(a=>a.status==='active'&&a.deadline>now()-60000);
  return send({serverNow:now(),rows:sc.students.map(s=>({...pub(s),...presenceInfo(pres.find(p=>p.userId===s.id),atts.find(a=>a.userId===s.id))})).sort((a,b)=>(b.inExam-a.inExam)||(b.online-a.online)||String(b.lastSeen).localeCompare(String(a.lastSeen)))})}
 if(action==='classSave'){const name=str(data.name,50,'Tên lớp');if(data.id){const c=managedClass(sc,data.id);const raw=await db('get','classes',c.id);if(raw.name!==name)fail('Không đổi tên lớp đã có học sinh; hãy tạo lớp mới và chuyển học sinh.');const x=await put(u,'classes',{...raw,note:String(data.note||'').slice(0,200),schoolYear:String(data.schoolYear||raw.schoolYear||'').slice(0,20)});return send({ok:true,id:x.id})}
  let ownerId;if(u.role==='teacher')ownerId=u.id;else if(data.ownerId){const t=await db('get','users',String(data.ownerId));if(!t||t.role!=='teacher')fail('Không tìm thấy giáo viên.',404);ownerId=t.id}
  if(!sc.admin&&(await db('list_in','users','className',{values:[name]})).length)fail('Tên lớp này đang được dùng cho tài khoản hiện có. Hãy đặt tên khác hoặc nhờ quản trị viên gán lớp.');
  const id=ctx.hash(name.toLocaleLowerCase('vi'));if(await db('get','classes',id))fail('Tên lớp đã tồn tại trong hệ thống. Hãy đặt tên khác (ví dụ thêm năm học: 12A1-2026).');
  await put(u,'classes',{id,name,createdAt:iso(),disabled:false,ownerId,schoolYear:String(data.schoolYear||'').slice(0,20),note:String(data.note||'').slice(0,200)});await log(u,'Tạo lớp',name);return send({ok:true,id})}
 if(action==='classArchive'){const c=managedClass(sc,data.id,false),raw=await db('get','classes',c.id);await put(u,'classes',{...raw,disabled:!!data.archived});await log(u,data.archived?'Lưu trữ lớp':'Mở lại lớp',c.name);return send({ok:true})}
 if(action==='classOwner'){
  const c=classIn(sc,data.classId,false),raw=await db('get','classes',c.id);
  if(data.accessVersion!==undefined&&data.accessVersion!==raw._version)fail('Phân quyền lớp đã thay đổi. Tải lại danh sách rồi thử lại.',409);
  const owner=data.teacherId===undefined?raw.ownerId||null:data.teacherId||null;
  const viewers=data.reportViewerIds===undefined?raw.reportViewerIds||[]:data.reportViewerIds;
  if((owner!==null&&typeof owner!=='string')||!Array.isArray(viewers)||viewers.length>50||viewers.some(id=>typeof id!=='string'||!id))fail('Danh sách phân quyền lớp không hợp lệ.');
  const reportViewerIds=[...new Set(viewers)].filter(id=>id!==owner);
  const teachers=new Map(sc.teachers.map(t=>[t.id,t]));
  const previouslyGranted=new Set([raw.ownerId,...(raw.reportViewerIds||[])]);
  if([...reportViewerIds,...(owner?[owner]:[])].some(id=>!teachers.has(id)||teachers.get(id).locked&&!previouslyGranted.has(id)))fail('Chọn tài khoản giáo viên đang hoạt động.');
  const x={...raw,reportViewerIds};
  if(owner)x.ownerId=owner;else delete x.ownerId;
  await put(u,'classes',x);
  return send({ok:true,ownerId:owner||null,reportViewerIds});
 }
 if(action==='studentsPreview'){const rows=RO.parseUpload(data);return send({rows:rows.slice(0,200)})}
 if(action==='studentsImport'){const c=managedClass(sc,data.classId);const rows=Array.isArray(data.rows)?data.rows.slice(0,201).map(r=>({name:String(r?.name||'').replace(/\s+/g,' ').trim().slice(0,100),username:String(r?.username||'').trim().toLowerCase()})).filter(r=>r.name):RO.parseUpload(data);if(!rows.length)fail('Danh sách trống.');if(rows.length>200)fail('Tối đa 200 học sinh mỗi lần.');
  const taken=new Set((await db('list','users')).map(x=>x.id));const out=[];
  for(let i=0;i<rows.length;i+=10){out.push(...await Promise.all(rows.slice(i,i+10).map(async r=>{let username=r.username;if(username&&(!/^[a-z0-9._-]{3,50}$/.test(username)||taken.has(username)))return{name:r.name,username,error:taken.has(username)?'Tài khoản đã tồn tại':'Tên đăng nhập không hợp lệ'};if(!username)username=RO.usernameFor(r.name,c.name,taken);else taken.add(username);const pw=RO.newPassword();
   try{await put(u,'users',{id:username,username,name:r.name,className:c.name,role:'student',locked:false,password:password(pw),sessionVersion:crypto.randomUUID(),createdAt:iso(),createdBy:u.id});return{name:r.name,username,password:pw,className:c.name}}catch(e){return{name:r.name,username,error:e.status===403?e.message:'Không lưu được'}}})))}
  await log(u,'Thêm học sinh',`${out.filter(x=>!x.error).length} HS vào ${c.name}`);return send({results:out})}
 if(action==='studentReset'){const s=await studentIn(sc,data.id,true);const pw=RO.newPassword();await put(u,'users',{...s,password:password(pw),sessionVersion:crypto.randomUUID()});await log(u,'Đặt lại mật khẩu HS',s.id);return send({username:s.username,name:s.name,password:pw})}
 if(action==='studentLock'){const s=await studentIn(sc,data.id,true);await put(u,'users',{...s,locked:!!data.locked,sessionVersion:crypto.randomUUID()});await log(u,data.locked?'Khóa HS':'Mở khóa HS',s.id);return send({ok:true})}
 if(action==='studentRename'){const s=await studentIn(sc,data.id,true);await put(u,'users',{...s,name:str(data.name,100,'Họ tên')});return send({ok:true})}
 if(action==='studentMove'){const target=managedClass(sc,data.classId);if(!Array.isArray(data.ids)||!data.ids.length||data.ids.length>200)fail('Chọn 1–200 học sinh.');const list=await Promise.all([...new Set(data.ids.map(String))].map(id=>studentIn(sc,id,true)));for(const s of list)if(s.className!==target.name)await put(u,'users',{...s,className:target.name,sessionVersion:s.sessionVersion});await log(u,'Chuyển lớp',`${list.length} HS → ${target.name}`);return send({ok:true,moved:list.length})}
 if(action==='studentReport'){const s=await studentIn(sc,data.id);const [attempts,violations,assign,notes,all,plan]=await Promise.all([db('list','attempts',s.id),db('list','violations',s.id),db('list_in','assignments','className',{values:[s.className||'']}),db('list','notes',s.id),ctx.settings(),ctx.curriculum()]);const tm=titleMap(all);
  const ownedAttempts=attempts.filter(attempt=>inAttemptScope(sc,s,attempt));
   const ownedIds=new Set(ownedAttempts.map(attempt=>attempt.id));
   const matrixAttempts=ownedAttempts.filter(a=>(!data.currentClass||a.className===s.className)&&(!data.examId||a.examId===data.examId));
   const rep=R.studentReport({student:s,attempts:ownedAttempts,matrixAttempts,topicLabels:plan.topicLabels,violations:violations.filter(row=>sc.admin||ownedIds.has(row.attemptId)),assignments:assign.map(clean).map(tm),notes:notes.filter(n=>!n.deleted&&(sc.admin||n.authorId===u.id))});return send({report:{...rep,canManage:canManageStudent(sc,s),radar:{grade:G.gradeOf(s.className),topics:radarRows({
    attempts:matrixAttempts,studentId:s.id,grade:G.gradeOf(s.className),topicLabels:plan.topicLabels
   })}}})}
 if(action==='attemptDetail'){const a=await db('get','attempts',String(data.id||''));if(!a)fail('Không tìm thấy bài làm.',404);const s=await db('get','users',a.userId);if(!inAttemptScope(sc,s,a))fail('Không tìm thấy bài làm.',404);const v=(await db('list','violations',a.userId)).filter(x=>x.attemptId===a.id);
  return send({attempt:{id:a.id,title:a.customExam?.title||a.examId,status:a.status,score:a.result?.score,raw:a.result?.raw,max:a.result?.max,startedAt:a.startedAt,finishedAt:a.finishedAt,reason:a.reason,student:{id:s.id,name:s.name,className:s.className},violations:v.map(x=>({at:x.at,kind:x.kind,questionIndex:x.questionIndex})),answers:(a.result?.answers||[]).map(q=>({...q,seconds:Array.isArray(a.times)&&Number.isFinite(a.times[q.index])?Math.round(a.times[q.index]/100)/10:null})),progress:a.status==='active'?`${a.index}/${a.steps.length}`:null}})}
 if(action==='noteAdd'){const s=await studentIn(sc,data.studentId,true);const text=str(data.text,2000,'Ghi chú');const x={id:crypto.randomUUID(),userId:s.id,authorId:u.id,authorName:u.name,text,createdAt:iso()};await put(u,'notes',x);return send({ok:true,note:x})}
 if(action==='noteDelete'){const n=await db('get','notes',String(data.id||''));if(!n||n.deleted)fail('Không tìm thấy ghi chú.',404);if(!sc.admin&&n.authorId!==u.id)fail('Không tìm thấy ghi chú.',404);await studentIn(sc,n.userId,true);await put(u,'notes',{...n,deleted:true,deletedAt:iso()});return send({ok:true})}
 if(['classStats','classExport'].includes(action)){const grade=String(data.grade||'');if(grade&&!['10','11','12'].includes(grade))fail('Khối không hợp lệ.');const cls=(data.classId?[classIn(sc,data.classId,false)]:sc.classes).filter(c=>!grade||G.gradeOf(c.name)===Number(grade));const names=new Set(cls.map(c=>c.name));const students=sc.students.filter(s=>names.has(s.className)&&(data.includeTests||!/^TEST/i.test(s.className)||data.classId));const [allAttempts,assignments,all,plan]=await Promise.all([scopedAttempts(sc),scopedAssignments(sc),ctx.settings(),ctx.curriculum()]);
   const attempts=R.attemptsForRoster(students,allAttempts);
   const violations=await scopedViolations(sc,attempts);
  const out=R.classAnalytics({students,attempts,assignments:assignments.filter(a=>names.has(a.className)).map(titleMap(all)),violations,examId:data.examId||null,grade:Number(grade)|| (cls.length===1?G.gradeOf(cls[0].name):undefined),topicLabels:plan.topicLabels});
  if(action==='classStats')return send({analytics:out,classes:cls.map(c=>c.name)});
  const pctx=v=>v==null?'':v;const sheets=[{name:'Ma trận',rows:[['Chủ đề','Mức độ','Số đúng','Số câu'],...(out.matrix||[]).flatMap(row=>Object.entries(row.cells).map(([level,cell])=>[row.name,level,cell.correct,cell.total]))]},{name:'Xếp hạng',rows:[['Hạng','Tài khoản','Họ tên','Lớp','Điểm TB gần đây','Điểm TB','Mức','Số bài','Xu hướng','Hoàn thành đúng hạn','Thiếu bài','Vi phạm','Cảnh báo'],...out.ranking.map(r=>[pctx(r.rank),r.id,r.name,r.className,pctx(r.recentAverage),pctx(r.average),r.rating||'',r.count,r.trend,r.completion.onTime,r.completion.missing,r.violations,r.risks.join('; ')])]},
   {name:'Lỗi theo chủ đề',rows:[['Mã','Chủ đề','Tổng câu','Đúng','Sai','Bỏ trống','% đúng','Hạng','HS sai','HS đã làm'],...(out.matrix||[]).map(r=>[r.topic,r.name,r.total,r.correct,r.wrong,r.blank,pctx(r.accuracy),pctx(r.band),r.wrongStudents,r.testedStudents])]},
   {name:'Chi tiết lỗi học sinh',rows:[['Học sinh','Lớp','Chủ đề','Tổng câu','Đúng','Sai','Bỏ trống'],...out.ranking.flatMap(r=>Object.entries(r.topicStats).map(([topic,s])=>[r.name,r.className,topic,s.total,s.correct,s.wrong,s.blank]))]},
   {name:'Phân tích câu hỏi',rows:[['Mã câu','Loại','Bài','Mức độ','Câu hỏi','Số lượt','Độ khó p','Phân loại','Độ phân biệt D','Chọn A/Đúng','Chọn B/Sai','Chọn C','Chọn D','Bỏ trống','Đáp án','Cảnh báo'],...out.items.map(i=>[i.id,i.type,i.lesson,i.level,i.question,i.n,i.p,i.difficulty,pctx(i.discrimination),i.choices[0],i.choices[1],pctx(i.choices[2]),pctx(i.choices[3]),i.blank,i.type==='mcq'?'ABCD'[i.answer]:(i.answer===0?'Đúng':'Sai'),i.flags.join('; ')])]},
   {name:'Chủ đề & bài',rows:[['Loại','Mã','Tên','Số lượt trả lời','% đúng'],...out.topics.map(t=>['Chủ đề',t.id,t.name,t.total,t.accuracy]),...out.lessons.map(l=>['Bài',l.id,l.title,l.total,l.accuracy])]},
   {name:'Tổng quan',rows:[['Chỉ số','Giá trị'],['Lớp',[...names].join(', ')],['Số học sinh',out.summary.students],['Điểm TB các bài',pctx(out.summary.average)],['Tỉ lệ bài đạt ≥5 (%)',pctx(out.summary.passRate)],['Tỉ lệ hoàn thành đúng hạn (%)',pctx(out.summary.completionRate)],['HS cần quan tâm',out.summary.atRisk],...Object.entries(out.summary.ratingCounts).map(([k,v])=>['Mức '+k,v])]}];
  const file=workbook(sheets);if(file.length>3000000)fail('Dữ liệu quá lớn. Hãy chọn từng lớp.');return send({filename:'phan-tich-lop-'+RO.slug([...names].join('-')||'tat-ca')+'.xlsx',base64:file.toString('base64')})}
 if(action==='classCompare'){const [attempts,assignments]=await Promise.all([scopedAttempts(sc),scopedAssignments(sc)]);return send({rows:R.compareClasses({classes:sc.classes.filter(c=>!c.disabled),students:sc.students,attempts,assignments})})}
 if(action==='assignmentSave'){const c=managedClass(sc,data.classId);const all=visibleExams(u,await ctx.settings());const e=all.find(x=>x.id===data.examId);if(!e)fail('Không tìm thấy đề.');const classGrade=/^(?:lớp\s*)?(10|11|12)/i.exec(c.name);if(classGrade&&!G.examFits(e,Number(classGrade[1])))fail('Khối của đề chưa phù hợp với lớp.');const opensAt=Date.parse(data.opensAt),closesAt=Date.parse(data.closesAt);if(!Number.isFinite(opensAt)||!Number.isFinite(closesAt)||closesAt<=opensAt||closesAt<=now())fail('Hạn đóng phải sau giờ mở và sau hiện tại.');const attemptLimit=Math.min(20,Math.max(1,parseInt(data.attemptLimit)||1));const showAnswers=['after_submit','after_close','never'].includes(data.showAnswers)?data.showAnswers:'after_close';
  const x={id:crypto.randomUUID(),classId:c.id,className:c.name,examId:e.id,title:String(data.title||e.title).slice(0,120),opensAt,closesAt,attemptLimit,showAnswers,disabled:false,createdAt:iso(),ownerId:u.id};await put(u,'assignments',x);await log(u,'Giao bài',`${x.title} → ${c.name}`);return send({ok:true,id:x.id})}
 if(action==='assignmentClose'){const a=await db('get','assignments',String(data.id||''));if(!a||(!sc.admin&&(a.ownerId!==u.id||!sc.classes.some(c=>c.name===a.className&&canManage(sc,c)))))fail('Không tìm thấy bài giao.',404);await put(u,'assignments',{...a,disabled:true});await log(u,'Hủy bài giao',a.title||a.examId);return send({ok:true})}
 if(action==='bankList'){const own=await ownQuestions(u);const q=String(data.q||'').toLowerCase().slice(0,80),lesson=+data.lesson||0,level=['NB','TH','VD'].includes(data.level)?data.level:null,type=data.type==='tf'?'tf':'mcq';
  const src=[...own.filter(x=>x.type===type).map(x=>({...x,own:true})),...bank()[type]];const rows=src.filter(x=>(!lesson||x.lesson===lesson)&&(!level||(type==='mcq'?x.level===level:true))&&(!q||(x.question||x.scenario||'').toLowerCase().includes(q)));
  return send({total:rows.length,rows:rows.slice(0,150).map(x=>({id:x.id,type,own:!!x.own,lesson:x.lesson,topic:x.topic,level:x.level,question:x.question||x.scenario,options:x.options,answer:x.answer,statements:x.statements?.map(s=>({label:s.label,text:s.text,answer:s.answer,level:s.level}))}))})}
 if(action==='bankImport'){const parsed=M.parseImport(data);const saved=[];for(const q of [...parsed.mcq,...parsed.tf]){const x={...q,id:'tq-'+crypto.randomUUID().slice(0,12),userId:u.id,createdAt:iso()};await put(u,'questions',x);saved.push(x.id)}await log(u,'Nhập câu hỏi',saved.length+' câu');return send({ok:true,saved:saved.length,mcq:parsed.mcq.length,tf:parsed.tf.length,warnings:parsed.warnings})}
 if(action==='bankDelete'){const q=await db('get','questions',String(data.id||''));if(!q||q.userId!==u.id)fail('Không tìm thấy câu hỏi.',404);await put(u,'questions',{...q,deleted:true});return send({ok:true})}
 if(action==='examBuild'){const title=str(data.title,120,'Tên đề');const own=await ownQuestions(u);const B=bank();const pool={mcq:new Map([...B.mcq,...own.filter(q=>q.type==='mcq')].map(q=>[q.id,q])),tf:new Map([...B.tf,...own.filter(q=>q.type==='tf')].map(q=>[q.id,q]))};let mcq=[],tf=[];
  if(data.mode==='blueprint'){const ls=(Array.isArray(data.lessons)?data.lessons:[]).map(Number).filter(n=>G.allLessons.some(l=>l.id===n));const lv=data.levels||{};const pickFrom=(arr,n)=>E.shuffle(arr).slice(0,n);const okL=q=>ls.length?ls.includes(q.lesson):G.gradeOfLesson(q.lesson)===12;
   for(const L of ['NB','TH','VD']){const n=Math.min(40,Math.max(0,parseInt(lv[L])||0));const cand=[...pool.mcq.values()].filter(q=>okL(q)&&q.level===L&&!mcq.includes(q));if(cand.length<n)fail(`Không đủ câu mức ${L} trong phạm vi đã chọn (có ${cand.length}).`);mcq.push(...pickFrom(cand,n))}
   const nt=Math.min(4,Math.max(0,parseInt(data.tf)||0));const ct=[...pool.tf.values()].filter(okL);if(ct.length<nt)fail('Không đủ câu đúng/sai trong phạm vi.');tf=pickFrom(ct,nt)}
  else{const items=Array.isArray(data.items)?data.items.slice(0,60):[];for(const it of items){const q=pool[it?.type==='tf'?'tf':'mcq'].get(String(it?.id||''));if(!q)fail('Có câu hỏi không còn trong ngân hàng.');(q.type==='tf'||it.type==='tf'?tf:mcq).push(q)}}
  mcq=[...new Map(mcq.map(q=>[q.id,q])).values()];tf=[...new Map(tf.map(q=>[q.id,q])).values()];if(mcq.length+tf.length<1)fail('Đề cần ít nhất 1 câu.');if(mcq.length>40||tf.length>4)fail('Tối đa 40 câu trắc nghiệm và 4 câu đúng/sai.');
  const grades=[...new Set([...mcq,...tf].map(q=>G.gradeOfLesson(q.lesson)))];if(grades.length!==1)fail('Một đề chỉ dùng câu hỏi của một khối.');
  const strip=q=>{const{userId,createdAt,own,_version,deleted,...rest}=q;return rest};const id='gv-'+crypto.randomUUID().slice(0,12);const x={id,grade:grades[0],custom:true,kind:'custom',ownerId:u.role==='teacher'?u.id:undefined,title,description:String(data.description||'').slice(0,300),topics:[...new Set([...mcq,...tf].map(q=>q.topic))].sort(),mcq:mcq.map(strip),tf:tf.map(strip),seconds:40,open:u.role==='teacher',showAnswers:false,attemptLimit:3,maxViolations:Math.min(10,Math.max(1,parseInt(data.maxViolations)||3)),createdAt:iso(),createdBy:u.id};
  await put(u,'exams',x);await log(u,'Tạo đề',`${title} (${mcq.length} TN + ${tf.length} Đ/S)`);return send({ok:true,id,mcq:mcq.length,tf:tf.length})}
 if(action==='teachingDraft'||action==='teachingPublish'){
  const c=managedClass(sc,data.classId), grade=Number(data.grade), kind=data.kind;
  if(![10,11,12].includes(grade)||!['exam','exercise','lesson'].includes(kind))fail('Chọn khối và loại học liệu.');
  const classGrade=/^(?:lớp\s*)?(10|11|12)/i.exec(c.name.trim());
  if(classGrade&&Number(classGrade[1])!==grade)fail('Khối đã chọn khác khối của lớp.');
  const title=str(data.title,120,'Tên học liệu');
  if(action==='teachingDraft'){
   AI.assertConfigured();await ctx.throttle(res,'ai-draft:'+u.id,6,600000);
   return send({draft:await AI.teachingDraft({grade,kind,title})});
  }
  const draft=AI.validateDraft(data.draft,kind);
  const id=crypto.randomUUID();
  if(kind==='exam'){
   if(u.role!=='teacher')fail('Chỉ giáo viên có thể tạo đề riêng để giao lớp.',403);
   const topic=String(data.topic||'');
   if(!/^[A-G]$/.test(topic))fail('Chọn chủ đề đánh giá.');
   const questions=draft.questions.map((q,i)=>({id:id+'-'+i,type:'mcq',topic,grade,lesson:0,section:title,question:q.question,
    options:q.options,answer:q.answer,level:q.level,explanation:q.explanation,review:title}));
   const examId='gv-'+id;
   await put(u,'exams',{id:examId,custom:true,kind:'custom',ownerId:u.id,title,description:draft.body.slice(0,300),
    grade,topics:[topic],mcq:questions,tf:[],seconds:40,open:true,showAnswers:false,attemptLimit:3,maxViolations:3,createdAt:iso(),createdBy:u.id});
   return send({id:examId,kind});
  }
  await put(u,'announcements',{id,classId:c.id,className:c.name,ownerId:u.id,authorName:u.name,title,body:draft.body,grade,materialKind:kind,createdAt:iso()});
  return send({id,kind});
 }
 if(action==='aiExamReview'){
  const exam=await db('get','exams',String(data.id||''));
  if(!exam?.custom||exam.deleted||(!sc.admin&&exam.ownerId!==u.id))fail('Không tìm thấy đề.',404);
  AI.assertConfigured();
  await ctx.throttle(res,'ai-exam:'+u.id,6,600000);
  return send({title:exam.title,...await AI.examReview(exam)});
 }
 if(action==='examDelete'){const x=await db('get','exams',String(data.id||''));if(!x||!x.custom||(!sc.admin&&x.ownerId!==u.id))fail('Không tìm thấy đề.',404);await put(u,'exams',{...x,deleted:true,open:false,deletedAt:iso()});await log(u,'Xóa đề',x.title);return send({ok:true})}
 if(action==='announce'){const c=managedClass(sc,data.classId);const x={id:crypto.randomUUID(),classId:c.id,className:c.name,ownerId:u.id,authorName:u.name,title:str(data.title,120,'Tiêu đề'),body:String(data.body||'').trim().slice(0,2000),createdAt:iso()};await put(u,'announcements',x);await log(u,'Thông báo',`${x.title} → ${c.name}`);return send({ok:true,id:x.id})}
 if(action==='announceDelete'){const a=await db('get','announcements',String(data.id||''));if(!a||(!sc.admin&&(a.ownerId!==u.id||!sc.classes.some(c=>c.name===a.className&&canManage(sc,c)))))fail('Không tìm thấy thông báo.',404);await put(u,'announcements',{...a,deleted:true});return send({ok:true})}
 // ---- admin: teachers ----
 if(action==='teacherCreate'){const rows=(Array.isArray(data.rows)?data.rows:[]).slice(0,101);if(!rows.length||rows.length>100)fail('Tạo 1–100 giáo viên mỗi lần.');const taken=new Set((await db('list','users')).map(x=>x.id));const out=[];
  for(const r of rows){const name=String(r?.name||'').replace(/\s+/g,' ').trim().slice(0,100);let username=String(r?.username||'').trim().toLowerCase();if(!name){out.push({name,username,error:'Thiếu họ tên'});continue}if(username&&(!/^[a-z0-9._-]{3,50}$/.test(username)||taken.has(username))){out.push({name,username,error:taken.has(username)?'Tài khoản đã tồn tại':'Tên đăng nhập không hợp lệ'});continue}
   if(!username){const p=RO.strip(name).toLowerCase().replace(/[^a-z\s]/g,' ').trim().split(/\s+/);let base='gv.'+((p.at(-1)||'gv')+p.slice(0,-1).map(x=>x[0]).join('')).slice(0,20),i=1;username=base;while(taken.has(username)){i++;username=base+i}}taken.add(username);const pw=RO.newPassword(12);
   try{await db('put','users',username,{id:username,username,name,className:'',role:'teacher',locked:false,email:String(r?.email||'').slice(0,120),password:password(pw),sessionVersion:crypto.randomUUID(),createdAt:iso(),createdBy:u.id});out.push({name,username,password:pw})}catch{out.push({name,username,error:'Không lưu được'})}}
  return send({results:out})}
 if(action==='teacherUpdate'){const t=await db('get','users',String(data.id||''));if(!t||t.role!=='teacher')fail('Không tìm thấy giáo viên.',404);const x={...t};let pw=null;if(typeof data.locked==='boolean'){x.locked=data.locked;x.sessionVersion=crypto.randomUUID()}if(data.name)x.name=str(data.name,100,'Họ tên');if(data.resetPassword){pw=RO.newPassword(12);x.password=password(pw);x.sessionVersion=crypto.randomUUID()}await db('put','users',x.id,clean(x),t._version);return send({ok:true,username:x.username,password:pw||undefined})}
 if(['teacherList','teacherReport'].includes(action)){const [attempts,assignments,activity,exams]=await Promise.all([db('list','attempts'),db('list','assignments'),db('list','activity'),db('list','exams')]);const pres=await db('list','presence');
  const teachers=sc.teachers.filter(t=>action==='teacherList'||t.id===data.id);if(action==='teacherReport'&&!teachers.length)fail('Không tìm thấy giáo viên.',404);
  const rows=teachers.map(t=>({...R.teacherSummary({teacher:t,classes:sc.classes,students:sc.students,assignments:assignments.map(clean),attempts,activity:activity.filter(a=>a.userId===t.id),exams}),lastSeen:presenceInfo(pres.find(p=>p.userId===t.id)).lastSeen}));
  if(action==='teacherList')return send({rows:rows.map(r=>({...r,activity:r.activity.slice(0,5)}))});
  const t=teachers[0];const own=sc.classes.filter(c=>c.ownerId===t.id&&!c.disabled);return send({teacher:rows[0],classes:R.compareClasses({classes:own,students:sc.students,attempts,assignments:assignments.map(clean)})})}
 fail('Tác vụ không hợp lệ.',404);
}
module.exports={ACTIONS,handle,scope,inScope,inAttemptScope,managedClass,canManage,put,bank,log};
