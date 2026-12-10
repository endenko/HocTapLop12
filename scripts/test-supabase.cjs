'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
process.chdir(root);
if (fs.existsSync('.env')) process.loadEnvFile('.env');
const {SUPABASE_URL,SUPABASE_KEY,DB_SECRET}=process.env;
if (!SUPABASE_URL || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(SUPABASE_URL) || !SUPABASE_KEY || !DB_SECRET)
  throw Error('Cần SUPABASE_URL, SUPABASE_KEY và DB_SECRET của dự án Supabase Cloud.');
const adminFile=path.join('.local-setup','admin.txt');
const admin=fs.existsSync(adminFile)?fs.readFileSync(adminFile,'utf8'):'';
process.env.LQ_CLOUD_ADMIN ||= /^Tên đăng nhập: (.+)$/m.exec(admin)?.[1]?.trim()??'';
process.env.LQ_CLOUD_ADMIN_PASSWORD ||= /^Mật khẩu ban đầu: (.+)$/m.exec(admin)?.[1]?.trim()??'';
if (!process.env.LQ_CLOUD_ADMIN || !process.env.LQ_CLOUD_ADMIN_PASSWORD)
  throw Error('Cần thông tin Admin thử nghiệm trong .local-setup/admin.txt hoặc các biến LQ_CLOUD_ADMIN và LQ_CLOUD_ADMIN_PASSWORD.');
process.env.LQ_CLOUD_TEST='1';
require('../tests/final/official-flow.test.js');
