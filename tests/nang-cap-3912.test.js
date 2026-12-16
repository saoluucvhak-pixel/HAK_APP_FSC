'use strict';
/* Bản 3.9.12: rút bước nhập phiếu cân và xuất hồ sơ.
 *  - Tra cứu theo lô: nút “Ghi và lưu vào lô” (ghi thông tin tra cứu rồi lưu phiếu cân vào lô một lần), giữ nút cũ “Chỉ ghi, phiếu cân để bản nháp”;
 *  - Lưu phiếu cân: biển chưa có trong xe của lô mà có trong Danh mục xe thì tự thêm xe, không chặn lưu; biển chưa có trong Danh mục vẫn chặn;
 *  - Tab Xuất hồ sơ: nút chính “Tải toàn bộ hồ sơ” ở đầu, phần in nhiều đợt gập trong “In nhiều đợt”. */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const HAKStage = require('../src/stage');
const fnSrc = (src, name) => { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };

const xeTuDm = (dm) => {
  const ctx = {HAKStage, trim: s => String(s == null ? '' : s).trim(), dmNguonXe: () => dm, stErrList: [1],
    gsXeRow: (f, st, b, d) => { const x = d.find(r => HAKStage.bienKey(r.bienSo) === HAKStage.bienKey(b)); return {bienSo: x.bienSo, chuXe: x.chuXe, maRung: f.info.maRung}; }};
  vm.createContext(ctx); vm.runInContext(fnSrc(rd('ui/app/11-d-luu-ban-nhap.js'), 'stXeTuDanhMuc') + ';this.stXeTuDanhMuc = stXeTuDanhMuc;', ctx);
  return ctx;
};
const f = {info: {maRung: 'R-1'}};

test('lưu phiếu cân: biển có trong Danh mục xe mà lô chưa có thì tự thêm xe vào bản nháp, mỗi biển một xe', () => {
  const ctx = xeTuDm([{bienSo: '92C-111.11', chuXe: 'CHỦ XE A'}]);
  const st = HAKStage.create({nc: [], dx: [], pc: []});
  HAKStage.addRow(st, 'pc', {soPhieu: '1', bienSo: '92C-11111', ngay: '01/03/2026'});
  HAKStage.addRow(st, 'pc', {soPhieu: '2', bienSo: '92c 111.11', ngay: '02/03/2026'});
  HAKStage.addRow(st, 'pc', {soPhieu: '3', bienSo: '43A-99999', ngay: '02/03/2026'});
  const them = ctx.stXeTuDanhMuc(st, f);
  assert.deepStrictEqual([...them], ['92C-11111']);
  assert.strictEqual(st.cur.dx.length, 1);
  assert.strictEqual(st.cur.dx[0].chuXe, 'CHỦ XE A');
  assert.ok(!st.cur.dx.some(x => HAKStage.bienKey(x.bienSo) === HAKStage.bienKey('43A-99999')), 'biển chưa có trong Danh mục: không tự thêm (vẫn chặn lưu như cũ)');
  assert.deepStrictEqual([...ctx.stXeTuDanhMuc(st, f)], [], 'lưu lần nữa: không thêm trùng');
});

test('lưu phiếu cân: không đổi phiếu cân thì không tự thêm xe; xe đã có trong lô thì giữ nguyên', () => {
  const ctx = xeTuDm([{bienSo: '92C-11111', chuXe: 'CHỦ XE A'}, {bienSo: '92C-22222', chuXe: 'CHỦ XE B'}]);
  const st0 = HAKStage.create({nc: [], dx: [], pc: [{_id: 'p1', _row: 2, soPhieu: '1', bienSo: '92C-11111', ngay: '01/03/2026'}]});
  assert.deepStrictEqual([...ctx.stXeTuDanhMuc(st0, f)], [], 'bản nháp không đổi phiếu cân');
  const st = HAKStage.create({nc: [], dx: [{_id: 'x1', _row: 2, bienSo: '92C-22222', chuXe: 'CHỦ XE B'}], pc: []});
  HAKStage.addRow(st, 'pc', {soPhieu: '5', bienSo: '92C-22222', ngay: '01/03/2026'});
  assert.deepStrictEqual([...ctx.stXeTuDanhMuc(st, f)], []);
  assert.strictEqual(st.cur.dx.length, 1);
});

test('stSaveDraft gọi tự thêm xe TRƯỚC bước kiểm tra phiếu cân và báo xe đã thêm khi lưu xong', () => {
  const s = fnSrc(rd('ui/app/11-d-luu-ban-nhap.js'), 'stSaveDraft');
  const a = s.indexOf('stXeTuDanhMuc(st, f)'), b = s.indexOf('const checks = [');
  assert.ok(a > 0 && a < b, 'tự thêm xe phải chạy trước kiểm tra');
  assert.ok(/xeTuDm\.length\) pushNote\('Đã tự thêm/.test(s));
});

test('tra cứu theo lô: có nút “Ghi và lưu vào lô”, lưu sau khi ghi xong; lô còn thay đổi chưa lưu từ trước thì không tự lưu', () => {
  assert.ok(/data-act="lkApplySave">Ghi và lưu vào lô</.test(rd('ui/app/17-d-xem-truoc.js')));
  assert.ok(/data-act="lkApply"[^>]*>Chỉ ghi, phiếu cân để bản nháp</.test(rd('ui/app/17-d-xem-truoc.js')), 'giữ nút cũ (phiếu cân để bản nháp)');
  const e = rd('ui/app/17-e-ghi-vao-ho-so.js');
  assert.ok(/a === 'lkApplySave'\) return lkApply\(true\)/.test(e));
  const ap = fnSrc(e, 'lkApply');
  assert.ok(ap.indexOf('lkApplyDangChay = false') < ap.indexOf('await lkLuuLo(kq)'), 'lưu chỉ khi đã hết cờ đang ghi (stSave chặn khi lkApplyDangChay)');
  const lu = fnSrc(e, 'lkLuuLo');
  assert.ok(lu.indexOf('kq.truoc') < lu.indexOf('stSave('), 'lô có thay đổi chưa lưu từ trước: dừng trước khi lưu');
});

test('tab Xuất hồ sơ: “Tải toàn bộ hồ sơ” là nút chính đứng trước khối gập “In nhiều đợt”; đợt 1, đợt 2, in đợt 2 nằm trong khối gập', () => {
  const q = fnSrc(rd('ui/app/13-quy-trinh-ho-so.js'), 'panelXuat');
  const all = q.indexOf('data-kind="all">Tải toàn bộ hồ sơ'), det = q.indexOf('<details class="card" id="xuatNhieuDot"'), end = q.indexOf("'</details>'");
  assert.ok(all > 0 && det > all && end > det);
  const khoi = q.slice(det, end);
  ['Tải hồ sơ theo đợt', "'dau'", "'cuoi'", 'qtPanel(rec)', 'd2Panel(rec)'].forEach(k => assert.ok(khoi.includes(k), k));
  assert.ok(!/class="btn sm ghost"[^']*data-kind="all"/.test(q), 'nút tải toàn bộ không còn là nút phụ');
});
