'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {CompanyUsers} = require('../src/company-users');
function profile(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'hak-users-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
const credentials = {user:'NhanVien',role:'entry',password:'Test-password-A',confirm:'Test-password-A'};
test('company user lifecycle: authorization, persistence, roles, locking and passwords', async t=>{
  const dir=profile(t), users=new CompanyUsers(dir);
  assert.equal((await users.add('entry',credentials,'owner')).ok,false);
  assert.equal((await users.add('admin',{...credentials,user:'OWNER'},'owner')).ok,false);
  assert.equal((await users.add('admin',credentials,'owner')).ok,true);
  assert.equal((await users.add('admin',{...credentials,user:'nhanvien'},'owner')).ok,false);
  assert.deepEqual(users.list().users,[{user:'NhanVien',role:'entry',disabled:false}]);
  const reopened=new CompanyUsers(dir);
  assert.equal((await reopened.authenticate(credentials)).role,'entry');
  assert.equal(reopened.setRole('view','NhanVien','admin').ok,false);
  assert.equal(reopened.setRole('admin','NhanVien','view').ok,true);
  assert.equal((await reopened.authenticate(credentials)).role,'view');
  assert.equal(reopened.setDisabled('admin','NhanVien',true).ok,true);
  assert.equal((await reopened.authenticate(credentials)).ok,false);
  assert.equal(reopened.setDisabled('admin','NhanVien',false).ok,true);
  assert.equal((await reopened.changePassword('admin','NhanVien',{password:'Test-password-B',confirm:'Test-password-B'})).ok,true);
  assert.equal((await reopened.authenticate(credentials)).ok,false);
  assert.equal((await reopened.authenticate({...credentials,password:'Test-password-B'})).ok,true);
  const other=new CompanyUsers(path.join(dir,'other-company'));
  assert.deepEqual(other.list().users,[]);
  assert.equal((await other.authenticate(credentials)).ok,false);
  assert.equal(JSON.stringify(reopened.list()).includes('hash'),false);
});
test('failed authentication is throttled, including unknown names',async t=>{
  let now=100000;
  const users=new CompanyUsers(profile(t),{now:()=>now});
  for(let i=0;i<5;i++) assert.equal((await users.authenticate({user:'unknown',password:'Test-password-A'})).ok,false);
  assert.match((await users.authenticate(credentials)).error,/30 giây/);
  now+=30001;
  assert.doesNotMatch((await users.authenticate(credentials)).error,/30 giây/);
});
test('malformed registry fails closed rather than overwriting existing file',async t=>{
  const dir=profile(t), file=path.join(dir,'company-users.json');
  fs.writeFileSync(file,'{"version":1,"users":[{}]}');
  const users=new CompanyUsers(dir);
  assert.equal(users.list().ok,false);
  assert.equal((await users.add('admin',credentials,'owner')).ok,false);
  assert.equal(fs.readFileSync(file,'utf8'),'{"version":1,"users":[{}]}');
});

test('company user lockout and partial failure count survive restart', async t=>{
  const dir=profile(t);
  let now=100000;
  const opts={now:()=>now};
  const users=new CompanyUsers(dir,opts);
  assert.equal((await users.add('admin',credentials,'owner')).ok,true);
  const wrong={user:credentials.user,password:'Wrong-password'};
  for(let i=0;i<4;i++) assert.equal((await users.authenticate(wrong)).ok,false);
  const reopened=new CompanyUsers(dir,opts);
  assert.equal((await reopened.authenticate(wrong)).ok,false);
  const locked=new CompanyUsers(dir,opts);
  assert.match((await locked.authenticate(credentials)).error,/30 giây/);
  now+=30001;
  assert.equal((await locked.authenticate(credentials)).ok,true);
  assert.equal((await new CompanyUsers(dir,opts).authenticate(credentials)).ok,true);
  assert.equal(JSON.stringify(locked.list()).includes('retryAt'),false);
});
test('legacy company user registry without lockout remains readable', t=>{
  const dir=profile(t);
  fs.writeFileSync(path.join(dir,'company-users.json'),'{"version":1,"users":[]}');
  assert.deepEqual(new CompanyUsers(dir).list(),{ok:true,users:[]});
});
test('malformed persisted lockout fails closed',async t=>{
  const dir=profile(t), file=path.join(dir,'company-users.json');
  const raw='{"version":1,"users":[],"lockout":{"failures":-1,"retryAt":0}}';
  fs.writeFileSync(file,raw);
  const users=new CompanyUsers(dir);
  assert.equal(users.list().ok,false);
  assert.equal((await users.authenticate(credentials)).ok,false);
  assert.equal(fs.readFileSync(file,'utf8'),raw);
});

test('failed login cannot remain available when throttling state fails to persist',async t=>{
  const users=new CompanyUsers(profile(t));
  users.persist=()=>{throw Error('write failed');};
  assert.equal((await users.authenticate(credentials)).ok,false);
  assert.equal(users.list().ok,false);
});

test('known company member lockout is isolated, durable and not cleared by another member',async t=>{
  const dir=profile(t); let now=100000; const opts={now:()=>now};
  const a=new CompanyUsers(dir,opts), other={...credentials,user:'OtherMember'};
  assert.equal((await a.add('admin',credentials,'owner')).ok,true);
  assert.equal((await a.add('admin',other,'owner')).ok,true);
  for(let i=0;i<5;i++) assert.equal((await a.authenticate({...credentials,password:'Wrong-password'})).ok,false);
  const b=new CompanyUsers(dir,opts);
  assert.equal((await b.authenticate(other)).ok,true);
  assert.match((await b.authenticate(credentials)).error,/30 giây/);
  now+=30001;
  assert.equal((await new CompanyUsers(dir,opts).authenticate(credentials)).ok,true);
});
