'use strict';
/* Thư viện SheetJS nhúng trong công cụ in phiếu cân (renderer/PhieuCan.html). Bản 0.18.5 cũ có hai lỗ hổng khi đọc file Excel
 * (CVE-2023-30533, CVE-2024-22363), nên khối thư viện được thay bằng đúng bản 0.20.3 mà giao diện chính dùng (node_modules/xlsx).
 * Phần còn lại của file (bố cục theo mm, khổ giấy, chữ, mã công cụ) vẫn giữ nguyên từng byte như bản gốc. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'renderer', 'PhieuCan.html'), 'latin1').replace(/\r\n/g, '\n');
const MO = '<script>/*! xlsx.js';
const start = html.indexOf(MO) + '<script>'.length, end = html.indexOf('</script>', start);
const lib = Buffer.from(html.slice(start, end), 'latin1').toString('utf8');
// Mã băm SHA-256 của file gốc khi bỏ riêng phần thân khối thư viện SheetJS: không đổi so với bản người dùng cung cấp,
// trừ một thay đổi có chủ đích ở 3.9.29 (chủ đồng ý): dòng “Nơi lập, ngày …” thoát ký tự HTML bằng esc(o.place).
const NGOAI_THU_VIEN = 'f39237184a16d1ca15e60b94b8201f85c085b64bd2c5bcd0aa390ddf4d1857c1';

test('công cụ in phiếu cân nhúng SheetJS 0.20.3 trở lên (đã vá lỗ hổng đọc file Excel)', () => {
  assert.ok(start > 0 && end > start, 'không tìm thấy khối thư viện SheetJS');
  const v = (lib.match(/\.version="(\d+)\.(\d+)\.(\d+)"/) || []).slice(1).map(Number);
  assert.strictEqual(v.length, 3);
  assert.ok(v[0] > 0 || v[1] > 20 || (v[1] === 20 && v[2] >= 2), 'SheetJS ' + v.join('.') + ' còn lỗ hổng, cần 0.20.2 trở lên');
});

test('chỉ khối thư viện SheetJS được thay: phần còn lại của file giữ nguyên bản gốc từng byte', () => {
  const ngoai = Buffer.from(html.slice(0, start) + html.slice(end), 'latin1');
  assert.strictEqual(crypto.createHash('sha256').update(ngoai).digest('hex'), NGOAI_THU_VIEN);
});

test('thư viện nhúng trùng từng byte với node_modules/xlsx của dự án (cùng bản với giao diện chính)', t => {
  const f = path.join(root, 'node_modules', 'xlsx', 'dist', 'xlsx.full.min.js');
  if (!fs.existsSync(f)) return t.skip('chưa cài node_modules');
  assert.strictEqual(lib, fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'));
});

test('thư viện nhúng ghi rồi đọc lại đúng bảng phiếu cân như công cụ dùng (aoa_to_sheet, write, read, sheet_to_json)', () => {
  const ctx = {console}; ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx); vm.runInContext(lib, ctx);
  const X = ctx.XLSX;
  const a = [['Số phiếu', 'Ngày cân 1', 'Giờ cân 1', 'Biển số 1', 'Cân 1', 'Cân 2', 'KL', 'Khách hàng', 'Địa chỉ', 'ĐG_AD', 'Thành tiền'],
    ['PA1', '05/10/2026', '08:15:00', '92C-12345', 40400, 15000, 25400, 'NGUYỄN VĂN AN', 'Thôn A, Xã B', 1250000, 31750000],
    ['a"b', '', '', '92C-6', '', '', 9250, 'CTY A & B <x>', '', 0.5, -1]];
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(a), 'PHIEU_CAN');
  const buf = X.write(wb, {type: 'array', bookType: 'xlsx'});
  const wb2 = X.read(buf, {type: 'array'});
  assert.deepStrictEqual(JSON.parse(JSON.stringify(X.utils.sheet_to_json(wb2.Sheets.PHIEU_CAN, {header: 1, raw: true, defval: ''}))), a);
});
