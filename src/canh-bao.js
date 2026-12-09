'use strict';
/* CẢNH BÁO KHI BỎ QUA LỖI PHỤ trong luồng đọc/ghi quan trọng (thay cho catch rỗng): không đổi luồng xử lý, chỉ ghi lại để tra cứu.
 * Tiến trình chính nối vào nhật ký ứng dụng (src/main.js: datNoiGhi(m => log('WARN', m))); chạy riêng (test, công cụ) thì ra console.warn.
 * Không ghi nội dung dữ liệu hay khóa: chỉ nơi phát sinh, việc đang làm, mã lỗi và thông điệp lỗi hệ thống. */
let noiGhi = m => console.warn(m);
function datNoiGhi(fn) { noiGhi = typeof fn === 'function' ? fn : (m => console.warn(m)); }
function canhBao(nguon, viec, err) {
  const ma = err && err.code ? ' [' + err.code + ']' : '';
  const msg = 'WARN ' + nguon + ': ' + viec + ' thất bại' + ma + (err && err.message ? ': ' + err.message : '');
  try { noiGhi(msg); } catch (_) { /* nơi ghi lỗi thì thôi: cảnh báo không được làm hỏng luồng chính */ }
  return msg;
}
module.exports = {canhBao, datNoiGhi};
