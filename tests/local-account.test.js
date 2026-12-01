'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {LocalAccount} = require('../src/local-account');

function profile(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-local-account-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  return dir;
}

test('hồ sơ cũ dùng trực tiếp và cấu hình tài khoản hỏng khóa ứng dụng', async t => {
  const dir = profile(t);
  assert.deepEqual(new LocalAccount(dir).status(), {mode: 'single', unlocked: true, protectedSingle: false});
  assert.deepEqual(new LocalAccount(dir, {requireSetup: true}).status(), {mode: 'setup', unlocked: false});
  fs.writeFileSync(path.join(dir, 'local-account.json'), '{"version":1,"mode":"account"}');
  const auth = new LocalAccount(dir);
  assert.deepEqual(auth.status(), {mode: 'unavailable', unlocked: false});
  assert.equal((await auth.request('create', {})).ok, false);
});

test('tạo tài khoản ghi một lần khi có yêu cầu đồng thời, thông tin trả về không có bản băm', async t => {
  const dir = profile(t);
  const auth = new LocalAccount(dir);
  const password = 'Mat-Khau-Kiem-Thu';
  const pending = auth.request('create', {user: 'người-dùng', password, confirm: password});
  assert.equal((await auth.request('create', {user: 'khac', password, confirm: password})).ok, false);
  assert.deepEqual(await pending, {ok: true, mode: 'account', unlocked: true, user: 'người-dùng'});
  const locked = new LocalAccount(dir);
  assert.deepEqual(locked.status(), {mode: 'account', unlocked: false});
  assert.equal((await locked.request('disable', {user: 'người-dùng', password})).ok, false);
});

test('switching to single mode preserves the administrator verifier and requires the correct password', async t => {
  const dir = profile(t);
  const auth = new LocalAccount(dir);
  const credentials = {user: 'admin', password: 'Mat-Khau-Kiem-Thu', confirm: 'Mat-Khau-Kiem-Thu'};
  assert.equal((await auth.request('create', credentials)).ok, true);
  const before = JSON.parse(fs.readFileSync(auth.file, 'utf8'));
  assert.equal((await auth.request('disable', {...credentials, password: 'incorrect'})).ok, false);
  assert.equal(auth.mode, 'account');
  assert.equal((await auth.request('disable', credentials)).ok, true);
  const reopened = new LocalAccount(dir, {requireSetup: true});
  assert.deepEqual(reopened.status(), {mode: 'single', unlocked: true, protectedSingle: true});
  assert.equal(reopened.record.hash, before.hash);
  assert.equal(reopened.record.salt, before.salt);
  assert.equal((await reopened.verifySingle(credentials)).ok, true);
});

test('local administrator failure count and lockout persist across restart', async t => {
  const dir=profile(t), credentials={user:'admin',password:'Test-password-A',confirm:'Test-password-A'};
  let now=100000;
  const opts={requireSetup:true,now:()=>now};
  const first=new LocalAccount(dir,opts);
  assert.equal((await first.request('create',credentials)).ok,true);
  const wrong={...credentials,password:'wrong-password'};
  const locked=new LocalAccount(dir,opts);
  for(let i=0;i<4;i++) assert.equal((await locked.request('login',wrong)).ok,false);
  const reopened=new LocalAccount(dir,opts);
  assert.equal((await reopened.request('login',wrong)).ok,false);
  const again=new LocalAccount(dir,opts);
  assert.match((await again.request('login',credentials)).error,/30 giây/);
  now+=30001;
  assert.equal((await again.request('login',credentials)).ok,true);
  assert.equal((await new LocalAccount(dir,opts).request('login',credentials)).ok,true);
});
test('local administrator invalid lockout fails closed without changing registry',t=>{
  const dir=profile(t), file=path.join(dir,'local-account.json');
  const raw='{"version":1,"mode":"single","lockout":{"failures":-1,"retryAt":0}}';
  fs.writeFileSync(file,raw);
  assert.equal(new LocalAccount(dir).mode,'unavailable');
  assert.equal(fs.readFileSync(file,'utf8'),raw);
});
test('local administrator rejects all auth in instance if failure persistence fails',async t=>{
  const dir=profile(t), credentials={user:'admin',password:'Test-password-A',confirm:'Test-password-A'};
  assert.equal((await new LocalAccount(dir).request('create',credentials)).ok,true);
  const account=new LocalAccount(dir);
  account.persist=()=>{throw Error('write failed');};
  assert.equal((await account.request('login',{...credentials,password:'wrong-password'})).ok,false);
  assert.equal(account.mode,'unavailable');
  assert.equal((await account.request('login',credentials)).ok,false);
});
