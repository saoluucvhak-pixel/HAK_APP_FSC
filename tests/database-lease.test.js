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

test('hai database dùng khóa riêng và hardlink không tạo danh tính ghi thứ hai', t => {
 const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lease-path-'));
 t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
 const a = path.join(dir, 'a.sqlite'), b = path.join(dir, 'b.sqlite');
 fs.writeFileSync(a, '');
 const one = acquire(a), two = acquire(b);
 try {
  const alias = path.join(dir, 'alias.sqlite');
  fs.linkSync(a, alias);
  assert.throws(() => acquire(alias), /unique regular file/);
  assert.throws(() => acquire(path.join(dir, '.', 'b.sqlite')), {code: 'DATABASE_IN_USE'});
 } finally { two.release(); one.release(); }
});

test('từ chối sidecar là symlink đứt', {skip: process.platform === 'win32'}, t => {
 const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lease-link-'));
 t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
 const file = path.join(dir, 'data.sqlite'), target = path.join(dir, 'missing.sqlite');
 fs.symlinkSync(target, file + '.hak-writer-lock.sqlite');
 assert.throws(() => acquire(file), /Unsafe database lease path/);
 assert.equal(fs.existsSync(target), false);
});

test('Store close releases lease; failed migration releases lease',t=>{
 const {Store}=require('../src/store');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hak-store-lease-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'data.sqlite');
 const s=new Store(file);
 try{assert.throws(()=>new Store(file),{code:'DATABASE_IN_USE'});}finally{s.close();}
 const reopened=new Store(file);reopened.close();
 const broken=path.join(dir,'broken.sqlite');
 assert.throws(()=>new Store(broken,{migrations:[()=>{throw Error('injected migration failure');}]}),/injected migration failure/);
 const recovered=new Store(broken);recovered.close();
});
test('cutover reference survives Store close until rollback finishes',t=>{
 const {Store}=require('../src/store'),{handoff}=require('../src/database-lease');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hak-cutover-lease-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'data.sqlite'),held=acquire(file);
 try{
  const s=handoff(held,()=>new Store(file));
  s.close();
  assert.throws(()=>acquire(file),{code:'DATABASE_IN_USE'});
 }finally{held.release();}
 const next=acquire(file);next.release();
});

test('preflight does not create a lock and independent databases remain available',t=>{
 const {checkExisting}=require('../src/database-lease');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hak-preflight-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const a=path.join(dir,'a.sqlite'),b=path.join(dir,'b.sqlite');
 checkExisting(a);assert.deepEqual(fs.readdirSync(dir),[]);
 const first=acquire(a);
 try{
  assert.throws(()=>checkExisting(a),{code:'SQLITE_BUSY'});
  const second=acquire(b);second.release();
  checkExisting(b);
 }finally{first.release();}
 checkExisting(a);
});

test('standalone cutover recovery cannot mutate staging while writer holds lease',t=>{
 const {recoverInterrupted}=require('../src/datamove');
 const {DB_NAME}=require('../src/settings');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hak-recovery-lease-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,DB_NAME),staging=file+'.tmp-123-456';
 fs.writeFileSync(staging,'staging');
 const held=acquire(file);
 try{
  assert.throws(()=>recoverInterrupted(dir),{code:'DATABASE_IN_USE'});
  assert.equal(fs.readFileSync(staging,'utf8'),'staging');
 }finally{held.release();}
 assert.ok(recoverInterrupted(dir).length>=1);
 assert.equal(fs.existsSync(staging),false);
});
