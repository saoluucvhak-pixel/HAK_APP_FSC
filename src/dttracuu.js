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
  /* ---------- DÒNG DANH MỤC HỢP NHẤT (3.9.8) ----------
   * Từ 3.0 người và xe mới chỉ được ghi vào db.dmDoiTuong / db.dmXe; dmLaoDong và dmXeVC chỉ còn dòng cũ. Màn hình, tổng hợp, tìm kiếm và việc cần làm phải đọc bảng MỚI trước,
   * dòng cũ chỉ bù khi người / xe chưa có ở bảng mới (bảng mới là bản chuẩn: người đã có hồ sơ mới thì dòng cũ cùng CCCD không hiện lại, kể cả khi hồ sơ mới đang ngừng).
   * Trả dòng đúng dạng dòng cũ ({ngayCapNhat, cccd, ten, ..., viTri} / {bienSo, hanDangKiem, hanBaoHiem, hanGplx, taiXe, ...}) để mã dùng dòng cũ không đổi. Hàm thuần, không sửa db. */
  const BKS = () => (typeof require === 'function' ? require('./bks.js') : root.HAKBks);
  function dongLaoDong(db) {
    const dmDT = (db && db.dmDoiTuong) || [], vt = (db && db.dmViTri) || [], viTri = id => { const v = id ? vt.find(x => x && x.id === id) : null; return v ? s(v.ten) : ''; };
    const moi = nguoiTheoVaiTro(dmDT, 'nhanCong').map(({dt, ng}) => ({ngayCapNhat: s(dt.ngayCapNhat), cccd: so(ng.cccd), ten: s(ng.hoTen), gioiTinh: s(ng.gioiTinh), ngaySinh: s(ng.ngaySinh), diaChi: s(ng.diaChi), ngayCap: s(ng.ngayCap), noiCap: s(ng.noiCap), sdt: s(ng.sdt),
      chucVu: '', viTri: viTri(ng.viTriId)})).filter(r => r.ten);
    const co = new Set(tatCaNguoi(dmDT).map(x => so(x.ng.cccd)).filter(Boolean));
    return moi.concat(((db && db.dmLaoDong) || []).filter(r => r && !(so(r.cccd) && co.has(so(r.cccd)))));
  }
  function dongXe(db) {
    const dmDT = (db && db.dmDoiTuong) || [], dmX = (db && db.dmXe) || [], B = BKS();
    const moi = dmX.filter(x => x && !x.ngung && s(x.bks)).map(x => {
      const cx = x.chuXeId ? (timNguoi(dmDT, x.chuXeId) || null) : null, pn = x.chuXeId && !cx ? tim(dmDT, x.chuXeId) : null, tx = x.taiXeId ? timNguoi(dmDT, x.taiXeId) : null;
      return {ngayCapNhat: s(x.ngayCapNhat), bienSo: s(x.bks), hanDangKiem: s(x.hanKiemDinh), hanBaoHiem: s(x.hanBaoHiem), loaiXe: s(x.loaiXe),
        chuXe: cx ? s(cx.ng.hoTen) : pn ? s(pn.ten) : '', cccd: cx ? so(cx.ng.cccd) : '', taiXe: tx ? s(tx.ng.hoTen) : '', cccdTx: tx ? so(tx.ng.cccd) : '', gplx: tx ? s(tx.ng.gplx) : '', hanGplx: tx ? s(tx.ng.hanGplx) : ''};
    });
    const co = new Set(dmX.filter(x => x && s(x.bks)).map(x => B.khoa(x.bks)));
    return moi.concat(((db && db.dmXeVC) || []).filter(r => r && !co.has(B.khoa(r.bienSo))));
  }
  const api = {s, so, fold, tatCaNguoi, tim, timNguoi, timCccd, nhanNguoi, nguoiTheoVaiTro, dongLaoDong, dongXe};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HAKDTTraCuu = api;
})(typeof self !== 'undefined' ? self : this);
