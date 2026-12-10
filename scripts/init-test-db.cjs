'use strict';
// Run locally only when preparing the first administrator for a NEW test database.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {hash,password}=require('../lib/db');
const dir=path.join(__dirname,'../.local-setup');
if (fs.existsSync(dir)) throw Error('Thư mục .local-setup đã có. Hãy dùng bản cấu hình đã tạo.');
const secret=crypto.randomBytes(32).toString('hex'),initial=crypto.randomBytes(18).toString('base64url');
const user={id:'qtv-test',username:'qtv-test',name:'Quản trị kiểm thử',role:'admin',className:'',locked:false,
  password:password(initial),sessionVersion:crypto.randomUUID(),schemaVersion:2};
fs.mkdirSync(dir,{mode:0o700});
const files={
  'seed.sql':"begin;\ninsert into ict12_private.config(secret_hash) values ('"+hash(secret)+"');\n"+
    "insert into ict12_private.documents(collection,id,data) values ('users','qtv-test','"+JSON.stringify(user)+"'::jsonb);\ncommit;\n",
  'server.env':'SUPABASE_URL=\nSUPABASE_KEY=\nDB_SECRET='+secret+'\nPORT=3000\n',
  'admin.txt':'Tên đăng nhập: qtv-test\nMật khẩu ban đầu: '+initial+'\n'
};
for (const [name,content] of Object.entries(files)) fs.writeFileSync(path.join(dir,name),content,{flag:'wx',mode:0o600});
console.log('Đã tạo .local-setup/seed.sql, server.env và admin.txt. Xem hướng dẫn kết nối trong README.md.');
