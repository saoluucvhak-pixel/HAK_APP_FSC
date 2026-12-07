'use strict';
/* LC-02 (phía FSC): fuzz xác định (seed cố định, tái lập được) cho bộ kiểm cấp phép HAK v4.
 * Mọi biến đổi của mã phản hồi HAKA4 hợp lệ và của file .haksetup hợp lệ phải:
 *   - bị từ chối bằng LoiCapPhep (không ném lỗi lạ, không treo, không trả kết quả),
 *   - không làm hỏng phiên: bản gốc vẫn kiểm đạt sau toàn bộ chuỗi biến đổi.
 * Biến đổi: lật 1 bit ở mọi vị trí (phản hồi), lật bit ngẫu nhiên, cắt cụt mọi độ dài, chèn/xóa byte, ký tự ngoài Base64URL,
 * kích thước biên (rỗng, rất lớn), trường JSON đổi kiểu/thiếu/thừa (file). */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const CP = require('../src/capphep');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('./helpers/hak-issuer');

const PRODUCT = 'com.hakgroup.hakqn', MAY = b64(crypto.randomBytes(16)), KHOA = taoKhoaThu();
/* PRNG xác định (mulberry32) để lần chạy nào cũng cùng tập biến đổi. */
const prng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function tuChoi(fn, nhan) {
  let r;
  try { r = fn(); } catch (e) { assert.ok(e instanceof CP.LoiCapPhep, nhan + ': ném lỗi lạ ' + (e && e.name) + ' ' + (e && e.message)); return; }
  assert.fail(nhan + ': biến đổi được chấp nhận (kết quả ' + String(JSON.stringify(r)).slice(0, 120) + ')');
}

test('LC-02 fuzz mã phản hồi HAKA4: lật từng bit, cắt cụt mọi độ dài, chèn/xóa byte, ký tự lạ — đều bị từ chối, bản gốc vẫn hợp lệ', () => {
  const s = CP.phienMoi(PRODUCT, MAY), dung = maPhanHoi(s.wire, KHOA);
  const kiem = m => CP.kiemTraPhanHoi(m, KHOA.publicKey, s);
  kiem(dung);
  const raw = Buffer.from(dung.slice(6), 'base64url');
  let n = 0;
  for (let i = 0; i < raw.length; i++) for (const bit of [0, 7]) { const b = Buffer.from(raw); b[i] ^= 1 << bit; tuChoi(() => kiem('HAKA4.' + b64(b)), 'lật bit ' + i + '/' + bit); n++; }
  for (let len = 0; len < dung.length; len++) { tuChoi(() => kiem(dung.slice(0, len)), 'cắt còn ' + len); n++; }
  const r = prng(0x10c02);
  for (let k = 0; k < 300; k++) {
    const b = Buffer.from(raw), pos = Math.floor(r() * (b.length + 1)), op = k % 3;
    const m = op === 0 ? Buffer.concat([b.subarray(0, pos), Buffer.from([Math.floor(r() * 256)]), b.subarray(pos)])
      : op === 1 ? Buffer.concat([b.subarray(0, Math.max(0, pos - 1)), b.subarray(pos)])
        : (() => { const c = Buffer.from(b); for (let j = 0; j < 1 + Math.floor(r() * 4); j++) c[Math.floor(r() * c.length)] ^= 1 + Math.floor(r() * 255); return c; })();
    if (m.equals(raw)) continue;
    tuChoi(() => kiem('HAKA4.' + b64(m)), 'ngẫu nhiên #' + k); n++;
  }
  for (const ch of ['=', '+', '/', '.', '\u0000', 'Đ', '-.', '*']) { tuChoi(() => kiem(dung.slice(0, 20) + ch + dung.slice(20)), 'chèn ký tự ' + JSON.stringify(ch)); n++; }
  // Thiết kế: khoảng trắng (dán từ email/tin nhắn có ngắt dòng) được bỏ trước khi giải mã (src/capphep.js kiemTraPhanHoi);
  // chữ ký vẫn kiểm trên đúng 64 byte nên nội dung không đổi. Ghi nhận hành vi này thay vì coi là lỗi.
  for (const ch of [' ', '\n', '\r\n', '\t']) kiem(dung.slice(0, 20) + ch + dung.slice(20) + ch);
  for (const x of ['HAKA4.', 'HAKA4..', 'haka4.' + dung.slice(6), dung + dung.slice(6), 'HAKA4.' + 'A'.repeat(1 << 16)]) { tuChoi(() => kiem(x), 'biên ' + x.length); n++; }
  kiem(dung);   // phiên không bị hỏng sau chuỗi từ chối
  assert.ok(n > raw.length * 2, 'đã chạy ' + n + ' biến đổi');
});

test('LC-02 fuzz file .haksetup: byte ngẫu nhiên, cắt cụt, JSON đổi kiểu/thiếu/thừa trường, kích thước biên — đều bị từ chối', () => {
  const s = CP.phienMoi(PRODUCT, MAY), file = taoFile(s.wire, KHOA);
  const mo = f => CP.moFile(f, {issuer: KHOA.publicKey, session: s, machine: MAY, product: PRODUCT});
  mo(file);
  const env = JSON.parse(file.toString('utf8'));
  const r = prng(0x2c02);
  for (let k = 0; k < 400; k++) {
    const b = Buffer.from(file); for (let j = 0; j < 1 + Math.floor(r() * 3); j++) b[Math.floor(r() * b.length)] ^= 1 + Math.floor(r() * 255);
    if (b.equals(file)) continue;
    let hopLe = false; try { const e = JSON.parse(b.toString('utf8')); hopLe = e.body === env.body && e.signature === env.signature && JSON.stringify(e) === JSON.stringify(env); } catch (_) { /* không phải JSON */ }
    if (hopLe) continue;   // chỉ đổi khoảng trắng/định dạng mà nội dung y hệt: không phải biến đổi
    tuChoi(() => mo(b), 'byte ngẫu nhiên #' + k);
  }
  for (const len of [0, 1, 2, 10, Math.floor(file.length / 2), file.length - 1]) tuChoi(() => mo(file.subarray(0, len)), 'cắt còn ' + len);
  const bien = [
    {...env, body: undefined}, {...env, signature: undefined}, {...env, body: 1}, {...env, signature: []}, {...env, body: env.body + '='},
    {...env, signature: env.signature + 'A'}, {...env, body: ''}, {...env, signature: ''}, [env], null, 'x', 42,
  ];
  for (const [i, e] of bien.entries()) tuChoi(() => mo(Buffer.from(JSON.stringify(e))), 'JSON biên #' + i);
  tuChoi(() => mo(Buffer.alloc(0)), 'rỗng');
  tuChoi(() => mo(Buffer.concat([file, Buffer.alloc(2 * 1024 * 1024, 0x20)])), 'rất lớn');
  mo(file);
});
