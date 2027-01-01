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

/* ===== Đổi biển số: giữ khối lượng hàng, cân lần 2 theo Danh mục xe ===== */
const ST = require('../src/stage'), PC = require('../src/phieucan'), NK = require('../src/nhatkytruyxuat');
const kl = b => ({'92C-2': {kl: 5000}, '92C-3': {kl: 6000, phieu: {so: 'B7', ngay: '30/09/2026'}}})[b] || null, phieu1 = () => ({_id: 'p1', soPhieu: 'A1', ngay: '01/10/2026', bienSo: '92C-1', can1: 10290, can2: 4460, klKg: 5830, kl: 5.83, donGia: 1700000, thanhTien: 9911000});
const nhap = () => ST.create({pc: [phieu1()], dx: [{_id: 'x1', bienSo: '92C-1'}]}), doi = (st, o) => { const r = Object.assign({}, st.cur.pc[0], o); delete r.canDm; delete r._tay; ST.updateRow(st, 'pc', 'p1', r, kl); return st.cur.pc[0]; };
test('đổi biển số phiếu: hàng giữ nguyên, cân lần 2 = khối lượng xe danh mục, cân lần 1 tính lại; có dấu, nhật ký và số gốc', () => {
  const st = nhap(); let p = doi(st, {bienSo: '92C-2'});
  assert.deepEqual([p.can1, p.can2, p.klKg, p.kl, p.thanhTien], [10830, 5000, 5830, 5.83, 9911000]);
  assert.deepEqual(p.canDm, {klXe: 5000, goc: {bienSo: '92C-1', can1: 10290, can2: 4460}});
  const c = ST.commit(st); assert.deepEqual(c.bienLog[0].can, {cu1: 10290, cu2: 4460, moi1: 10830, moi2: 5000, theo: 'danhmuc'}); assert.ok(c.lists.pc[0].canDm);
  assert.match(NK.build({info: {}, bienLog: c.bienLog}).map(x => x.text).join(), /92C-1 → 92C-2 · cân lần 1: 10\.290 kg → 10\.830 kg, cân lần 2: 4\.460 kg → 5\.000 kg \(khối lượng xe theo danh mục\)/);
  p = doi(st, {bienSo: '92C-3'}); assert.deepEqual([p.can1, p.can2, p.canDm.goc.can2, p.canDm.phieu.so], [11830, 6000, 4460, 'B7']);   // đổi tiếp: số gốc vẫn là số ban đầu
  p = doi(st, {ghiChu: 'x'}); assert.equal(p.canDm.klXe, 6000);   // sửa ô khác: dấu còn
  p = doi(st, {bienSo: '92C-9'}); assert.deepEqual([p.can1, p.can2, p.canDm], [10290, 4460, undefined]);   // xe chưa có khối lượng: số cân gốc
  doi(st, {bienSo: '92C-2'}); p = doi(st, {bienSo: '92C-1'}); assert.deepEqual([p.can1, p.can2, p.canDm], [10290, 4460, undefined]); assert.equal(ST.commit(st).bienLog.length, 0);
});
test('gõ số cân khác thì giữ số gõ và bỏ dấu; biểu mẫu đã điền sẵn số theo danh mục thì vẫn có dấu', () => {
  const st = nhap(); let p = doi(st, {bienSo: '92C-2', can1: 10900, can2: 5070}); assert.deepEqual([p.can1, p.can2, p.canDm], [10900, 5070, undefined]);
  const s2 = nhap(); p = doi(s2, {bienSo: '92C-2', can1: 10830, can2: 5000}); assert.equal(p.canDm.klXe, 5000);
  p = doi(s2, {can1: 10900, can2: 5070}); assert.equal(p.canDm, undefined);
});
test('đổi biển số ở dòng xe: phiếu liên kết tính lại như nhau; không truyền danh mục thì số cân giữ nguyên', () => {
  const st = nhap(); ST.updateRow(st, 'dx', 'x1', {bienSo: '92C-2'}, kl); assert.deepEqual([st.cur.pc[0].bienSo, st.cur.pc[0].can1, st.cur.pc[0].can2], ['92C-2', 10830, 5000]); assert.equal(st.cur.pc[0].canDm.goc.bienSo, '92C-1');
  const s2 = nhap(); ST.updateRow(s2, 'dx', 'x1', {bienSo: '92C-2'}); assert.deepEqual([s2.cur.pc[0].can1, s2.cur.pc[0].can2, s2.cur.pc[0].canDm], [10290, 4460, undefined]);
});
test('nạp lại file mang số cân thật: bỏ dấu “theo danh mục”', () => {
  const st = nhap(); doi(st, {bienSo: '92C-2'}); const s2 = ST.create(ST.commit(st).lists); ST.merge(s2, 'pc', [Object.assign(phieu1(), {_id: undefined, bienSo: '92C-2', can1: 10880, can2: 5050})], {source: 'Excel: a.xlsx'});
  assert.deepEqual([s2.cur.pc[0].can1, s2.cur.pc[0].can2, s2.cur.pc[0].canDm], [10880, 5050, undefined]);
});
test('bản nạp phiếu cân mang nguồn khối lượng xe ở cột Ghi chú (chỉ in khi chọn); bảng nhập kho không in ghi chú (3.9.25)', async () => {
  const st = nhap(); assert.deepEqual(PC.aoa({pc: st.cur.pc})[0], PC.HEAD); doi(st, {bienSo: '92C-2'});
  const a = PC.aoa({pc: st.cur.pc.concat(Object.assign(phieu1(), {soPhieu: 'A2'}))}); assert.equal(a[0].at(-1), 'Ghi chú'); assert.deepEqual(a.slice(1).map(r => r.at(-1)), ['Khối lượng xe theo danh mục', '']);
  const b = await BK.xlsx('nhapkho', {info: {ten: 'A'}, pc: st.cur.pc}, {cty: {}}, JSZip), wb = XLSX.read(b, {type: 'array'}), t = JSON.stringify(wb.Sheets[wb.SheetNames[0]]);
  assert.doesNotMatch(t, /Ghi chú|theo danh mục|trọng lượng hàng \+ trọng lượng xe/);
});
test('nguồn khối lượng xe: lần cân thật gần ngày nhất của chính xe đó, ở mọi lô; không có thì danh mục xe', () => {
  const P = (soPhieu, ngay, bienSo, can2, them) => Object.assign({soPhieu, ngay, bienSo, can2}, them), p = {soPhieu: 'X', ngay: '10/10/2026', bienSo: '92C-1'};
  const db = {dmXe: [{id: 'xe1', bks: '92C-2', klXe: 5000}, {id: 'xe2', bks: '92C-3', klXe: 6000}], rs: {
    o1: {forests: {a: {pc: [P('A1', '01/10/2026', '92C-2', 4900), P('A2', '12/10/2026', '92C2', 5120), P('X', '10/10/2026', '92C-2', 1)]}}},
    o2: {forests: {b: {pc: [P('B1', '08/10/2026', '92C-2', 5080), P('B2', '10/10/2026', '92C-2', 7000, {canDm: {klXe: 7000}}), P('B3', '10/10/2026', '92C-2', 7100), P('B4', '10/10/2026', '92C-2', null)], bienLog: [{soPhieu: 'B3', ngay: '10/10/2026', cu: '92C-9', moi: '92C-2'}]}}}}};
  assert.deepEqual(XE.canCuaXe(db, '92C-2', p), {kl: 5080, phieu: {so: 'B1', ngay: '08/10/2026'}});   // cách đều 2 ngày: lấy lần trước
  assert.equal(XE.canCuaXe(db, '92C-2', Object.assign({}, p, {ngay: '13/10/2026'})).phieu.so, 'A2'); assert.equal(XE.canCuaXe(db, '92C-2', Object.assign({}, p, {ngay: '02/10/2026'})).kl, 4900);
  assert.deepEqual(XE.canCuaXe(db, '92C-3', p), {kl: 6000}); assert.equal(XE.canCuaXe(db, '92C-8', p), null); assert.equal(XE.canCuaXe({}, '92C-2', p), null);
  const st = nhap(); Object.assign(st.cur.pc[0], {canDm: {klXe: 5080, phieu: {so: 'B1', ngay: '08/10/2026'}, goc: {}}}); assert.equal(PC.aoa({pc: st.cur.pc})[1].at(-1), 'Khối lượng xe theo phiếu B1 ngày 08/10/2026');
  st.cur.pc[0].ghiChu = 'Xe quay đầu'; assert.equal(PC.aoa({pc: st.cur.pc})[1].at(-1), 'Khối lượng xe theo phiếu B1 ngày 08/10/2026; Xe quay đầu');   // cùng ghi chú riêng của phiếu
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
