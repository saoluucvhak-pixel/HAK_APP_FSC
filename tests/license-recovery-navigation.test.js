'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const DsCongTy = require('../src/congty-ds');
const CongTyGp = require('../src/congtygp');
const CompanyAccount = require('../src/company-account');

function fixture(t, win) {
  const mst = '4001234567';
  const item = {mst, licenseFile: DsCongTy.tenFileGiayPhep(mst)};
  const ds = {items: [item]};
  t.mock.method(DsCongTy, 'docDs', () => ds);
  t.mock.method(CongTyGp, 'docDuLieu', () => ({marker: mst}));
  const account = {mode: 'account', unlocked: false};
  t.mock.method(CompanyAccount, 'openCompanyAccount', () => account);
  const ipcPath = require.resolve('../src/ipc/license-ipc');
  const load = Module._load;
  const mock = t.mock.method(Module, '_load', function (request, ...args) {
    if (request === 'electron') return {app: {getPath: () => process.cwd()}};
    return load.call(this, request, ...args);
  });
  delete require.cache[ipcPath];
  t.after(() => { delete require.cache[ipcPath]; });
  const register = require(ipcPath);
  mock.mock.restore();
  const before = {
    manChon: true, license: {}, congTyDangDung: '4000000001',
    localAccount: {}, accountScope: '4000000001', recoveryOnly: null, renewal: {}
  };
  const gp = {kiemTra: async () => {}, status: () => ({code: 'EXPIRED'})};
  const chinh = {
    ...before, win, dangDoi: false, installAdmin: {unlocked: true},
    makeLicense: () => gp,
    clearAccountSession() { this.localAccount = null; this.accountScope = null; }
  };
  const handlers = new Map();
  register(chinh, {
    handle: (name, handler) => handlers.set(name, handler),
    forbidden: () => ({ok: false, code: 'FORBIDDEN'})
  });
  const recover = () => handlers.get('congty:recovery')({}, mst);
  function assertRestored() {
    for (const [key, value] of Object.entries(before)) assert.equal(chinh[key], value, key);
    assert.equal(chinh.installAdmin.unlocked, true);
    assert.equal(chinh.dangDoi, false);
  }
  const resetBack = () => handlers.get('account:resetBack')();
  return {recover, resetBack, assertRestored, chinh, account, gp, mst};
}

test('congty:recovery waits for loadFile and rolls back if navigation rejects', async t => {
  let started, reject;
  const loading = new Promise(resolve => { started = resolve; });
  const win = {isDestroyed: () => false, loadFile(file) {
    assert.equal(path.basename(file), 'account.html');
    return new Promise((_, fail) => { reject = fail; started(); });
  }};
  const {recover, resetBack, assertRestored, chinh, account, gp, mst} = fixture(t, win);
  const pending = recover();
  await loading;
  assert.equal(chinh.dangDoi, true);
  assert.equal(chinh.localAccount, account);
  assert.equal(chinh.license, gp);
  assert.equal(chinh.recoveryOnly.mst, mst);
  assert.deepEqual(await recover(), {ok: false, code: 'FORBIDDEN'});
  assert.deepEqual(resetBack(), {ok: false, code: 'FORBIDDEN'});
  reject(Error('ERR_FILE_NOT_FOUND'));
  assert.deepEqual(await pending, {ok: false, error: 'ERR_FILE_NOT_FOUND'});
  assertRestored();
  win.loadFile = async () => {};
  assert.deepEqual(await recover(), {ok: true});
  assert.equal(chinh.manChon, false);
  assert.equal(chinh.accountScope, mst);
  assert.equal(chinh.dangDoi, false);
});

test('congty:recovery keeps launcher state if the window is closed before or during load', async t => {
  let closed = true, loads = 0;
  const win = {isDestroyed: () => closed, async loadFile() { loads++; closed = true; }};
  const {recover, assertRestored} = fixture(t, win);
  assert.deepEqual(await recover(), {ok: false, error: 'Cửa sổ khôi phục đã đóng.'});
  assert.equal(loads, 0);
  assertRestored();
  closed = false;
  assert.deepEqual(await recover(), {ok: false, error: 'Cửa sổ khôi phục đã đóng.'});
  assert.equal(loads, 1);
  assertRestored();
});

test('congty:recovery does not navigate a replacement window after license verification', async t => {
  const win = {isDestroyed: () => false, async loadFile() { assert.fail('unexpected navigation'); }};
  const {recover, assertRestored, chinh, gp} = fixture(t, win);
  gp.kiemTra = async () => { chinh.win = {...win}; };
  assert.deepEqual(await recover(), {ok: false, error: 'Cửa sổ khôi phục đã đóng.'});
  assertRestored();
});
