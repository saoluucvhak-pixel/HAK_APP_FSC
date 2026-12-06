'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {spawn,spawnSync}=require('node:child_process');
const Database=require('better-sqlite3');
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

for (const [phase, name] of ['before-journal','journal','license','registry','settings','committed'].entries()) {
  test('company registration survives abrupt termination at '+name,{timeout:30000},async t=>{
    const f=fixture(t);
    const target='license-0309999999.haklic';
    const pending='license-moi.haklic';
    const source=path.join(f.dir,'hakqn.sqlite');
    const db=new Database(source);
    db.exec('CREATE TABLE owner(mst TEXT); INSERT INTO owner VALUES (\'4001234567\')');
    db.close();
    const original=fs.readFileSync(source);
    f.write(pending,'pending request');
    f.write('license-4001234567.haklic','other company');
    const registryBefore=f.read('companies.json');
    const settingsBefore=f.read('settings.json');
    const registryAfter='{"active":"0309999999"}';
    const settingsAfter='{"dataDir":"new"}';
    const child=spawn(process.execPath,['-e',`
      const fs=require('node:fs');
      const path=require('node:path');
      const J=require(process.argv[1]);
      const [dir,phase,target,registry,settings]=process.argv.slice(2);
      if (phase>=1) J.begin(dir,'0309999999',{includeLicense:true});
      if (phase>=2) fs.writeFileSync(path.join(dir,target),'new license');
      if (phase>=3) fs.writeFileSync(path.join(dir,'companies.json'),registry);
      if (phase>=4) fs.writeFileSync(path.join(dir,'settings.json'),settings);
      if (phase>=5) J.commit(dir);
      fs.writeSync(1,'READY\\n');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0);
    `,require.resolve('../src/company-journal'),f.dir,String(phase),target,registryAfter,settingsAfter],
      {stdio:['ignore','pipe','inherit']});
    const closed=new Promise((resolve,reject)=>{
      child.once('error',reject);
      child.once('close',(_code,signal)=>resolve(signal));
    });
    let timer;
    try {
      await Promise.race([
        new Promise((resolve,reject)=>{
          timer=setTimeout(()=>reject(Error('Registration timed out before phase '+name)),10000);
          child.stdout.once('data',b=>{
            if (b.toString().includes('READY')) resolve();
          });
        }),
        closed.then(()=>{throw Error('Registration failed before phase '+name);})
      ]);
      assert.equal(child.kill('SIGKILL'),true);
      assert.equal(await closed,'SIGKILL');
    } finally {
      clearTimeout(timer);
      if (child.exitCode===null&&child.signalCode===null) child.kill('SIGKILL');
      await closed.catch(()=>{});
    }
    const recover=()=>{
      const result=spawnSync(process.execPath,['-e','console.log(require(process.argv[1]).rollback(process.argv[2]))',
        require.resolve('../src/company-journal'),f.dir],{encoding:'utf8',timeout:10000});
      assert.equal(result.status,0,result.stderr||result.error?.message);
      return result.stdout.trim();
    };
    assert.equal(recover(),String(phase>0&&name!=='committed'));
    assert.equal(recover(),'false');
    const committed=name==='committed';
    assert.equal(f.read('companies.json'),committed?registryAfter:registryBefore);
    assert.equal(f.read('settings.json'),committed?settingsAfter:settingsBefore);
    assert.equal(fs.existsSync(path.join(f.dir,target)),committed);
    if (committed) assert.equal(f.read(target),'new license');
    assert.equal(f.read(pending),'pending request');
    assert.equal(f.read('license-4001234567.haklic'),'other company');
    assert.deepEqual(fs.readFileSync(source),original);
    assert.equal(fs.existsSync(path.join(f.dir,J.FILE)),false);
  });
}
