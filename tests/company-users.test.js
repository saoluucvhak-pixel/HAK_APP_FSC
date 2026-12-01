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
