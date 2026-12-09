'use strict';
/* TC-71 — XÓA FILE ĐỒNG HỒ trên đường GiayPhep / khởi động thường (không qua Recovery). Ghi nhận HÀNH VI THẬT, không nâng PASS:
 *  (1) xóa trong lúc đang chạy: mốc thời gian trong bộ nhớ vẫn giữ → lùi giờ vẫn bị CLOCK_ROLLBACK, giấy phép bị khóa; lần ghi mốc kế tiếp tạo lại file;
 *  (2) xóa rồi KHỞI ĐỘNG LẠI: LicenseClock coi như lần đầu (high = 0) → lùi giờ KHÔNG còn bị phát hiện ở đường GiayPhep thường.
 *      Đây là giới hạn offline đã chốt (LC-48: không chống khôi phục snapshot/xóa trạng thái toàn máy); hạn ký số (expiresAt) vẫn được kiểm theo giờ máy.
 *  (3) đường Recovery (requireExisting) vẫn từ chối CLOCK_UNAVAILABLE — đã có ở tests/recovery-rc01-rc60.test.js (RC-29).
 * Đóng TC-71 theo Expected “không tự coi lần đầu” cần chủ sở hữu quyết định đổi chính sách (ngoài phạm vi agent) — xem docs/PHAN_LOAI_DOT11.md. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const {LicenseClock} = require('../src/license-clock');

const id = s => Buffer.from(s), ngay = 86400000;
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc71-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };

test('TC-71 (1): xóa file đồng hồ khi đang chạy — mốc trong bộ nhớ vẫn chặn lùi giờ; file được tạo lại ở lần ghi mốc kế tiếp', t => {
  const dir = tmp(t); let now = Date.UTC(2026, 11, 8);
  const c = new LicenseClock({dir, protect: id, unprotect: b => b.toString(), now: () => now});
  assert.equal(c.check().ok, true); assert.ok(fs.existsSync(c.file));
  now += 10 * ngay; assert.equal(c.check({force: true}).ok, true);
  fs.rmSync(c.file);
  now -= 5 * ngay;
  assert.equal(c.check().code, 'CLOCK_ROLLBACK', 'mốc trong bộ nhớ vẫn phát hiện lùi giờ sau khi file bị xóa');
  now += 6 * ngay; assert.equal(c.check({force: true}).ok, true);
  assert.ok(fs.existsSync(c.file), 'file đồng hồ được ghi lại');
  assert.equal(JSON.parse(fs.readFileSync(c.file, 'utf8')).high, now);
});

test('TC-71 (2): xóa file đồng hồ rồi khởi động lại — đường GiayPhep thường coi như lần đầu, lùi giờ không còn bị phát hiện (giới hạn offline LC-48)', t => {
  const dir = tmp(t); let now = Date.UTC(2026, 11, 8);
  const c1 = new LicenseClock({dir, protect: id, unprotect: b => b.toString(), now: () => now});
  now += 30 * ngay; assert.equal(c1.check({force: true}).ok, true);
  // đối chứng: KHÔNG xóa file → tiến trình mới vẫn chặn lùi giờ
  const doiChung = new LicenseClock({dir, protect: id, unprotect: b => b.toString(), now: () => now - 10 * ngay});
  assert.equal(doiChung.check().code, 'CLOCK_ROLLBACK');
  fs.rmSync(c1.file);
  const c2 = new LicenseClock({dir, protect: id, unprotect: b => b.toString(), now: () => now - 10 * ngay});
  const r = c2.check();
  assert.equal(r.ok, true, 'hành vi hiện tại: không phát hiện được (ghi nhận giới hạn, không phải PASS của TC-71)');
  assert.equal(r.now, now - 10 * ngay);
  // đường bắt buộc có trạng thái (Recovery) vẫn từ chối
  const c3 = new LicenseClock({dir: tmp(t), protect: id, unprotect: b => b.toString(), now: () => now});
  assert.equal(c3.check({requireExisting: true}).code, 'CLOCK_UNAVAILABLE');
});
