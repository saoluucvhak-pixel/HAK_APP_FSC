'use strict';
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path'), os = require('os');
const asar = require('@electron/asar');
const {so} = require('../scripts/ci-compare-asar');

async function goi(files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'asar-')), src = path.join(d, 'src');
  for (const [f, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(src, f)), {recursive: true}); fs.writeFileSync(path.join(src, f), c); }
  const out = path.join(d, 'a.asar'); await asar.createPackage(src, out);
  // @electron/asar 3.x có thể trả lời xong trước khi ghi hết file (CI thấy gói 0 byte): chờ file ổn định
  let truoc = -1;
  for (let i = 0; i < 100; i++) { const n = fs.existsSync(out) ? fs.statSync(out).size : 0; if (n > 0 && n === truoc) break; truoc = n; await new Promise(r => setTimeout(r, 20)); }
  return out;
}
test('chỉ khác license-policy.json thì đạt', async () => {
  const a = await goi({'src/main.js': 'x', 'src/license-policy.json': '{"qa":true}'});
  const b = await goi({'src/main.js': 'x', 'src/license-policy.json': '{"qa":false}'});
  assert.deepStrictEqual(so(a, b).khac, []);
});
test('khác file khác, thiếu hoặc thừa file thì báo lỗi', async () => {
  const a = await goi({'src/main.js': 'x', 'src/a.js': '1'});
  const b = await goi({'src/main.js': 'y', 'src/b.js': '1'});
  assert.deepStrictEqual(so(a, b).khac.sort(), ['khác nội dung: src/main.js', 'thiếu ở bản phát hành: src/a.js', 'thừa ở bản phát hành: src/b.js']);
});
