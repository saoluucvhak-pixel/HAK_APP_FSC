'use strict';
/* 3.9.10: nhánh "Phục hồi đặc biệt" của bk:restore (src/ipc/backup-ipc.js) đi tới KhoSaoLuu.commitRecovery:
 * chạy sau cổng afterAutoBackup, hỏi người dùng, kiểm lại phiên/quyền/hồ sơ công ty sau mỗi bước chờ, rồi mới ghi đúng một lần.
 * Bản 3.9.7 mới thử cổng với khoiPhuc (nhánh thường); file này phủ nhánh commitRecovery bằng mô phỏng, không mở SQLite thật. */
const assert = require('node:assert/strict');
const test = require('node:test');
const Module = require('node:module');
const KhoSaoLuu = require('../src/khosaoluu');
const CongTyGp = require('../src/congtygp');
const DsCongTy = require('../src/congty-ds');

const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return {promise, resolve, reject}; };
const tick = () => new Promise(r => setImmediate(r));
/* backup-ipc lấy dialog từ require('electron') một lần khi nạp module (bị cache giữa các test), nên hộp thoại mô phỏng chuyển tiếp tới fixture đang chạy */
let CUR = null;
const dialog = {showMessageBox: (...a) => CUR.showMessageBox(...a)};

function fixture(t, opt = {}) {
  const calls = {}, handlers = new Map(), S = {answer: 1, kind: opt.kind || 'different-uuid-confirmation-required', approve: {ok: true}, item: {id: 'c1', databaseId: 'T'}, onDialog: null, onApprove: null, commitThrows: null};
  const count = n => { calls[n] = (calls[n] || 0) + 1; };
  CUR = {showMessageBox: async () => { count('dialog'); if (S.onDialog) S.onDialog(); return {response: S.answer}; }};
  const load = Module._load;
  const mockLoad = t.mock.method(Module, '_load', function (request, ...a) {
    if (request === 'electron') return {app: {getPath: () => '', isPackaged: true}, dialog};
    return load.call(this, request, ...a);
  });
  t.mock.method(CongTyGp, 'docTuDb', () => ({databaseId: 'T'}));
  t.mock.method(CongTyGp, 'docDuLieu', () => ({databaseId: 'S'}));
  t.mock.method(KhoSaoLuu, 'timTrongKho', (d, f) => ({file: f, name: f, dinhDang: 'sqlite'}));
  t.mock.method(KhoSaoLuu, 'assertSnapshot', () => { count('assertSnapshot'); });
  t.mock.method(KhoSaoLuu, 'classifyRecovery', () => S.kind);
  t.mock.method(KhoSaoLuu, 'prepareRecovery', () => { count('prepareRecovery'); return {kind: S.kind, mst: '0401234567', sourceId: 'S', targetId: 'T', sha256: 'ab'}; });
  t.mock.method(KhoSaoLuu, 'commitRecovery', () => { count('commitRecovery'); if (S.commitThrows) throw S.commitThrows; return {restored: true}; });
  t.mock.method(KhoSaoLuu, 'khoiPhuc', () => { count('khoiPhuc'); return {}; });
  t.mock.method(DsCongTy, 'docDs', () => ({items: [S.item]}));
  t.mock.method(DsCongTy, 'tim', () => S.item);
  t.mock.method(DsCongTy, 'kiemTraDatabaseId', () => { count('kiemTraDatabaseId'); });
  const win = {}, store = {db: {}, rev: 1, load: () => ({rs: {}})};
  const chinh = {
    sessionUnlocked: () => true, licenseOk: () => true, licenseDenied: () => ({ok: false, code: 'LICENSE'}), sessionRole: () => 'admin',
    afterReloc: fn => fn, checkModel() { count('checkModel'); }, log() {}, loc: {}, congTyDangDung: 'c1', accountScope: 'c1', localAccount: 'acc', memberSession: 'm', win,
    lechDuLieuNgoaiCongTy: () => '', lechFileNgoaiCongTy: () => '', license: {valid: true, trangThai: {}},
    wrap: fn => () => { try { return {ok: true, ...fn()}; } catch (err) { return {ok: false, error: err.message}; } },
    auditKhoa: r => r, store
  };
  const ipc = {handle: (n, h) => handlers.set(n, h), on() {}, forbidden: () => { count('forbidden'); return {ok: false, code: 'FORBIDDEN'}; }, fromMainFrame: () => true,
    authorizeRestore: async () => { count('authorize'); if (S.onApprove) S.onApprove(); return S.approve; }};
  try { require('../src/ipc/backup-ipc')(chinh, ipc); } finally { mockLoad.mock.restore(); }
  return {chinh, calls, S, call: (...a) => handlers.get('bk:restore')({}, ...a)};
}

test('commitRecovery: chờ tự sao lưu xong rồi hỏi, xác nhận và ghi đúng một lần', async t => {
  const {chinh, calls, call} = fixture(t);
  const bk = deferred(); chinh.autoBkP = bk.promise;
  const p = call('a.sqlite', false);
  await tick();
  assert.equal(calls.dialog || 0, 0, 'chưa hỏi khi tự sao lưu còn chạy');
  assert.equal(calls.commitRecovery || 0, 0);
  chinh.autoBkP = null; bk.resolve();
  const r = await p;
  assert.equal(r.ok, true); assert.equal(r.restored, true); assert.equal(r.name, 'a.sqlite');
  assert.equal(calls.dialog, 1); assert.equal(calls.authorize, 1); assert.equal(calls.commitRecovery, 1); assert.equal(calls.checkModel, 1);
  assert.equal(calls.khoiPhuc || 0, 0, 'không đi vào nhánh khôi phục thường');
  assert.equal(calls.kiemTraDatabaseId, 2, 'kiểm UUID đích cả trước khi hỏi và sau khi xác nhận');
});

test('commitRecovery: bản cũ chưa có UUID (legacy) cũng phải qua xác nhận', async t => {
  const {calls, call} = fixture(t, {kind: 'legacy-marker-confirmation-required'});
  assert.equal((await call('a.sqlite', false)).ok, true);
  assert.equal(calls.dialog, 1); assert.equal(calls.commitRecovery, 1);
});

test('commitRecovery: người dùng bấm Hủy ở hộp thoại thì không ghi', async t => {
  const {S, calls, call} = fixture(t); S.answer = 0;
  const r = await call('a.sqlite', false);
  assert.deepEqual(r, {ok: true, canceled: true});
  assert.equal(calls.commitRecovery || 0, 0); assert.equal(calls.authorize || 0, 0);
});

test('commitRecovery: đổi công ty/phiên trong lúc hộp thoại mở thì từ chối, không ghi', async t => {
  const {chinh, S, calls, call} = fixture(t); S.onDialog = () => { chinh.accountScope = 'c2'; };
  const r = await call('a.sqlite', false);
  assert.equal(r.ok, false); assert.equal(r.code, 'FORBIDDEN');
  assert.equal(calls.commitRecovery || 0, 0);
});

test('commitRecovery: không còn quyền admin sau bước xác thực thì từ chối, không ghi', async t => {
  const {chinh, S, calls, call} = fixture(t); S.onApprove = () => { chinh.sessionRole = () => 'member'; };
  const r = await call('a.sqlite', false);
  assert.equal(r.ok, false); assert.equal(calls.commitRecovery || 0, 0);
});

test('commitRecovery: bước xác thực khôi phục bị từ chối thì trả lại kết quả đó, không ghi', async t => {
  const {S, calls, call} = fixture(t); S.approve = {ok: false, code: 'AUTH_DENIED'};
  const r = await call('a.sqlite', false);
  assert.deepEqual(r, {ok: false, code: 'AUTH_DENIED'});
  assert.equal(calls.commitRecovery || 0, 0);
});

test('commitRecovery: hồ sơ công ty biến mất trong lúc xác nhận thì báo lỗi, không ghi', async t => {
  const {S, calls, call} = fixture(t); S.onApprove = () => { S.item = null; };
  const r = await call('a.sqlite', false);
  assert.equal(r.ok, false); assert.match(r.error, /Hồ sơ công ty đã thay đổi/);
  assert.equal(calls.commitRecovery || 0, 0);
});

test('commitRecovery: lỗi khi ghi được trả về, không báo thành công', async t => {
  const {S, calls, call} = fixture(t); S.commitThrows = new Error('injected restore failure');
  const r = await call('a.sqlite', false);
  assert.equal(r.ok, false); assert.match(r.error, /injected restore failure/);
  assert.equal(calls.commitRecovery, 1); assert.equal(calls.checkModel || 0, 0);
});

test('commitRecovery: cùng cơ sở dữ liệu (không cần xác nhận) thì đi nhánh khôi phục thường', async t => {
  const {calls, call} = fixture(t, {kind: 'same-database'});
  const r = await call('a.sqlite', false);
  assert.equal(r.ok, true);
  assert.equal(calls.dialog || 0, 0); assert.equal(calls.commitRecovery || 0, 0); assert.equal(calls.khoiPhuc, 1);
});
