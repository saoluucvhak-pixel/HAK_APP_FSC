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
