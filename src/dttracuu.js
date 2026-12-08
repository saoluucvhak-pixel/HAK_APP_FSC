/* TRA CỨU DANH MỤC ĐỐI TƯỢNG — hàm thuần chỉ đọc, tầng dưới của src/doituong.js và src/xedm.js.
 * Tách ra để bỏ vòng phụ thuộc doituong ↔ xedm (.hakquality.json: dependency-cycle): xedm.js chỉ cần tra người/pháp nhân,
 * doituong.js cần xedm.js để tạo danh mục xe từ hồ sơ lô. Module này không require module nghiệp vụ nào.
 * doituong.js xuất lại đúng các hàm này (HAKDoiTuong.tim, timNguoi, ...) nên mã gọi cũ không đổi. */
(function (root) {
  'use strict';
  const s = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const so = v => String(v == null ? '' : v).replace(/\D/g, '');
  const fold = v => s(v).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const tatCaNguoi = dm => (dm || []).flatMap(dt => (dt.nguoi || []).map(ng => ({dt, ng})));
  const tim = (dm, id) => (dm || []).find(x => x.id === id) || null;
  const timNguoi = (dm, id) => { for (const dt of dm || []) { const ng = (dt.nguoi || []).find(p => p.id === id); if (ng) return {dt, ng}; } return null; };
  const timCccd = (dm, cccd) => { const k = so(cccd); return k ? tatCaNguoi(dm).find(x => so(x.ng.cccd) === k) || null : null; };
  /* nhãn một người cho bộ chọn: tên đối tượng và họ tên khi khác nhau (một đối tượng nhiều người) */
  const nhanNguoi = (dt, ng) => (dt.nguoi || []).length > 1 || fold(dt.ten) !== fold(ng.hoTen) ? dt.ten + ' — ' + ng.hoTen : ng.hoTen;
  /* mọi người đang dùng có chức vụ `vai` (nhanCong | taiXe | chuXe): [{dt, ng, nhan}] */
  const nguoiTheoVaiTro = (dm, vai) => tatCaNguoi(dm).filter(x => !x.dt.ngung && !x.ng.ngung && x.ng.vaiTro && x.ng.vaiTro[vai]).map(x => Object.assign(x, {nhan: nhanNguoi(x.dt, x.ng)}))
    .sort((a, b) => a.nhan.localeCompare(b.nhan, 'vi'));
  const api = {s, so, fold, tatCaNguoi, tim, timNguoi, timCccd, nhanNguoi, nguoiTheoVaiTro};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HAKDTTraCuu = api;
})(typeof self !== 'undefined' ? self : this);
