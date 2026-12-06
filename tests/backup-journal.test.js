'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const M=require('../src/backup-manifest');
const binding={marker:'0401234567',productId:'com.hakgroup.hakqn',databaseId:'11111111-1111-4111-8111-111111111111'};
function fixture(t){
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'hak-journal-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
 const dest=path.join(d,'backup.sqlite'),stage=path.join(d,'stage.sqlite');
 fs.writeFileSync(dest,'old snapshot');M.write(dest,binding,14,'2026-12-01T00:00:00Z','3.9.0');
 fs.writeFileSync(stage,'new snapshot');M.write(stage,binding,14,'2026-12-01T01:00:00Z','3.9.0');
 return {dest,stage,doc:M.verify(stage,binding)};
}
for(const phase of ['journal','manifest','payload'])test('backup crash replay at '+phase,t=>{
 const {dest,stage,doc}=fixture(t);
 assert.throws(()=>M.publish(stage,dest,doc,{step:name=>{if(name===phase)throw Object.assign(Error('simulated power loss'),{simulateCrash:true});}}),/power loss/);
 assert.ok(fs.existsSync(M.journal(dest)));
 const recovered=M.recover(dest);
 assert.equal(recovered.committed,phase==='payload');
 assert.equal(fs.readFileSync(dest,'utf8'),phase==='payload'?'new snapshot':'old snapshot');
 assert.ok(M.verify(dest,binding));
 assert.deepEqual(M.recover(dest),{recovered:false});
});
test('corrupt journal blocks publication and preserves old payload',t=>{
 const {dest,stage,doc}=fixture(t);
 fs.writeFileSync(M.journal(dest),'{broken');
 assert.throws(()=>M.publish(stage,dest,doc));
 assert.equal(fs.readFileSync(dest,'utf8'),'old snapshot');
 assert.ok(fs.existsSync(M.journal(dest)));
});
test('journal recovery refuses unrelated destination modification',t=>{
 const {dest,stage,doc}=fixture(t);
 assert.throws(()=>M.publish(stage,dest,doc,{step:n=>{if(n==='manifest')throw Object.assign(Error('crash'),{simulateCrash:true});}}));
 fs.writeFileSync(dest,'unrelated');
 assert.throws(()=>M.recover(dest),/journal|SHA-256/);
 assert.equal(fs.readFileSync(dest,'utf8'),'unrelated');
 assert.ok(fs.existsSync(M.journal(dest)));
});

test('directory unavailable during publication: keep journal and recover after reconnect',t=>{
 const {dest,stage,doc}=fixture(t),dir=path.dirname(dest),offline=dir+'-offline';
 try {
  assert.throws(()=>M.publish(stage,dest,doc,{step:n=>{if(n==='manifest'){fs.renameSync(dir,offline);throw Object.assign(Error('device unavailable'),{code:'EIO'});}}}),/device unavailable/);
  assert.equal(fs.existsSync(dir),false);
  assert.ok(fs.existsSync(path.join(offline,path.basename(M.journal(dest)))));
 } finally {if(fs.existsSync(offline))fs.renameSync(offline,dir);}
 assert.equal(M.recover(dest).committed,false);
 assert.equal(fs.readFileSync(dest,'utf8'),'old snapshot');assert.ok(M.verify(dest,binding));
});
test('missing rollback copy blocks recovery without discarding journal',t=>{
 const {dest,stage,doc}=fixture(t);
 assert.throws(()=>M.publish(stage,dest,doc,{step:n=>{if(n==='manifest')throw Object.assign(Error('crash'),{simulateCrash:true});}}));
 const j=JSON.parse(fs.readFileSync(M.journal(dest),'utf8'));
 const saved=M.sidecar(dest)+'.previous-'+j.token,bytes=fs.readFileSync(saved);
 fs.unlinkSync(saved);
 assert.throws(()=>M.recover(dest),/SHA-256/);
 assert.ok(fs.existsSync(M.journal(dest)));assert.equal(fs.readFileSync(dest,'utf8'),'old snapshot');
 fs.writeFileSync(saved,bytes);
 assert.equal(M.recover(dest).committed,false);assert.ok(M.verify(dest,binding));
});

 // A separate process exits abruptly, without unwinding JS or running cleanup.
for(const phase of ['journal','manifest','payload'])test('backup abrupt process termination at '+phase,t=>{
 const {dest,stage,doc}=fixture(t);
 const child=require('node:child_process').spawnSync(process.execPath,['-e',
  "const M=require(process.argv[1]);const [stage,dest,doc,phase]=process.argv.slice(2);M.publish(stage,dest,JSON.parse(doc),{step:n=>{if(n===phase)process.exit(77);}});",
  require.resolve('../src/backup-manifest'),stage,dest,JSON.stringify(doc),phase],{timeout:15000,encoding:'utf8'});
 assert.equal(child.error,undefined);
 assert.equal(child.status,77,child.stderr);
 assert.ok(fs.existsSync(M.journal(dest)));
 assert.equal(M.recover(dest).committed,phase==='payload');
 assert.equal(fs.readFileSync(dest,'utf8'),phase==='payload'?'new snapshot':'old snapshot');
 assert.ok(M.verify(dest,binding));
 assert.deepEqual(M.recover(dest),{recovered:false});
});

for(const phase of ['journal','manifest','payload'])test('backup external kill at '+phase,{timeout:30000},async t=>{
 const {dest,stage,doc}=fixture(t);
 const {spawn}=require('node:child_process');
 const child=spawn(process.execPath,['-e',
  "const M=require(process.argv[1]);const [stage,dest,doc,phase]=process.argv.slice(2);M.publish(stage,dest,JSON.parse(doc),{step:n=>{if(n===phase){require('node:fs').writeSync(1,'READY\\n');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0);}}});",
  require.resolve('../src/backup-manifest'),stage,dest,JSON.stringify(doc),phase],{stdio:['ignore','pipe','pipe']});
 let output='',errors='';
 const closed=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({code,signal}));});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');await closed.catch(()=>{});});
 child.stderr.on('data',b=>{errors+=b;});
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Child did not reach phase '+phase+': '+errors)),10000);
  child.stdout.on('data',b=>{output+=b;if(output.includes('READY')){clearTimeout(timer);resolve();}});
  closed.then(()=>{clearTimeout(timer);reject(Error('Child exited before kill: '+errors));},e=>{clearTimeout(timer);reject(e);});
 });
 assert.equal(child.kill('SIGKILL'),true);
 const result=await closed;
 assert.equal(result.signal,'SIGKILL');
 assert.ok(fs.existsSync(M.journal(dest)));
 assert.equal(M.recover(dest).committed,phase==='payload');
 assert.equal(fs.readFileSync(dest,'utf8'),phase==='payload'?'new snapshot':'old snapshot');
 assert.ok(M.verify(dest,binding));
 assert.deepEqual(M.recover(dest),{recovered:false});
});
