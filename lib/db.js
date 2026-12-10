'use strict';
const crypto = require('node:crypto');
function clean(doc) {const {_version,...data} = doc; return data;}
async function db(action,collection,id = '',data = {},version = null) {
  const rpc = action === 'p1_write' ? 'ict12_p1_write' : 'ict12_access';
  let response;
  try {
    response = await fetch(process.env.SUPABASE_URL + '/rest/v1/rpc/' + rpc,{
      method:'POST',headers:{apikey:process.env.SUPABASE_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({p_secret:process.env.DB_SECRET,p_action:action,p_collection:collection,p_id:id,p_data:clean(data),p_version:version}),
      signal:AbortSignal.timeout(20000)
    });
  } catch { throw Object.assign(Error('Không kết nối được cơ sở dữ liệu.'),{status:503}); }
  const value = await response.json();
  if (response.ok) return value;
  const conflict = ['40001','PT409','23505'].includes(value.code);
  const status = conflict ? 409 : value.code === '42501' ? 403 : value.code === 'P0001' ? 400 : 503;
  throw Object.assign(Error(conflict ? 'Dữ liệu đã thay đổi hoặc bị trùng. Hãy tải lại.' :
    status === 503 ? 'Không thể truy cập cơ sở dữ liệu.' : value.message),{status,conflict});
}
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
function password(value) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(value,salt,64).toString('hex');
}
function verify(value,stored) {
  try { const [salt,key] = stored.split(':');return crypto.timingSafeEqual(crypto.scryptSync(value,salt,64),Buffer.from(key,'hex')); }
  catch { return false; }
}
module.exports = {db,hash,password,verify,clean};
