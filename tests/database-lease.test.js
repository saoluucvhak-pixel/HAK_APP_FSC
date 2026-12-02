'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {acquire}=require('../src/database-lease');
test('writer lease blocks independent process and releases after exit',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hak-lease-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'data.sqlite');
 const run=()=>spawnSync(process.execPath,['-e',"try{require(process.argv[1]).acquire(process.argv[2]);process.exit(0)}catch(e){console.error(e.code||e.message);process.exit(e.code==='DATABASE_IN_USE'?77:1)}",require.resolve('../src/database-lease'),file],{encoding:'utf8',timeout:15000});
 const lease=acquire(file);
 try{
  assert.throws(()=>acquire(file),{code:'DATABASE_IN_USE'});
  const blocked=run();assert.equal(blocked.status,77,blocked.stderr);
 }finally{lease.release();}
 const exited=run();assert.equal(exited.status,0,exited.stderr);
 const next=acquire(file);next.release();next.release();
});
