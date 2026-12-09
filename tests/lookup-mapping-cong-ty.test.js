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

/* TC-26 A/B/C: đổi ánh xạ tab / liên kết Sheets của công ty A không ảnh hưởng B và C (băm logic + băm byte tệp SQLite khi đã đóng; kiểm lại sau khi mở lại từ tệp) */
test('TC-26 A/B/C: đổi tabmap và sheetUrl của A nhiều lần; B và C giữ nguyên băm; đóng/mở lại vẫn tách; đổi của B không đụng C', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lookup-abc-'));
  t.after(() => { try { fs.rmSync(dir, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}); } catch (_) { /* Windows còn giữ tệp */ } });
  const f = n => path.join(dir, 'cong-ty-' + n + '.sqlite'), sha = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  const open = () => { const s = {a: new Store(f('a')), b: new Store(f('b')), c: new Store(f('c'))}; return {L: {a: new Lookup(s.a), b: new Lookup(s.b), c: new Lookup(s.c)}, close: () => Object.values(s).forEach(x => x.close())}; };
  const buf = build('names:Sheet1|Sheet2|Sheet3'), buf2 = build('names:Tab A|Tab B|Tab C'), KEY = 'excel:bang-chung.xlsx';
  let o = open();
  // B và C đã có bản tra cứu và cấu hình riêng của họ
  assert.ok(o.L.b.load(buf, 'excel', 'bang-chung.xlsx', {sheetKey: KEY, choices: mapTo(['Sheet1', 'Sheet2', 'Sheet3'])}).ok);
  assert.ok(o.L.c.load(buf2, 'excel', 'bang-chung.xlsx', {sheetKey: KEY, choices: mapTo(['Tab A', 'Tab B', 'Tab C'])}).ok);
  o.L.b.setMeta('sheetUrl', 'https://docs.google.com/spreadsheets/d/BBBB2222/edit'); o.L.c.setMeta('sheetUrl', 'https://docs.google.com/spreadsheets/d/CCCC3333/edit');
  const lB = bam(o.L.b), lC = bam(o.L.c), mapB = JSON.stringify(o.L.b.getMeta('tabmap')), mapC = JSON.stringify(o.L.c.getMeta('tabmap'));
  o.close(); const hB = sha(f('b')), hC = sha(f('c'));
  // A đổi ánh xạ: nạp lần 1, đổi tab (file khác tên tab, khóa khác), đổi liên kết Sheets hai lần, nạp lại với lựa chọn khác trên CÙNG khóa với B/C
  o = open();
  assert.ok(o.L.a.load(buf, 'excel', 'bang-chung.xlsx', {sheetKey: KEY, choices: mapTo(['Sheet1', 'Sheet2', 'Sheet3'])}).ok);
  assert.ok(o.L.a.load(buf2, 'excel', 'khac.xlsx', {sheetKey: 'excel:khac.xlsx', choices: mapTo(['Tab A', 'Tab B', 'Tab C'])}).ok);
  o.L.a.setMeta('sheetUrl', 'https://docs.google.com/spreadsheets/d/AAAA1111/edit'); o.L.a.setMeta('sheetUrl', 'https://docs.google.com/spreadsheets/d/AAAA9999/edit');
  assert.ok(o.L.a.load(buf2, 'excel', 'bang-chung.xlsx', {sheetKey: KEY, choices: mapTo(['Tab A', 'Tab B', 'Tab C'])}).ok);   // A ghi đè ánh xạ ở CÙNG khóa với B/C
  assert.deepStrictEqual(o.L.a.getMeta('tabmap')[KEY], mapTo(['Tab A', 'Tab B', 'Tab C']));
  assert.strictEqual(bam(o.L.b), lB); assert.strictEqual(bam(o.L.c), lC);
  assert.strictEqual(JSON.stringify(o.L.b.getMeta('tabmap')), mapB); assert.strictEqual(JSON.stringify(o.L.c.getMeta('tabmap')), mapC);
  assert.strictEqual(o.L.b.getMeta('sheetUrl'), 'https://docs.google.com/spreadsheets/d/BBBB2222/edit'); assert.strictEqual(o.L.c.getMeta('sheetUrl'), 'https://docs.google.com/spreadsheets/d/CCCC3333/edit');
  o.close();
  assert.strictEqual(sha(f('b')), hB, 'tệp SQLite B không đổi byte'); assert.strictEqual(sha(f('c')), hC, 'tệp SQLite C không đổi byte');
  // khởi động lại (mở lại từ tệp): A giữ cấu hình mới, B/C giữ cấu hình cũ
  o = open(); t.after(() => o.close());
  assert.strictEqual(o.L.a.getMeta('sheetUrl'), 'https://docs.google.com/spreadsheets/d/AAAA9999/edit');
  assert.deepStrictEqual(o.L.a.getMeta('tabmap')[KEY], mapTo(['Tab A', 'Tab B', 'Tab C'])); assert.deepStrictEqual(Object.keys(o.L.a.getMeta('tabmap')).sort(), [KEY, 'excel:khac.xlsx']);
  assert.strictEqual(bam(o.L.b), lB); assert.strictEqual(bam(o.L.c), lC); assert.deepStrictEqual(Object.keys(o.L.b.getMeta('tabmap')), [KEY]); assert.deepStrictEqual(Object.keys(o.L.c.getMeta('tabmap')), [KEY]);
  // B đổi: C và A vẫn nguyên; B nạp lại bằng ánh xạ của chính B (không phải của A hay C)
  const lA = bam(o.L.a); o.L.b.setMeta('sheetUrl', 'https://docs.google.com/spreadsheets/d/BBBB7777/edit');
  const rB = o.L.b.load(buf, 'excel', 'bang-chung.xlsx', {sheetKey: KEY}); assert.ok(rB.ok, JSON.stringify(rB)); assert.deepStrictEqual(rB.picks, mapTo(['Sheet1', 'Sheet2', 'Sheet3']), 'B dùng ánh xạ của B, không phải ánh xạ A đã ghi đè cùng khóa');
  assert.strictEqual(bam(o.L.c), lC); assert.strictEqual(bam(o.L.a), lA); assert.strictEqual(o.L.c.getMeta('sheetUrl'), 'https://docs.google.com/spreadsheets/d/CCCC3333/edit');
});
