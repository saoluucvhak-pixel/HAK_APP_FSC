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

test('failure to persist denial marker is reported and current session stays blocked', async t => {
  const {make} = fixture(t);
  const a = make();
  a.saveRefresh('fixture-a');
  const write = fs.writeFileSync;
  const mock = t.mock.method(fs, 'writeFileSync', (file,...args) => {
    if (file === a.logoutFile) throw Object.assign(Error('no space fixture'), {code:'ENOSPC'});
    return write(file,...args);
  });
  assert.throws(() => a.logout(), {code:'token_storage'});
  assert.equal(a.status().logoutPending, true);
  assert.equal(a.loadRefresh(), null);
  await assert.rejects(a.accessToken(), {code:'token_storage'});
  assert.equal(fs.existsSync(a.tokenFile), true);
  mock.mock.restore();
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
