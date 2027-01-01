'use strict';
/* Khối lượng xe ở Danh mục xe (src/xedm.js) và hai bảng kê Excel theo rừng (src/bangke.js). Dữ liệu giả. */
const test = require('node:test'), assert = require('node:assert/strict');
const JSZip = require('jszip'), XLSX = require('xlsx');
const XE = require('../src/xedm'), BK = require('../src/bangke');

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

/* ===== Đổi biển số: số cân của phiếu giữ nguyên, có bộ số tính theo xe mới để so sánh ===== */
const ST = require('../src/stage'), PC = require('../src/phieucan');
const nguon = b => ({'92C-2': {kl: 5000}, '92C-3': {kl: 6000, phieu: {so: 'B7', ngay: '30/09/2026'}}})[b] || null, phieu1 = () => ({_id: 'p1', soPhieu: 'A1', ngay: '01/10/2026', bienSo: '92C-1', can1: 10290, can2: 4460, klKg: 5830, kl: 5.83});
const nhap = () => ST.create({pc: [phieu1()], dx: [{_id: 'x1', bienSo: '92C-1'}]}), doi = (st, o) => { const r = Object.assign({}, st.cur.pc[0], o); delete r.xeTinh; delete r._tay; ST.updateRow(st, 'pc', 'p1', r, nguon); return st.cur.pc[0]; };
test('đổi biển số: số cân trên phiếu không đổi, bộ số so sánh giữ khối lượng hàng; bản in chỉ khác biển số', () => {
  const st = nhap(), in0 = PC.aoa({pc: st.cur.pc}); let p = doi(st, {bienSo: '92C-2'});
  assert.deepEqual([p.can1, p.can2, p.klKg], [10290, 4460, 5830]); assert.deepEqual(p.xeTinh, {kl: 5000, bienCu: '92C-1'}); assert.deepEqual(ST.canTinh(p), {can1: 10830, can2: 5000, hang: 5830});
  const in1 = PC.aoa({pc: st.cur.pc}); assert.deepEqual(in1[0], in0[0]); assert.deepEqual(in1[1], in0[1].map(x => x === '92C-1' ? '92C-2' : x));
  p = doi(st, {bienSo: '92C-3'}); assert.deepEqual(p.xeTinh, {kl: 6000, phieu: {so: 'B7', ngay: '30/09/2026'}, bienCu: '92C-1'}); assert.ok(ST.commit(st).lists.pc[0].xeTinh);
  p = doi(st, {can1: 11000, can2: 5170}); assert.deepEqual([p.can1, p.can2, ST.canTinh(p).can2], [11000, 5170, 6000]);   // số người dùng nhập được giữ
  p = doi(st, {bienSo: '92C-9'}); assert.equal(p.xeTinh, undefined); assert.equal(ST.canTinh(p), null);
  const s2 = nhap(); doi(s2, {bienSo: '92C-2'}); assert.equal(doi(s2, {bienSo: '92C-1'}).xeTinh, undefined);
});
test('đổi biển số ở dòng xe: phiếu liên kết giữ số cân, có so sánh', () => {
  const st = nhap(); ST.updateRow(st, 'dx', 'x1', {bienSo: '92C-2'}, nguon); const p = st.cur.pc[0]; assert.deepEqual([p.bienSo, p.can1, p.can2, ST.canTinh(p).can1, p.xeTinh.bienCu], ['92C-2', 10290, 4460, 10830, '92C-1']);
});
test('nguồn khối lượng xe: lượt cân gần ngày nhất của chính xe đó, ở mọi lô; không có thì danh mục xe', () => {
  const P = (soPhieu, ngay, bienSo, can2, them) => Object.assign({soPhieu, ngay, bienSo, can2}, them), p = {soPhieu: 'X', ngay: '10/10/2026', bienSo: '92C-1'};
  const db = {dmXe: [{id: 'xe1', bks: '92C-2', klXe: 5000}, {id: 'xe2', bks: '92C-3', klXe: 6000}], rs: {
    o1: {forests: {a: {pc: [P('A1', '01/10/2026', '92C-2', 4900), P('A2', '12/10/2026', '92C2', 5120), P('X', '10/10/2026', '92C-2', 1)]}}},
    o2: {forests: {b: {pc: [P('B1', '08/10/2026', '92C-2', 5080), P('B3', '10/10/2026', '92C-2', 7100), P('B4', '10/10/2026', '92C-2', null)], bienLog: [{soPhieu: 'B3', ngay: '10/10/2026', cu: '92C-9', moi: '92C-2'}]}}}}};
  assert.deepEqual(XE.canCuaXe(db, '92C-2', p), {kl: 5080, phieu: {so: 'B1', ngay: '08/10/2026'}});   // cách đều 2 ngày: lấy lần trước
  assert.equal(XE.canCuaXe(db, '92C-2', Object.assign({}, p, {ngay: '13/10/2026'})).phieu.so, 'A2'); assert.equal(XE.canCuaXe(db, '92C-2', Object.assign({}, p, {ngay: '02/10/2026'})).kl, 4900);
  assert.deepEqual(XE.canCuaXe(db, '92C-3', p), {kl: 6000}); assert.equal(XE.canCuaXe(db, '92C-8', p), null); assert.equal(XE.canCuaXe({}, '92C-2', p), null);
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
