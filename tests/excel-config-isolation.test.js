'use strict';
// TC-26: cấu hình Excel/Google Sheet (sheetUrl, tabmap) lưu trong CSDL của TỪNG công ty -> A/B/C độc lập.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Store} = require('../src/store');
const {Lookup} = require('../src/lookup');
const {build} = require('./fixtures/make-lookup');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc26-'));
const file = k => path.join(dir, k + '.sqlite');
const mo = k => { const s = new Store(file(k)); return {s, L: new Lookup(s)}; };
const dong = (...c) => c.forEach(x => { try { x.s.close && x.s.close(); } catch (_) {} });

test('TC-26: sheetUrl/tabmap của A, B, C độc lập; A→B→C→A; mở lại sau khởi động', () => {
  const cau = {A: 'https://docs.google.com/spreadsheets/d/AAA/edit', B: 'https://docs.google.com/spreadsheets/d/BBB/edit'};
  let A = mo('A'), B = mo('B'), C = mo('C');
  A.L.setMeta('sheetUrl', cau.A); A.L.setMeta('tabmap', {k1: {HoSoKeo: 'TabA'}});
  B.L.setMeta('sheetUrl', cau.B); B.L.setMeta('tabmap', {k1: {HoSoKeo: 'TabB'}});
  // C chưa cấu hình gì: không được thấy cấu hình của A/B
  assert.strictEqual(C.L.getMeta('sheetUrl'), null);
  assert.strictEqual(C.L.getMeta('tabmap'), null);
  // đổi A không ảnh hưởng B/C
  A.L.setMeta('sheetUrl', cau.A + '?x=1');
  assert.strictEqual(B.L.getMeta('sheetUrl'), cau.B);
  assert.deepStrictEqual(B.L.getMeta('tabmap'), {k1: {HoSoKeo: 'TabB'}});
  assert.strictEqual(C.L.getMeta('sheetUrl'), null);
  // nạp Excel ở B không làm A/C có dữ liệu tra cứu
  assert.ok(B.L.load(build(), 'excel', 'b.xlsx').ok);
  assert.strictEqual(A.L.status().active, null);
  assert.strictEqual(C.L.status().active, null);
  // A→B→C→A: đóng và mở lại từng công ty (mô phỏng chuyển công ty + khởi động lại)
  dong(A, B, C);
  for (const k of ['A', 'B', 'C', 'A']) {
    const X = mo(k);
    if (k === 'A') assert.strictEqual(X.L.getMeta('sheetUrl'), cau.A + '?x=1');
    if (k === 'B') { assert.strictEqual(X.L.getMeta('sheetUrl'), cau.B); assert.ok(X.L.status().active); }
    if (k === 'C') { assert.strictEqual(X.L.getMeta('sheetUrl'), null); assert.strictEqual(X.L.status().active, null); }
    dong(X);
  }
});

test('TC-26: tabmap sai/không còn tồn tại không rò sang công ty khác', () => {
  const A = mo('A2'), B = mo('B2');
  A.L.setMeta('tabmap', {kx: {HoSoKeo: 'TabKhongTonTai'}});
  assert.strictEqual(B.L.getMeta('tabmap'), null);
  dong(A, B);
});
