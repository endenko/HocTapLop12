'use strict';
const fs=require('node:fs');
const {randomBytes}=require('node:crypto');
const Zip=require('adm-zip');
const {lessonsFor}=require('../../lib/grade-course');

const content={
  10:{
    lessonId:1026,count:34,subject:'Hàm trong Python',
    questions:[
      ['Trong Python, từ khóa nào bắt đầu phần định nghĩa hàm có tên?','func','def','class','return',1],
      ['Khi gọi hàm, lệnh nào gửi kết quả về nơi gọi?','return','print','input','break',0],
      ['Giả sử def gap_doi(x): return 2 * x. Lời gọi gap_doi(4) trả về giá trị nào?','2','4','6','8',3],
    ],
    tf:[
      ['Tên hàm có thể được dùng để gọi hàm sau khi định nghĩa.',true],
      ['Lệnh print và lệnh return luôn có cùng vai trò.',false],
      ['Một hàm có thể được gọi nhiều lần với dữ liệu vào khác nhau.',true],
      ['Mọi hàm Python bắt buộc phải có đúng một tham số.',false],
    ],
  },
  11:{
    lessonId:1114,count:31,subject:'Truy vấn dữ liệu với SQL',
    questions:[
      ['Trong SQL, mệnh đề nào lọc các bản ghi trước khi trả kết quả?','ORDER BY','WHERE','FROM','SELECT',1],
      ['Từ khóa nào bắt đầu truy vấn lấy dữ liệu từ một bảng?','SELECT','DROP','DELETE','UPDATE',0],
      ['Điều kiện nào giữ cả bản ghi có Diem bằng 7 lẫn bản ghi có Diem lớn hơn 7?','Diem > 7','Diem < 7','Diem = 7','Diem >= 7',3],
    ],
    tf:[
      ['FROM xác định nguồn dữ liệu của truy vấn.',true],
      ['ORDER BY xóa các bản ghi không thỏa điều kiện.',false],
      ['Có thể dùng SELECT để lấy một số cột cụ thể.',true],
      ['Câu lệnh SELECT bắt buộc phải có WHERE.',false],
    ],
  },
  12:{
    lessonId:7,count:28,subject:'HTML và cấu trúc trang web',
    questions:[
      ['Phần tử HTML nào chứa nội dung được trình bày trong cửa sổ trang web?','head','body','title','meta',1],
      ['Khai báo đầu tài liệu HTML hiện đại có dạng nào?','<!doctype html>','<css>','<document>','<?html?>',0],
      ['Phần tử nào quy định tên thường xuất hiện trên thẻ trình duyệt?','main','header','meta','title',3],
    ],
    tf:[
      ['Phần tử html chứa head và body trong cấu trúc HTML thông thường.',true],
      ['Mọi nội dung của head được trình bày trực tiếp trong vùng nội dung trang.',false],
      ['Một phần tử h1 có thể đánh dấu tiêu đề cấp một của nội dung.',true],
      ['Thẻ đóng của p có cú pháp <p/> trong HTML thông thường.',false],
    ],
  },
};
const rosterProfile={
  10:['Học sinh An','Học sinh Bình'],
  11:['Học sinh Chi','Học sinh Dũng'],
  12:['Học sinh Hà','Học sinh Khoa'],
};
async function createAssessmentFixtures(app,cloud) {
  const credentials={};
  const admin=await app.login(cloud?process.env.LQ_CLOUD_ADMIN:'qtv-demo',
    cloud?process.env.LQ_CLOUD_ADMIN_PASSWORD:undefined);
  const stamp=randomBytes(4).toString('hex');
  const teacherPassword=randomBytes(18).toString('base64url');
  async function teacher(key,name) {
    const username='test-'+key+'-'+stamp;
    await app.call(admin,'teacherCreate',{username,name,password:teacherPassword});
    credentials[username]=teacherPassword;
    return username;
  }
  const owner=await teacher('soan','Kiểm thử 10–12 · Soạn đề');
  const host=await teacher('coi','Kiểm thử 10–12 · Coi thi');
  const classes={};
  for (const grade of [10,11,12]) {
    const {class:c}=await app.call(admin,'classSave',{name:grade+' KT '+stamp});
    await app.call(admin,'classOwner',{classId:c.id,version:c.version,ownerId:host});
    const rows=rosterProfile[grade].map((name,i)=>({name,username:'test-hs'+grade+'-'+(i+1)+'-'+stamp}));
    const {created,errors}=await app.call(admin,'studentsImport',{classId:c.id,rows});
    if (created.length!==rows.length || errors.length) throw Error('Chưa tạo đủ học sinh khối '+grade);
    for (const student of created) credentials[student.id]=student.temporaryPassword;
    classes[grade]={id:c.id,name:c.name,students:created.map(student=>student.id)};
  }
  if (cloud) {
    fs.mkdirSync('.local-setup',{recursive:true});
    fs.writeFileSync('.local-setup/cloud-smoke-'+stamp+'.json',JSON.stringify({credentials,owner,host,classes},null,2),{mode:0o600,flag:'wx'});
  }
  return {owner,host,classes,credentials};
}
function documentFor(grade) {
  const {questions,tf,lessonId,count,subject}=content[grade];
  const lesson=lessonsFor(grade).find(l=>l.id===lessonId);
  const comp=['NLa','NLb','NLc','NLd','NLe'];
  const rows=[['PHẦN I. TRẮC NGHIỆM']];
  for (const [i,[question,...rest]] of questions.entries()) {
    const answer=rest.pop();
    rows.push(['Câu '+(i+1)+'. ('+['NB','TH','VD'][i]+' - '+comp[i]+' - 3đ)'],[question]);
    for(const [j,option] of rest.entries()) rows.push(['ABCD'[j]+'. '+option,j===answer]);
  }
  rows.push(['PHẦN II. ĐÚNG/SAI'],['Câu 1. (1đ)'],['Đọc các nhận định về '+subject+'.']);
  for (const [i,[statement,answer]] of tf.entries())
    rows.push(['abcd'[i]+') ('+['NB','TH','VD','VD'][i]+' - '+comp[(i+3)%5]+') '+statement+' ['+(answer?'Đ':'S')+']']);
  const xmlText=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const zip=new Zip(fs.readFileSync('public/assessment/templates/exam-template.docx'));
  const body=rows.map(([text,red])=>'<w:p><w:r>'+(red?'<w:rPr><w:color w:val="FF0000"/></w:rPr>':'')+
    '<w:t>'+xmlText(text)+'</w:t></w:r></w:p>').join('');
  zip.updateFile('word/document.xml',Buffer.from('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+
    body+'</w:body></w:document>'));
  return {fileName:'tin-hoc-'+grade+'.docx',fileBase64:zip.toBuffer().toString('base64'),lesson,count,subject};
}
module.exports={createAssessmentFixtures,documentFor};
