'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {fixtures,localDatabase,password}=require('../demo-fixtures.cjs');
const {createServer}=require('../../server');
async function app(t,seed=fixtures(),options={assessment:{}},adapter) {
  process.env.LOCAL_DEV='1';
  const db=adapter??localDatabase(seed),server=createServer(db,options);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(() => new Promise(resolve => {server.close(resolve);server.closeAllConnections();}));
  const base='http://127.0.0.1:'+server.address().port;
  async function request(action,data={},cookie='') {
    const r=await fetch(base+'/api',{method:'POST',headers:{'Content-Type':'application/json',cookie},
      body:JSON.stringify({action,data})});
    return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers};
  }
  async function login(id,pass=password) {
    const r=await request('login',{username:id,password:pass});
    assert.equal(r.status,200,JSON.stringify(r.body));return r.cookie;
  }
  async function call(cookie,action,data={},status=200) {
    const r=await request(action,data,cookie);assert.equal(r.status,status,action+' '+JSON.stringify(r.body));return r.body;
  }
  return {db,server,base,request,login,call};
}
module.exports={app,fixtures,password};
