'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {GoogleAuth} = require('../src/google-auth');
const fakeSafe = {
  isEncryptionAvailable: () => true,
  encryptString: s => Buffer.from(s),
  decryptString: b => b.toString()
};
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-google-session-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const ctx = {product:'com.hakgroup.hakqn', installation:dir,
    companyId:'4001234567', databaseId:'db-a', accountId:'owner:a'};
  const make = (patch = {}, opts = {}) => new GoogleAuth({
    dir, context:{...ctx,...patch}, safeStorage:fakeSafe,
    env:{HAKQN_GOOGLE_CLIENT_ID:'fixture-client'},
    fetch:async () => { throw Error('Unexpected provider call'); }, ...opts
  });
  return {make};
}

test('failed logout blocks current and reopened account; retry affects only that account', async t => {
  const {make} = fixture(t);
  const a = make(), b = make({accountId:'member:b'});
  assert.equal(a.saveRefresh('fixture-a'), true);
  assert.equal(b.saveRefresh('fixture-b'), true);
  a.mem = {access:'fixture-access', refresh:'fixture-a', exp:Date.now()+60000};
  const original = fs.readFileSync(a.tokenFile);
  const unlink = fs.unlinkSync;
  const mock = t.mock.method(fs, 'unlinkSync', file => {
    if (file === a.tokenFile) throw Object.assign(Error('locked fixture'), {code:'EPERM'});
    return unlink(file);
  });
  assert.throws(() => a.logout(), {code:'token_storage'});
  assert.equal(a.mem, null);
  assert.equal(fs.existsSync(a.logoutFile), true);
  assert.deepEqual(fs.readFileSync(a.tokenFile), original);
  for (const instance of [a, make()]) {
    assert.equal(instance.status().signedIn, false);
    assert.equal(instance.status().logoutPending, true);
    assert.equal(instance.loadRefresh(), null);
    assert.equal(instance.saveRefresh('must-not-write'), false);
    await assert.rejects(instance.accessToken(), {code:'token_storage'});
    await assert.rejects(instance.login(), {code:'token_storage'});
  }
  b.resumeAllowed = true;   // mô phỏng đăng nhập Google thành công trong tiến trình này
  assert.equal(b.loadRefresh(), 'fixture-b');
  mock.mock.restore();
  const reopened = make();
  assert.equal(reopened.logout().signedIn, false);
  assert.equal(fs.existsSync(a.tokenFile), false);
  assert.equal(fs.existsSync(a.logoutFile), false);
  assert.equal(make().loadRefresh(), null);
  assert.equal(b.loadRefresh(), 'fixture-b');
});

test('stale session cannot delete a token written by replacement session', t => {
  const {make} = fixture(t);
  const old = make();
  old.saveRefresh('fixture-old');
  old.abort();
  const replacement = make();
  replacement.saveRefresh('fixture-new');
  replacement.resumeAllowed = true;   // mô phỏng đăng nhập trong tiến trình này
  assert.throws(() => old.logout(), {code:'aborted'});
  assert.equal(replacement.loadRefresh(), 'fixture-new');
});

test('failed logout invalidates a late token exchange before it repopulates memory', async t => {
  const {make} = fixture(t);
  let finish, started;
  const requested = new Promise(resolve => { started = resolve; });
  const a = make({}, {fetch:async () => {
    started();
    return new Promise(resolve => { finish = resolve; });
  }});
  a.saveRefresh('fixture-refresh');
  a.resumeAllowed = true;   // mô phỏng đăng nhập trong tiến trình này
  const pending = a.accessToken(true);
  await requested;
  const unlink = fs.unlinkSync;
  const mock = t.mock.method(fs, 'unlinkSync', file => {
    if (file === a.tokenFile) throw Object.assign(Error('locked fixture'), {code:'EPERM'});
    return unlink(file);
  });
  assert.throws(() => a.logout(), {code:'token_storage'});
  finish({ok:true,status:200,json:async()=>({access_token:'late-fixture',expires_in:3600})});
  await assert.rejects(pending, {code:'aborted'});
  assert.equal(a.mem, null);
  assert.equal(a.status().logoutPending, true);
  mock.mock.restore();
  a.logout();
  assert.equal(make().loadRefresh(), null);
});

test('logout is idempotent when scoped token already absent', t => {
  const {make} = fixture(t);
  const a = make();
  assert.equal(a.logout().signedIn, false);
  assert.equal(a.logout().signedIn, false);
  assert.equal(fs.existsSync(a.logoutFile), false);
});

test('không ghi được dấu chặn VÀ không xóa được token: báo lỗi, phiên hiện tại vẫn bị chặn, token còn lại', async t => {
  const {make} = fixture(t);
  const a = make();
  a.saveRefresh('fixture-a');
  const write = fs.writeFileSync, unlink = fs.unlinkSync;
  const mW = t.mock.method(fs, 'writeFileSync', (file,...args) => {
    if (file === a.logoutFile) throw Object.assign(Error('no space fixture'), {code:'ENOSPC'});
    return write(file,...args);
  });
  const mU = t.mock.method(fs, 'unlinkSync', (file,...args) => {
    if (file === a.tokenFile) throw Object.assign(Error('locked fixture'), {code:'EPERM'});
    return unlink(file,...args);
  });
  assert.throws(() => a.logout(), {code:'token_storage'});
  assert.equal(a.status().logoutPending, true);
  assert.equal(a.loadRefresh(), null);
  await assert.rejects(a.accessToken(), {code:'token_storage'});
  assert.equal(fs.existsSync(a.tokenFile), true);
  mW.mock.restore(); mU.mock.restore();
  a.logout();
  assert.equal(make().loadRefresh(), null);
});

test('pending marker left after token deletion blocks login until cleanup succeeds', async t => {
  const {make} = fixture(t);
  const a = make();
  a.saveRefresh('fixture-a');
  const unlink = fs.unlinkSync;
  const mock = t.mock.method(fs, 'unlinkSync', file => {
    if (file === a.logoutFile) throw Object.assign(Error('locked marker fixture'), {code:'EPERM'});
    return unlink(file);
  });
  assert.throws(() => a.logout(), {code:'token_storage'});
  assert.equal(fs.existsSync(a.tokenFile), false);
  const b = make();
  assert.equal(b.status().logoutPending, true);
  await assert.rejects(b.login(), {code:'token_storage'});
  mock.mock.restore();
  assert.equal(b.logout().signedIn, false);
  assert.equal(fs.existsSync(b.logoutFile), false);
});

test('không ghi được dấu chặn nhưng xóa được token: đăng xuất thành công và mở lại app không nạp phiên cũ', t => {
  const {make} = fixture(t);
  const a = make();
  a.saveRefresh('fixture-a');
  const write = fs.writeFileSync;
  const mW = t.mock.method(fs, 'writeFileSync', (file, ...args) => {
    if (file === a.logoutFile) throw Object.assign(Error('no space fixture'), {code: 'ENOSPC'});
    return write(file, ...args);
  });
  assert.doesNotThrow(() => a.logout());
  assert.equal(fs.existsSync(a.tokenFile), false, 'token đã bị xóa');
  mW.mock.restore();
  assert.equal(make().loadRefresh(), null, 'mở lại không nạp phiên cũ');
});

test('không ghi được dấu chặn VÀ không xóa được token: sau khi mở lại app không nạp lại phiên cũ', t => {
  const {make} = fixture(t);
  const a = make();
  a.saveRefresh('fixture-a');
  const write = fs.writeFileSync, unlink = fs.unlinkSync;
  const mW = t.mock.method(fs, 'writeFileSync', (file, ...args) => {
    if (file === a.logoutFile) throw Object.assign(Error('no space fixture'), {code: 'ENOSPC'});
    return write(file, ...args);
  });
  const mU = t.mock.method(fs, 'unlinkSync', (file, ...args) => {
    if (file === a.tokenFile) throw Object.assign(Error('locked fixture'), {code: 'EPERM'});
    return unlink(file, ...args);
  });
  assert.throws(() => a.logout(), {code: 'token_storage'});
  mW.mock.restore(); mU.mock.restore();
  assert.equal(make().loadRefresh(), null, 'phiên cũ không được nạp sau khi mở lại');
  assert.equal(make().status().signedIn, false);
});

test('mở lại app không tự nối lại phiên Google: token đã lưu không được nạp cho tới khi đăng nhập Google trong tiến trình này', t => {
  const {make} = fixture(t);
  const a = make();
  a.saveRefresh('fixture-a');
  assert.equal(make().loadRefresh(), null, 'instance mới sau khi mở lại không nạp token');
  assert.equal(make().status().signedIn, false);
  assert.equal(fs.existsSync(a.tokenFile), true, 'token vẫn có trên đĩa, chỉ không được nạp tự động');
});

test('kho phiên không ghi, xóa hay làm rỗng được (ghi dấu, xóa, cắt đều lỗi): mở lại app không nạp phiên cũ', t => {
  const {make} = fixture(t);
  const a = make();
  a.saveRefresh('fixture-a');
  a.resumeAllowed = true;
  const write = fs.writeFileSync, unlink = fs.unlinkSync, trunc = fs.truncateSync;
  const mW = t.mock.method(fs, 'writeFileSync', (file, ...args) => { if (file === a.logoutFile) throw Object.assign(Error('no space fixture'), {code:'ENOSPC'}); return write(file, ...args); });
  const mU = t.mock.method(fs, 'unlinkSync', (file, ...args) => { if (file === a.tokenFile) throw Object.assign(Error('locked fixture'), {code:'EPERM'}); return unlink(file, ...args); });
  const mT = t.mock.method(fs, 'truncateSync', (file, ...args) => { if (file === a.tokenFile) throw Object.assign(Error('locked fixture'), {code:'EPERM'}); return trunc(file, ...args); });
  assert.throws(() => a.logout(), {code:'token_storage'});
  mW.mock.restore(); mU.mock.restore(); mT.mock.restore();
  const reopened = make();
  assert.equal(reopened.loadRefresh(), null, 'không nạp phiên cũ sau khi mở lại');
  assert.equal(reopened.status().signedIn, false);
  assert.equal(reopened.status().logoutPending === undefined || reopened.status().logoutPending === true, true);
});
