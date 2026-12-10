'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {password:hashPassword} = require('../lib/db');
const password = 'ICT12-Local-2026', port = 38422;
function fixtures() {
  const demoHash = hashPassword(password);
  const actors = [
    ['qtv-demo','admin','Quản trị viên',''],['gv-demo','teacher','Nguyễn Minh Anh',''],
    ['gv-hai','teacher','Trần Hải',''],['hs01','student','Lê An','12A1'],
    ['hs02','student','Ngô Bình','12A1'],['hs10','student','Đỗ Linh','10A1'],['hs11','student','Phạm Mai','11A1']
  ];
  const classes = [['c12','12A1','gv-demo'],['c10','10A1','gv-demo'],['c11','11A1','gv-hai']];
  return {users:actors.map(([id,role,name,className]) => ({id,username:id,role,name,className,locked:false,password:demoHash,sessionVersion:'demo-'+id,_version:1})),
    classes:classes.map(([id,name,ownerId]) => ({id,name,ownerId,disabled:false,_version:1})),
    materials:[{id:'material-demo',lesson:1,classNames:['12A1'],ownerId:'gv-demo',ownerName:'Nguyễn Minh Anh',title:'Câu hỏi thảo luận bài 1',
      html:'<p>Hãy tìm một ứng dụng trí tuệ nhân tạo em gặp trong đời sống và giải thích cách ứng dụng đó hỗ trợ con người.</p>',links:[],_version:1}]};
}
function reject(status,message) {throw Object.assign(Error(message),{status,conflict:status===409});}

function localDatabase(seed = fixtures(),file) {
  const input = file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : seed;
  const tables = new Map(Object.entries(input).map(([name,rows]) => [name,new Map(rows.map(row => [row.id,structuredClone(row)]))]));
  const table = name => {if (!tables.has(name)) tables.set(name,new Map());return tables.get(name);};
  const all = name => [...table(name).values()];
  function save() {
    if (!file) return;
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file+'.tmp',JSON.stringify(Object.fromEntries([...tables].map(([name,rows]) => [name,[...rows.values()]]))),{mode:0o600});
    fs.renameSync(file+'.tmp',file);
  }
  function scope(collection,id,payload,old) {
    const {doc} = payload, actor = table('users').get(payload.actor);
    const denied = () => reject(403,'Quyền hoặc phạm vi lớp đã thay đổi.');
    if (!actor || actor.locked || (actor.sessionVersion ?? null)!==payload.sessionVersion || doc.id!==id) denied();
    const active = name => all('classes').find(c => !c.disabled && c.name===name);
    if (collection === 'users') {
      const withoutAuth = u => JSON.stringify(Object.fromEntries(Object.entries(u).filter(([k]) => !['_version','password','sessionVersion'].includes(k)).sort()));
      if (id===actor.id && old && withoutAuth(doc)===withoutAuth(old)) return;
      if (actor.role!=='admin' || !['teacher','student'].includes(doc.role) || (old && old.role!==doc.role)) denied();
      if (doc.role==='student' && (!old || old.className!==doc.className) && !active(doc.className)) denied();
    } else if (collection==='classes') {
      if (actor.role!=='admin' || (old && old.name!==doc.name)) denied();
      if (all('classes').some(c => c.id!==id && c.name.toLowerCase()===doc.name.toLowerCase()) ||
          (!old && all('users').some(u => u.className?.toLowerCase()===doc.name.toLowerCase()))) reject(409,'Trùng tên lớp.');
      const teacher=table('users').get(doc.ownerId);
      if (doc.ownerId && old?.ownerId!==doc.ownerId && (!teacher || teacher.locked || teacher.role!=='teacher')) denied();
    } else if (collection==='materials') {
      if (actor.role!=='teacher' || doc.ownerId!==actor.id || (old && (old.ownerId!==actor.id || old.deleted)) ||
          !doc.classNames?.length || [...(old?.classNames||[]),...doc.classNames].some(n => active(n)?.ownerId!==actor.id)) denied();
    } else if (collection==='exams') {
      if (actor.role!=='teacher' || doc.ownerId!==actor.id || (old && old.ownerId!==actor.id)) denied();
    } else if (collection==='assignments') {
      const c=table('classes').get(doc.classId), exam=table('exams').get(doc.examId);
      if (actor.role==='student') {
        const otherFields=obj=>Object.entries(obj || {}).filter(([key])=>!['_version','pendingUserIds'].includes(key)).sort();
        if (!old || !['scheduled','waiting','active'].includes(old.status) || old.className!==actor.className ||
            JSON.stringify(otherFields(doc))!==JSON.stringify(otherFields(old)) ||
            JSON.stringify(doc.pendingUserIds)!==JSON.stringify([...(old.pendingUserIds||[]),actor.id])) denied();
      } else if (actor.role!=='teacher' || doc.ownerId!==actor.id || !c || c.disabled || c.ownerId!==actor.id ||
          doc.className!==c.name || (old && (old.ownerId!==actor.id || old.classId!==doc.classId)) ||
          ((!old || ['scheduled','waiting'].includes(old.status)) && doc.status!=='cancelled' &&
           (!exam || (exam.ownerId!==actor.id && !exam.sharedTeacherIds?.includes(actor.id))))) denied();
    } else if (collection==='attempts' && doc.mode==='official') {
      const room=table('assignments').get(doc.roomId),student=table('users').get(doc.userId);
      if (!room || doc.className!==room.className || doc.classId!==room.classId || !student ||
          student.role!=='student' || student.className!==room.className ||
          (old && (old.mode!=='official' || old.userId!==doc.userId || old.roomId!==doc.roomId))) denied();
      if (!(actor.role==='teacher' && room.ownerId===actor.id && active(room.className)?.ownerId===actor.id) &&
          !(actor.role==='student' && actor.id===doc.userId && room.approvedUserIds?.includes(actor.id))) denied();
    } else if (['attempts','progress'].includes(collection)) {
      if (actor.role!=='student' || doc.userId!==actor.id || doc.className!==actor.className || !active(doc.className) || (old && old.userId!==actor.id)) denied();
      if (collection==='attempts' && (doc.mode!=='practice' || doc.roomId || doc.assignmentId || (!old && doc.status!=='active') ||
          (old && (old.mode!=='practice' || old.status!=='active')))) reject(409,'Lượt luyện đã thay đổi.');
    } else denied();
  }
  const buckets = new Map();
  return async function db(action,collection,id='',data={},version=null) {
    const rows=table(collection), old=rows.get(id);
    if (action==='get') return structuredClone(old || null);
    if (action==='list') return structuredClone(all(collection).filter(r => !id || r.userId===id));
    if (action==='list_in') return structuredClone(all(collection).filter(r => data.values.includes(r[id])));
    if (action==='throttle') {
      let bucket=buckets.get(id);
      if (!bucket || bucket.until<=Date.now()) {bucket={count:0,until:Date.now()+data.windowMs};buckets.set(id,bucket);}
      return {allowed:++bucket.count<=data.limit,retryAfter:Math.max(1,Math.ceil((bucket.until-Date.now())/1000))};
    }
    if (!['put','p1_write','scoped_put'].includes(action)) throw Error('RPC demo chưa hỗ trợ: '+action);
    if ((old?._version ?? null)!==version) reject(409,'Dữ liệu đã thay đổi hoặc bị trùng.');
    if (action==='p1_write') scope(collection,id,data,old);
    if (action==='scoped_put') {
      const actor=table('users').get(data.actor);
      if (!actor || actor.role!=='teacher') reject(403,'Cần quyền giáo viên.');
      if (collection!=='materials') reject(403,'Cần adapter demo của module phụ trách.');
      scope(collection,id,{...data,sessionVersion:actor.sessionVersion},old);
    }
    const doc={...structuredClone(action==='put'?data:data.doc),_version:(old?._version || 0)+1};
    rows.set(id,doc);
    try {save();} catch(error) {if (old) rows.set(id,old);else rows.delete(id);throw error;}
    return structuredClone(doc);
  };
}
module.exports = {password,port,fixtures,localDatabase};
