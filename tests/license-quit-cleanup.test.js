'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('license:quit ở gpCho xóa file GP_TAM chưa commit trước khi thoát', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-quit-gp-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const exitCodes = [], electron = {app: {getPath: () => dir, exit: code => exitCodes.push(code)}};
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) { if (request === 'electron') return electron; return originalLoad.call(this, request, parent, isMain); };
  delete require.cache[require.resolve('../src/ipc/license-ipc')];
  const register = require('../src/ipc/license-ipc');
  Module._load = originalLoad;
  t.after(() => { delete require.cache[require.resolve('../src/ipc/license-ipc')]; });
  const handlers = new Map(), ipcChung = {handle: (name, fn) => handlers.set(name, fn), forbidden: () => ({ok: false, code: 'FORBIDDEN'})};
  const chinh = {GP_TAM: 'license-moi.haklic', ARG_ACTIVATE_INSTALL: false, gpCho: {committed: false}, dangTao: false, log: () => {}};
  register(chinh, ipcChung);
  fs.writeFileSync(path.join(dir, chinh.GP_TAM), 'pending');
  assert.deepEqual(handlers.get('license:quit')(), {ok: true});
  assert.equal(fs.existsSync(path.join(dir, chinh.GP_TAM)), false);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(exitCodes, [0]);
});
