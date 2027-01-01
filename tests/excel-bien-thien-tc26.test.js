'use strict';
/* TC-26 (Excel template A/B): biến thiên file Excel và nhập hàng loạt ở mức hàm/mô-đun, trên MÃ SẢN XUẤT:
 *   - bộ đọc theo lô parseSheet (src/docphieucan.js) cùng bảng cột/bí danh ở ui/app/01-cau-hinh-tien-ich.js (nạp từ nguồn, không sao chép);
 *     đường phiếu cân (nút “Nhập Excel”, kéo thả) có trong bản production; nhân công/đội xe dùng CHUNG hàm này nhưng nút nhập chỉ có ở bản thử HAKQN_TEST_LEGACY_IMPORT
 *     → các ca nhân công/đội xe dưới đây kiểm HÀM DÙNG CHUNG, không phải đường bấm nút của production;
 *   - bộ đọc Danh mục đối tượng / Danh mục xe (HAKDoiTuong.docExcel, HAKXeDM.docExcel + docSheetObj của ui/app/30) — đường production.
 * Mỗi ca ghi HÀNH VI THỰC TẾ: chấp nhận / từ chối kèm thông báo / bỏ qua có nêu. Không có ca nào được phép nhập sai thầm lặng. */
const test = require('node:test');
const assert = require('node:assert');
const H = require('./helpers/ui-excel-nap');
const Stage = require('../src/stage');
const DM = require('../src/dinhmuc');
const DT = require('../src/doituong');
const XE = require('../src/xedm');
const {U, api} = H.taoBoDoc();
const kiemCotNhan = H.trichHam('30-cai-dat-danh-muc.js', 'kiemCotNhan');
const docDm = H.taiDocSheetObj();
const pc = (aoa, sheet = 'PHIEU_CAN') => H.docTep(api, U, 'pc', H.xlsxTuAoa(aoa, sheet));
const HEAD = ['Số phiếu', 'Ngày cân 1', 'Biển số 1', 'Cân 1', 'Cân 2', 'KL', 'Khối lượng (tấn)', 'ĐG_AD', 'Thành tiền'];
const ROW = ['PC1', '05/10/2026', '92C-123.45', 40400, 15000, 25400, 25.4, 1250000, 31750000];
const rec = rows => ({id: 'r', fid: 'f', doi: [], hdvc: [], dx: ['92C-123.45', '92C-678.90', '43C-111.11', '92H-222.22', '92C-1'].map(bienSo => ({bienSo})), pc: rows});
const rejects = (p, re) => assert.rejects(p, e => re.test(e.message));

test('TC-26 pc: tiêu đề ở dòng 1, dòng đệm 1-14 dòng chấp nhận; số dòng báo lỗi là số dòng THẬT trong Excel; 20 dòng đệm bị từ chối kèm thông báo', async () => {
  for (const pad of [0, 1, 3, 14]) {
    const r = await pc([...Array(pad).fill(['Báo cáo phiếu cân']), HEAD, ROW]);
    assert.strictEqual(r.rows.length, 1, 'pad ' + pad); assert.strictEqual(r.rows[0]._row, pad + 2, 'số dòng thật'); assert.strictEqual(r.rows[0].klKg, 25400);
  }
  await rejects(pc([...Array(20).fill(['x']), HEAD, ROW]), /File thiếu cột: Số phiếu, Ngày cân 1, Biển số 1/);
});

test('TC-26 pc: đổi vị trí cột (đảo ngược) vẫn nạp đúng giá trị vào đúng trường', async () => {
  const a = (await pc([HEAD, ROW])).rows[0], b = (await pc([[...HEAD].reverse(), [...ROW].reverse()])).rows[0];
  assert.deepStrictEqual(b, a);
});

test('TC-26 pc: tên trường — khoảng trắng thừa chấp nhận; không dấu / sai hoa-thường BỊ TỪ CHỐI kèm thông báo (không nhập sai); bí danh tên cũ chấp nhận', async () => {
  const goc = (await pc([HEAD, ROW])).rows[0];
  assert.deepStrictEqual((await pc([[' Số phiếu ', 'Ngày  cân 1', 'Biển số 1 ', 'Cân 1', 'Cân 2', 'KL', 'Khối lượng (tấn)', 'ĐG_AD', 'Thành tiền'], ROW])).rows[0], goc);
  await rejects(pc([['So phieu', 'Ngay can 1', 'Bien so 1', 'Can 1', 'Can 2', 'KL', 'Khoi luong (tan)', 'DG_AD', 'Thanh tien'], ROW]), /File thiếu cột/);
  await rejects(pc([['SỐ PHIẾU', 'NGÀY CÂN 1', 'BIỂN SỐ 1', 'CÂN 1', 'CÂN 2', 'KL', 'KHỐI LƯỢNG (TẤN)', 'ĐG_AD', 'THÀNH TIỀN'], ROW]), /File thiếu cột/);
  const cu = (await pc([['Số phiếu cân', 'Ngày cân', 'Biển kiểm soát', 'Cân lần 1 (kg)', 'Cân lần 2 (kg)', 'Khối lượng (kg)', 'Đơn giá (đồng/tấn)', 'Thành tiền (đồng)'], ['PC1', '05/10/2026', '92C-123.45', 40400, 15000, 25400, 1250000, 31750000]])).rows[0];
  assert.deepStrictEqual([cu.soPhieu, cu.ngay, cu.bienSo, cu.can1, cu.can2, cu.klKg, cu.donGia, cu.thanhTien], ['PC1', '05/10/2026', '92C-123.45', 40400, 15000, 25400, 1250000, 31750000]);
});

test('TC-26 pc: thiếu cột bắt buộc → từ chối nêu đúng tên cột; cột thừa → nạp bình thường; dòng trống giữa file bị bỏ nhưng giữ số dòng thật; trang tính đầu tiên được dùng khi không có PHIEU_CAN', async () => {
  await rejects(pc([HEAD.filter(h => h !== 'Biển số 1'), ROW.filter((_, i) => i !== 2)]), /File thiếu cột: Biển số 1\./);
  assert.strictEqual((await pc([[...HEAD, 'Cột lạ'], [...ROW, 'zz']])).rows[0].soPhieu, 'PC1');
  const r = await pc([HEAD, ROW, [], [], ['PC2', ...ROW.slice(1)]], 'Sheet1');
  assert.deepStrictEqual(r.rows.map(x => [x.soPhieu, x._row]), [['PC1', 2], ['PC2', 5]]); assert.strictEqual(r.sheet, 'Sheet1');
  for (const bad of [Buffer.alloc(0), Buffer.from('Số phiếu,Ngày cân 1,Biển số 1,KL\nP1,05/10/2026,92C-1,1000\n')]) await rejects(H.docTep(api, U, 'pc', bad), /File thiếu cột/);
});

test('TC-26 pc (đã sửa mã sản phẩm): cột CÓ DỮ LIỆU nhưng tên không nhận ra (ví dụ “Đơn giá”, “Biển số xe”) được liệt kê ở boQua, không còn bỏ thầm lặng; cột thừa trống thì không báo', async () => {
  const r = await pc([['Số phiếu', 'Ngày cân 1', 'Biển số 1', 'KL', 'Đơn giá', 'Biển số xe', 'Ghi chú riêng', 'Cột trống'], ['P1', '05/10/2026', '92C-1', 25400, 1250000, '92C-9', '', '']]);
  assert.strictEqual(r.rows[0].donGia, null, 'giá trị ở cột không nhận ra KHÔNG được nạp');
  assert.deepStrictEqual(r.boQua, ['Đơn giá', 'Biển số xe']);
  assert.deepStrictEqual((await pc([HEAD, ROW])).boQua, []);
  const ui = require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'app', '14-thao-tac.js'), 'utf8');
  assert.ok(/r\.boQua[\s\S]{0,200}KHÔNG được nạp/.test(ui) && /r\.boQua \|\| \[\]\)\.length \? 'warn'/.test(ui), 'thông báo nạp nêu cột bị bỏ qua và chuyển mức cảnh báo');
});

test('TC-26 pc: đơn vị khối lượng — kg/tấn lẫn lộn không bị coi là đúng: ghi nhận giá trị đọc được VÀ cảnh báo/lỗi ở bước kiểm tra', async () => {
  const lay = async (aoa) => { const r = await pc(aoa); return {r: r.rows[0], c: api.checkPC(rec(r.rows))}; };
  const H1 = ['Số phiếu', 'Ngày cân 1', 'Biển số 1'];
  // đúng đơn vị
  let x = await lay([[...H1, 'KL'], ['A', '05/10/2026', '92C-1', 25400]]); assert.strictEqual(x.r.kl, 25.4); assert.strictEqual(x.c.errs.length, 0);
  x = await lay([[...H1, 'Khối lượng (tấn)'], ['A', '05/10/2026', '92C-1', '25,4']]); assert.strictEqual(x.r.kl, 25.4); assert.strictEqual(x.c.errs.length, 0);
  x = await lay([[...H1, 'Khối lượng (tấn)'], ['A', '05/10/2026', '92C-1', '25.4']]); assert.strictEqual(x.r.kl, 25.4);
  // tấn gõ vào cột KL (kg): đọc thành 25,4 kg = 0,025 tấn; KHÔNG im lặng: cảnh báo “dưới 500 kg … kiểm tra lại đơn vị”
  x = await lay([[...H1, 'KL'], ['A', '05/10/2026', '92C-1', 25.4]]); assert.strictEqual(x.r.kl, 0.025);
  assert.ok(x.c.warns.some(m => /dưới 500 kg/.test(m) && /đơn vị/.test(m)), JSON.stringify(x.c.warns));
  // kg gõ vào cột tấn: 25400 tấn; cảnh báo vượt 60 tấn/chuyến, kiểm tra đơn vị
  x = await lay([[...H1, 'Khối lượng (tấn)'], ['A', '05/10/2026', '92C-1', 25400]]); assert.strictEqual(x.r.kl, 25400);
  assert.ok(x.c.warns.some(m => /vượt ngưỡng 60 tấn/.test(m) && /đơn vị/.test(m)), JSON.stringify(x.c.warns));
  // đơn vị viết kèm trong ô: không đoán → lỗi
  for (const v of ['25,4 tấn', '25400 kg', '25 m3']) { x = await lay([[...H1, 'Khối lượng (tấn)'], ['A', '05/10/2026', '92C-1', v]]); assert.strictEqual(x.r.kl, 'x', v); assert.ok(x.c.errs.some(m => /Khối lượng không hợp lệ/.test(m)), v); }
  // KL (kg) có dấu ngăn nghìn không rõ nghĩa ("25,400") → lỗi, không đoán; "25.400" = 25400 kg
  x = await lay([[...H1, 'KL'], ['A', '05/10/2026', '92C-1', '25.400']]); assert.strictEqual(x.r.klKg, 25400);
  x = await lay([[...H1, 'KL'], ['A', '05/10/2026', '92C-1', '25,400']]); assert.strictEqual(x.r.klKg, 'x'); assert.ok(x.c.errs.length > 0);
  // kg ≠ tấn trong cùng dòng: lỗi chặn (phiếu in/bảng kê dùng kg, tổng và cước dùng tấn); KL ≠ Cân1 − Cân2: cảnh báo
  x = await lay([[...H1, 'KL', 'Khối lượng (tấn)'], ['A', '05/10/2026', '92C-1', 25400, 99]]); assert.ok(x.c.errs.some(m => /không khớp nhau/.test(m)), JSON.stringify(x.c.errs));
  x = await lay([[...H1, 'KL', 'Khối lượng (tấn)'], ['A', '05/10/2026', '92C-1', 25400, 25.4]]); assert.ok(!x.c.errs.some(m => /không khớp nhau/.test(m)) && !x.c.warns.some(m => /không khớp nhau/.test(m)));
  x = await lay([[...H1, 'Cân 1', 'Cân 2', 'KL'], ['A', '05/10/2026', '92C-1', 40400, 15000, 99999]]); assert.ok(x.c.warns.some(m => /không bằng chênh lệch/.test(m)));
  // chỉ có Cân 1/Cân 2: tự tính; Cân 1 ≤ Cân 2: lỗi
  x = await lay([[...H1, 'Cân 1', 'Cân 2'], ['A', '05/10/2026', '92C-1', 40400, 15000]]); assert.strictEqual(x.r.klKg, 25400); assert.strictEqual(x.r.kl, 25.4);
  x = await lay([[...H1, 'Cân 1', 'Cân 2'], ['A', '05/10/2026', '92C-1', 15000, 40400]]); assert.ok(x.c.errs.some(m => /Cân lần 1 phải lớn hơn/.test(m)));
});

test('TC-26 pc: ngày cân — chỉ dd/mm/yyyy có thật; yyyy-mm-dd, d/m/yy, 31/02 bị chặn kèm lý do; số serial Excel (mọi định dạng ô) đổi đúng; thiếu ngày bị chặn', async () => {
  const r = await pc([['Số phiếu', 'Ngày cân 1', 'Biển số 1', 'KL'], ['A', '05/10/2026', '92C-1', 1000], ['B', '2026-10-05', '92C-1', 1000], ['C', '5/10/26', '92C-1', 1000], ['D', 46300, '92C-1', 1000], ['E', '31/02/2026', '92C-1', 1000], ['F', '', '92C-1', 1000]]);
  const c = api.checkPC(rec(r.rows)), loi = n => c.errs.filter(m => m.startsWith('Dòng ' + n + ':'));
  assert.strictEqual(r.rows[3].ngay, '05/10/2026'); assert.strictEqual(loi(2).length, 0); assert.strictEqual(loi(5).length, 0);
  assert.ok(loi(3).length === 1 && /không đúng dạng dd\/mm\/yyyy/.test(loi(3)[0]));
  assert.ok(loi(4).length === 1 && /không đúng dạng dd\/mm\/yyyy/.test(loi(4)[0]));
  assert.ok(loi(6).length === 1 && /không có thật/.test(loi(6)[0]));
  assert.ok(loi(7).length === 1 && /thiếu ngày cân/.test(loi(7)[0]));
});

test('TC-26 pc: đơn giá/thành tiền — số hợp lệ nhận đúng; “1,25tr”, số âm bị chặn nêu tên cột và số phiếu', async () => {
  const r = await pc([['Số phiếu', 'Ngày cân 1', 'Biển số 1', 'KL', 'ĐG_AD', 'Thành tiền'], ['A', '05/10/2026', '92C-1', 1000, 1250000, 1250000], ['B', '05/10/2026', '92C-1', 1000, '1.250.000', ''], ['C', '05/10/2026', '92C-1', 1000, '1,25tr', ''], ['D', '05/10/2026', '92C-1', 1000, -5, '']]);
  assert.deepStrictEqual(r.rows.map(x => x.donGia), [1250000, 1250000, null, null]);
  const c = api.checkPC(rec(r.rows));
  assert.ok(c.errs.some(m => /^Dòng 4:.*Phiếu C.*ĐG_AD/.test(m))); assert.ok(c.errs.some(m => /^Dòng 5:.*Phiếu D.*số âm/.test(m)));
});

test('TC-26 nhân công/đội xe (HÀM DÙNG CHUNG; nút nhập chỉ có ở bản thử): đệm dòng, không dấu, thiếu cột, CCCD dạng số mất số 0', async () => {
  const nc = aoa => H.docTep(api, U, 'nc', H.xlsxTuAoa(aoa, 'NHAN_CONG'));
  const NH = ['Chức vụ', 'Họ và tên', 'CCCD', 'Vị trí', 'Ngày sinh'];
  const a = (await nc([NH, ['Tổ trưởng', 'A', '049085000001', 'Tổ trưởng', '15/03/1985']])).rows[0];
  assert.deepStrictEqual([a.vaiTro, a.ten, a.cccd, a.chucDanh, a.ngaySinh], ['Tổ trưởng', 'A', '049085000001', 'Tổ trưởng', '15/03/1985']);
  assert.strictEqual((await nc([['Danh sách'], NH, ['Tổ trưởng', 'A', '049085000001', 'Tổ trưởng', '15/03/1985']])).rows[0]._row, 3);
  await rejects(nc([['Chuc vu', 'Ho va ten', 'CCCD', 'Vi tri'], ['Tổ trưởng', 'A', '049085000001', 'Tổ trưởng']]), /File thiếu cột: Chức vụ, Họ và tên, Vị trí/);
  await rejects(nc([['Chức vụ', 'Họ và tên', 'CCCD'], ['Tổ trưởng', 'A', '049085000001']]), /File thiếu cột: Vị trí/);
  const n = (await nc([NH, ['Tổ trưởng', 'A', 49085000001, 'Tổ trưởng', 46300]])).rows[0];
  assert.strictEqual(n.cccd, '049085000001', 'CCCD số mất số 0 đầu được bù về 12 số'); assert.strictEqual(n.ngaySinh, '05/10/2026');
  // tên cột cũ (Vai trò/Chức danh) vẫn nhận; Danh mục đối tượng KHÔNG dùng hàm này
  const cu = (await nc([['Vai trò', 'Họ và tên', 'CCCD', 'Chức danh'], ['Công nhân', 'B', '049090000002', 'Công nhân cưa']])).rows[0];
  assert.deepStrictEqual([cu.vaiTro, cu.chucDanh], ['Công nhân', 'Công nhân cưa']);
  const dx = aoa => H.docTep(api, U, 'dx', H.xlsxTuAoa(aoa, 'DOI_XE'));
  const d = (await dx([['Chủ xe (bên vận chuyển)', 'Biển kiểm soát', 'Người ký HĐ vận chuyển'], ['LÊ VĂN XE', '92c-123.45', 'chủ xe']])).rows[0];
  assert.deepStrictEqual([d.chuXe, d.bienSo, d.nguoiKy], ['LÊ VĂN XE', '92C-123.45', 'Chủ xe']);
  await rejects(dx([['Chủ xe (bên vận chuyển)', 'Biển kiểm soát'], ['LÊ VĂN XE', '92C-1']]), /File thiếu cột: Người ký HĐ vận chuyển/);
});

/* ---------- NHẬP HÀNG LOẠT: phiếu cân (đường production: parseSheet → HAKStage.merge → kiểm tra) ---------- */
function taoLo(n) {
  const bien = ['92C-123.45', '92C-678.90', '43C-111.11', '92H-222.22', '92C-1'], rows = [];
  for (let i = 0; i < n; i++) {
    const can2 = 14000 + (i % 7) * 100, kg = 12000 + ((i * 37) % 18000), can1 = can2 + kg, ngay = String(1 + (i % 28)).padStart(2, '0') + '/' + (i % 2 ? '11' : '10') + '/2026';
    rows.push({so: 'PC' + String(i + 1).padStart(4, '0'), ngay, bs: bien[i % 5], can1, can2, kg, dg: 1250000 + (i % 3) * 10000, kh: 'KHÁCH ' + (i % 9)});
  }
  return rows;
}
const aoaLo = ls => [['STT', 'Số phiếu', 'Ngày cân 1', 'Biển số 1', 'Cân 1', 'Cân 2', 'KL', 'ĐG_AD', 'Thành tiền', 'Khách hàng'],
  ...ls.map((x, i) => [i + 1, x.so, x.ngay, x.bs, x.can1, x.can2, x.kg, x.dg, Math.floor(x.kg * x.dg / 1e6) * 1000, x.kh])];

test('TC-26 hàng loạt 600 phiếu cân: đếm, tổng khối lượng, từng cột, không mất/không nhân đôi; nạp lại cùng file không thêm dòng', async () => {
  const ls = taoLo(600), tongKg = ls.reduce((a, x) => a + x.kg, 0);
  const r = await pc(aoaLo(ls));
  assert.strictEqual(r.rows.length, 600);
  r.rows.forEach((x, i) => { const s = ls[i]; assert.deepStrictEqual([x._row, x.stt, x.soPhieu, x.ngay, x.bienSo, x.can1, x.can2, x.klKg, x.kl, x.donGia, x.thanhTien, x.khachHang], [i + 2, String(i + 1), s.so, s.ngay, s.bs, s.can1, s.can2, s.kg, s.kg / 1000, s.dg, Math.floor(s.kg * s.dg / 1e6) * 1000, s.kh], 'dòng ' + (i + 2)); });
  assert.strictEqual(DM.tongPhieuKg(r.rows), tongKg, 'tổng khối lượng (kg) khớp tổng của nguồn');
  assert.strictEqual(new Set(r.rows.map(x => x.soPhieu)).size, 600);
  const c = api.checkPC(rec(r.rows)); assert.strictEqual(c.errs.length, 0, c.errs.slice(0, 3).join(' | '));
  const st = Stage.create({nc: [], dx: [], pc: []}), rep = Stage.merge(st, 'pc', r.rows, {source: 'Excel: lo600.xlsx'});
  assert.deepStrictEqual([rep.add, rep.upd, rep.same, rep.pending, rep.errors], [600, 0, 0, 0, 0]); assert.strictEqual(st.cur.pc.length, 600); assert.strictEqual(DM.tongPhieuKg(st.cur.pc), tongKg);
  const rep2 = Stage.merge(st, 'pc', (await pc(aoaLo(ls))).rows, {source: 'Excel: lo600.xlsx'});
  assert.deepStrictEqual([rep2.add, rep2.upd, rep2.same, rep2.pending], [0, 0, 600, 0]); assert.strictEqual(st.cur.pc.length, 600, 'không nhân đôi');
  // sửa 1 dòng trong file rồi nạp lại: đúng 1 dòng thay đổi (cập nhật hoặc chờ đối chiếu), 599 giữ nguyên, tổng còn đúng 600 dòng
  const ls2 = ls.map(x => ({...x})); ls2[10].kg += 1000; ls2[10].can1 += 1000;
  const rep3 = Stage.merge(st, 'pc', (await pc(aoaLo(ls2))).rows, {source: 'Excel: lo600b.xlsx'});
  assert.strictEqual(rep3.same, 599); assert.strictEqual(rep3.upd + rep3.pending, 1); assert.strictEqual(st.cur.pc.length, 600);
});

test('TC-26 hàng loạt 600 phiếu có dòng lỗi: mỗi dòng lỗi được nêu đúng SỐ DÒNG Excel và lý do; dòng đúng nạp đủ, tổng khối lượng của dòng đúng khớp', async () => {
  const ls = taoLo(600), aoa = aoaLo(ls), loi = {ngay: [7, 50, 101, 400, 599], bs: [8, 300, 301], kl: [15, 16, 17, 18], trung: [220, 221]};
  loi.ngay.forEach(n => { aoa[n - 1][2] = '31/02/2026'; });                 // dòng Excel n = chỉ số n-1 (dòng 1 là tiêu đề)
  loi.bs.forEach(n => { aoa[n - 1][3] = ''; });
  loi.kl.forEach(n => { aoa[n - 1][4] = ''; aoa[n - 1][5] = ''; aoa[n - 1][6] = 'abc'; });
  loi.trung.forEach(n => { const g = aoa[n - 1 - 100]; aoa[n - 1][1] = g[1]; aoa[n - 1][2] = g[2]; aoa[n - 1][3] = g[3]; });   // trùng số phiếu + ngày với dòng n-100
  const r = await pc(aoa), c = api.checkPC(rec(r.rows)), dong = m => +/^Dòng (\d+):/.exec(m)[1];
  assert.strictEqual(r.rows.length, 600);
  const theoDong = new Map(); c.errs.forEach(m => theoDong.set(dong(m), (theoDong.get(dong(m)) || []).concat(m)));
  const mong = new Set([...loi.ngay, ...loi.bs, ...loi.kl, ...loi.trung]);
  // biển số trống ở dòng có xe đã khai: lỗi; trùng số phiếu + ngày: lỗi; ngày sai/KL 'abc': lỗi — đúng các dòng này và KHÔNG dòng nào khác
  assert.deepStrictEqual([...theoDong.keys()].sort((a, b) => a - b), [...mong].sort((a, b) => a - b));
  loi.ngay.forEach(n => assert.ok(theoDong.get(n).some(m => /không có thật/.test(m)), 'ngày dòng ' + n));
  loi.bs.forEach(n => assert.ok(theoDong.get(n).some(m => /Thiếu biển kiểm soát/.test(m)), 'biển dòng ' + n));
  loi.kl.forEach(n => assert.ok(theoDong.get(n).some(m => /Khối lượng|không âm/.test(m)), 'KL dòng ' + n));
  loi.trung.forEach(n => assert.ok(theoDong.get(n).some(m => /trùng với dòng/.test(m)), 'trùng dòng ' + n));
  const tot = r.rows.filter(x => !mong.has(x._row));
  assert.strictEqual(tot.length, 600 - mong.size);
  assert.strictEqual(DM.tongPhieuKg(tot), ls.reduce((a, x, i) => a + (mong.has(i + 2) ? 0 : x.kg), 0), 'tổng của dòng đúng khớp nguồn; dòng lỗi không lẫn vào');
});

/* ---------- DANH MỤC ĐỐI TƯỢNG / DANH MỤC XE (đường production, ui/app/30 + src/doituong.js, src/xedm.js) ---------- */
const dtHead = Object.keys(DT.COT).slice(0, 12);   // 'Mã đối tượng' … 'Vai trò' như file mẫu Mau_DanhMuc_DoiTuong.xlsx
const dtRow = (ma, ten, ho, cccd) => [ma, ten, 'Thể nhân', '', 'Quế Sơn', '0905000001', '', '', '', ho, cccd, '01/01/2021'];
const dtDoc = async aoa => DT.docExcel(await docDm(H.xlsxTuAoa(aoa, 'DoiTuong')), [], []).doiTuong;

test('TC-26 Danh mục đối tượng: đổi vị trí cột / cột thừa nạp đúng; sai tiêu đề (không dấu, hoa thường) từ chối kèm lỗi dòng; dòng đệm phía trên bị chặn bằng thông báo (không còn xem trước 0 dòng im lặng)', async () => {
  const goc = (await dtDoc([dtHead, dtRow('DT1', 'TỔ A', 'TRẦN SƠN', '049085000001')]))[0];
  assert.strictEqual(goc.trangThai, 'moi'); assert.deepStrictEqual([goc.dt.ten, goc.dt.nguoi[0].hoTen, goc.dt.nguoi[0].cccd], ['TỔ A', 'TRẦN SƠN', '049085000001']);
  const dao = (await dtDoc([[...dtHead].reverse(), dtRow('DT1', 'TỔ A', 'TRẦN SƠN', '049085000001').reverse()]))[0];
  assert.deepStrictEqual([dao.trangThai, dao.dt.ten, dao.dt.nguoi[0].cccd], ['moi', 'TỔ A', '049085000001']);
  assert.strictEqual((await dtDoc([[...dtHead, 'Cột lạ'], [...dtRow('DT1', 'TỔ A', 'TRẦN SƠN', '049085000001'), 'zzz']]))[0].trangThai, 'moi');
  for (const hd of [['Ma doi tuong', 'Ten doi tuong', 'Loai', 'Ho ten', 'So CCCD'], ['MÃ ĐỐI TƯỢNG', 'TÊN ĐỐI TƯỢNG', 'LOẠI', 'HỌ TÊN', 'SỐ CCCD']]) {
    const rows = await docDm(H.xlsxTuAoa([hd, ['DT1', 'TỔ A', 'Thể nhân', 'TRẦN SƠN', '049085000001']], 'DoiTuong'));
    assert.throws(() => kiemCotNhan(rows, DT.COT), /Không nhận ra cột nào ở dòng 1/);   // trước khi sửa: xem trước ra 0 dòng hoặc “Thiếu tên đối tượng” khó hiểu
  }
  // chỉ MỘT cột trùng tên (CCCD) còn lại sai tên: nhận cột đó nhưng mọi dòng bị chặn “Thiếu tên đối tượng” (không có đối tượng sai nào được ghi)
  const mot = await dtDoc([['Ma doi tuong', 'Ten doi tuong', 'Loai', 'Ho ten', 'CCCD'], ['DT1', 'TỔ A', 'Thể nhân', 'TRẦN SƠN', '049085000001']]);
  assert.deepStrictEqual([mot[0].trangThai, /Thiếu tên đối tượng/.test(mot[0].loi.join())], ['loi', true]);
  const dem = await docDm(H.xlsxTuAoa([['Danh mục tháng 10'], dtHead, dtRow('DT1', 'TỔ A', 'TRẦN SƠN', '049085000001')], 'DoiTuong'));
  assert.throws(() => kiemCotNhan(dem, DT.COT), /Không nhận ra cột nào ở dòng 1 \(đang là: “Danh mục tháng 10”\)/);
  assert.doesNotThrow(() => kiemCotNhan([{'Mã đối tượng': 'x'}], DT.COT)); assert.doesNotThrow(() => kiemCotNhan([], DT.COT), 'file không có dòng dữ liệu: giữ hành vi cũ (xem trước trống)');
});

test('TC-26 Danh mục đối tượng: CCCD số mất số 0 và ngày sinh định dạng ô mơ hồ KHÔNG nhập sai — bị chặn nêu lý do; CCCD trùng trong file bị chặn', async () => {
  const mo = await dtDoc([[...dtHead, 'Ngày sinh'], ['D1', 'A', 'Thể nhân', '', '', '', '', '', '', 'TRẦN SƠN', 49085000001, '', '01/01/1985']]);
  assert.ok(mo[0].trangThai === 'loi' && /CCCD phải gồm 9 hoặc 12 chữ số/.test(mo[0].loi.join()));
  const XLSX = require('xlsx'), d = Math.round((Date.UTC(1985, 2, 12) - Date.UTC(1899, 11, 30)) / 86400000);
  for (const [z, kq] of [['dd/mm/yyyy', 'moi'], ['m/d/yy', 'loi'], ['General', 'loi']]) {   // ô ngày thật: chỉ định dạng dd/mm/yyyy tường minh nhận; ô m/d/yy (định dạng mặc định của Excel Mỹ) hiện 3/12/85 → bị chặn, KHÔNG đọc nhầm 3 tháng 12
    const ws = XLSX.utils.aoa_to_sheet([['Mã đối tượng', 'Tên đối tượng', 'Loại', 'Họ tên', 'CCCD', 'Ngày sinh'], ['D1', 'A', 'Thể nhân', 'TRẦN SƠN', '049085000001', d]]); ws.F2.z = z;
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'DoiTuong');
    const x = DT.docExcel(await docDm(XLSX.write(wb, {type: 'buffer', bookType: 'xlsx'})), [], []).doiTuong[0];
    assert.strictEqual(x.trangThai, kq, z); if (kq === 'moi') assert.strictEqual(x.dt.nguoi[0].ngaySinh, '12/03/1985'); else assert.ok(/không phải ngày có thật/.test(x.loi.join()), z);
  }
  const t = await dtDoc([dtHead, dtRow('DT1', 'A', 'TRẦN SƠN', '049085000001'), dtRow('DT2', 'B', 'LÊ PHÚ', '049085000001')]);
  assert.deepStrictEqual(t.map(x => x.trangThai), ['moi', 'loi']); assert.ok(/trùng với dòng 2/.test(t[1].loi.join()));
});

test('TC-26 Danh mục đối tượng hàng loạt 300 dòng: đủ 300 đối tượng, đúng CCCD/tên, lưu xong danh mục có đúng 300, nạp lại cùng file = 300 “trùng”, không nhân đôi', async () => {
  const aoa = [dtHead]; for (let i = 0; i < 300; i++) aoa.push(dtRow('DT' + String(i + 1).padStart(4, '0'), 'TỔ ' + (i + 1), 'NGƯỜI ' + (i + 1), '0490' + String(10000000 + i).padStart(8, '0')));
  aoa[100][10] = '12345'; aoa[200][9] = '';   // dòng Excel 101: CCCD sai; dòng 201: thiếu họ tên → thể nhân không có người
  const x = DT.docExcel(await docDm(H.xlsxTuAoa(aoa, 'DoiTuong')), [], []).doiTuong;
  assert.strictEqual(x.length, 300);
  assert.deepStrictEqual([x.filter(m => m.trangThai === 'moi').length, x.filter(m => m.trangThai === 'loi').length], [298, 2]);
  assert.deepStrictEqual(x.filter(m => m.trangThai === 'loi').map(m => m.dong[0]), [101, 201]);
  const r = DT.apDungExcel([], x.map(m => ({...m, chon: true})), '07/12/2026');
  assert.strictEqual(r.them, 298); assert.strictEqual(r.dm.length, 298); assert.strictEqual(new Set(r.dm.map(o => o.nguoi[0].cccd)).size, 298);
  const lai = DT.docExcel(await docDm(H.xlsxTuAoa(aoa, 'DoiTuong')), r.dm, []).doiTuong;
  assert.strictEqual(lai.filter(m => m.trangThai === 'trung').length, 298, 'nạp lại cùng file: 298 trùng, không thêm/không sửa');
  assert.strictEqual(DT.apDungExcel(r.dm, lai, '07/12/2026').them, 0);
});

test('TC-26 Danh mục xe: đổi cột/đảo cột nạp đúng; tiêu đề không dấu hoặc dòng đệm bị chặn bằng thông báo; ngày dạng yyyy-mm-dd, số serial, 31/02 bị chặn kèm lý do; hàng loạt 300 xe', async () => {
  const dmDT = DT.luu([], {loai: 'thenhan', ten: 'LÊ VĂN XE', nguoi: [{hoTen: 'LÊ VĂN XE', cccd: '049000000077', vaiTro: {chuXe: true}}]}, '01/01/2026').dm;
  const XH = ['Ngày cập nhật', 'Số BKS', 'Ngày hết hạn kiểm định', 'Ngày hết hạn bảo hiểm', 'Loại xe', 'Chủ xe', 'CCCD / MST chủ xe'], XR = ['01/12/2026', '92C-123.45', '31/12/2027', '30/06/2027', 'Xe tải', 'LÊ VĂN XE', '049000000077'];
  const doc = async aoa => { const rows = await docDm(H.xlsxTuAoa(aoa, 'Xe')); kiemCotNhan(rows, XE.COT); return XE.docExcel(rows, [], dmDT).dong; };
  assert.deepStrictEqual((await doc([XH, XR])).map(d => [d.trangThai, d.xe.bks, d.xe.hanKiemDinh]), [['moi', '92C-123.45', '31/12/2027']]);
  assert.deepStrictEqual((await doc([[...XH].reverse(), [...XR].reverse()])).map(d => [d.trangThai, d.xe.bks, d.xe.hanKiemDinh]), [['moi', '92C-123.45', '31/12/2027']]);
  await assert.rejects(doc([['Ngay cap nhat', 'So BKS', 'Ngay het han kiem dinh'], ['01/12/2026', '92C-1', '31/12/2027']]), /Không nhận ra cột nào/);
  await assert.rejects(doc([['Danh mục xe'], XH, XR]), /Không nhận ra cột nào/);
  const k = await doc([XH, ['01/12/2026', '92C-1', '2027-12-31', '31/02/2027', 'Xe', '', ''], ['01/12/2026', '92C-2', 46300, '30/06/2027', 'Xe', '', '']]);
  assert.deepStrictEqual(k.map(d => d.trangThai), ['loi', 'loi']); assert.ok(k.every(d => /không phải ngày có thật/.test(d.loi.join())));
  assert.strictEqual((await doc([XH, XR, ['01/12/2026', '92c 12345', '31/12/2027', '30/06/2027', 'Xe', 'LÊ VĂN XE', '049000000077']]))[1].trangThai, 'loi');   // BKS trùng khác cách viết
  const aoa = [XH]; for (let i = 0; i < 300; i++) aoa.push(['01/12/2026', '92C-' + String(10000 + i).replace(/(\d{3})(\d{2})$/, '$1.$2'), '31/12/2027', '30/06/2027', 'Xe tải', 'LÊ VĂN XE', '049000000077']);
  const x = await doc(aoa); assert.strictEqual(x.length, 300); assert.strictEqual(x.filter(d => d.trangThai === 'moi').length, 300);
  const r = XE.apDungExcel([], x.map(d => ({...d, chon: true})), dmDT); assert.strictEqual(r.them, 300); assert.strictEqual(new Set(r.dm.map(v => v.id)).size, 300);
  assert.strictEqual((await (async () => { const rows = await docDm(H.xlsxTuAoa(aoa, 'Xe')); return XE.docExcel(rows, r.dm, dmDT).dong; })()).filter(d => d.trangThai === 'trung').length, 300);
});
