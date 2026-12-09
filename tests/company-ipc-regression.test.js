'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function register(t, dir) {
  const handlers = new Map();
  const electron = {app: {getPath: () => dir}, dialog: {showOpenDialog: () => Promise.resolve({canceled: true, filePaths: []})}};
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electron;
    return originalLoad.call(this, request, parent, isMain);
  };
  delete require.cache[require.resolve('../src/ipc/company-ipc')];
  const registerIpc = require('../src/ipc/company-ipc');
  Module._load = originalLoad;
  t.after(() => { delete require.cache[require.resolve('../src/ipc/company-ipc')]; });
  const ipcChung = {handle: (name, fn) => handlers.set(name, fn)};
  const chinh = {win: {isDestroyed: () => false, loadFile: async () => {}}, gpCho: {cfg: {congTy: {ten: 'Công ty thử'}, mst: '4001234567'}},
    ARG_DATA_DIR: '', makeLicense: () => ({trangThai: {bypass: false}}), log: () => {}, license: {id: 'previous'},
    themCongTy: null, manChon: true, renewal: {id: 'old'}, installAdmin: null, dangTao: false, dangDoi: false};
  registerIpc(chinh, ipcChung);
  return {chinh, call: (name, ...args) => handlers.get(name)({}, ...args), handlers, electron};
}

test('congty:thuMucMoi chặn lần mở hộp thoại thứ hai khi lần đầu còn bận', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-company-picker-'));
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-company-target-'));
  t.after(() => { fs.rmSync(dir, {recursive: true, force: true}); fs.rmSync(target, {recursive: true, force: true}); });
  const {call, electron} = register(t, dir);
  let showCount = 0, resolveDialog;
  electron.dialog.showOpenDialog = () => { showCount++; return new Promise(resolve => { resolveDialog = resolve; }); };
  const first = call('congty:thuMucMoi');
  const second = await call('congty:thuMucMoi');
  assert.equal(showCount, 1);
  assert.equal(second.ok, false);
  assert.equal(second.code, 'DANG_BAN');
  resolveDialog({canceled: false, filePaths: [target]});
  assert.equal((await first).ok, true);
});

test('congty:them hoàn tác license, themCongTy và manChon nếu loadFile lỗi', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-company-load-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const {chinh, call} = register(t, dir);
  chinh.gpCho = null;
  chinh.win.loadFile = async () => { throw Error('load failed'); };
  const r = await call('congty:them');
  assert.equal(r.ok, false);
  assert.match(r.error, /load failed/);
  assert.deepEqual(chinh.license, {id: 'previous'});
  assert.equal(chinh.themCongTy, null);
  assert.equal(chinh.manChon, true);
});
