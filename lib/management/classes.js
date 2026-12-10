'use strict';
const {randomUUID} = require('node:crypto');
const {fail,stringField} = require('../core/http');
const {repository} = require('../core/repository');
const {requireRole,requireClass,requireStudent,listScopedClasses} = require('../core/permissions');

function classDTO(c) {return {id:c.id,name:c.name,ownerId:c.ownerId || null,disabled:!!c.disabled,version:c._version};}
async function listClasses(ctx) {
  return {classes:(await listScopedClasses(ctx,true)).map(classDTO).sort((a,b) => a.name.localeCompare(b.name,'vi',{numeric:true}))};
}
async function listTeachers(ctx) {
  requireRole(ctx.user,'admin','teacher');
  const users = await ctx.db('list','users');
  return {teachers:users.filter(u => u.role === 'teacher' && !u.locked).map(({id,name}) => ({id,name}))};
}
async function listClassStudents(ctx) {
  requireRole(ctx.user,'admin','teacher');
  const c = await requireClass(ctx,ctx.data.classId);
  const rows = await ctx.db('list_in','users','className',{values:[c.name]});
  return {students:rows.filter(u => u.role === 'student').map(({id,name,className}) => ({id,name,className}))};
}
async function saveClass(ctx) {
  requireRole(ctx.user,'admin');
  const {classId,version} = ctx.data;
  const name = stringField(ctx.data.name,'Tên lớp',50).replace(/\s+/g,' ');
  const repo = repository(ctx.db);
  const old = classId ? await requireClass(ctx,classId) : null;
  if (old && old.name !== name) fail(400,'Tên lớp gắn với lịch sử học tập. Hãy tạo lớp mới và chuyển học sinh.');
  if (!old && (await repo.list('classes')).some(c => c.name.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi')))
    fail(409,'Tên lớp đã tồn tại.');
  const doc = old || {id:randomUUID(),name,disabled:false,ownerId:null,schemaVersion:2};
  return {class:classDTO(await repo.scopedPut(ctx.user,'classes',doc,version ?? doc._version ?? null))};
}
async function archiveClass(ctx) {
  requireRole(ctx.user,'admin');
  const c = await requireClass(ctx,ctx.data.classId);
  await repository(ctx.db).scopedPut(ctx.user,'classes',{...c,disabled:true},ctx.data.version ?? c._version);
  return {ok:true};
}
async function assignTeacher(ctx) {
  requireRole(ctx.user,'admin');
  const c = await requireClass(ctx,ctx.data.classId);
  const id = ctx.data.ownerId;
  if (id !== null) {
    const teacher = typeof id === 'string' && await ctx.db('get','users',id);
    if (!teacher || teacher.role !== 'teacher' || teacher.locked) fail(400,'Hãy chọn giáo viên đang hoạt động.');
  }
  const doc = await repository(ctx.db).scopedPut(ctx.user,'classes',{...c,ownerId:id},ctx.data.version ?? c._version);
  return {class:classDTO(doc)};
}
async function moveStudent(ctx) {
  requireRole(ctx.user,'admin');
  const [c,s] = await Promise.all([requireClass(ctx,ctx.data.classId),requireStudent(ctx,ctx.data.userId)]);
  if (s.className !== c.name) await repository(ctx.db).scopedPut(ctx.user,'users',{...s,className:c.name,sessionVersion:randomUUID()});
  return {ok:true};
}
async function adminOverview(ctx) {
  requireRole(ctx.user,'admin');
  const [users,classes] = await Promise.all([ctx.db('list','users'),ctx.db('list','classes')]);
  return {teachers:users.filter(x => x.role === 'teacher').length,students:users.filter(x => x.role === 'student').length,
    classes:classes.filter(c => !c.disabled).length};
}
module.exports = {listClasses,listTeachers,listClassStudents,saveClass,archiveClass,assignTeacher,moveStudent,adminOverview};
