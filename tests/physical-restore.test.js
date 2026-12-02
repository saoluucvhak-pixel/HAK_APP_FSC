'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const test=require('node:test');
const {spawn}=require('node:child_process');
const {Store,SCHEMA_VERSION}=require('../src/store');
const CT=require('../src/congtygp'), Manifest=require('../src/backup-manifest'), Lease=require('../src/database-lease');
const Restore=require('../src/physical-restore');

function fixture(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hak-physical-'));
  const file=path.join(dir,'hakqn.sqlite');
  let store=new Store(file);
  t.after(()=>{ if(store?.db.open)store.close(); fs.rmSync(dir,{recursive:true,force:true}); });
  const data=ten=>({v:2,rs:{o:{id:'o',info:{ten},forests:{}}}});
  store.save(data('Snapshot'));
  CT.ganVaoStore(store,CT.docCauHinh({TenCty:'Fixture company',DiaChi:'QA',MST:'4001234567'}));
  const binding=CT.docTuDb(store.db), snapshot=store.snapshotFile('fixture');
  store.save(data('Current'));
  const open=f=>new Store(f);
  const opts={binding,schema:SCHEMA_VERSION,open,onOpen:s=>{store=s;},validate:()=>{}};
  return {file,snapshot,binding,opts,store:()=>store};
}

test('physical restore installs same UUID, retains prior data and holds writer lease through cutover',t=>{
  const f=fixture(t), result=Restore.replace(f.store(),f.snapshot,{...f.opts,step:()=>{
    assert.throws(()=>Lease.acquire(f.file),{code:'DATABASE_IN_USE'});
  }});
  assert.equal(f.store().load().rs.o.info.ten,'Snapshot');
  assert.deepEqual(CT.docTuDb(f.store().db).databaseId,f.binding.databaseId);
  assert.equal(require('../src/khosaoluu').docBanSqlite(result.backup).data.rs.o.info.ten,'Current');
  assert.equal(fs.existsSync(Manifest.journal(f.file)),false);
});

test('physical restore leaves live data intact when staging has insufficient space',t=>{
  const f=fixture(t);
  assert.throws(()=>Restore.replace(f.store(),f.snapshot,{...f.opts,freeBytes:0}),/dung lượng/);
  assert.equal(f.store().load().rs.o.info.ten,'Current');
});

test('physical restore reopens the prior snapshot when opening the replacement fails',t=>{
  const f=fixture(t);
  let calls=0;
  assert.throws(()=>Restore.replace(f.store(),f.snapshot,{...f.opts,open:file=>{
    if(++calls===1)throw Error('fixture open failure');
    return f.opts.open(file);
  }}),/fixture open failure/);
  assert.equal(f.store().load().rs.o.info.ten,'Current');
  assert.equal(fs.existsSync(Manifest.journal(f.file)),false);
});

for(const phase of ['journal','manifest','payload'])test('physical restore replays safely after SIGKILL at '+phase,{timeout:25000},async t=>{
  const f=fixture(t);f.store().close();
  const child=spawn(process.execPath,['-e',`
    const {Store,SCHEMA_VERSION}=require(process.argv[1]);
    const {replace}=require(process.argv[2]);
    const CT=require(process.argv[3]);
    const [file,snapshot,phase]=process.argv.slice(4);
    const s=new Store(file);
    replace(s,snapshot,{binding:CT.docTuDb(s.db),schema:SCHEMA_VERSION,validate:()=>{},open:f=>new Store(f),onOpen:()=>{},step:n=>{
      if(n===phase){require('node:fs').writeSync(1,'READY');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0);}
    }});
  `,require.resolve('../src/store'),require.resolve('../src/physical-restore'),require.resolve('../src/congtygp'),f.file,f.snapshot,phase],{stdio:['ignore','pipe','inherit']});
  const closed=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(_code,signal)=>resolve(signal));});
  let timer;
  try {
    await Promise.race([new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('Cutover did not reach '+phase)),12000);
      child.stdout.once('data',chunk=>{if(chunk.toString()==='READY')resolve();});
    }),closed.then(()=>{throw Error('Cutover exited before '+phase);})]);
    assert.equal(child.kill('SIGKILL'),true);
    assert.equal(await closed,'SIGKILL');
  } finally {
    clearTimeout(timer);
    if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');
    await closed.catch(()=>{});
  }
  assert.equal(Restore.recover(f.file),true);
  assert.equal(Restore.recover(f.file),false);
  const reopened=f.opts.open(f.file);f.opts.onOpen(reopened);
  assert.equal(reopened.load().rs.o.info.ten,phase==='payload'?'Snapshot':'Current');
});
