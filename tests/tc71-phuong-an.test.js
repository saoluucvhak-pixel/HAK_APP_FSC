'use strict';
/* TC-71 — kiểm thử ÂM/DƯƠNG cho hai phương án xử lý mất file đồng hồ (src/clock-anchor.js). Mặc định app KHÔNG bật phương án nào
 * (chờ chủ sở hữu quyết định, docs/TC71_QUYET_DINH_CHINH_SACH.md); test này chứng minh từng phương án làm đúng điều nó hứa và nêu rõ cái giá. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const {LicenseClock} = require('../src/license-clock');
const CA = require('../src/clock-anchor');
const {Store} = require('../src/store');

const id = s => Buffer.from(s), un = b => b.toString(), NGAY = 86400000, T0 = Date.UTC(2026, 11, 8, 8);
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc71pa-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const clock = (dir, now, o = {}) => new LicenseClock({dir, protect: id, unprotect: un, now: () => now, ...o});

/* Một máy đã kích hoạt, dùng 30 ngày: CSDL công ty có dữ liệu ghi ở T0+30 ngày, file mốc phụ, giấy phép issuedAt = T0. */
function mayDaDung(t) {
  const dir = tmp(t), dbFile = path.join(dir, 'cty', 'hakqn.sqlite'), mirrorDir = path.join(dir, 'cty');
  fs.mkdirSync(mirrorDir, {recursive: true});
  const s = new Store(dbFile); s.save({v: 2, rs: {o1: {id: 'o1', info: {ten: 'CHỦ'}, forests: {}}}});
  s.db.prepare('UPDATE owners SET updated_at=?').run(new Date(T0 + 30 * NGAY).toISOString()); s.close();
  const c = clock(dir, T0 + 30 * NGAY); assert.equal(c.check({force: true}).ok, true);
  CA.ghiMirror(mirrorDir, T0 + 30 * NGAY, id);
  const licenseFile = path.join(dir, 'license-4001234567.haklic'); fs.writeFileSync(licenseFile, 'x');
  const nguon = {coGiayPhep: () => fs.existsSync(licenseFile), csdl: () => [dbFile], mirrorDirs: () => [mirrorDir], issuedAtMs: () => [T0], unprotect: un};
  return {dir, dbFile, mirrorDir, licenseFile, nguon, clockFile: c.file};
}

test('Hiện trạng (không phương án): xóa file đồng hồ + lùi 10 ngày → KHÔNG phát hiện (lỗ hổng TC-71)', t => {
  const m = mayDaDung(t); fs.rmSync(m.clockFile);
  assert.equal(clock(m.dir, T0 + 20 * NGAY).check().ok, true);
});

test('PA1 dương: cài mới (không giấy phép, không dữ liệu) chạy bình thường như lần đầu', t => {
  const dir = tmp(t);
  const c = clock(dir, T0, {onMissing: CA.mocDuPhong({coGiayPhep: () => false, csdl: () => [path.join(dir, 'khong-co.sqlite')], mirrorDirs: () => [path.join(dir, 'x')], issuedAtMs: () => [], unprotect: un})});
  const r = c.check(); assert.equal(r.ok, true); assert.equal(r.now, T0);
});

test('PA1 âm: xóa file đồng hồ có chủ đích rồi lùi giờ → CLOCK_ROLLBACK nhờ mốc dữ liệu / mốc phụ', t => {
  const m = mayDaDung(t); fs.rmSync(m.clockFile);
  assert.equal(clock(m.dir, T0 + 20 * NGAY, {onMissing: CA.mocDuPhong(m.nguon)}).check().code, 'CLOCK_ROLLBACK');
  // chỉ còn mốc dữ liệu (xóa cả mốc phụ) vẫn phát hiện
  fs.rmSync(path.join(m.mirrorDir, CA.MIRROR));
  assert.equal(clock(m.dir, T0 + 20 * NGAY, {onMissing: CA.mocDuPhong(m.nguon)}).check().code, 'CLOCK_ROLLBACK');
});

test('PA1 dương: mất file đồng hồ do lỗi ổ đĩa, giờ máy ĐÚNG → không khóa người dùng; file được tạo lại với mốc ≥ mốc dự phòng', t => {
  const m = mayDaDung(t); fs.rmSync(m.clockFile);
  const c = clock(m.dir, T0 + 31 * NGAY, {onMissing: CA.mocDuPhong(m.nguon)});
  const r = c.check(); assert.equal(r.ok, true); assert.ok(fs.existsSync(m.clockFile));
  // lệch nhỏ trong dung sai 120 giây không bị khóa
  fs.rmSync(m.clockFile);
  assert.equal(clock(m.dir, T0 + 30 * NGAY - 60000, {onMissing: CA.mocDuPhong(m.nguon)}).check().ok, true);
});

test('PA1 âm: khôi phục file đồng hồ CŨ (snapshot riêng file) → floorOf lấy mốc dữ liệu mới hơn → CLOCK_ROLLBACK', t => {
  const m = mayDaDung(t);
  const cu = path.join(m.dir, 'cu.bin');
  clock(path.join(m.dir, 'tam'), T0 + 1 * NGAY).check({force: true}); fs.copyFileSync(path.join(m.dir, 'tam', 'license-clock.bin'), cu);
  fs.copyFileSync(cu, m.clockFile);   // file đồng hồ bị thay bằng bản ngày T0+1
  assert.equal(clock(m.dir, T0 + 5 * NGAY).check().ok, true, 'hiện trạng: không phát hiện');
  const floorOf = () => CA.mocDuPhong(m.nguon)().floor;
  assert.equal(clock(m.dir, T0 + 5 * NGAY, {floorOf}).check().code, 'CLOCK_ROLLBACK');
});

test('PA1 giới hạn: xóa CẢ đồng hồ, mốc phụ và dữ liệu nghiệp vụ → chỉ còn issuedAt đã ký làm sàn (lùi về trước ngày cấp vẫn bị chặn)', t => {
  const m = mayDaDung(t); fs.rmSync(m.clockFile); fs.rmSync(path.join(m.mirrorDir, CA.MIRROR)); fs.rmSync(m.dbFile);
  assert.equal(clock(m.dir, T0 + 20 * NGAY, {onMissing: CA.mocDuPhong(m.nguon)}).check().ok, true, 'giới hạn offline: không còn mốc nào sau ngày cấp');
  assert.equal(clock(m.dir, T0 - 1 * NGAY, {onMissing: CA.mocDuPhong(m.nguon)}).check().code, 'CLOCK_ROLLBACK');
});

test('PA1: CSDL hỏng/không đọc được không làm sập — coi như không có mốc từ CSDL đó', t => {
  const dir = tmp(t), f = path.join(dir, 'hong.sqlite'); fs.writeFileSync(f, 'khong phai sqlite');
  assert.equal(CA.mocCsdl(f), 0);
});

test('PA2 âm: đã kích hoạt mà mất file đồng hồ → CLOCK_UNAVAILABLE kể cả khi lùi giờ', t => {
  const m = mayDaDung(t); fs.rmSync(m.clockFile);
  assert.equal(clock(m.dir, T0 + 20 * NGAY, {onMissing: CA.nghiemNgat(m.nguon)}).check().code, 'CLOCK_UNAVAILABLE');
});

test('PA2 cái giá: mất file do lỗi ổ đĩa, giờ máy đúng → VẪN khóa người dùng hợp lệ (cần HAK cấp lại)', t => {
  const m = mayDaDung(t); fs.rmSync(m.clockFile);
  assert.equal(clock(m.dir, T0 + 31 * NGAY, {onMissing: CA.nghiemNgat(m.nguon)}).check().code, 'CLOCK_UNAVAILABLE');
});

test('PA2 dương: cài mới chưa kích hoạt → chạy như lần đầu; file đồng hồ còn → không ảnh hưởng', t => {
  const dir = tmp(t);
  assert.equal(clock(dir, T0, {onMissing: CA.nghiemNgat({coGiayPhep: () => false})}).check().ok, true);
  const m = mayDaDung(t);
  assert.equal(clock(m.dir, T0 + 31 * NGAY, {onMissing: CA.nghiemNgat(m.nguon)}).check().ok, true);
});
