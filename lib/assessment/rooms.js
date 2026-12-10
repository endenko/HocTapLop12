'use strict';
const {randomBytes,randomUUID,timingSafeEqual}=require('node:crypto');
const {repository}=require('../core/repository');
const {fail,stringField,throttle}=require('../core/http');
const {requireRole,requireClass,listScopedClasses}=require('../core/permissions');
const {hash}=require('../db');
const {gradeOf}=require('../grade-course');
const exams=require('./exams');
const MINUTE=60000;
const preStart=room=>['scheduled','waiting'].includes(room.status);
function roomDTO(room,user,now) {
  const {id,examId,classId,className,title,status,waitingAt,startsAt,endsAt,durationMinutes,examVersion,
    shuffleQuestions,shuffleOptions,answersVisible,_version}=room;
  return {id,examId,classId,className,title,status,waitingAt,startsAt,endsAt,durationMinutes,examVersion,
    shuffleQuestions,shuffleOptions,answersVisible,version:_version,serverNow:now,
    ...(user.role==='student'?{approvalStatus:approval(room,user.id),attemptId:attemptIdFor(id,user.id)}:{})};
}
const approval=(room,id)=>room.approvedUserIds.includes(id)?'approved':room.pendingUserIds.includes(id)?'pending':'none';
const attemptIdFor=(roomId,userId)=>'official-'+hash(JSON.stringify([roomId,userId]));
async function get(ctx,roomId=ctx.data.roomId) {
  const room=await repository(ctx.db).get('assignments',stringField(roomId,'Mã phòng',100));
  if (room?.schemaVersion!==2 || !room.examSnapshot) fail(404,'Không tìm thấy phòng thi.');
  return room;
}
async function own(ctx,roomId=ctx.data.roomId) {
  requireRole(ctx.user,'teacher');
  const room=await get(ctx,roomId);
  if (room.ownerId!==ctx.user.id) fail(403,'Bạn không phụ trách phòng này.');
  const c=await requireClass(ctx,room.classId);
  if (c.name!==room.className) fail(403,'Lớp của phòng thi đã thay đổi.');
  return room;
}
async function studentRoom(ctx,roomId=ctx.data.roomId) {
  requireRole(ctx.user,'student');
  const room=await get(ctx,roomId);
  const c=await requireClass(ctx,room.classId);
  if (c.name!==room.className) fail(403,'Bạn không thuộc lớp của phòng thi.');
  return room;
}
async function student(ctx,room,id=ctx.data.userId) {
  const row=await repository(ctx.db).get('users',stringField(id,'Mã học sinh',100));
  if (!row || row.role!=='student' || row.className!==room.className || row.locked)
    fail(403,'Học sinh không thuộc lớp này hoặc tài khoản đã bị khóa.');
  return row;
}
function schedule(data,prior=null) {
  const waitingAt=data.waitingAt??prior?.waitingAt,startsAt=data.startsAt??prior?.startsAt;
  const durationMinutes=data.durationMinutes??prior?.durationMinutes;
  if (!Number.isSafeInteger(waitingAt) || !Number.isSafeInteger(startsAt) || waitingAt>startsAt || waitingAt<0 || startsAt>8640000000000000-MINUTE*240 ||
      !Number.isInteger(durationMinutes) || durationMinutes<1 || durationMinutes>240)
    fail(400,'Kiểm tra giờ chờ, giờ thi và thời lượng từ 1 đến 240 phút.');
  for (const key of ['shuffleQuestions','shuffleOptions']) if (data[key]!=null && typeof data[key]!=='boolean')
    fail(400,'Tùy chọn đảo thứ tự không hợp lệ.');
  return {waitingAt,startsAt,durationMinutes,endsAt:startsAt+durationMinutes*MINUTE,
    shuffleQuestions:data.shuffleQuestions??prior?.shuffleQuestions??false,
    shuffleOptions:data.shuffleOptions??prior?.shuffleOptions??false};
}
async function usableExam(ctx,id) {
  const exam=await exams.read(ctx,id);
  if (exam.status!=='published') fail(409,'Đề cần được phát hành và còn quyền sử dụng.');
  return exam;
}
async function createExamRoom(ctx) {
  requireRole(ctx.user,'teacher');
  const [exam,c]=await Promise.all([usableExam(ctx,ctx.data.examId),requireClass(ctx,ctx.data.classId)]);
  if (gradeOf(c.name)!==exam.grade) fail(400,'Khối của đề và lớp cần khớp.');
  const times=schedule(ctx.data);
  if (times.endsAt<=ctx.now) fail(400,'Giờ kết thúc phải ở tương lai.');
  const joinCode=randomBytes(6).toString('hex').toUpperCase();
  const row={...times,id:randomUUID(),schemaVersion:2,examId:exam.id,examVersion:exam.examVersion,examSnapshot:exams.snapshot(exam),
    title:exam.title,classId:c.id,className:c.name,ownerId:ctx.user.id,joinCodeHash:hash(joinCode),status:'scheduled',
    pendingUserIds:[],approvedUserIds:[],extensions:{},answersVisible:false,createdAt:ctx.now,events:[]};
  const room=await repository(ctx.db).scopedPut(ctx.user,'assignments',row);
  return {room:roomDTO(room,ctx.user,ctx.now),joinCode};
}
async function findRooms(ctx,role) {
  const rows=role==='teacher'
    ? await ctx.db('list_in','assignments','ownerId',{values:[ctx.user.id]})
    : ctx.user.className?await ctx.db('list_in','assignments','className',{values:[ctx.user.className]}):[];
  const classes=await listScopedClasses(ctx);
  return rows.filter(r=>r.schemaVersion===2 && r.examSnapshot && classes.some(c=>c.id===r.classId && c.name===r.className))
    .sort((a,b)=>b.startsAt-a.startsAt);
}
async function listExamRooms(ctx) {
  requireRole(ctx.user,'teacher','student');
  const rows=await findRooms(ctx,ctx.user.role);
  const attempts=ctx.user.role==='student'?await repository(ctx.db).list('attempts',ctx.user.id):[];
  const rooms=rows.filter(r=>ctx.user.role==='teacher' || r.status!=='cancelled').map(r=>{
    const room=roomDTO(r,ctx.user,ctx.now);
    if (ctx.user.role==='student') {
      const attempt=attempts.find(a=>a.id===room.attemptId);
      room.myAttemptStatus=attempt?.status??null;
      room.deadlineAt=attempt?.deadlineAt??(r.endsAt+(Object.hasOwn(r.extensions,ctx.user.id)?r.extensions[ctx.user.id]:0));
    }
    return room;
  });
  return {rooms};
}
async function updateExamRoom(ctx) {
  let room=await own(ctx);
  exams.checkVersion(ctx,room,true);
  if (!preStart(room)) fail(409,'Chỉ chỉnh phòng trước khi bắt đầu.');
  const exam=await usableExam(ctx,room.examId);
  const times=schedule(ctx.data,room);
  if (times.endsAt<=ctx.now) fail(400,'Giờ kết thúc phải ở tương lai.');
  room={...room,...times};
  if (ctx.data.examVersion!=null) {
    if (ctx.data.examVersion!==exam.examVersion) fail(409,'Hãy tải phiên bản đề mới nhất.');
    room={...room,examVersion:exam.examVersion,examSnapshot:exams.snapshot(exam),title:exam.title};
  }
  const joinCode=ctx.data.rotateCode===true?randomBytes(6).toString('hex').toUpperCase():null;
  if (joinCode) room.joinCodeHash=hash(joinCode);
  room=await repository(ctx.db).scopedPut(ctx.user,'assignments',room);
  return {room:roomDTO(room,ctx.user,ctx.now),...(joinCode?{joinCode}:{})};
}
async function writeEvent(ctx,room,patch,type,details={}) {
  const event={type,at:ctx.now,actorId:ctx.user.id,...details};
  return repository(ctx.db).scopedPut(ctx.user,'assignments',{...room,...patch,events:[...(room.events??[]),event]});
}
async function openWaiting(ctx) {
  const room=await own(ctx);
  if (room.status!=='scheduled' || ctx.now<room.waitingAt || ctx.now>=room.endsAt) fail(409,'Chỉ mở chờ trong khoảng giờ mở chờ và giờ kết thúc.');
  await usableExam(ctx,room.examId);
  const saved=await writeEvent(ctx,room,{status:'waiting',openedAt:ctx.now},'openWaiting');
  return {room:roomDTO(saved,ctx.user,ctx.now)};
}
async function startRoom(ctx) {
  const room=await own(ctx);
  if (room.status!=='waiting' || ctx.now<room.startsAt || ctx.now>=room.endsAt)
    fail(409,'Cần mở phòng chờ và đến giờ bắt đầu trước khi mở đề.');
  await usableExam(ctx,room.examId);
  const saved=await writeEvent(ctx,room,{status:'active',activatedAt:ctx.now},'startRoom');
  return {room:roomDTO(saved,ctx.user,ctx.now)};
}
async function joinExamRoom(ctx) {
  requireRole(ctx.user,'student');
  await throttle(ctx.db,'join:'+ctx.user.id,10,60000);
  const code=stringField(ctx.data.code,'Mã vào phòng',32).toUpperCase();
  const digest=Buffer.from(hash(code),'hex');
  const repo=repository(ctx.db);
  const match=(await findRooms(ctx,'student')).find(r=>typeof r.joinCodeHash==='string' &&
    /^[a-f0-9]{64}$/.test(r.joinCodeHash) && timingSafeEqual(Buffer.from(r.joinCodeHash,'hex'),digest));
  if (!match) fail(404,'Mã phòng không hợp lệ hoặc không thuộc lớp của bạn.');
  for (let i=0;i<3;i++) {
    const room=await get(ctx,match.id);
    const canWait=room.status==='waiting' && ctx.now>=room.waitingAt && ctx.now<room.endsAt;
    if (!canWait || room.joinCodeHash!==digest.toString('hex')) fail(409,'Mã chỉ có hiệu lực trong thời gian chờ trước khi mở đề.');
    const state=approval(room,ctx.user.id);
    if (state!=='none') return {room:roomDTO(room,ctx.user,ctx.now),approvalStatus:state};
    try {
      const saved=await repo.scopedPut(ctx.user,'assignments',{...room,pendingUserIds:[...room.pendingUserIds,ctx.user.id]});
      return {room:roomDTO(saved,ctx.user,ctx.now),approvalStatus:'pending'};
    } catch (error) {
      if (i===2) throw error;
      if (error.conflict || error.code==='PT409') continue;
      if (error.status!==403 && error.code!=='42501') throw error;
      // RPC v6 can reject a stale pending list before reaching its version check.
      const latest=await get(ctx,match.id);
      if (latest._version===room._version || latest.className!==ctx.user.className) throw error;
    }
  }
}
async function approveStudent(ctx) {
  const room=await own(ctx),row=await student(ctx,room);
  if (!['waiting','active'].includes(room.status) || ctx.now>=room.endsAt)
    fail(409,'Phòng không còn nhận duyệt.');
  if (room.approvedUserIds.includes(row.id)) return {ok:true};
  if (!room.pendingUserIds.includes(row.id)) fail(409,'Học sinh chưa gửi yêu cầu vào phòng.');
  await writeEvent(ctx,room,{pendingUserIds:room.pendingUserIds.filter(id=>id!==row.id),
    approvedUserIds:[...room.approvedUserIds,row.id]},'approveStudent',{userId:row.id});
  return {ok:true};
}
async function finishRoom(ctx) {
  const room=await own(ctx);
  if (room.status==='finished') return {room:roomDTO(room,ctx.user,ctx.now)};
  if (room.status!=='active') fail(409,'Chỉ kết thúc phòng đang thi.');
  const reason=stringField(ctx.data.reason,'Lý do kết thúc',300);
  const saved=await writeEvent(ctx,room,{status:'finished',stoppedAt:ctx.now},'finishRoom',{reason});
  await require('./attempts').reconcile(ctx,saved);
  return {room:roomDTO(saved,ctx.user,ctx.now)};
}
async function cancelRoom(ctx) {
  const room=await own(ctx);
  if (!['scheduled','waiting','active'].includes(room.status)) fail(409,'Phòng đã khóa.');
  const reason=stringField(ctx.data.reason,'Lý do hủy',300);
  const saved=await writeEvent(ctx,room,{status:'cancelled',stoppedAt:ctx.now},'cancelRoom',{reason});
  await require('./attempts').reconcile(ctx,saved);
  return {room:roomDTO(saved,ctx.user,ctx.now)};
}
module.exports={MINUTE,roomDTO,approval,attemptIdFor,get,own,studentRoom,student,findRooms,writeEvent,
  createExamRoom,listExamRooms,updateExamRoom,openWaiting,startRoom,joinExamRoom,approveStudent,finishRoom,cancelRoom};
