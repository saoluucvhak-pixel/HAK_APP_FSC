'use strict';
/* Khối lượng xe ở Danh mục xe (src/xedm.js, đối chiếu cân lần 2 ở src/docphieucan.js) và hai bảng kê Excel theo rừng (src/bangke.js). Dữ liệu giả. */
const test = require('node:test'), assert = require('node:assert/strict');
const JSZip = require('jszip'), XLSX = require('xlsx');
const XE = require('../src/xedm'), BK = require('../src/bangke'), K = require('../src/docphieucan');
const trim = v => String(v == null ? '' : v).trim();

test('khối lượng xe: đọc 4460, 4.460, 4,460; không có thì không thêm khóa; sai thì báo', () => {
  for (const v of ['4460', '4.460', '4,460', 4460]) { const r = XE.luu([], {bks: '92C-1', klXe: v}, []); assert.ok(r.ok, String(v)); assert.equal(r.xe.klXe, 4460); }
  assert.ok(!('klXe' in XE.luu([], {bks: '92C-1', klXe: ' '}, []).xe));
  for (const v of ['abc', '-4460', '4,46', '100', '99000']) assert.match(XE.luu([], {bks: '92C-1', klXe: v}, []).errs.join(), /Khối lượng xe/, v);
});
test('nhập Excel danh mục xe: có cột thì nhận, cột trống hoặc không có cột thì giữ số đang có', () => {
  const dm = XE.luu([], {bks: '92C-1', klXe: 4460}, []).dm;
  assert.equal(XE.docExcel([{'Số BKS': '92C-1', 'Khối lượng xe (kg)': '4.500'}], dm, []).dong[0].xe.klXe, 4500);
  assert.equal(XE.docExcel([{'Số BKS': '92C-1', 'Khối lượng xe (kg)': ''}], dm, []).dong[0].trangThai, 'trung');
  assert.equal(XE.docExcel([{'Số BKS': '92C-1', 'Loại xe': 'Tải'}], dm, []).dong[0].xe.klXe, 4460);
});
test('phiếu cân: cân lần 2 lệch quá 500 kg so với danh mục thì cảnh báo; số cân trên phiếu không bị đổi', () => {
  const Dates = require('../src/dates'), PC = require('../src/phieucan');
  const api = K.create({trim, pad2: n => String(n).padStart(2, '0'), numSwap: s => s, fmtRaw: String, fmt: String, HAKDates: Dates, HAKPhieuCan: PC, HAKCheoLo: {phieuTrung: () => []}, cheoCtx: () => ({}), curForest: () => null, volumeOf: () => null,
    db: {dmXe: [{id: 'xe1', bks: '92C-12345', klXe: 4460}, {id: 'xe2', bks: '92C-2'}]}});
  const p = (so, bien, can2) => ({_row: +so, soPhieu: so, ngay: '0' + so + '/10/2026', bienSo: bien, can1: can2 + 5000, can2, klKg: 5000, kl: 5});
  const pc = [p('1', '92C12345', 4960), p('2', '92C-123.45', 4961), p('3', '92C-2', 9000)], truoc = JSON.stringify(pc);
  const w = api.checkPC({pc, dx: [{bienSo: '92C-12345'}, {bienSo: '92C-2'}], info: {}, exp: {}}).warns.filter(x => /Danh mục xe/.test(x));
  assert.equal(w.length, 1); assert.match(w[0], /Phiếu 2: cân lần 2 \(4961 kg\) lệch 501 kg/); assert.equal(JSON.stringify(pc), truoc);
});
test('biến động cân lần 2: gộp mọi lô theo biển số, bỏ phiếu không có số cân, không đổi dữ liệu', () => {
  const f = pc => ({forests: {a: {pc}}}), db = {dmXe: [{id: 'xe1', bks: '92C-12345', klXe: 4460}], rs: {o1: f([{bienSo: '92C-12345', can2: 4310}, {bienSo: '92C-9', can2: 6000}]), o2: f([{bienSo: '92C12345', can2: 5000}, {bienSo: '92C-12345'}])}}, truoc = JSON.stringify(db);
  assert.deepEqual(XE.bienDongCan(db), [{bks: '92C-12345', klXe: 4460, n: 2, min: 4310, max: 5000, tb: 4655, rong: 690, lech: 1}, {bks: '92C-9', klXe: null, n: 1, min: 6000, max: 6000, tb: 6000, rong: 0, lech: 0}]);
  assert.equal(JSON.stringify(db), truoc); assert.deepEqual(XE.bienDongCan({}), []);
});

const rec = {info: {ten: 'Nguyễn Văn Một', cccd: '049067005459', diaChi: 'Đà Nẵng', diaDiem: 'Thôn A & B', maRung: 'R-1'}, pc: [
  {soPhieu: '12/2026/NK', ngay: '02/10/2026', gioCan1: '07:05:10', gioCan2: '08:00', bienSo: '92C-1', can1: 10290, can2: 4460, klKg: 5830, kl: 5.83, donGia: 1700000, thanhTien: 9911000},
  {soPhieu: '9/2026/NK', ngay: '01/10/2026', gioCan1: '18:37', gioCan2: '19:32', bienSo: '92C-1', can1: 8000, can2: 4440, klKg: 3560, kl: 3.56, donGia: 1670},
  {soPhieu: '13/2026/NK', ngay: '02/10/2026', gioCan1: '', gioCan2: '', bienSo: '92C-1', kl: 4}]};
const opt = {cty: {ten: 'Công ty Thử', mst: '0400000000', diaChi: 'Đà Nẵng', nguoiLap: 'Lê Lập', nguoiDaiDien: 'Trần Diện'}, ngay: '20/11/2026', so: '021/NK', docTien: n => 'chữ ' + n};
const doc = async loai => { const b = await BK.xlsx(loai, rec, opt, JSZip), wb = XLSX.read(b, {type: 'array', cellFormula: true}); return wb.Sheets[wb.SheetNames[0]]; };
const v = (ws, a) => ws[a] && ws[a].v;
test('02/TNDN: xếp theo ngày, đơn giá đồng/kg đổi ra tấn, thành tiền làm tròn xuống nghìn, tổng là công thức', async () => {
  const ws = await doc('tndn');
  assert.deepEqual(['J12', 'J13', 'J14'].map(a => v(ws, a)), ['9/2026/NK', '12/2026/NK', '13/2026/NK']);
  assert.deepEqual(['G12', 'H12', 'I12'].map(a => v(ws, a)), [3.56, 1670000, 5945000]); assert.equal(v(ws, 'I13'), 9911000);
  assert.ok(!v(ws, 'H14') && !v(ws, 'I14'), 'phiếu không có giá: để trống, không tự điền');
  assert.equal(ws.G15.f, 'SUM(G12:G14)'); assert.ok(Math.abs(ws.G15.v - 13.39) < 1e-9); assert.equal(ws.I15.v, 15856000); assert.equal(v(ws, 'E16'), 'chữ 15856000');
  assert.equal(v(ws, 'A3'), '(Ngày 20 Tháng 11 Năm 2026)'); assert.equal(v(ws, 'D12'), '049067005459');
});
test('bảng tổng hợp nhập kho: số cân đúng như phiếu; phiếu không có số cân thì để trống', async () => {
  const ws = await doc('nhapkho');
  assert.deepEqual(['G7', 'H7', 'I7', 'D7', 'E7'].map(a => v(ws, a)), [8000, 4440, 3560, '18:37', '19:32']);
  assert.ok(!v(ws, 'G9') && !v(ws, 'H9')); assert.equal(v(ws, 'I9'), 4000); assert.equal(ws.I10.f, 'SUBTOTAL(109,I7:I9)'); assert.equal(ws.I10.v, 13390);
  assert.match(v(ws, 'A3'), /từ phiếu cân 9 tới phiếu cân 13/); assert.equal(v(ws, 'K7'), 'Thôn A & B');
  assert.match(BK.thieu('nhapkho', rec, opt.cty).join(), /cân lần 1, cân lần 2 \(1 phiếu\)/); assert.match(BK.thieu('tndn', rec, opt.cty).join(), /đơn giá \(1 phiếu\)/);
});
test('rừng chưa có phiếu vẫn tạo được file hợp lệ', async () => { for (const l of ['tndn', 'nhapkho']) assert.ok((await BK.xlsx(l, {info: {ten: 'A/B:C'}, pc: []}, {}, JSZip)).length > 1000); });
