'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const loadMamay = () => { delete require.cache[require.resolve('../src/mamay')]; return require('../src/mamay'); };

test('maMay không giữ promise lỗi; lần gọi sau có thể đọc lại và thành công', async () => {
  const {maMay, bangBam} = loadMamay();
  const original = fs.readFileSync;
  let fallbackReads = 0;
  fs.readFileSync = function (file, ...args) {
    if (String(file) === '/etc/machine-id') throw Error('chưa sẵn sàng');
    if (String(file) === '/var/lib/dbus/machine-id') {
      fallbackReads++;
      if (fallbackReads === 1) throw Error('chưa sẵn sàng');
      return 'machine-test\n';
    }
    if (String(file) === '/sys/class/dmi/id/board_serial' || String(file) === '/sys/class/dmi/id/product_uuid') throw Error('không có DMI');
    return original.call(this, file, ...args);
  };
  try {
    await assert.rejects(maMay(), /Không đọc được định danh/);
    assert.equal(await maMay(), bangBam('MACHINE-TEST', ''));
    assert.equal(fallbackReads, 2);
  } finally { fs.readFileSync = original; }
});

test('maMay cache dùng chung single-flight và cache kết quả thành công', async () => {
  const {maMay, bangBam} = loadMamay();
  const original = fs.readFileSync;
  let machineReads = 0;
  fs.readFileSync = function (file, ...args) {
    if (String(file) === '/etc/machine-id') { machineReads++; return 'machine-cache-test'; }
    if (String(file).startsWith('/sys/class/dmi/id/')) throw Error('không có DMI');
    return original.call(this, file, ...args);
  };
  try {
    const results = await Promise.all([maMay(), maMay(), maMay()]);
    assert.deepEqual(results, [bangBam('MACHINE-CACHE-TEST', ''), bangBam('MACHINE-CACHE-TEST', ''), bangBam('MACHINE-CACHE-TEST', '')]);
    assert.equal(machineReads, 1);
    assert.equal(await maMay(), results[0]);
    assert.equal(machineReads, 1);
  } finally { fs.readFileSync = original; }
});

test('lệnh định danh bị treo kết thúc theo timeout', async () => {
  const {run} = loadMamay();
  const start = Date.now();
  const out = await run(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], 100);
  const elapsed = Date.now() - start;
  assert.equal(out, null);
  assert.ok(elapsed >= 80 && elapsed < 1500, `timeout mất ${elapsed}ms`);
});
