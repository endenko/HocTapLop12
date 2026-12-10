'use strict';
const fs=require('node:fs');
const {randomBytes}=require('node:crypto');

async function createCloudFixtures(app) {
  const credentials={};
  const admin=await app.login(process.env.LQ_CLOUD_ADMIN,process.env.LQ_CLOUD_ADMIN_PASSWORD);
  const stamp=randomBytes(4).toString('hex');
  const teacherPassword=randomBytes(18).toString('base64url');
  async function teacher(key,name) {
    const username='test-'+key+'-'+stamp;
    await app.call(admin,'teacherCreate',{username,name,password:teacherPassword});
    credentials[username]=teacherPassword;
    return username;
  }
  const owner=await teacher('soan','Kiểm thử Cloud · Soạn đề');
  const host=await teacher('coi','Kiểm thử Cloud · Coi thi');
  async function provisionClass(name,keys) {
    const {class:c}=await app.call(admin,'classSave',{name:name+' Cloud '+stamp});
    await app.call(admin,'classOwner',{classId:c.id,version:c.version,ownerId:host});
    const roster=keys.map(key=>({name:'Học sinh Cloud '+key,username:'test-'+key+'-'+stamp}));
    const {created,errors}=await app.call(admin,'studentsImport',{classId:c.id,rows:roster});
    if (created.length!==roster.length || errors.length) throw Error('Chưa tạo đủ học sinh thử nghiệm.');
    for (const student of created) credentials[student.id]=student.temporaryPassword;
    return {id:c.id,students:created.map(student=>student.id)};
  }
  const inClass=await provisionClass('12',['hs01','hs02']);
  const outClass=await provisionClass('10',['ngoai']);
  fs.mkdirSync('.local-setup',{recursive:true});
  fs.writeFileSync('.local-setup/cloud-smoke-'+stamp+'.json',JSON.stringify(credentials,null,2),{mode:0o600,flag:'wx'});
  return {ids:[owner,host,...inClass.students,...outClass.students],classId:inClass.id,credentials};
}
module.exports={createCloudFixtures};
