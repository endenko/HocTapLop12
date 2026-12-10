'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const Zip=require('adm-zip');
const {parseDocx}=require('../../lib/assessment/docx-parser');
const template='public/assessment/templates/exam-template.docx';
test('Mẫu tải xuống đọc được; báo vị trí và nhiều lỗi khi sửa nhãn',()=>{
  const bytes=fs.readFileSync(template);
  const result=parseDocx(bytes);
  assert.equal(result.valid,true,JSON.stringify(result.errors));
  assert.equal(result.totalScore,10);
  assert.equal(result.questions[0].answer,1);
  const zip=new Zip(bytes);
  const xml=zip.readAsText('word/document.xml').replaceAll('FF0000','000000').replaceAll('NLc','');
  zip.updateFile('word/document.xml',Buffer.from(xml));
  const invalid=parseDocx(zip.toBuffer());
  assert.ok(invalid.errors.some(e=>e.code==='MISSING_ANSWER' && e.paragraph>0));
  assert.ok(invalid.errors.some(e=>e.code==='MISSING_COMPETENCY'));
  assert.equal(parseDocx(Buffer.from('zip')).errors[0].code,'INVALID_DOCX');
});
