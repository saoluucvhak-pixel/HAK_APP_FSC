'use strict';
/* Đợt 12 — tiêu chí FSC-09 (Phiếu cân Excel): fixture phiếu cân CỐ ĐỊNH, nạp qua ĐÚNG bộ đọc mà app dùng
 * (src/docphieucan.js parseSheet + normPC, với bảng cột H_PC / PC_ALIAS / PC_REQ / H_LEGACY và các hàm trim, pad2, normDate
 * lấy nguyên văn từ ui/app/01-cau-hinh-tien-ich.js như ui/app/14-thao-tac.js gọi), rồi so TỪNG phiếu với giá trị kỳ vọng ghi cứng:
 * số phiếu, ngày, giờ, biển số, cân 1/cân 2, khối lượng kg/tấn, đơn giá; và tổng khối lượng (src/dinhmuc.js tongPhieuKg).
 * Hai file fixture được khóa bằng SHA-256: đổi dù một byte là kiểm thử báo ngay (không được sửa số kỳ vọng cho khớp). */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const XLSX = require('xlsx');
const K = require('../src/docphieucan');
const Money = require('../src/money');
const Dates = require('../src/dates');
const DM = require('../src/dinhmuc');

const FIX = path.join(__dirname, 'fixtures');
const F_CU = path.join(FIX, 'test_phieucan.xlsx');          // file mẫu cũ (tiêu đề PC_ALIAS: Số phiếu cân, Ngày cân, Biển kiểm soát, Khối lượng (tấn))
const F_MAU = path.join(FIX, 'MauPhieuCan_cong_cu.xlsx');   // file của công cụ in phiếu cân (tiêu đề ở dòng 4, ngày/giờ là số Excel, KL để trống)
const SHA = {
  [F_CU]: 'd720dfccc76baa872a23ba40ece9cc57ae26b7b766a48b7182caf6aa9b871583',
  [F_MAU]: '865be25f387fa5d8531d553472ad2a88321b29cdd3c417da65c5027ad39ce767'
};

/* Cấu hình và tiện ích lấy NGUYÊN VĂN từ giao diện (không chép tay): đổi tên cột hay cách đọc ngày ở giao diện thì kiểm thử này đi theo */
const UI = fs.readFileSync(path.join(__dirname, '..', 'ui', 'app', '01-cau-hinh-tien-ich.js'), 'utf8');
function doan(batDau, ketThuc) {
  const i = UI.indexOf(batDau); assert.ok(i >= 0, 'không thấy ' + batDau + ' trong ui/app/01');
  const j = UI.indexOf(ketThuc, i); assert.ok(j > i, 'không thấy điểm kết thúc của ' + batDau);
  return UI.slice(i, j + ketThuc.length);
}
const uiCtx = vm.createContext({XLSX, String});
vm.runInContext([
  doan('const H_PC = ', '};'), doan('const PC_ALIAS = ', '};'), doan('const PC_REQ = ', '];'),
  doan('const NC_ALIAS = ', '};'), doan('const H_LEGACY = ', '};'), 'Object.assign(H_LEGACY, NC_ALIAS);',
  doan('const trim = ', ';\n'), doan('const pad2 = ', ';\n'), doan('const normDate = v => {', '\n};'),
  'this.__ui = {H_PC, PC_ALIAS, PC_REQ, H_LEGACY, trim, pad2, normDate};'
].join('\n'), uiCtx);
const U = uiCtx.__ui;

const api = K.create({
  trim: U.trim, pad2: U.pad2, normDate: U.normDate, H_LEGACY: U.H_LEGACY, HAKMoney: Money, HAKDates: Dates,
  numSwap: s => s, fmtRaw: n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
});

/* parseSheet chạy trong renderer (FileReader + XLSX toàn cục): dựng đúng hai thứ đó quanh MỘT lần gọi, dọn lại sau */
async function napFile(file) {
  const giu = {FileReader: global.FileReader, XLSX: global.XLSX};
  global.XLSX = XLSX;
  global.FileReader = class {
    readAsArrayBuffer(buf) {
      setImmediate(() => {
        try { this.result = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength); this.onload(); }
        catch (e) { this.onerror(e); }
      });
    }
  };
  try { return await api.parseSheet(fs.readFileSync(file), 'PHIEU_CAN', U.H_PC, U.PC_REQ, api.normPC, U.PC_ALIAS); }
  finally { for (const k of Object.keys(giu)) { if (giu[k] === undefined) delete global[k]; else global[k] = giu[k]; } }
}
const chon = (r, keys) => Object.fromEntries(keys.map(k => [k, r[k]]));

test('FSC-09: hai file fixture phiếu cân giữ nguyên từng byte (SHA-256 cố định)', () => {
  for (const f of [F_CU, F_MAU]) assert.strictEqual(crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), SHA[f], path.basename(f));
});

test('FSC-09: cấu hình cột lấy từ giao diện đúng là bộ ui/app/14 dùng để nạp phiếu cân', () => {
  const ui14 = fs.readFileSync(path.join(__dirname, '..', 'ui', 'app', '14-thao-tac.js'), 'utf8');
  assert.ok(ui14.includes("pc: ['PHIEU_CAN', H_PC, PC_REQ, normPC, PC_ALIAS]"), 'ui/app/14 vẫn nạp phiếu cân bằng H_PC, PC_REQ, normPC, PC_ALIAS');
  assert.deepStrictEqual([...U.PC_REQ], ['Số phiếu', 'Ngày cân 1', 'Biển số 1']);
});

const KHOA = ['_row', 'soPhieu', 'ngay', 'ngay2', 'gioCan1', 'gioCan2', 'bienSo', 'can1', 'can2', 'klKg', 'kl', 'nguonGoc', 'khachHang', 'diaChi', 'soCT', 'trangThai', 'donGia', 'thanhTien', 'noiGiao', 'ghiChu'];

test('FSC-09: test_phieucan.xlsx (tiêu đề cũ) — từng phiếu đúng số phiếu, ngày, biển số, khối lượng; tổng 103,623 tấn', async () => {
  const r = await napFile(F_CU);
  assert.strictEqual(r.sheet, 'PHIEU_CAN');
  const ky = (row, soPhieu, ngay, bienSo, kl) => ({_row: row, soPhieu, ngay, ngay2: '', gioCan1: '', gioCan2: '', bienSo, can1: null, can2: null, klKg: null, kl,
    nguonGoc: '', khachHang: '', diaChi: '', soCT: '', trangThai: '', donGia: null, thanhTien: null, noiGiao: 'Nhà máy A', ghiChu: ''});
  assert.deepStrictEqual(r.rows.map(x => chon(x, KHOA)), [
    ky(2, 'PC001', '05/11/2026', '92C-123.45', 25.4),
    ky(3, 'PC002', '03/11/2026', '92C-678.90', 24.6),     // ô chữ “24,6” (dấu phẩy thập phân kiểu Việt)
    ky(4, 'PC003', '04/11/2026', '92C-123.45', 26.123),
    ky(5, 'PC004', '06/11/2026', '92H-111.22', 27.5)
  ]);
  assert.ok(r.rows.every(x => Array.isArray(x.giaLoi) && x.giaLoi.length === 0), 'không có lỗi đơn giá');
  assert.ok(r.rows.every(x => Dates.isValid(x.ngay)), 'mọi ngày cân là ngày có thật');
  assert.deepStrictEqual(r.rows.map(x => DM.kgPhieu(x)), [25400, 24600, 26123, 27500]);
  assert.strictEqual(api.totalKg(r.rows), 103623); assert.strictEqual(DM.tongPhieuTan(r.rows), 103.623); assert.strictEqual(api.fmtT(api.totalKg(r.rows)), '103,623');
  /* theo biển số (khóa BKS chuẩn hóa): 92C12345 có 2 phiếu */
  const theoXe = {}; r.rows.forEach(x => { const k = api.bienKey(x.bienSo); theoXe[k] = (theoXe[k] || 0) + DM.kgPhieu(x); });
  assert.deepStrictEqual(theoXe, {'92C12345': 51523, '92C67890': 24600, '92H11122': 27500});
});

test('FSC-09: MauPhieuCan_cong_cu.xlsx (file công cụ in phiếu) — từng phiếu đúng ngày/giờ từ số Excel, KL = Cân 1 − Cân 2, đơn giá; tổng 37,950 tấn', async () => {
  const r = await napFile(F_MAU);
  assert.strictEqual(r.sheet, 'PhieuCan', 'không có tab PHIEU_CAN: dùng tab đầu');
  const DC1 = 'TĐS 125, TBĐ 01, Thôn Mỹ Sơn, xã Thu Bồn, TP. Đà Nẵng', DC2 = 'Thôn 3, xã Quế Sơn Trung, TP. Đà Nẵng';
  const ky = (row, soPhieu, ngay, gio1, gio2, bienSo, can1, can2, klKg, kl, khachHang, diaChi, donGia, soCT) => ({_row: row, soPhieu, ngay, ngay2: ngay, gioCan1: gio1, gioCan2: gio2, bienSo, can1, can2, klKg, kl,
    nguonGoc: 'DT_ĐL', khachHang, diaChi, soCT, trangThai: 'OK', donGia, thanhTien: null, noiGiao: '', ghiChu: ''});
  assert.deepStrictEqual(r.rows.map(x => chon(x, KHOA)), [
    ky(5, '101', '28/10/2026', '06:15:30', '06:48:02', '92C-25941', 15900, 5460, 10440, 10.44, 'TRẦN ANH LAN', DC1, 1710000, '101/2026/NK'),
    ky(6, '102', '28/10/2026', '13:05:11', '13:40:45', '92C-15844', 21000, 7580, 13420, 13.42, 'TRẦN ANH LAN', DC1, 1720000, '102/2026/NK'),
    ky(7, '103', '29/10/2026', '18:39:50', '19:06:40', '92C-11918', 24060, 9970, 14090, 14.09, 'NGUYỄN VĂN A', DC2, 1720000, '103/2026/NK')
  ], 'đúng 3 phiếu (các dòng trống phía dưới bị bỏ), tiêu đề tìm thấy ở dòng 4');
  assert.ok(r.rows.every(x => x.giaLoi.length === 0));
  assert.ok(r.rows.every(x => Dates.isValid(x.ngay) && Dates.isValid(x.ngay2)));
  assert.strictEqual(api.totalKg(r.rows), 37950); assert.strictEqual(DM.tongPhieuTan(r.rows), 37.95); assert.strictEqual(api.fmtT(37950), '37,950');
  /* thành tiền (đ) = kg × đơn giá đồng/tấn ÷ 1000: các con số dùng cho biểu mẫu thanh toán */
  assert.deepStrictEqual(r.rows.map(x => DM.kgPhieu(x) * x.donGia / 1000), [17852400, 23082400, 24234800]);
  assert.strictEqual(r.rows.reduce((a, x) => a + DM.kgPhieu(x) * x.donGia / 1000, 0), 65169600);
});

test('FSC-09: cùng một bộ đọc, file thiếu cột bắt buộc bị từ chối với tên cột thiếu (không nạp im lặng)', async () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Số phiếu', 'Ngày cân 1', 'KL'], ['P1', '05/11/2026', 25000]]), 'PHIEU_CAN');
  const tam = path.join(require('os').tmpdir(), 'dot12-thieu-cot-' + process.pid + '.xlsx');
  XLSX.writeFile(wb, tam);
  try { await assert.rejects(napFile(tam), /File thiếu cột: Biển số 1/); }
  finally { fs.rmSync(tam, {force: true}); }
});
