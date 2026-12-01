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

test('registration rollback restores exact license bytes and leaves other companies intact',t=>{
  const f=fixture(t), name='license-0309999999.haklic', other='license-4001234567.haklic';
  const original=Buffer.from([0,255,3,42]);
  fs.writeFileSync(path.join(f.dir,name),original);
  f.write(other,'other-company');
  J.begin(f.dir,'0309999999',{includeLicense:true});
  f.write(name,'replacement');
  f.write('companies.json','new-list');
  f.write('settings.json','new-settings');
  assert.equal(J.rollback(f.dir),true);
  assert.deepEqual(fs.readFileSync(path.join(f.dir,name)),original);
  assert.equal(f.read(other),'other-company');
  assert.equal(f.read('companies.json'),'{"active":"4001234567"}');
  assert.equal(f.read('settings.json'),'{"dataDir":"old"}');
});
test('failed registration removes newly created license but preserves SQLite and pending request',t=>{
  const f=fixture(t), name='license-0309999999.haklic';
  f.write('hakqn.sqlite','original-db');
  f.write('license-moi.haklic','pending');
  J.begin(f.dir,'0309999999',{includeLicense:true});
  f.write(name,'candidate');
  assert.equal(J.rollback(f.dir),true);
  assert.equal(fs.existsSync(path.join(f.dir,name)),false);
  assert.equal(f.read('hakqn.sqlite'),'original-db');
  assert.equal(f.read('license-moi.haklic'),'pending');
});
test('committed registration retains new license',t=>{
  const f=fixture(t), name='license-0309999999.haklic';
  J.begin(f.dir,'0309999999',{includeLicense:true});
  f.write(name,'candidate');
  J.commit(f.dir);
  assert.equal(J.rollback(f.dir),false);
  assert.equal(f.read(name),'candidate');
});

test('legacy migration interrupted after license copy restores pre-migration registry',t=>{
  const f=fixture(t), target='license-4001234567.haklic';
  fs.unlinkSync(path.join(f.dir,'companies.json'));
  const source=Buffer.from([0,255,42,128]);
  fs.writeFileSync(path.join(f.dir,'license.haklic'),source);
  f.write('local-account.json','legacy-account');
  f.write('hakqn.sqlite','legacy-db');
  J.begin(f.dir,'4001234567',{includeLicense:true});
  fs.copyFileSync(path.join(f.dir,'license.haklic'),path.join(f.dir,target),fs.constants.COPYFILE_EXCL);
  f.write('companies.json','{"active":"4001234567"}');
  assert.equal(J.rollback(f.dir),true);
  assert.equal(fs.existsSync(path.join(f.dir,target)),false);
  assert.equal(fs.existsSync(path.join(f.dir,'companies.json')),false);
  assert.deepEqual(fs.readFileSync(path.join(f.dir,'license.haklic')),source);
  assert.equal(f.read('local-account.json'),'legacy-account');
  assert.equal(f.read('hakqn.sqlite'),'legacy-db');
});
test('successful legacy migration retains both source and target licenses',t=>{
  const f=fixture(t), target='license-4001234567.haklic';
  f.write('license.haklic','legacy-license');
  J.begin(f.dir,'4001234567',{includeLicense:true});
  fs.copyFileSync(path.join(f.dir,'license.haklic'),path.join(f.dir,target),fs.constants.COPYFILE_EXCL);
  J.commit(f.dir);
  assert.equal(J.rollback(f.dir),false);
  assert.equal(f.read(target),f.read('license.haklic'));
});
