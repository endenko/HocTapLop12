'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const api = require('./api');
const {WORD_LIMIT} = require('./lib/core/http');
const headers = require('./vercel.json').headers[0].headers;
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.woff':'font/woff','.webp':'image/webp',
  '.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
const root = path.join(__dirname,'public');

function assetPath(url) {
  if (['/','/index.html','/admin','/teacher','/student','/admin/','/teacher/','/student/'].includes(url)) return 'index.html';
  if (['/lq-mark.webp','/ict12-study-hero.webp','/assessment/templates/exam-template.docx'].includes(url) ||
      /^\/fonts\/BeVietnamPro-(Regular|SemiBold|Bold)\.woff$/.test(url) ||
      /^\/(common|management|learning|assessment)\/[a-z0-9-]+\.(css|js)$/.test(url)) return url.slice(1);
}
function createServer(adapter,options) {
  const handler = adapter ? api.createApi(adapter,options) : api;
  return http.createServer(async (req,res) => {
    for (const h of headers) res.setHeader(h.key,h.value);
    try {
      const url = new URL(req.url,'http://localhost').pathname;
      if (url === '/api' || url === '/api/index') {
        if (+req.headers['content-length'] > WORD_LIMIT) {res.writeHead(413,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'Yêu cầu quá lớn.',code:'PAYLOAD_TOO_LARGE'}));}
        return await handler(req,res);
      }
      if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405);return res.end();}
      if (url === '/healthz') {res.writeHead(200,{'Content-Type':'application/json'});return res.end(req.method === 'HEAD' ? '' : '{"status":"ok"}');}
      const file = assetPath(url);
      if (!file) {res.writeHead(404);return res.end();}
      const bytes = await fs.promises.readFile(path.join(root,file));
      res.writeHead(200,{'Content-Type':types[path.extname(file)],'Content-Length':bytes.length,'Cache-Control':'no-cache'});
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (err) {res.writeHead(err.code === 'ENOENT' ? 404 : 500);res.end();}
  });
}
function start() {
  for (const key of ['SUPABASE_URL','SUPABASE_KEY','DB_SECRET']) if (!process.env[key]) throw Error('Thiếu biến ' + key);
  if (process.env.NODE_ENV === 'production' && process.env.LOCAL_DEV) throw Error('LOCAL_DEV chỉ dành cho máy cá nhân.');
  const port = Number(process.env.PORT || 10000);
  return createServer().listen(port,process.env.LOCAL_DEV === '1' ? '127.0.0.1' : '0.0.0.0',() => console.log('Learning Quizz • cổng ' + port));
}
if (require.main === module) start();
module.exports = {createServer,start};
