'use strict';
const {randomUUID} = require('node:crypto');
const {password} = require('../db');
const {publicUser,usernamePattern,checkPassword} = require('../core/auth');
const {fail,stringField} = require('../core/http');
const {repository} = require('../core/repository');
const {requireRole,requireClass,requireStudent} = require('../core/permissions');
const roster = require('../roster');

async function listUsers(ctx) {
  requireRole(ctx.user,'admin');
  const {role,classId} = ctx.data;
  if (!['teacher','student'].includes(role)) fail(400,'Vai trò chưa hợp lệ.');
  const c = classId && await ctx.db('get','classes',classId);
  if (classId && !c) fail(404,'Không tìm thấy lớp.');
  const users = await ctx.db('list','users');
  return {users:users.filter(u => u.role === role && (!c || u.className === c.name)).map(publicUser)};
}
async function createTeacher(ctx) {
  requireRole(ctx.user,'admin');
  const id = stringField(ctx.data.username,'Tên đăng nhập',50).toLowerCase();
  if (!usernamePattern.test(id)) fail(400,'Tên đăng nhập cần 3–50 ký tự a–z, 0–9, dấu chấm, gạch nối hoặc gạch dưới.');
  const user = {id,username:id,name:stringField(ctx.data.name,'Họ tên'),role:'teacher',className:'',locked:false,
    password:password(checkPassword(ctx.data.password)),sessionVersion:randomUUID(),createdAt:ctx.now,schemaVersion:2};
  return {user:publicUser(await repository(ctx.db).scopedPut(ctx.user,'users',user))};
}
async function updateUser(ctx) {
  requireRole(ctx.user,'admin');
  const user = await ctx.db('get','users',ctx.data.userId);
  if (!user || !['student','teacher'].includes(user.role)) fail(404,'Không tìm thấy tài khoản cần sửa.');
  const next = {...user};
  if (ctx.data.name !== undefined) next.name = stringField(ctx.data.name,'Họ tên');
  if (ctx.data.locked !== undefined) {
    if (typeof ctx.data.locked !== 'boolean') fail(400,'Trạng thái khóa không hợp lệ.');
    if (!!user.locked !== ctx.data.locked) {next.locked=ctx.data.locked;next.sessionVersion=randomUUID();}
  }
  return {user:publicUser(await repository(ctx.db).scopedPut(ctx.user,'users',next))};
}
function nameKey(value) {return value.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi');}
async function prepareRoster(ctx,rows) {
  const c = await requireClass(ctx,ctx.data.classId);
  if (!Array.isArray(rows) || !rows.length || rows.length > 200) fail(400,'Cần 1–200 học sinh.');
  const users = await ctx.db('list','users');
  const taken = new Set(users.map(u => u.id));
  const names = new Set(users.filter(u => u.role === 'student' && u.className === c.name).map(u => nameKey(u.name)));
  const valid = [], errors = [];
  for (const [index,row] of rows.entries()) {
    const name = typeof row?.name === 'string' ? row.name.trim().replace(/\s+/g,' ') : '';
    let username = typeof row?.username === 'string' ? row.username.trim().toLowerCase() : '';
    let message;
    if (!name || name.length > 100) message = 'Họ tên cần 1–100 ký tự.';
    else if (username && !usernamePattern.test(username)) message = 'Tên đăng nhập không hợp lệ.';
    else if (username && taken.has(username)) message = 'Tên đăng nhập đã tồn tại hoặc trùng trong danh sách.';
    else if (!username && names.has(nameKey(name))) message = 'Trùng họ tên trong lớp. Hãy chỉ định tài khoản riêng nếu là hai học sinh.';
    if (message) {errors.push({row:index+1,name,username,message});continue;}
    if (!username) username=roster.usernameFor(name,c.name,taken);
    taken.add(username);names.add(nameKey(name));
    valid.push({name,username,row:index+1});
  }
  return {c,rows:valid,errors};
}
async function previewStudents(ctx) {
  requireRole(ctx.user,'admin');
  let rows;
  try {rows=roster.parseUpload(ctx.data);} catch(error) {if (error.status) throw error;fail(400,'Không đọc được tệp danh sách.');}
  const result = await prepareRoster(ctx,rows);
  return {rows:result.rows,errors:result.errors};
}
async function importStudents(ctx) {
  requireRole(ctx.user,'admin');
  const {c,rows,errors} = await prepareRoster(ctx,ctx.data.rows);
  const repo = repository(ctx.db), created = [];
  for (const {row,username,name} of rows) {
    const temporaryPassword = roster.newPassword();
    const doc = {id:username,username,name,role:'student',className:c.name,locked:false,
      sessionVersion:randomUUID(),password:password(temporaryPassword),schemaVersion:2,createdAt:ctx.now};
    try {
      await repo.scopedPut(ctx.user,'users',doc);
      created.push({id:username,username,name,temporaryPassword});
    } catch(error) {
      if (!error.conflict && error.status !== 409) {
        if (!created.length) throw error;
        errors.push({row,name,username,message:'Đã dừng nhập. Kiểm tra lại danh sách trước khi nhập tiếp.'});break;
      }
      errors.push({row,name,username,message:'Tài khoản vừa được tạo ở phiên khác.'});
    }
  }
  return {created,errors};
}
async function resetPassword(ctx) {
  requireRole(ctx.user,'admin');
  const s = await requireStudent(ctx,ctx.data.userId);
  const temporaryPassword = roster.newPassword();
  await repository(ctx.db).scopedPut(ctx.user,'users',{...s,sessionVersion:randomUUID(),password:password(temporaryPassword)});
  return {temporaryPassword};
}
async function lockUser(ctx) {
  requireRole(ctx.user,'admin');
  await requireStudent(ctx,ctx.data.userId);
  await updateUser(ctx);
  return {ok:true};
}
module.exports = {listUsers,createTeacher,updateUser,previewStudents,importStudents,resetPassword,lockUser};
