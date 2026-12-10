'use strict';
const fs=require('node:fs'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {hash}=require('../../lib/db');
async function postgres(t,seed) {
  const pg=await PGlite.create();
  t.after(()=>pg.close());
  await pg.exec('create role anon; create role authenticated;');
  const migrations=path.join(__dirname,'../../migrations');
  for (const script of ['bootstrap-empty-test.sql','v3-teacher.sql','v3-teacher-2.sql','v4-learning.sql','v5-class-access.sql',
    'v6-final.sql','v7-assessment.sql']) await pg.exec(fs.readFileSync(path.join(migrations,script),'utf8'));
  const secret='only-for-this-test';
  await pg.query('insert into ict12_private.config(secret_hash) values ($1)',[hash(secret)]);
  for (const [collection,rows] of Object.entries(seed)) for (const {_version,...doc} of rows)
    await pg.query('insert into ict12_private.documents(collection,id,data) values($1,$2,$3::jsonb)',[collection,doc.id,JSON.stringify(doc)]);
  await pg.exec('set role anon');
  const db=async(action,col,id='',data={},version=null,credential=secret)=>{
    const rpc=action==='p1_write'?'ict12_p1_write':'ict12_access';
    try {
      const result=await pg.query('select public.'+rpc+'($1,$2,$3,$4,$5::jsonb,$6::integer) as result',
        [credential,action,col,id,JSON.stringify(data),version]);
      return result.rows[0].result;
    } catch(error) {
      error.conflict=['PT409','23505','40001'].includes(error.code);
      error.status=error.conflict?409:error.code==='42501'?403:error.code==='P0001'?400:503;
      throw error;
    }
  };
  return {db,pg};
}
module.exports={postgres};
