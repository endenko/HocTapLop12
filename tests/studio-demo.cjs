'use strict';
const path = require('node:path');
const {spawn} = require('node:child_process');
const {localDatabase,fixtures,port,password} = require('./demo-fixtures.cjs');
process.env.LOCAL_DEV = '1';
const {createServer} = require('../server');
const selectedPort = Number(process.env.STUDIO_PORT || port);
const file = process.env.LQ_DEMO_STATE || path.join(__dirname,'../.local-demo/state-'+selectedPort+'.json');
const server = createServer(localDatabase(fixtures(),file));

server.once('error',error => {
  if (error.code === 'EADDRINUSE') {
    console.error('Cổng ' + selectedPort + ' đang được sử dụng. Nếu đã mở demo, vào http://127.0.0.1:' + selectedPort);
    console.error('Để chạy thêm một demo riêng, mở CMD trong thư mục này và gõ mo-local.cmd ' + (selectedPort === 38423 ? 38424 : 38423));
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
});
server.listen(selectedPort,'127.0.0.1',() => {
  const url = 'http://127.0.0.1:' + server.address().port;
  console.log('Learning Quizz • ' + url);
  console.log('Admin: qtv-demo | Giáo viên: gv-demo | Học sinh: hs01');
  console.log('Mật khẩu demo: ' + password);
  if (process.platform === 'win32' && process.env.LQ_OPEN_BROWSER === '1') {
    const explorer = path.join(process.env.SystemRoot || 'C:\\Windows','explorer.exe');
    const browser = spawn(explorer,[url],{detached:true,stdio:'ignore',windowsHide:true});
    browser.once('error',() => console.log('Hãy mở trình duyệt và truy cập ' + url));
    browser.unref();
  }
});
