'use strict';
/* import:apply, lot:apply, bk:restore, bk:restoreOwner, bk:restoreForest phải đi qua afterAutoBackup:
 * chờ hàng đợi tự sao lưu xong, kiểm phiên/giấy phép rồi mới ghi; bị chặn thì KHÔNG ghi; chỉ ghi đúng một lần. */
const assert = require('node:assert/strict');
const test = require('node:test');
const Module = require('node:module');
const KhoSaoLuu = require('../src/khosaoluu');
const CongTyGp = require('../src/congtygp');
const LoRung = require('../src/lorung');

const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return {promise, resolve, reject}; };
const tick = () => new Promise(r => setImmediate(r));

const CASES = [
  {name: 'import:apply', args: [{congTy: ''}, 'overwrite', {}], write: 'applyImport'},
  {name: 'lot:apply', args: ['{}', 'ghi'], write: 'applyLot'},
  {name: 'bk:restore', args: ['a.sqlite', false], write: 'khoiPhuc'},
  {name: 'bk:restoreOwner', args: ['a.sqlite', 'O1', 'overwrite'], write: 'khoiPhucChuRong'},
  {name: 'bk:restoreForest', args: ['a.sqlite', 'O1', 'F1', 'overwrite'], write: 'khoiPhucLoRungTuBanSao'}
];

function fixture(t) {
  const calls = {}, handlers = new Map(), failures = new Set();
  const count = n => { calls[n] = (calls[n] || 0) + 1; if (failures.has(n)) throw new Error('lỗi ' + n); };
  const load = Module._load;
  const mockLoad = t.mock.method(Module, '_load', function (request, ...a) {
    if (request === 'electron') return {app: {getPath: () => '', isPackaged: true}, dialog: {}};
    return load.call(this, request, ...a);
  });
  t.mock.method(CongTyGp, 'docTuDb', () => ({}));
  t.mock.method(LoRung, 'parsePackage', () => ({ok: true, pkg: {}}));
  t.mock.method(KhoSaoLuu, 'timTrongKho', (d, f) => ({file: f, name: f, dinhDang: 'sqlite'}));
  t.mock.method(KhoSaoLuu, 'khoiPhuc', () => { count('khoiPhuc'); return {}; });
  t.mock.method(KhoSaoLuu, 'khoiPhucChuRong', () => { count('khoiPhucChuRong'); return {ten: 'x'}; });
  t.mock.method(KhoSaoLuu, 'khoiPhucLoRungTuBanSao', () => { count('khoiPhucLoRungTuBanSao'); return {maRung: 'x'}; });
  const chinh = {
    sessionUnlocked: () => true, licenseOk: () => true, licenseDenied: () => ({ok: false, code: 'LICENSE'}),
    afterReloc: fn => fn, checkModel() {}, log() {}, loc: {}, congTyDangDung: '',
    lechDuLieuNgoaiCongTy: () => '', lechFileNgoaiCongTy: () => '',
    wrap: fn => () => { try { return {ok: true, ...fn()}; } catch (err) { return {ok: false, error: err.message}; } },
    auditKhoa: r => r,
    store: {
      db: {}, rev: 1, load: () => ({}),
      applyImport() { count('applyImport'); return {}; },
      applyLot() { count('applyLot'); return {}; }
    }
  };
  const ipc = {handle: (n, h) => handlers.set(n, h), on() {}, forbidden: () => ({ok: false}), fromMainFrame: () => true};
  try {
    require('../src/ipc/backup-ipc')(chinh, ipc);
    require('../src/ipc/data-ipc')(chinh, ipc);
  } finally { mockLoad.mock.restore(); }
  return {chinh, calls, failures, call: (n, ...a) => handlers.get(n)({}, ...a)};
}

for (const c of CASES) {
  test(c.name + ': chờ tự sao lưu đang chạy rồi ghi đúng một lần', async t => {
    const {chinh, calls, call} = fixture(t);
    const bk = deferred();
    chinh.autoBkP = bk.promise;
    const p = call(c.name, ...c.args);
    await tick();
    assert.equal(calls[c.write] || 0, 0, 'chưa được ghi khi tự sao lưu còn chạy');
    chinh.autoBkP = null; bk.resolve();
    const r = await p;
    assert.equal(r.ok, true);
    assert.equal(calls[c.write], 1);
  });

  test(c.name + ': tự sao lưu lỗi (reject) không phá thao tác', async t => {
    const {chinh, calls, call} = fixture(t);
    const bk = deferred();
    chinh.autoBkP = bk.promise;
    const p = call(c.name, ...c.args);
    chinh.autoBkP = null; bk.reject(new Error('sao lưu hỏng'));
    assert.equal((await p).ok, true);
    assert.equal(calls[c.write], 1);
  });

  test(c.name + ': phiên đổi hoặc giấy phép hỏng trong lúc chờ thì không ghi', async t => {
    const {chinh, calls, call} = fixture(t);
    const bk = deferred();
    chinh.autoBkP = bk.promise;
    const p = call(c.name, ...c.args);
    chinh.localAccount = {};
    chinh.autoBkP = null; bk.resolve();
    assert.equal((await p).code, 'ACCOUNT_LOCKED');
    for (const [mutate, code] of [
      [() => { chinh.licenseOk = () => false; }, 'LICENSE'],
      [() => { chinh.licenseOk = () => true; chinh.relocating = true; }, 'DANG_BAN']
    ]) {
      const q = deferred();
      chinh.autoBkP = q.promise;
      const w = call(c.name, ...c.args);
      mutate();
      chinh.autoBkP = null; q.resolve();
      assert.equal((await w).code, code);
    }
    assert.equal(calls[c.write] || 0, 0);
  });

  test(c.name + ': thao tác lỗi trả ok:false, không gọi ghi lần hai', async t => {
    const {calls, failures, call} = fixture(t);
    failures.add(c.write);
    const r = await call(c.name, ...c.args);
    assert.equal(r.ok, false);
    assert.equal(calls[c.write], 1);
  });
}
