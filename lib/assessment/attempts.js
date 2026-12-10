'use strict';
const {repository}=require('../core/repository');
const {requireRole}=require('../core/permissions');
const {fail,stringField}=require('../core/http');
const {shuffle}=require('../engine');
const {toStudentQuestion,validAnswer}=require('../shared/question-schema');
const {grade}=require('../shared/grading');
const rooms=require('./rooms');
const conflict=e=>e.conflict || e.code==='PT409';
const extension=(room,id)=>Object.hasOwn(room.extensions,id)?room.extensions[id]:0;
const sessionId=ctx=>ctx.session?.id ?? fail(401,'Cần đăng nhập để mở phiên làm bài.');

function view(ctx,a) {
  if (a.status==='submitted') return {attemptId:a.id,submitted:true,status:'submitted'};
  if (a.status==='cancelled') return {attemptId:a.id,cancelled:true,status:'cancelled'};
  return {attemptId:a.id,roomId:a.roomId,title:a.title,questions:a.questions.map(q=>toStudentQuestion(q,a.optionOrder[q.id])),
    answers:a.answers,deadlineAt:a.deadlineAt,serverNow:ctx.now,revision:a._version,status:a.status};
}
async function owned(ctx) {
  requireRole(ctx.user,'student');
  const a=await repository(ctx.db).get('attempts',stringField(ctx.data.attemptId,'Mã lượt thi',100));
  if (a?.mode!=='official' || a.schemaVersion!==2 || a.userId!==ctx.user.id || !Array.isArray(a.questions))
    fail(404,'Không tìm thấy bài kiểm tra.');
  return {a,room:await rooms.studentRoom(ctx,a.roomId)};
}
function locked(a,room,now) {
  if (room.status==='cancelled') return 'Phòng đã hủy';
  if (room.stoppedAt!=null) return 'Giáo viên kết thúc phòng';
  if (now>=a.deadlineAt) return 'Hết thời gian';
  return null;
}
async function close(ctx,a,room,reason) {
  const cancelled=room.status==='cancelled';
  return repository(ctx.db).scopedPut(ctx.user,'attempts',{...a,status:cancelled?'cancelled':'submitted',finishedAt:ctx.now,
    reason,...(cancelled?{}:{result:grade(a)})});
}
async function sync(ctx,a,room) {
  for (let retry=0;retry<4;retry++) {
    const reason=a.status==='active' && locked(a,room,ctx.now);
    if (!reason) return a;
    try {return await close(ctx,a,room,reason);}
    catch (error) {
      if (!conflict(error) || retry===3) throw error;
      [a,room]=await Promise.all([repository(ctx.db).get('attempts',a.id),rooms.get(ctx,room.id)]);
    }
  }
}
async function bind(ctx,a) {
  if (a.status!=='active') return a;
  const id=sessionId(ctx);
  if (a.sessionId===id) return a;
  if (a.sessionId || a.blockedSessions?.includes(id)) fail(409,'Bài đang gắn với phiên khác. Hãy nhờ giáo viên cho đổi máy.');
  try {return await repository(ctx.db).scopedPut(ctx.user,'attempts',{...a,sessionId:id});}
  catch (error) {
    if (!conflict(error)) throw error;
    const fresh=await repository(ctx.db).get('attempts',a.id);
    if (fresh.status!=='active' || fresh.sessionId===id) return fresh;
    fail(409,'Phiên làm bài đã thay đổi. Hãy tải lại.');
  }
}
async function startExam(ctx) {
  const room=await rooms.studentRoom(ctx);
  if (rooms.approval(room,ctx.user.id)!=='approved') fail(403,'Giáo viên chưa duyệt yêu cầu vào phòng.');
  const repo=repository(ctx.db),id=rooms.attemptIdFor(room.id,ctx.user.id);
  const existing=await repo.get('attempts',id);
  if (existing) return view(ctx,await bind(ctx,await sync(ctx,existing,room)));
  const deadlineAt=room.endsAt+extension(room,ctx.user.id);
  if (room.status!=='active' || ctx.now<room.startsAt || ctx.now>=deadlineAt)
    fail(409,'Phòng chưa bắt đầu hoặc đã hết thời gian làm bài.');
  const source=room.examSnapshot.questions;
  const questions=room.shuffleQuestions?['mcq','tf'].flatMap(type=>shuffle(source.filter(q=>q.type===type))):source;
  const optionOrder=Object.fromEntries(questions.filter(q=>q.type==='mcq').map(q=>[q.id,room.shuffleOptions?shuffle([0,1,2,3]):[0,1,2,3]]));
  const a={id,schemaVersion:2,mode:'official',status:'active',roomId:room.id,classId:room.classId,className:room.className,
    examId:room.examId,examVersion:room.examVersion,grade:room.examSnapshot.grade,userId:ctx.user.id,title:room.title,
    questions,optionOrder,answers:{},sessionId:sessionId(ctx),startedAt:ctx.now,deadlineAt,violations:[],incidents:[]};
  try {return view(ctx,await repo.scopedPut(ctx.user,'attempts',a));}
  catch (error) {
    if (!conflict(error)) throw error;
    const fresh=await repo.get('attempts',id);
    if (!fresh) throw error;
    return view(ctx,await bind(ctx,fresh));
  }
}
async function resumeExam(ctx) {
  const {a,room}=await owned(ctx);
  return view(ctx,await bind(ctx,await sync(ctx,a,room)));
}
async function saveAnswer(ctx) {
  const {a,room}=await owned(ctx);
  const ready=await sync(ctx,a,room);
  if (ready.status!=='active') fail(409,'Bài đã khóa. Hãy mở lại để xem trạng thái.');
  if (ready.sessionId!==sessionId(ctx)) fail(409,'Phiên đã đổi. Hãy mở lại bài làm.');
  if (!Number.isInteger(ctx.data.revision) || ready._version!==ctx.data.revision)
    fail(409,'Đáp án đã thay đổi. Hãy tải bản đã lưu.');
  const q=a.questions.find(q=>q.id===ctx.data.questionId);
  if (!q || !validAnswer(q,ctx.data.value)) fail(400,'Câu hỏi hoặc phương án không hợp lệ.');
  const value=q.type==='tf'?{...ready.answers[q.id],...ctx.data.value}:ctx.data.value;
  const updated=await repository(ctx.db).scopedPut(ctx.user,'attempts',{...ready,answers:{...ready.answers,[q.id]:value}});
  return {saved:true,revision:updated._version,serverNow:ctx.now,deadlineAt:updated.deadlineAt};
}
async function submitExam(ctx) {
  const {a,room}=await owned(ctx);
  if (a.status==='submitted') return {submitted:true};
  if (a.status!=='active' || a.sessionId!==sessionId(ctx)) fail(409,'Bài đã khóa hoặc phiên làm bài đã đổi.');
  const synced=await sync(ctx,a,room);
  if (synced.status!=='active') return view(ctx,synced);
  try {await close(ctx,synced,room,'Học sinh nộp bài');}
  catch (error) {
    if (!conflict(error) || (await repository(ctx.db).get('attempts',a.id))?.status!=='submitted') throw error;
  }
  return {submitted:true};
}
async function reportViolation(ctx) {
  const {a,room}=await owned(ctx),type=ctx.data.type;
  if (!['visibility','fullscreen'].includes(type)) fail(400,'Loại cảnh báo không hợp lệ.');
  if (a.status!=='active' || a.sessionId!==sessionId(ctx) || locked(a,room,ctx.now)) return {ok:true,revision:a._version};
  if (a.violations.length>=100 || a.violations.some(v=>v.type===type && ctx.now-v.at<3000)) return {ok:true,revision:a._version};
  const saved=await repository(ctx.db).scopedPut(ctx.user,'attempts',{...a,violations:[...a.violations,{type,at:ctx.now}]});
  return {ok:true,revision:saved._version};
}
async function attemptsFor(ctx,room) {
  const rows=await ctx.db('list_in','attempts','classId',{values:[room.classId]});
  return rows.filter(a=>a.schemaVersion===2 && a.mode==='official' && a.roomId===room.id && Array.isArray(a.questions));
}
async function reconcile(ctx,room) {
  const rows=await attemptsFor(ctx,room);
  const updated=[];
  for (const a of rows) updated.push(await sync(ctx,a,room));
  return updated;
}
async function settleRoom(ctx,room) {
  const attempts=await reconcile(ctx,room);
  const latestDeadline=Math.max(room.endsAt,...room.approvedUserIds.map(id=>room.endsAt+extension(room,id)));
  if (room.status==='active' && ctx.now>=latestDeadline && attempts.every(a=>a.status!=='active')) {
    try {
      room=await rooms.writeEvent(ctx,room,{status:'finished',finishedAt:ctx.now},'finishExpired');
    } catch (error) {
      if (!conflict(error)) throw error;
      room=await rooms.own(ctx,room.id);
    }
  }
  return {room,attempts};
}
async function reconcileRoom(ctx) {
  const {room,attempts}=await settleRoom(ctx,await rooms.own(ctx));
  return {room:rooms.roomDTO(room,ctx.user,ctx.now),active:attempts.filter(a=>a.status==='active').length};
}
async function transferSession(ctx) {
  const room=await rooms.own(ctx),student=await rooms.student(ctx,room);
  const reason=stringField(ctx.data.reason,'Lý do đổi máy',300),repo=repository(ctx.db);
  const a=await repo.get('attempts',rooms.attemptIdFor(room.id,student.id));
  if (!a || a.status!=='active' || locked(a,room,ctx.now)) fail(409,'Cần bài đang làm và còn thời gian.');
  if (!a.sessionId) return {ok:true};
  await repo.scopedPut(ctx.user,'attempts',{...a,sessionId:null,blockedSessions:[...(a.blockedSessions??[]),a.sessionId],
    incidents:[...a.incidents,{type:'transfer',reason,at:ctx.now,actorId:ctx.user.id}]});
  return {ok:true};
}
async function extendAttempt(ctx) {
  const room=await rooms.own(ctx),student=await rooms.student(ctx,room),id=student.id;
  const {minutes}=ctx.data,reason=stringField(ctx.data.reason,'Lý do bù giờ',300),repo=repository(ctx.db);
  if (!Number.isInteger(minutes) || minutes<1 || minutes>120) fail(400,'Số phút bù từ 1 đến 120.');
  if (!['waiting','active'].includes(room.status) || !room.approvedUserIds.includes(id))
    fail(409,'Cần học sinh được duyệt trong phòng đang mở.');
  const attemptId=rooms.attemptIdFor(room.id,id);
  const a=await repo.get('attempts',attemptId);
  const delta=minutes*rooms.MINUTE;
  if (a) {
    if (a.status!=='active' || locked(a,room,ctx.now)) fail(409,'Bài đã khóa hoặc hết giờ.');
    const saved=await repo.scopedPut(ctx.user,'attempts',{...a,deadlineAt:a.deadlineAt+delta,
      incidents:[...a.incidents,{type:'extend',reason,minutes,at:ctx.now,actorId:ctx.user.id}]});
    return {deadlineAt:saved.deadlineAt};
  }
  const prior=extension(room,id);
  if (ctx.now>=room.endsAt+prior) fail(409,'Đã hết thời gian làm bài.');
  const updated=await rooms.writeEvent(ctx,room,{extensions:{...room.extensions,[id]:prior+delta}},'extend',{userId:id,minutes,reason});
  return {deadlineAt:updated.endsAt+extension(updated,id)};
}
async function getRoomMonitor(ctx) {
  const settled=await settleRoom(ctx,await rooms.own(ctx));
  const {room,attempts}=settled;
  const roster=(await ctx.db('list_in','users','className',{values:[room.className]})).filter(s=>s.role==='student');
  const rows=roster.map(s=>{
    const a=attempts.find(x=>x.userId===s.id);
    const answered=a?.questions.filter(q=>q.type==='mcq'?a.answers[q.id]!=null:
      q.statements.every(part=>a.answers[q.id]?.[part.label]!=null)).length??0;
    return {id:s.id,name:s.name,status:a?.status??rooms.approval(room,s.id),answered,total:a?.questions.length??room.examSnapshot.questions.length,
      locked:!!s.locked,violations:a?.violations.length??0,alerts:a?.violations??[],incidents:a?.incidents??[],
      deadlineAt:a?.deadlineAt??room.endsAt+extension(room,s.id)};
  });
  const events=(room.events??[]).map(({type,at,userId,minutes,reason})=>({type,at,userId,minutes,reason}));
  return {room:rooms.roomDTO(room,ctx.user,ctx.now),students:rows,events};
}
module.exports={startExam,resumeExam,saveAnswer,submitExam,reportViolation,transferSession,extendAttempt,getRoomMonitor,
  reconcileRoom,reconcile,settleRoom,attemptsFor};
