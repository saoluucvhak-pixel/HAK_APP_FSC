/* TRANG TỔNG HỢP THEO ĐỐI TƯỢNG (bản 2.2, mục 5.2): người, xe, đối tác, chủ rừng. Hàm thuần, chỉ đọc dữ liệu (xuyên lô).
 * Mỗi hàm trả {tieuDe, muc: [{ten, cot: [...], dong: [[...]]}], ghiChu: [...]} để giao diện dựng bảng; không có nơi nhập mới. */
(function (root) {
  const DMU = () => (typeof require === 'function' ? require('./dinhmuc.js') : root.HAKDinhMuc);   // một cách tính khối lượng phiếu cân (src/dinhmuc.js)
  const BKS = () => (typeof require === 'function' ? require('./bks.js') : root.HAKBks);   // một quy tắc chuẩn hóa BKS (src/bks.js)
  const s = v => String(v == null ? '' : v).trim();
  const digits = v => s(v).replace(/\D/g, '');
  const plate = v => BKS().khoa(v);
  const tan = v => Math.round(v * 1000) / 1000;
  const DT = () => (typeof require === 'function' ? require('./dttracuu.js') : root.HAKDTTraCuu);   // dòng người / xe hợp nhất: bảng mới (dmDoiTuong, dmXe) trước, dòng cũ bù
  const DM = (typeof require !== 'undefined') ? require('./danhmuc') : root.HAKDanhMuc;
  const lots = db => { const out = []; Object.values((db && db.rs) || {}).forEach(o => Object.values((o && o.forests) || {}).forEach(f => out.push({o, f, oid: o.id, ma: s((f.info || {}).maRung) || f.id}))); return out; };
  const doiTen = (f, id) => { const d = (f.doi || []).find(x => x.id === id); return d ? (s(d.ten) || 'Đội') : ''; };
  const hdTen = (f, id) => { const h = (f.hdvc || []).find(x => x.id === id); return h ? (s(h.ten) || 'Đội xe') : ''; };
  const sumKl = pcs => DMU().tongPhieuTan(pcs);   // làm tròn từng phiếu đến kg rồi cộng (một định nghĩa: src/dinhmuc.js)
  /* 3.9.9: phiếu cân của MỘT đội trong lô, cùng quy tắc gán với khi lưu (src/model.js ensureForest): lô một đội (hoặc chưa tách đội) → mọi phiếu của lô, kể cả phiếu chưa gán doiId;
   * lô nhiều đội → phiếu gán đúng doiId (phiếu chưa gán đội không tính cho đội nào). Người chưa gán đội ở lô nhiều đội: không có phiếu. */
  const motDoi = f => (f.doi || []).length === 1 ? f.doi[0].id : '';
  const phieuCuaDoi = (f, doiId) => { const pcs = f.pc || []; if ((f.doi || []).length <= 1) return doiId && motDoi(f) && doiId !== motDoi(f) ? [] : pcs; return doiId ? pcs.filter(x => x.doiId === doiId) : []; };
  /* 3.9.9: khối lượng thực tế của lô: số nhập tay của hồ sơ cũ (info.klHoSoCu > 0) còn thì vẫn là khối lượng lô (như src/kiemtranhieudoi.js klLo, Tổng quan), không thì tổng phiếu cân */
  const klLoThucTe = f => { const v = (f.info || {}).klHoSoCu; return typeof v === 'number' && isFinite(v) && v > 0 ? tan(v) : sumKl(f.pc || []); };

  /* người có ở Danh mục đối tượng (dmDoiTuong) nhưng chưa có dòng nào ở danh mục cũ: dựng cùng dạng với DM.timNguoi */
  function nguoiMoi(db, k) {
    const m = DT().timCccd(db.dmDoiTuong || [], k); if (!m) return null; const g = m.ng, v = g.vaiTro || {};
    return {cccd: digits(g.cccd), ten: s(g.hoTen), gioiTinh: s(g.gioiTinh), ngaySinh: s(g.ngaySinh), diaChi: s(g.diaChi), ngayCap: s(g.ngayCap), noiCap: s(g.noiCap), sdt: s(g.sdt), vaiTro: [v.nhanCong && 'Lao động', v.taiXe && 'Tài xế', v.chuXe && 'Chủ xe'].filter(Boolean)};
  }
  function nguoi(db, cccd) {
    const k = digits(cccd), p = DM.timNguoi(db, k) || nguoiMoi(db, k); if (!p) return null;
    const ls = DT().dongLaoDong(db).filter(r => digits(r.cccd) === k).sort((a, b) => String(b.ngayCapNhat).localeCompare(String(a.ngayCapNhat)));
    const lo = [];
    lots(db).forEach(l => (l.f.nc || []).forEach(r => { if (digits(r.cccd) !== k) return; const mine = phieuCuaDoi(l.f, r.doiId); lo.push([l.ma, s(l.o.info && l.o.info.ten), doiTen(l.f, r.doiId) || doiTen(l.f, motDoi(l.f)), s(r.vaiTro), s(r.chucDanh), s((l.f.info || {}).tuNgay), s((l.f.info || {}).denNgay), mine.length, sumKl(mine)]); }));
    const xe = DT().dongXe(db).filter(r => digits(r.cccdTx) === k).map(r => [s(r.bienSo), s(r.ngayCapNhat), s(r.hanGplx), s(r.hanDangKiem)]);
    return {tieuDe: p.ten + ' · CCCD ' + p.cccd, loai: 'nguoi', muc: [
      {ten: 'Thông tin hiện hành', cot: ['Họ và tên', 'Ngày sinh', 'Thường trú', 'Ngày cấp', 'Nơi cấp', 'SĐT', 'Chức vụ'], dong: [[p.ten, p.ngaySinh, p.diaChi, p.ngayCap, p.noiCap, p.sdt, p.vaiTro.join(', ')]]},
      {ten: 'Lịch sử dòng danh mục lao động (mới nhất trước)', cot: ['Ngày cập nhật', 'Thường trú', 'SĐT', 'Chức vụ', 'Vị trí'], dong: ls.map(r => [s(r.ngayCapNhat), s(r.diaChi), s(r.sdt), s(r.chucVu), s(r.viTri)])},
      {ten: 'Các lô đã tham gia', cot: ['Lô', 'Chủ rừng', 'Đội', 'Chức vụ', 'Vị trí', 'Từ ngày', 'Đến ngày', 'Phiếu cân của đội', 'Khối lượng đội (tấn)'], dong: lo},
      {ten: 'Xe đứng tên tài xế', cot: ['Biển số', 'Cập nhật', 'Hạn GPLX', 'Hạn đăng kiểm'], dong: xe}], ghiChu: []};
  }
  function xe(db, bien) {
    const k = plate(bien), dongXe = DT().dongXe(db), m = DM.layXe(dongXe, bien), r = m && m.row; if (!r && !lots(db).some(l => (l.f.dx || []).some(x => plate(x.bienSo) === k))) return null;
    const ls = dongXe.filter(x => plate(x.bienSo) === k).sort((a, b) => String(b.ngayCapNhat).localeCompare(String(a.ngayCapNhat)));
    const lo = []; lots(db).forEach(l => (l.f.dx || []).forEach(x => { if (plate(x.bienSo) !== k) return; const pcs = (l.f.pc || []).filter(p => plate(p.bienSo) === k); lo.push([l.ma, s(l.o.info && l.o.info.ten), hdTen(l.f, x.hdvcId), pcs.length, sumKl(pcs)]); }));
    const het = r ? [['Giấy phép lái xe', r.hanGplx], ['Đăng kiểm', r.hanDangKiem], ['Bảo hiểm', r.hanBaoHiem]].filter(x => s(x[1])) : [];
    return {tieuDe: 'Xe ' + (r ? r.bienSo : bien), loai: 'xe', muc: [
      {ten: 'Thông tin hiện hành', cot: ['Biển số', 'Chủ xe', 'Tài xế', 'CCCD tài xế', 'Số GPLX'], dong: r ? [[s(r.bienSo), s(r.chuXe), s(r.taiXe), s(r.cccdTx), s(r.gplx)]] : []},
      {ten: 'Giấy tờ và hạn', cot: ['Giấy tờ', 'Hạn'], dong: het},
      {ten: 'Lịch sử dòng danh mục xe (mới nhất trước)', cot: ['Ngày cập nhật', 'Tài xế', 'Hạn GPLX', 'Hạn đăng kiểm', 'Hạn bảo hiểm'], dong: ls.map(x => [s(x.ngayCapNhat), s(x.taiXe), s(x.hanGplx), s(x.hanDangKiem), s(x.hanBaoHiem)])},
      {ten: 'Các lô và đội xe đã chạy', cot: ['Lô', 'Chủ rừng', 'Đội xe', 'Số chuyến', 'Khối lượng (tấn)'], dong: lo}], ghiChu: []};
  }
  function doiTac(db, id) {
    const d = (db.dmDoiTac || []).find(x => x.id === id); if (!d) return null; const hd = [];
    lots(db).forEach(l => (l.f.hdvc || []).forEach(h => { if (DM.doiTacKey(h) !== id) return; const xs = (l.f.dx || []).filter(x => x.hdvcId === h.id), ks = new Set(xs.map(x => plate(x.bienSo))), pcs = (l.f.pc || []).filter(p => ks.has(plate(p.bienSo))); hd.push([l.ma, s(l.o.info && l.o.info.ten), s(h.ten) || 'Đội xe', xs.length, pcs.length, sumKl(pcs)]); }));
    return {tieuDe: s(d.ten) + (d.mst ? ' · MST ' + d.mst : d.cccd ? ' · CCCD ' + d.cccd : ''), loai: 'doitac', muc: [
      {ten: 'Thông tin', cot: ['Tên', 'Loại', 'CCCD / MST', 'Địa chỉ', 'SĐT'], dong: [[s(d.ten), d.loai === 'doanhnghiep' ? 'Doanh nghiệp' : 'Cá nhân', s(d.mst || d.cccd), s(d.diaChi), s(d.sdt)]]},
      {ten: 'Hợp đồng vận chuyển theo lô', cot: ['Lô', 'Chủ rừng', 'Đội xe', 'Số xe', 'Số chuyến', 'Khối lượng (tấn)'], dong: hd}], ghiChu: []};
  }
  function chuRung(db, oid) {
    const o = ((db && db.rs) || {})[oid]; if (!o) return null; const i = o.info || {};
    const ghiChu = [];
    const dong = Object.values(o.forests || {}).map(f => { const fi = f.info || {}, sl = DMU().sanLuongDuKien(db, fi), dk = typeof sl === 'number' ? tan(sl) : ''; const tt = klLoThucTe(f);
      if (tt !== sumKl(f.pc || [])) ghiChu.push('Lô ' + (s(fi.maRung) || f.id) + ': thực tế lấy khối lượng nhập tay của hồ sơ cũ ' + tt + ' tấn (phiếu cân ' + sumKl(f.pc || []) + ' tấn).');
      return [s(fi.maRung), s(fi.diaDiem), typeof fi.dienTich === 'number' ? fi.dienTich : '', dk, tt, (f.pc || []).length, f.dung ? 'Đã dừng' : f.chot ? (f.luuTru ? 'Lưu trữ' : 'Đã chốt') : '']; });
    return {tieuDe: s(i.ten) + (i.cccd ? ' · CCCD ' + i.cccd : ''), loai: 'chu', muc: [{ten: 'Các lô của chủ rừng', cot: ['Lô', 'Địa điểm', 'Diện tích (ha)', 'Dự kiến (tấn)', 'Thực tế (tấn)', 'Số phiếu', 'Chốt'], dong}], ghiChu};
  }
  const api = {nguoi, xe, doiTac, chuRung};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HAKTongHop = api;
})(typeof self !== 'undefined' ? self : this);
