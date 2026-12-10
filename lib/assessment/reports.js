'use strict';
const {repository}=require('../core/repository');
const {requireRole}=require('../core/permissions');
const {fail,stringField}=require('../core/http');
const {aggregate,suggestReview}=require('../shared/analytics');
const {workbook}=require('../xlsx');
const rooms=require('./rooms');
const attempts=require('./attempts');

function resultRow(a) {
  return {id:a.id,roomId:a.roomId,userId:a.userId,title:a.title,className:a.className,
    score:a.result.score,raw:a.result.raw,max:a.result.max,startedAt:a.startedAt,finishedAt:a.finishedAt};
}
function distribution(rows) {
  const slots=[{label:'0–<5',count:0},{label:'5–<6,5',count:0},{label:'6,5–<8',count:0},{label:'8–10',count:0}];
  for (const a of rows) {
    const score=a.result.score;
    slots[score<5?0:score<6.5?1:score<8?2:3].count++;
  }
  return slots;
}
async function getExamReport(ctx) {
  const {room,attempts:rows}=await attempts.settleRoom(ctx,await rooms.own(ctx));
  const roster=(await ctx.db('list_in','users','className',{values:[room.className]})).filter(s=>s.role==='student');
  const byId=new Map(roster.map(s=>[s.id,s.name]));
  for (const a of rows) if (!byId.has(a.userId)) {
    const former=await repository(ctx.db).get('users',a.userId);
    byId.set(a.userId,former?.name??a.userId);
  }
  const submitted=rows.filter(a=>a.status==='submitted' && a.result),units=submitted.flatMap(a=>a.result.units);
  const students=[...byId].map(([id,name])=>{
    const a=rows.find(x=>x.userId===id);
    return {id,name,attemptId:a?.status==='submitted'?a.id:null,status:a?.status??'absent',
      score:a?.result?.score??null,finishedAt:a?.finishedAt??null,violations:a?.violations.length??0};
  }).sort((a,b)=>a.name.localeCompare(b.name,'vi'));
  return {report:{room:rooms.roomDTO(room,ctx.user,ctx.now),students,assessment:aggregate(units),distribution:distribution(submitted),
    summary:{roster:students.length,submitted:submitted.length,absent:students.filter(row=>row.status==='absent').length,
      average:submitted.length?submitted.reduce((sum,a)=>sum+a.result.score,0)/submitted.length:null}}};
}
async function getAttemptDetail(ctx) {
  requireRole(ctx.user,'teacher','student');
  const a=await repository(ctx.db).get('attempts',stringField(ctx.data.attemptId,'Mã bài làm',100));
  if (a?.schemaVersion!==2 || a.mode!=='official' || !a.result || a.status!=='submitted')
    fail(404,'Không tìm thấy bài đã nộp.');
  if (ctx.user.role==='teacher') {
    await rooms.own(ctx,a.roomId);
    return {attempt:{...resultRow(a),units:a.result.units,assessment:aggregate(a.result.units),violations:a.violations,incidents:a.incidents}};
  }
  const room=await rooms.get(ctx,a.roomId);
  if (a.userId!==ctx.user.id || room.status!=='published') fail(404,'Không tìm thấy kết quả đã công bố.');
  return {attempt:studentResult(a,room)};
}
function studentResult(a,room) {
  const units=a.result.units;
  return {...resultRow(a),assessment:aggregate(units),reviewSuggestions:suggestReview(units),
    ...(room.answersVisible?{units}:{})};
}
async function exportExamReport(ctx) {
  const {report}=await getExamReport(ctx);
  const labels={submitted:'Đã nộp',active:'Đang thi',absent:'Vắng',cancelled:'Đã hủy'};
  const sheets=[{name:'Bảng điểm',rows:[['Học sinh','Lớp','Trạng thái','Điểm / 10','Cảnh báo','Nộp lúc (VN)'],
    ...report.students.map(row=>[row.name,report.room.className,labels[row.status]??row.status,
      row.score==null?'':Number(row.score.toFixed(2)),row.violations,row.finishedAt?new Date(row.finishedAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):''])]},
    {name:'Ma trận',rows:[['Năng lực','Mức độ','Đúng','Tổng','% đúng'],
      ...Object.entries(report.assessment.matrix).flatMap(([competency,levels])=>Object.entries(levels)
        .map(([level,cell])=>[competency,level,cell.correct,cell.total,cell.percent==null?'':Number(cell.percent.toFixed(2))]))]}];
  return {filename:'bang-diem-'+report.room.id+'.xlsx',base64:workbook(sheets).toString('base64')};
}
async function publishResults(ctx) {
  const {room,attempts:rows}=await attempts.settleRoom(ctx,await rooms.own(ctx));
  if (room.status==='published') return {ok:true};
  if (room.status!=='finished' || rows.some(a=>a.status==='active'))
    fail(409,'Chỉ công bố sau khi kết thúc phòng và mọi bài đã khóa.');
  await rooms.writeEvent(ctx,room,{status:'published',publishedAt:ctx.now},'publishResults');
  return {ok:true};
}
async function setAnswerVisibility(ctx) {
  const room=await rooms.own(ctx);
  if (room.status!=='published' || typeof ctx.data.visible!=='boolean')
    fail(409,'Cần công bố điểm trước khi đổi chế độ xem đáp án.');
  await rooms.writeEvent(ctx,room,{answersVisible:ctx.data.visible},'answerVisibility',{visible:ctx.data.visible});
  return {ok:true};
}
async function getMyOfficialResults(ctx) {
  requireRole(ctx.user,'student');
  const repo=repository(ctx.db);
  const rows=(await repo.list('attempts',ctx.user.id)).filter(a=>a.mode==='official' && a.schemaVersion===2 &&
    a.status==='submitted' && a.result && (!ctx.data.roomId || a.roomId===ctx.data.roomId));
  const {from,to}=ctx.data;
  if (from!==undefined && !Number.isSafeInteger(from) || to!==undefined && !Number.isSafeInteger(to) ||
      from!==undefined && to!==undefined && from>=to) fail(400,'Khoảng thời gian kiểm tra không hợp lệ.');
  const candidates=await Promise.all(rows.map(a=>repo.get('assignments',a.roomId)));
  const published=rows.map((a,i)=>[a,candidates[i]]).filter(([,room])=>room?.status==='published' &&
    (from===undefined || room.startsAt>=from) && (to===undefined || room.startsAt<to))
    .sort(([a],[b])=>b.finishedAt-a.finishedAt);
  const results=published.map(([a,room])=>studentResult(a,room));
  return {results,assessment:aggregate(published.flatMap(([a])=>a.result.units))};
}
async function getExamSummary(ctx) {
  if (ctx.user.role==='admin') return {rooms:[],recentResults:[]};
  const {rooms:rows}=await rooms.listExamRooms(ctx);
  const recentResults=ctx.user.role==='student'?(await getMyOfficialResults({...ctx,data:{}})).results.slice(0,5)
    .map(({id,title,score,finishedAt,roomId})=>({id,title,score,finishedAt,roomId})):[];
  return {rooms:rows.filter(r=>['scheduled','waiting','active'].includes(r.status)).sort((a,b)=>a.startsAt-b.startsAt),recentResults};
}
module.exports={getExamSummary,getExamReport,getAttemptDetail,exportExamReport,publishResults,setAnswerVisibility,getMyOfficialResults};
