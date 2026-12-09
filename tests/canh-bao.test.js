'use strict';
/* Bước 3 (V4.0): lỗi phụ bị bỏ qua trong luồng đọc/ghi quan trọng phải có cảnh báo kèm ngữ cảnh, không còn catch rỗng. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const {canhBao, datNoiGhi} = require('../src/canh-bao');
const FILES = ['congty-ds.js', 'company-account.js', 'database-lease.js', 'backup-manifest.js'];

test('canhBao ghi nơi phát sinh, việc, mã lỗi; nơi ghi lỗi không làm hỏng luồng', () => {
  const ghi = []; datNoiGhi(m => ghi.push(m));
  try {
    const m = canhBao('x', 'dọn tệp tạm', Object.assign(new Error('EPERM: không có quyền'), {code: 'EPERM'}));
    assert.strictEqual(m, 'WARN x: dọn tệp tạm thất bại [EPERM]: EPERM: không có quyền'); assert.deepStrictEqual(ghi, [m]);
    datNoiGhi(() => { throw new Error('hỏng'); }); assert.doesNotThrow(() => canhBao('x', 'y', new Error('z')));
  } finally { datNoiGhi(null); }
});

test('4 module đọc/ghi quan trọng không còn catch rỗng và đều dùng canhBao', () => {
  for (const f of FILES) {
    const s = fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
    const rong = s.match(/catch\s*(\(\s*\w*\s*\))?\s*\{\s*\}/g);
    assert.strictEqual(rong, null, f + ' còn catch rỗng: ' + rong);
    assert.match(s, /require\('\.\/canh-bao'\)/, f + ' phải dùng canh-bao');
  }
});

test('congty-ds: không giữ được bản .bad của danh sách hỏng → có cảnh báo, kết quả đọc vẫn là "hỏng"', t => {
  const os = require('os'), DsCongTy = require('../src/congty-ds');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-ds-')); t.after(() => fs.rmSync(d, {recursive: true, force: true}));
  const ghi = []; datNoiGhi(m => ghi.push(m)); t.after(() => datNoiGhi(null));
  const f = path.join(d, DsCongTy.FILE); fs.writeFileSync(f, '{hỏng');
  const goc = fs.copyFileSync;
  fs.copyFileSync = () => { throw Object.assign(new Error('EACCES: giả lập'), {code: 'EACCES'}); }; t.after(() => { fs.copyFileSync = goc; });
  const r = DsCongTy.docDs(d);
  assert.ok(r.hong, JSON.stringify(r));
  assert.ok(ghi.some(m => new RegExp('congty-ds: giữ bản hỏng ' + DsCongTy.FILE.replace('.', '\\.') + '\\.bad thất bại \\[EACCES\\]').test(m)), ghi.join('|'));
});
