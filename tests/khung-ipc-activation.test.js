'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

function register(t, {companies = {items: []}} = {}) {
  const handlers = new Map();
  const electron = {ipcMain: {handle: (name, fn) => handlers.set(name, fn)}, app: {getPath: () => '/tmp/khung-ipc-test'}};
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electron;
    if (request === '../congty-ds' && parent?.filename.replace(/\\/g, '/').endsWith('/src/ipc/khung-ipc.js')) return {docDs: () => companies};
    return originalLoad.call(this, request, parent, isMain);
  };
  delete require.cache[require.resolve('../src/ipc/khung-ipc')];
  const registerIpc = require('../src/ipc/khung-ipc');
  Module._load = originalLoad;
  t.after(() => { delete require.cache[require.resolve('../src/ipc/khung-ipc')]; });
  const win = {isDestroyed: () => false, webContents: {mainFrame: {}}};
  const chinh = {
    win, manChon: true, store: null, licenseOk: () => false, installAuthorized: () => false,
    installAdmin: {mode: 'setup'}, localAccount: null, accountScope: '', congTyDangDung: '',
    sessionUnlocked: () => false, dangTao: false, businessInFlight: 0
  };
  const ipcChung = {};
  registerIpc(chinh, ipcChung);
  const route = (...args) => ipcChung.handle(...args);
  route('congty:them', () => ({ok: true}));
  route('license:request', () => ({ok: true}));
  route('license:submit', () => ({ok: true}));
  route('congty:veDs', () => ({ok: true}));
  route('license:quit', () => ({ok: true}));
  const call = (name, ...args) => handlers.get(name)({sender: win.webContents, senderFrame: win.webContents.mainFrame}, ...args);
  return {chinh, call, route, companies};
}

test('setup rỗng cho phép thêm công ty rồi request, submit và quay lại danh sách', async t => {
  const {chinh, call} = register(t);
  assert.deepEqual(await call('congty:them'), {ok: true});
  chinh.manChon = false;
  chinh.themCongTy = {license: {}};
  assert.deepEqual(await call('license:request'), {ok: true});
  assert.deepEqual(await call('license:submit'), {ok: true});
  assert.deepEqual(await call('congty:veDs'), {ok: true});
});

test('setup không bootstrap giấy phép khi companies.json có dữ liệu hoặc bị lỗi/hỏng', async t => {
  for (const status of [{items: [{}]}, {loi: true}, {hong: true}]) {
    const {chinh, call, companies} = register(t);
    assert.deepEqual(await call('congty:them'), {ok: true});
    Object.assign(companies, status);
    chinh.manChon = false;
    chinh.themCongTy = {license: {}};
    for (const channel of ['license:request', 'license:submit', 'congty:veDs']) {
      assert.equal((await call(channel)).code, 'FORBIDDEN', `${channel} với ${JSON.stringify(companies)}`);
    }
  }
});

test('license:quit được phép ở màn chọn công ty và gpCho; chỉ chặn khi đang tạo dữ liệu', async t => {
  const {chinh, call} = register(t);
  assert.deepEqual(await call('license:quit'), {ok: true});
  chinh.manChon = false;
  chinh.themCongTy = {license: {}};
  chinh.gpCho = {cfg: {}};
  assert.deepEqual(await call('license:quit'), {ok: true});
  chinh.dangTao = true;
  assert.equal((await call('license:quit')).code, 'FORBIDDEN');
});

test('congty:veDs được phép hủy license:request đang chạy nhưng request cũ không mở cổng mới', async t => {
  const {chinh, call, route} = register(t);
  chinh.manChon = false;
  chinh.themCongTy = {license: {}};
  chinh.installAuthorized = () => true;
  let resolveFirst, resolveSecond, count = 0;
  // route() áp dụng cổng activationBusy thật cho cả request và thao tác quay lại.
  const request = () => new Promise(resolve => { count++; if (count === 1) resolveFirst = resolve; else resolveSecond = resolve; });
  route('license:request', request);
  route('congty:veDs', () => ({ok: true, returned: true}));
  const first = call('license:request', request);
  assert.deepEqual(await call('congty:veDs'), {ok: true, returned: true});
  const second = call('license:request', request);
  resolveFirst({ok: true, old: true});
  await first;
  assert.equal((await call('license:request', request)).code, 'FORBIDDEN');
  resolveSecond({ok: true, current: true});
  await second;
});

test('congty:veDs bị FORBIDDEN trong khi license:submit đang chạy', async t => {
  const {chinh, call, route} = register(t);
  chinh.manChon = false;
  chinh.themCongTy = {license: {}};
  chinh.installAuthorized = () => true;
  let resolveSubmit;
  route('license:submit', () => new Promise(resolve => { resolveSubmit = resolve; }));
  const submit = call('license:submit');
  assert.equal((await call('congty:veDs')).code, 'FORBIDDEN');
  resolveSubmit({ok: true});
  assert.deepEqual(await submit, {ok: true});
});

test('congty:veDs bị FORBIDDEN trong khi đang tạo dữ liệu', async t => {
  const {chinh, call} = register(t);
  chinh.manChon = false;
  chinh.themCongTy = {license: {}};
  chinh.dangTao = true;
  assert.equal((await call('congty:veDs')).code, 'FORBIDDEN');
});
