'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const J=require('../src/company-journal');
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hak-journal-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const write=(n,s)=>fs.writeFileSync(path.join(dir,n),s);
  const read=n=>fs.readFileSync(path.join(dir,n),'utf8');
  write('companies.json','{"active":"4001234567"}');
  write('settings.json','{"dataDir":"old"}');
  return {dir,write,read};
}
test('interrupted company transaction restores both exact snapshots',t=>{
  for(const step of [0,1,2]){
    const f=fixture(t);
    J.begin(f.dir,'0309999999');
    if(step>=1)f.write('companies.json','{"active":"0309999999"}');
    if(step>=2)f.write('settings.json','{"dataDir":"new"}');
    assert.equal(J.rollback(f.dir),true);
    assert.equal(f.read('companies.json'),'{"active":"4001234567"}');
    assert.equal(f.read('settings.json'),'{"dataDir":"old"}');
    assert.equal(J.rollback(f.dir),false);
  }
});
test('successful commit keeps new configuration and prevents later rollback',t=>{
  const f=fixture(t);
  J.begin(f.dir,'0309999999');
  assert.throws(()=>J.begin(f.dir,'4001234567'),/Unresolved/);
  f.write('companies.json','{"active":"0309999999"}');
  f.write('settings.json','{"dataDir":"new"}');
  J.commit(f.dir);
  assert.equal(J.rollback(f.dir),false);
  assert.equal(f.read('settings.json'),'{"dataDir":"new"}');
});
test('rollback removes only configuration absent before transaction',t=>{
  const f=fixture(t);
  fs.unlinkSync(path.join(f.dir,'settings.json'));
  f.write('hakqn.sqlite','unchanged');
  J.begin(f.dir,'0309999999');
  f.write('settings.json','new');
  J.rollback(f.dir);
  assert.equal(fs.existsSync(path.join(f.dir,'settings.json')),false);
  assert.equal(f.read('hakqn.sqlite'),'unchanged');
});
test('corrupt journal refuses recovery without changing configuration',t=>{
  const f=fixture(t);
  J.begin(f.dir,'0309999999');
  const j=JSON.parse(f.read(J.FILE));
  j.body+=' ';
  f.write(J.FILE,JSON.stringify(j));
  assert.throws(()=>J.rollback(f.dir),/checksum/);
  assert.equal(f.read('settings.json'),'{"dataDir":"old"}');
  assert.equal(fs.existsSync(path.join(f.dir,J.FILE)),true);
});
