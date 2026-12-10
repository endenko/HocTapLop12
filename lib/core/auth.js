'use strict';
const crypto = require('node:crypto');
const {hash,password,verify} = require('../db');
const {fail,throttle} = require('./http');
const {repository} = require('./repository');

const usernamePattern = /^[a-z0-9._-]{3,50}$/;
function publicUser(user) {
  return {id:user.id, username:user.username || user.id, name:user.name, role:user.role,
    className:user.className || '', locked:!!user.locked};
}
function checkPassword(value) {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128)
    fail(400,'Mật khẩu cần từ 10 đến 128 ký tự.');
  return value;
}
function cookie(res, token, age) {
  res.setHeader('Set-Cookie','ict12=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age +
    (process.env.LOCAL_DEV === '1' ? '' : '; Secure'));
}
async function login({db,data,now},res,ip) {
  const id = String(data.username || '').trim().toLowerCase();
  if (!usernamePattern.test(id) || typeof data.password !== 'string' || data.password.length > 128)
    fail(401,'Tên đăng nhập hoặc mật khẩu chưa đúng.');
  await throttle(db,'login-ip:' + ip,300,900000);
  await throttle(db,'login-account:' + id,30,900000);
  const repo = repository(db);
  const key = hash(id + '|' + ip);
  const [user,bucket] = await Promise.all([repo.get('users',id),repo.get('rate',key)]);
  if (bucket?.until > now && bucket.count >= 8) fail(429,'Đã thử sai nhiều lần. Hãy chờ 15 phút.');
  if (!user || user.locked || !verify(data.password,user.password)) {
    await throttle(db,'login-failed:' + id + '|' + ip,8,900000);
    for (let attempt=0; attempt<3; attempt++) {
      const prior=attempt ? await repo.get('rate',key) : bucket;
      try {
        await repo.put('rate',{id:key,count:(prior?.until>now ? prior.count : 0)+1,until:now+900000},prior?._version ?? null);
        break;
      } catch (error) {if (!error.conflict) throw error;}
    }
    fail(401,'Tên đăng nhập hoặc mật khẩu chưa đúng.');
  }
  if (bucket?.count) {
    try {await repo.put('rate',{...bucket,count:0});} catch(error) {if (!error.conflict) throw error;}
  }
  const token = crypto.randomBytes(32).toString('hex');
  await repo.put('sessions',{id:hash(token),userId:user.id,sessionVersion:user.sessionVersion,expires:now + 43200000});
  cookie(res,token,43200);
  return {user:publicUser(user)};
}
async function authenticate(req,db,now) {
  const token = /(?:^|;\s*)ict12=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  if (!token) fail(401,'Vui lòng đăng nhập.');
  const repo = repository(db);
  const session = await repo.get('sessions',hash(token));
  if (!session || session.revoked || !Number.isFinite(session.expires) || session.expires <= now)
    fail(401,'Phiên đăng nhập đã hết hạn.');
  const user = await repo.get('users',session.userId);
  if (!user || user.locked || user.sessionVersion !== session.sessionVersion || !['admin','teacher','student'].includes(user.role))
    fail(401,'Phiên đăng nhập đã hết hiệu lực.');
  return {user,session};
}
async function logout(ctx,res) {
  await repository(ctx.db).put('sessions',{...ctx.session,revoked:true});
  cookie(res,'',0);
  return {ok:true};
}
async function changePassword({db,user,data},res) {
  if (typeof data.oldPassword !== 'string' || data.oldPassword.length > 128 || !verify(data.oldPassword,user.password))
    fail(400,'Mật khẩu hiện tại chưa đúng.');
  const next = checkPassword(data.password);
  if (next === data.oldPassword) fail(400,'Hãy chọn mật khẩu mới.');
  await repository(db).scopedPut(user,'users',{...user,password:password(next),sessionVersion:crypto.randomUUID()});
  cookie(res,'',0);
  return {ok:true,relogin:true};
}
module.exports = {publicUser, checkPassword, usernamePattern, login, authenticate, logout, changePassword};
