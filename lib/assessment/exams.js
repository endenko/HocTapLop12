'use strict';
const {randomUUID}=require('node:crypto');
const {repository}=require('../core/repository');
const {requireRole}=require('../core/permissions');
const {fail,stringField}=require('../core/http');
const {normalizeQuestion}=require('../shared/question-schema');
const {parseDocx}=require('./docx-parser');
const {validateExam}=require('./validator');

function canRead(exam,userId) {
  return exam?.schemaVersion===2 && (exam.ownerId===userId ||
    exam.status==='published' && exam.sharedTeacherIds.includes(userId));
}
function meta({id,title,grade,kind,status,_version,examVersion,ownerId,sharedTeacherIds,updatedAt}) {
  return {id,title,grade,kind,status,version:_version,examVersion,ownerId,sharedTeacherIds,updatedAt};
}
const detail=exam=>({...meta(exam),questions:exam.questions});
async function read(ctx,examId,ownerOnly=false) {
  requireRole(ctx.user,'teacher');
  const id=stringField(examId,'Mã đề',100);
  const exam=await repository(ctx.db).get('exams',id);
  if (!canRead(exam,ctx.user.id) || ownerOnly && exam.ownerId!==ctx.user.id) fail(403,'Đề nằm ngoài quyền của bạn.');
  return exam;
}
function checkVersion(ctx,row,optional=false) {
  if (!(optional && ctx.data.version==null) && ctx.data.version!==row._version)
    fail(409,'Dữ liệu đã thay đổi. Hãy tải lại phiên bản mới.');
}
async function importExamWord(ctx) {
  requireRole(ctx.user,'teacher');
  const {fileName,fileBase64}=ctx.data;
  if (typeof fileName!=='string' || !/\.docx$/i.test(fileName) || typeof fileBase64!=='string' ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(fileBase64) || fileBase64.length%4!==0)
    fail(400,'INVALID_DOCX','Chọn tệp Word định dạng .docx.');
  return parseDocx(Buffer.from(fileBase64,'base64'));
}
async function listExams(ctx) {
  requireRole(ctx.user,'teacher');
  const exams=(await repository(ctx.db).list('exams')).filter(exam=>canRead(exam,ctx.user.id));
  return {exams:exams.sort((a,b)=>b.updatedAt-a.updatedAt).map(meta)};
}
async function getExam(ctx) {return {exam:detail(await read(ctx,ctx.data.examId))};}

async function saveExam(ctx) {
  requireRole(ctx.user,'teacher');
  const title=stringField(ctx.data.title,'Tên đề',150),grade=Number(ctx.data.grade);
  const kind=ctx.data.kind ?? 'official';
  if (![10,11,12].includes(grade) || kind!=='official') fail(400,'Chọn khối và loại đề kiểm tra chính thức.');
  const prior=ctx.data.examId?await read(ctx,ctx.data.examId,true):null;
  if (prior) checkVersion(ctx,prior);
  if (prior?.status==='archived') fail(409,'Đề đã lưu trữ.');
  const official=prior?.status==='published';
  const errors=validateExam(ctx.data.questions,{official,grade}).errors;
  if (errors.length) fail(400,errors[0].code,errors.map(e=>e.message).slice(0,5).join(' '));
  const questions=ctx.data.questions.map(normalizeQuestion);
  const row={id:prior?.id??randomUUID(),schemaVersion:2,ownerId:ctx.user.id,sharedTeacherIds:prior?.sharedTeacherIds??[],
    title,kind,grade,questions,status:prior?.status??'draft',examVersion:(prior?.examVersion??0)+1,
    createdAt:prior?.createdAt??ctx.now,updatedAt:ctx.now,publishedAt:prior?.publishedAt??null};
  const exam=await repository(ctx.db).scopedPut(ctx.user,'exams',row,prior?._version??null);
  return {exam:detail(exam)};
}
async function publishExam(ctx) {
  const row=await read(ctx,ctx.data.examId,true);
  checkVersion(ctx,row);
  if (row.status==='archived') fail(409,'Đề đã lưu trữ.');
  if (row.status==='published') return {exam:detail(row)};
  const check=validateExam(row.questions,{official:true,grade:row.grade});
  if (!check.valid) fail(400,check.errors[0].code,check.errors.map(e=>e.message).slice(0,5).join(' '));
  return {exam:detail(await repository(ctx.db).scopedPut(ctx.user,'exams',{...row,status:'published',publishedAt:ctx.now,updatedAt:ctx.now}))};
}
async function shareExam(ctx) {
  const row=await read(ctx,ctx.data.examId,true);
  checkVersion(ctx,row,true);
  if (row.status!=='published') fail(409,'Cần phát hành đề trước khi chia sẻ.');
  const ids=ctx.data.teacherIds;
  if (!Array.isArray(ids) || ids.length>100 || ids.some(id=>typeof id!=='string' || !id || id.length>100 || id===ctx.user.id))
    fail(400,'Danh sách giáo viên không hợp lệ.');
  const repo=repository(ctx.db),teachers=await Promise.all([...new Set(ids)].map(id=>repo.get('users',id)));
  if (teachers.some(t=>!t || t.role!=='teacher' || t.locked)) fail(400,'Giáo viên không tồn tại hoặc đã bị khóa.');
  return {exam:detail(await repo.scopedPut(ctx.user,'exams',{...row,updatedAt:ctx.now,sharedTeacherIds:teachers.map(t=>t.id)}))};
}
async function archiveExam(ctx) {
  const row=await read(ctx,ctx.data.examId,true);
  checkVersion(ctx,row);
  if (row.status!=='archived')
    await repository(ctx.db).scopedPut(ctx.user,'exams',{...row,status:'archived',sharedTeacherIds:[],updatedAt:ctx.now});
  return {ok:true};
}
function snapshot(exam) {
  return {id:exam.id,title:exam.title,grade:exam.grade,examVersion:exam.examVersion,questions:exam.questions};
}
module.exports={canRead,read,snapshot,checkVersion,importExamWord,listExams,getExam,saveExam,publishExam,shareExam,archiveExam};
