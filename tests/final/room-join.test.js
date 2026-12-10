'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {joinExamRoom}=require('../../lib/assessment/rooms');
const {hash}=require('../../lib/db');

function context(anotherRequestAccepted) {
  const now=Date.now(),className='12A1',code='SAMPLE12';
  const user={id:'student-2',role:'student',className},c={id:'c12',name:className};
  let firstWrite=true;
  let room={id:'r12',schemaVersion:2,status:'waiting',examSnapshot:{questions:[]},
    classId:c.id,className,joinCodeHash:hash(code),pendingUserIds:[],approvedUserIds:[],
    waitingAt:now-1000,endsAt:now+60000,_version:1};
  async function db(action,collection,id,{doc}={}) {
    if (action==='throttle') return {allowed:true};
    if (action==='list' && collection==='classes') return [c];
    if (action==='list_in' && collection==='assignments') return [room];
    if (action==='get' && collection==='assignments') return room;
    if (action==='p1_write' && collection==='assignments') {
      if (firstWrite) {
        firstWrite=false;
        if (anotherRequestAccepted) room={...room,_version:2,pendingUserIds:['student-1']};
        throw Object.assign(Error('Yêu cầu vào phòng không hợp lệ.'),{status:403,code:'42501'});
      }
      room={...doc,_version:room._version+1};
      return room;
    }
    throw Error('Unexpected DB call '+action+' '+collection+' '+id);
  }
  return {ctx:{user,db,now,data:{code}},room:()=>room};
}

test('Một yêu cầu vào phòng vừa ghi xong không làm mất yêu cầu đồng thời',async()=>{
  const sample=context(true);
  assert.equal((await joinExamRoom(sample.ctx)).approvalStatus,'pending');
  assert.deepEqual(sample.room().pendingUserIds,['student-1','student-2']);
});

test('Quyền ghi bị từ chối khi phòng không đổi phiên bản',async()=>{
  const sample=context(false);
  await assert.rejects(joinExamRoom(sample.ctx),e=>e.status===403);
  assert.deepEqual(sample.room().pendingUserIds,[]);
});
