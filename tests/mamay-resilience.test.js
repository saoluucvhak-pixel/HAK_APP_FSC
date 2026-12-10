'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const loadMamay = () => { delete require.cache[require.resolve('../src/mamay')]; return require('../src/mamay'); };
const machineGuid = 'MachineGuid    REG_SZ    11111111-2222-3333-4444-555555555555\n';
const fakeWindowsExec = fn => async (...args) => fn(...args);

test('maMay không giữ promise lỗi; lần gọi sau có thể đọc lại và thành công', async () => {
  const {maMay, bangBam} = loadMamay();
  let requests = 0;
  const opts = {platform: 'win32', cache: true};
  const exec = fakeWindowsExec(async () => {
    requests++;
    if (requests === 1) return null;
    return requests === 2 ? machineGuid : 'Board-serial\n\n';
  });
  opts.exec = exec;
  await assert.rejects(maMay(opts), /Không đọc được định danh Windows/);
  assert.equal(await maMay(opts), bangBam('11111111-2222-3333-4444-555555555555', 'BOARD-SERIAL'));
  assert.equal(requests, 3);
});

test('maMay cache dùng chung single-flight và cache kết quả thành công', async () => {
  const {maMay, bangBam} = loadMamay();
  let requests = 0;
  const exec = fakeWindowsExec(async () => {
    requests++;
    await new Promise(resolve => setTimeout(resolve, 30));
    return requests === 1 ? machineGuid : 'Board-cache\n\n';
  });
  const opts = {platform: 'win32', exec, cache: true};
  const expected = bangBam('11111111-2222-3333-4444-555555555555', 'BOARD-CACHE');
  const results = await Promise.all([maMay(opts), maMay(opts), maMay(opts)]);
  assert.deepEqual(results, [expected, expected, expected]);
  assert.equal(requests, 2);
  assert.equal(await maMay(opts), expected);
  assert.equal(requests, 2);
});

test('lệnh định danh bị treo kết thúc theo timeout', async () => {
  const {run} = loadMamay();
  const start = Date.now();
  const out = await run(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], 100);
  const elapsed = Date.now() - start;
  assert.equal(out, null);
  assert.ok(elapsed >= 80 && elapsed < 1500, `timeout mất ${elapsed}ms`);
});
