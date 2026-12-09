'use strict';
/* Mở URL ngoài (trình duyệt hệ thống) CHỈ khi đúng đích cho phép. Dùng cho đăng nhập Google: chỉ https://accounts.google.com/...
 * Sai scheme, sai host, có thông tin đăng nhập trong URL hoặc không phân tích được: từ chối, ghi log cảnh báo (không ghi nguyên URL, tránh lộ tham số), ném lỗi
 * để nơi gọi (GoogleAuth) báo "Không mở được trình duyệt". Không phụ thuộc Electron để kiểm thử bằng Node. */
const GOOGLE_AUTH_PREFIX = 'https://accounts.google.com/';
function kiemUrlGoogle(u) {
  let x; try { x = new URL(String(u)); } catch (_) { return 'URL không hợp lệ'; }
  if (x.protocol !== 'https:') return 'sai scheme ' + x.protocol;
  if (x.hostname !== 'accounts.google.com' || x.port) return 'sai host ' + x.host;
  if (x.username || x.password) return 'URL chứa thông tin đăng nhập';
  if (!x.href.startsWith(GOOGLE_AUTH_PREFIX)) return 'không bắt đầu bằng ' + GOOGLE_AUTH_PREFIX;
  return '';
}
/* tạo hàm openExternal có kiểm tra: mo(url) là shell.openExternal, log(muc, noiDung) là bộ ghi nhật ký của main */
function moGoogleAnToan(mo, log) {
  return async u => {
    const loi = kiemUrlGoogle(u);
    if (loi) { if (log) log('WARN', 'OPEN_EXTERNAL_DENIED google-auth: ' + loi); throw new Error('Đã chặn mở địa chỉ không phải trang đăng nhập Google (' + loi + ').'); }
    return mo(u);
  };
}
module.exports = {GOOGLE_AUTH_PREFIX, kiemUrlGoogle, moGoogleAnToan};
