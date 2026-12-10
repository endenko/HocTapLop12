'use strict';

const { hash } = require('../db');
const NORMAL_LIMIT = 200000;
const WORD_LIMIT = 1572864;
const statusCodes = {400:'BAD_REQUEST',401:'UNAUTHENTICATED',403:'FORBIDDEN',404:'NOT_FOUND',
  405:'METHOD_NOT_ALLOWED',409:'CONFLICT',413:'PAYLOAD_TOO_LARGE',415:'UNSUPPORTED_MEDIA_TYPE',
  429:'RATE_LIMITED',500:'INTERNAL_ERROR',503:'UNAVAILABLE'};

function fail(status, code, message) {
  const error = new Error(message || code);
  error.status = status;
  error.code = message ? code : statusCodes[status];
  throw error;
}

function stringField(value, label, max = 100) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    fail(400, label + ' cần từ 1 đến ' + max + ' ký tự.');
  return value.trim();
}

async function readBody(req) {
  let body = req.body;
  if (body === undefined) {
    const chunks = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > WORD_LIMIT) fail(413, 'Tệp gửi lên quá lớn.');
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks);
  }
  const raw = Buffer.isBuffer(body) ? body.toString('utf8') :
    typeof body === 'string' ? body : JSON.stringify(body);
  const size = Buffer.byteLength(raw || '');
  if (size > WORD_LIMIT) fail(413, 'Tệp gửi lên quá lớn.');
  try { body = JSON.parse(raw); } catch { fail(400, 'JSON không hợp lệ.'); }
  if (!body || typeof body.action !== 'string' || body.action.length > 50 ||
      (body.data !== undefined && (!body.data || typeof body.data !== 'object' || Array.isArray(body.data))))
    fail(400, 'Dữ liệu tác vụ không hợp lệ.');
  if (body.action !== 'importExamWord' && size > NORMAL_LIMIT) fail(413, 'Yêu cầu vượt giới hạn 200.000 byte.');
  if (body.action === 'importExamWord' && typeof body.data?.fileBase64 === 'string' &&
      Buffer.byteLength(body.data.fileBase64,'base64') > 1048576) fail(413, 'Tệp Word tối đa 1 MiB.');
  return {action:body.action, data:body.data || {}};
}

async function throttle(db, key, limit, windowMs) {
  const bucket = await db('throttle', 'rate', hash(key), {limit, windowMs});
  if (!bucket.allowed) {
    const error = new Error('Thao tác quá nhanh. Vui lòng thử lại sau.');
    Object.assign(error, {status:429, retryAfter:bucket.retryAfter});
    throw error;
  }
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function createDispatcher({db, actions, auth, capabilities}) {
  return async function dispatch(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (req.method !== 'POST') fail(405, 'Chỉ chấp nhận POST.');
      const headers = req.headers;
      const local = process.env.LOCAL_DEV === '1';
      if (headers['sec-fetch-site'] === 'cross-site' ||
          (headers.origin && headers.origin !== (local ? 'http://' : 'https://') + headers.host))
        fail(403, 'Nguồn yêu cầu không hợp lệ.');
      if (!(headers['content-type'] || '').toLowerCase().startsWith('application/json')) fail(415, 'Cần gửi JSON.');
      if (+headers['content-length'] > WORD_LIMIT) fail(413, 'Yêu cầu quá lớn.');
      const {action, data} = await readBody(req);
      const ctx = {user:null, data, db, now:Date.now(), session:null};
      let result;
      if (action === 'login') {
        const ip = local ? req.socket?.remoteAddress : (headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0];
        result = await auth.login(ctx, res, ip);
      } else {
        Object.assign(ctx, await auth.authenticate(req, db, ctx.now));
        await throttle(db, 'api:' + ctx.user.id, 180, 60000);
        if (action === 'me') result = {user:auth.publicUser(ctx.user), modules:capabilities()};
        else if (action === 'logout') result = await auth.logout(ctx, res);
        else if (action === 'changePassword') result = await auth.changePassword(ctx, res);
        else {
          if (!Object.hasOwn(actions, action)) fail(404, 'Tác vụ chưa được đăng ký.');
          result = await actions[action](ctx);
        }
      }
      send(res, 200, result);
    } catch (error) {
      const status = error.conflict ? 409 : error.status || 500;
      if (error.retryAfter) res.setHeader('Retry-After', String(error.retryAfter));
      if (status === 500) console.error('ICT12 API:', error.name);
      send(res, status, {error:status === 500 ? 'Máy chủ gặp lỗi.' : error.message,
        code:typeof error.code === 'string' && /^[A-Z_]+$/.test(error.code) ? error.code : statusCodes[status]});
    }
  };
}
module.exports = {fail, stringField, createDispatcher, throttle, NORMAL_LIMIT, WORD_LIMIT};
