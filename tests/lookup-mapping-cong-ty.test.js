'use strict';
/* TC-26: ánh xạ tab Excel/Sheets của bản tra cứu ('tabmap') và liên kết Google Sheets ('sheetUrl') nằm trong meta của CƠ SỞ DỮ LIỆU TỪNG CÔNG TY
 * (Lookup(store) trong src/main.js). Hai công ty A/B dùng hai tệp SQLite riêng nên ánh xạ không dùng chung. Đây là kiểm ở mức mô-đun Lookup/Store;
 * KHÔNG có cấu hình "mẫu Excel" riêng ngoài ánh xạ tab này (bộ nạp Excel theo lô dùng tiêu đề cột cố định, xem tests/xlsxmau.test.js). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const {Store} = require('../src/store');
const {Lookup} = require('../src/lookup');
const {build} = require('./fixtures/make-lookup');

const ROLES = ['HoSoKeo_QC', 'HoSoRung_QC', 'ToaDoRung_QC'];
const mapTo = names => Object.fromEntries(ROLES.map((r, i) => [r, names[i]]));
const bam = L => crypto.createHash('sha256').update(JSON.stringify([
  L.db.prepare('SELECT * FROM lookup_sets ORDER BY rowid').all(), L.db.prepare('SELECT * FROM lookup_rows ORDER BY rowid').all(),
  L.db.prepare("SELECT key,value FROM meta WHERE key LIKE 'lk:%' ORDER BY key").all()])).digest('hex');

test('TC-26: ánh xạ tab và liên kết Sheets lưu riêng theo cơ sở dữ liệu từng công ty; A không ảnh hưởng B', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lookup-ab-'));
  t.after(() => { try { fs.rmSync(dir, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}); } catch (_) { /* Windows còn giữ tệp SQLite: thư mục tạm, hệ điều hành sẽ dọn */ } });
  const fileA = path.join(dir, 'cong-ty-a.sqlite'), fileB = path.join(dir, 'cong-ty-b.sqlite');
  const sA = new Store(fileA), sB = new Store(fileB);
  const A = new Lookup(sA), B = new Lookup(sB);
  const buf = build('names:Sheet1|Sheet2|Sheet3');
  const KEY = 'excel:bang-chung.xlsx';

  // Trạng thái đầu: hai công ty trống như nhau
  assert.strictEqual(A.getMeta('tabmap'), null); assert.strictEqual(B.getMeta('tabmap'), null);
  const b0 = bam(B);

  // A nạp cùng một file với lựa chọn tab; ánh xạ được nhớ trong DB của A
  const rA = A.load(buf, 'excel', 'bang-chung.xlsx', {sheetKey: KEY, choices: mapTo(['Sheet1', 'Sheet2', 'Sheet3'])});
  assert.ok(rA.ok, JSON.stringify(rA.errors));
  A.setMeta('sheetUrl', 'https://docs.google.com/spreadsheets/d/AAAA1111/edit');
  assert.deepStrictEqual(A.getMeta('tabmap')[KEY], mapTo(['Sheet1', 'Sheet2', 'Sheet3']));

  // B: cùng file, cùng khóa — KHÔNG thừa hưởng ánh xạ/bản tra cứu của A, DB B không đổi (băm trước/sau)
  assert.strictEqual(B.getMeta('tabmap'), null, 'B không có ánh xạ của A');
  assert.strictEqual(B.getMeta('sheetUrl'), null, 'B không có liên kết Sheets của A');
  assert.strictEqual(B.status().active, null, 'B không có bản tra cứu của A');
  assert.strictEqual(B.search('', '').total, 0, 'B không tìm thấy dữ liệu của A');
  assert.strictEqual(bam(B), b0, 'DB B không đổi byte logic sau khi A nạp');
  const rB = B.load(buf, 'excel', 'bang-chung.xlsx', {sheetKey: KEY});
  assert.strictEqual(rB.ok, false, 'B phải tự xác nhận tab, không dùng ánh xạ đã nhớ của A');
  assert.ok(rB.pending, 'B yêu cầu người dùng chọn tab');
  assert.strictEqual(bam(B), b0, 'nạp chờ xác nhận không ghi gì vào B');

  // B xác nhận ánh xạ riêng; DB A không đổi
  const a1 = bam(A);
  const rB2 = B.load(buf, 'excel', 'bang-chung.xlsx', {sheetKey: KEY, choices: mapTo(['Sheet1', 'Sheet2', 'Sheet3'])});
  assert.ok(rB2.ok, JSON.stringify(rB2.errors));
  B.setMeta('sheetUrl', 'https://docs.google.com/spreadsheets/d/BBBB2222/edit');
  assert.strictEqual(bam(A), a1, 'nạp/đặt cấu hình ở B không đổi DB A');
  assert.strictEqual(A.getMeta('sheetUrl'), 'https://docs.google.com/spreadsheets/d/AAAA1111/edit');
  assert.strictEqual(B.getMeta('sheetUrl'), 'https://docs.google.com/spreadsheets/d/BBBB2222/edit');

  // Đóng rồi mở lại từ tệp: ánh xạ vẫn riêng
  sA.close(); sB.close();
  const s2A = new Store(fileA), s2B = new Store(fileB);
  t.after(() => { s2A.close(); s2B.close(); });
  const A2 = new Lookup(s2A), B2 = new Lookup(s2B);
  assert.strictEqual(A2.getMeta('sheetUrl'), 'https://docs.google.com/spreadsheets/d/AAAA1111/edit');
  assert.strictEqual(B2.getMeta('sheetUrl'), 'https://docs.google.com/spreadsheets/d/BBBB2222/edit');
});
