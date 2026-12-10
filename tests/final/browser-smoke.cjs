'use strict';
// Use a locally installed Chrome, Chromium or Edge. No external service or fixture account is needed.
const {chromium}=require('playwright-core');
const {once}=require('node:events');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createServer}=require('../../server');
const {localDatabase,fixtures,password}=require('../demo-fixtures.cjs');
function executable() {
  const common=[process.env.LQ_BROWSER,'/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'];
  for (const base of [process.env.PROGRAMFILES,process.env['PROGRAMFILES(X86)'],process.env.LOCALAPPDATA].filter(Boolean))
    for (const relative of ['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe']) common.push(path.join(base,relative));
  const found=common.find(p=>p&&fs.existsSync(p));if (!found) throw Error('Đặt LQ_BROWSER bằng đường dẫn tới Chrome, Chromium hoặc Edge.');
  return found;
}
(async()=>{
  process.env.LOCAL_DEV='1';
  const server=createServer(localDatabase(fixtures()));
  server.listen(0,'127.0.0.1');await once(server,'listening');
  let browser;
  try {
    browser=await chromium.launch({headless:true,executablePath:executable(),args:process.platform==='linux'&&process.getuid?.()===0?['--no-sandbox']:[]});
    const base='http://127.0.0.1:'+server.address().port,errors=[];
    async function session(id,viewport={width:1280,height:840}) {
      const page=await browser.newPage({viewport});page.setDefaultTimeout(7000);
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/api')&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
      page.on('dialog',d=>d.accept());
      await page.goto(base);await page.getByLabel('Tên đăng nhập').fill(id);await page.getByLabel('Mật khẩu',{exact:true}).fill(password);
      await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
      await page.locator('.app-frame').waitFor();
      return page;
    }
    async function route(page,name) {
      const link=page.getByRole('link',{name,exact:true});
      if (!(await link.isVisible())) await page.getByRole('button',{name:'Menu',exact:true}).click();
      await link.click();await page.getByRole('heading',{level:1,name,exact:true}).waitFor();
    }
    const admin=await session('qtv-demo');
    await route(admin,'Lớp học');await admin.getByLabel('Tên lớp',{exact:true}).fill('12B3');
    await admin.getByRole('button',{name:'Tạo lớp',exact:true}).click();await admin.getByRole('cell',{name:'12B3'}).waitFor();
    await route(admin,'Phân công');const assignment=admin.getByRole('row').filter({hasText:'12B3'});
    await assignment.locator('select').selectOption('gv-demo');await assignment.getByRole('button',{name:'Lưu phân công'}).click();
    await admin.getByText('Đã lưu phân công lớp 12B3.').waitFor();
    await route(admin,'Tài khoản');await admin.getByLabel('Lớp nhận học sinh').selectOption({label:'12B3'});
    await admin.getByLabel('Hoặc dán danh sách').fill('Họ tên,Tài khoản\nHọc sinh thử,ht-demo');
    await admin.getByRole('button',{name:'Xem trước danh sách'}).click();
    await admin.getByRole('button',{name:'Nhập 1 học sinh'}).click();await admin.getByRole('dialog').getByText('ht-demo').waitFor();
    await admin.getByRole('button',{name:'Đóng',exact:true}).click();
    const teacher=await session('gv-demo');
    await route(teacher,'Học liệu');await teacher.getByLabel('Chọn lớp').selectOption('c12');
    await teacher.getByRole('button',{name:'Đăng học liệu',exact:true}).click();
    const dlg=teacher.getByRole('dialog');await dlg.getByLabel('Tiêu đề').fill('Học liệu kiểm tra giao diện');
    await dlg.getByLabel('Nội dung').fill('Xem lại mục tiêu của bài.');await dlg.getByRole('button',{name:'Đăng học liệu'}).click();
    await teacher.getByRole('cell',{name:'Học liệu kiểm tra giao diện'}).waitFor();
    const student=await session('hs01',{width:390,height:844});
    await route(student,'Học tập');await student.locator('.lesson-row').first().click();
    await student.getByText('Học liệu kiểm tra giao diện').click();
    await student.getByText('Xem lại mục tiêu của bài.').waitFor();
    await student.getByRole('button',{name:'Đánh dấu đã học'}).click();
    await student.getByText('Đã học',{exact:true}).waitFor();
    await student.getByRole('button',{name:'Luyện tập bài này'}).click();
    await student.getByRole('button',{name:'Bắt đầu luyện tập'}).click();await student.getByRole('radio').first().check();
    await student.getByText('Đã lưu.',{exact:true}).waitFor();await student.reload();
    await student.locator('.options').waitFor();assert.equal(await student.locator('input:checked').count(),1);
    await student.getByRole('button',{name:'Câu sau'}).click();await student.getByText(/^Câu 2 \//).waitFor();
    await student.getByRole('button',{name:'Nộp bài luyện'}).click();await student.getByRole('heading',{name:'Đã nộp bài luyện'}).waitFor();
    await student.getByRole('button',{name:'Xem lịch sử'}).click();await student.getByRole('heading',{name:'Lịch sử luyện tập'}).waitFor();
    assert.ok(await student.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await student.getByRole('button',{name:'Kiểm tra chính thức'}).click();
    await student.getByText(/Kết quả do giáo viên công bố/).waitFor();
    await route(teacher,'Ngân hàng đề');
    const template=await teacher.request.get(base+'/assessment/templates/exam-template.docx');
    assert.equal(template.status(),200);
    await teacher.getByLabel('Đề Word (.docx)').setInputFiles(path.join(__dirname,'../../public/assessment/templates/exam-template.docx'));
    await teacher.getByRole('button',{name:'Đọc đề Word'}).click();
    await teacher.getByLabel('Tên đề').fill('Kiểm tra trình duyệt');
    await teacher.getByLabel(/^Khối/).selectOption('12');
    await teacher.getByRole('button',{name:'Lưu đề',exact:true}).click();
    await teacher.getByRole('button',{name:'Phát hành',exact:true}).click();
    await route(teacher,'Phòng kiểm tra');
    const tzLocal=(ms)=>new Date(ms+7*3600000).toISOString().slice(0,16);
    await teacher.getByLabel('Giờ mở chờ (VN)').fill(tzLocal(Date.now()-120000));
    await teacher.getByLabel('Giờ bắt đầu (VN)').fill(tzLocal(Date.now()-60000));
    assert.deepEqual(await teacher.getByLabel('Lớp dự thi').locator('option').allTextContents(),['12A1','12B3']);
    await teacher.getByLabel('Lớp dự thi').selectOption('c12');
    await teacher.getByRole('button',{name:'Tạo phòng',exact:true}).click();
    const joinCode=await teacher.locator('.assessment-code').textContent();
    await teacher.getByRole('dialog').getByRole('button',{name:'Theo dõi phòng'}).click();
    await teacher.getByRole('button',{name:'Mở phòng chờ'}).click();
    await route(student,'Kiểm tra');
    await student.getByLabel('Mã phòng').fill(joinCode);
    await student.getByRole('button',{name:'Gửi yêu cầu vào phòng'}).click();
    await student.getByText('Đã gửi yêu cầu. Chờ giáo viên duyệt.').waitFor();
    await teacher.reload();
    await teacher.getByRole('row').filter({hasText:'Lê An'}).getByRole('button',{name:'Duyệt',exact:true}).click();
    await teacher.getByRole('button',{name:'Bắt đầu thi'}).click();
    await student.reload();
    await student.getByRole('button',{name:'Vào làm bài'}).click();
    assert.equal(await student.locator('.sidebar').isVisible(),false);
    await student.getByRole('radio').first().check();
    await student.getByText('Đã lưu.',{exact:true}).waitFor();
    await student.reload();
    await student.getByRole('radio').first().waitFor();
    assert.equal(await student.locator('input:checked').count(),1);
    assert.ok(await student.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await student.getByRole('button',{name:'Nộp bài',exact:true}).click();
    await student.getByRole('heading',{name:'Đã nộp bài'}).waitFor();
    await teacher.getByRole('button',{name:'Kết thúc ngay'}).click();
    await teacher.getByLabel('Lý do', {exact:true}).fill('Đã hết giờ.');
    await teacher.getByRole('dialog').getByRole('button',{name:'Kết thúc phòng'}).click();
    await teacher.getByRole('button',{name:'Mở bảng điểm'}).click();
    await teacher.getByRole('button',{name:'Công bố điểm'}).click();
    await teacher.getByRole('button',{name:'Mở xem đáp án'}).click();
    await student.getByRole('button',{name:'Về danh sách kiểm tra'}).click();
    await student.getByRole('button',{name:'Kết quả',exact:true}).click();
    await student.getByRole('button',{name:'Xem bài',exact:true}).click();
    await student.getByRole('columnheader',{name:'Đáp án',exact:true}).waitFor();
    assert.deepEqual(errors,[]);console.log('PASS · Admin, giáo viên, học sinh · desktop và mobile · học liệu, luyện tập và luồng Word → phòng thi → công bố.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
