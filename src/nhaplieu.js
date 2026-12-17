/* Rà mâu thuẫn và chồng lấn khi nhập liệu của một lô: ngày ở nhiều ô khác nhau, khoảng ngày đảo, ngày phiếu cân ngoài thời gian khai thác…
 * Hàm thuần (không đọc giao diện/CSDL) để dùng chung cho màn "Kiểm tra trước khi xuất" và kiểm thử. Không tự sửa, chỉ báo.
 * kind 'chan' = nội dung in ra sẽ sai/vô nghĩa (ngày không có thật, khoảng bị đảo); kind 'doi' = có mâu thuẫn cần người dùng đối chiếu. */
(function (root) {
  const D = (typeof module !== 'undefined' && module.exports) ? require('./dates.js') : root.HAKDates;
  const NGAY_EXP = [['ngayKy', 'Ngày ký hợp đồng (Xuất hồ sơ)'], ['uqNgay', 'Giấy ủy quyền: ngày lập'], ['tuNgayTT', 'Bảng thanh toán tiền công: từ ngày'], ['denNgayTT', 'Bảng thanh toán tiền công: đến ngày'], ['ntNgay', 'Nghiệm thu, thanh lý: ngày lập'], ['pcNgay', 'Xác nhận khối lượng, thanh toán vận chuyển: ngày lập']];
  const NGAY_INFO = [['tuNgay', 'Thời gian khai thác: từ ngày'], ['denNgay', 'Thời gian khai thác: đến ngày'], ['ngayBDLD', 'Hợp đồng lao động từ ngày'], ['ngayKyHopDong', 'Ngày ký hợp đồng (Thông tin chủ rừng)']];
  const SO_EXP = [['soKT', 'số hợp đồng khai thác'], ['soVC', 'số hợp đồng vận chuyển'], ['uqSo', 'số giấy ủy quyền'], ['ntSo', 'số biên bản nghiệm thu'], ['pcSo', 'số biên bản xác nhận khối lượng']];
  const s = v => String(v == null ? '' : v).trim();

  function kiemTra(job) {
    const items = [], i = job.info || {}, ex = job.exp || {}, pc = job.pc || [];
    const add = (kind, nhom, text, ref, go) => items.push({kind, nhom, text, ref: ref || '', go: go || {ftab: 'xuat'}});
    const vc = i.vanChuyen || {};
    const k = v => D.key(v), has = v => s(v) !== '';
    // 1. Ngày không có thật (in thẳng ra biểu mẫu)
    const bad = new Set();
    NGAY_INFO.concat([['vcTuNgay', 'Vận chuyển: từ ngày']]).forEach(([f, lb]) => {
      const v = f === 'vcTuNgay' ? vc.tuNgay : i[f];
      if (has(v) && !D.isValid(v)) { bad.add(f); add('chan', 'Ngày nhập sai', lb + ': ' + D.why(v), lb, {ftab: 'finfo'}); }
    });
    NGAY_EXP.forEach(([f, lb]) => { if (has(ex[f]) && !D.isValid(ex[f])) { bad.add(f); add('chan', 'Ngày nhập sai', lb + ': ' + D.why(ex[f]), lb, {ftab: 'xuat'}); } });
    const ok = v => has(v) && D.isValid(v);
    // 2. Khoảng ngày bị đảo
    if (ok(i.tuNgay) && ok(i.denNgay) && k(i.tuNgay) > k(i.denNgay)) add('chan', 'Khoảng ngày bị đảo', 'Thời gian khai thác: từ ngày ' + i.tuNgay + ' sau đến ngày ' + i.denNgay + '.', 'Thời gian khai thác', {ftab: 'finfo'});
    if (ok(ex.tuNgayTT) && ok(ex.denNgayTT) && k(ex.tuNgayTT) > k(ex.denNgayTT)) add('chan', 'Khoảng ngày bị đảo', 'Bảng thanh toán tiền công: từ ngày ' + ex.tuNgayTT + ' sau đến ngày ' + ex.denNgayTT + '.', 'Bảng thanh toán tiền công', {ftab: 'xuat'});
    // 3. Cùng một ngày nhập ở hai nơi khác nhau
    if (ok(ex.ngayKy) && ok(i.ngayKyHopDong) && k(ex.ngayKy) !== k(i.ngayKyHopDong))
      add('doi', 'Một ngày nhập ở hai nơi', 'Ngày ký hợp đồng: Thông tin chủ rừng ghi ' + i.ngayKyHopDong + ' nhưng ô ở tab Xuất hồ sơ ghi ' + ex.ngayKy + '. Biểu mẫu dùng ' + ex.ngayKy + ' (ô Xuất hồ sơ được ưu tiên). Xóa một trong hai ô để tránh nhầm.', 'Ngày ký hợp đồng', {ftab: 'xuat'});
    if (ok(i.ngayBDLD) && ok(i.tuNgay) && k(i.ngayBDLD) !== k(i.tuNgay) && !(ok(i.denNgay) && k(i.ngayBDLD) >= k(i.tuNgay) && k(i.ngayBDLD) <= k(i.denNgay)))
      add('doi', 'Một ngày nhập ở hai nơi', 'Hợp đồng lao động từ ngày ' + i.ngayBDLD + ' nằm ngoài thời gian khai thác (' + i.tuNgay + (i.denNgay ? ' – ' + i.denNgay : '') + ').', 'Hợp đồng lao động', {ftab: 'finfo'});
    if (ok(vc.tuNgay) && ok(i.tuNgay) && k(vc.tuNgay) < k(i.tuNgay)) add('doi', 'Một ngày nhập ở hai nơi', 'Vận chuyển từ ngày ' + vc.tuNgay + ' sớm hơn ngày bắt đầu khai thác ' + i.tuNgay + '.', 'Vận chuyển', {ftab: 'dx'});
    // 4. Thứ tự các văn bản
    const ky = ok(ex.ngayKy) ? ex.ngayKy : ok(i.ngayKyHopDong) ? i.ngayKyHopDong : '';
    if (ky && ok(i.tuNgay) && k(ky) > k(i.tuNgay)) add('doi', 'Thứ tự ngày', 'Ngày ký hợp đồng ' + ky + ' sau ngày bắt đầu khai thác ' + i.tuNgay + '.', 'Ngày ký hợp đồng', {ftab: 'xuat'});
    if (ky && ok(ex.uqNgay) && k(ex.uqNgay) > k(ky)) add('chan', 'Ủy quyền sau hợp đồng', 'Ngày lập giấy ủy quyền ' + ex.uqNgay + ' sau ngày ký hợp đồng ' + ky + ': giấy ủy quyền phải cùng ngày hoặc trước hợp đồng giao khoán.', 'Giấy ủy quyền', {ftab: 'xuat'});
    if (ky && ok(ex.ntNgay) && k(ex.ntNgay) < k(ky)) add('doi', 'Thứ tự ngày', 'Ngày lập biên bản nghiệm thu ' + ex.ntNgay + ' trước ngày ký hợp đồng ' + ky + '.', 'Nghiệm thu', {ftab: 'xuat'});
    if (ok(ex.ntNgay) && ok(i.denNgay) && k(ex.ntNgay) < k(i.denNgay)) add('doi', 'Thứ tự ngày', 'Ngày lập biên bản nghiệm thu ' + ex.ntNgay + ' trước ngày kết thúc khai thác ' + i.denNgay + '.', 'Nghiệm thu', {ftab: 'xuat'});
    const dates = pc.map(r => D.key(r.ngay)).filter(Boolean), last = dates.length ? Math.max(...dates) : 0, first = dates.length ? Math.min(...dates) : 0;
    const f2 = n => { const d = String(n); return d.slice(6) + '/' + d.slice(4, 6) + '/' + d.slice(0, 4); };
    if (last && ok(ex.pcNgay) && k(ex.pcNgay) < last) add('doi', 'Thứ tự ngày', 'Ngày lập biên bản xác nhận khối lượng ' + ex.pcNgay + ' trước phiếu cân cuối cùng (' + f2(last) + ').', 'Xác nhận khối lượng', {ftab: 'xuat'});
    if (ok(ex.tuNgayTT) && ok(i.tuNgay) && k(ex.tuNgayTT) < k(i.tuNgay) || ok(ex.denNgayTT) && ok(i.denNgay) && k(ex.denNgayTT) > k(i.denNgay))
      add('doi', 'Thứ tự ngày', 'Kỳ thanh toán tiền công (' + (ex.tuNgayTT || '…') + ' – ' + (ex.denNgayTT || '…') + ') vượt ra ngoài thời gian khai thác (' + (i.tuNgay || '…') + ' – ' + (i.denNgay || '…') + ').', 'Bảng thanh toán tiền công', {ftab: 'xuat'});
    // 5. Ngày phiếu cân ngoài thời gian: gộp một dòng, không lặp theo từng phiếu
    const lo = ok(vc.tuNgay) ? k(vc.tuNgay) : ok(i.tuNgay) ? k(i.tuNgay) : 0;
    if (lo && first && first < lo) {
      const n = pc.filter(r => D.key(r.ngay) && D.key(r.ngay) < lo);
      add('doi', 'Phiếu cân ngoài thời gian', n.length + ' phiếu cân có ngày trước ' + f2(lo) + ' (ngày bắt đầu ' + (ok(vc.tuNgay) ? 'vận chuyển' : 'khai thác') + '), ví dụ phiếu ' + (n[0].soPhieu || '(không số)') + ' ngày ' + n[0].ngay + '.', 'Phiếu cân', {ftab: 'dx', focus: 'pc'});
    }
    // 6. Số hợp đồng đầy đủ có năm lệch với ngày của chính văn bản
    SO_EXP.forEach(([f, lb]) => {
      const m = /\/(\d{4})(?!\d)/.exec(s(ex[f]));
      const ngay = f === 'ntSo' ? ex.ntNgay : f === 'pcSo' ? ex.pcNgay : f === 'uqSo' ? (ex.uqNgay || ky) : ky;
      if (m && ok(ngay) && D.parse(ngay).y !== +m[1]) add('doi', 'Năm trong số khác năm của ngày', 'Số “' + ex[f] + '” (' + lb + ') có năm ' + m[1] + ' nhưng ngày của văn bản là ' + ngay + '.', lb, {ftab: 'xuat'});
    });
    return items;
  }
  /* KIỂU Ô CHUẨN (bản 2.2, mục 6.2): ô ngày nhận `151126`, `15112026`, `15-11-26`, `15.11.2026`, `15/11/26` → `15/11/2026` (năm 2 chữ số: 00–39 là 20xx, 40–99 là 19xx).
   * Chỉ đổi khi ra NGÀY CÓ THẬT; ngày sai hoặc không nhận ra thì giữ nguyên để bộ kiểm tra báo lỗi. */
  function chuanHoaNgay(v) {
    const t = s(v); if (!t) return t;
    let d, m, y; const a = /^(\d{1,2})[\/.\-\s](\d{1,2})[\/.\-\s](\d{2}|\d{4})$/.exec(t), b = /^(\d{2})(\d{2})(\d{2}|\d{4})$/.exec(t);
    const x = a || b; if (!x) return t; d = +x[1]; m = +x[2]; y = x[3].length === 2 ? (+x[3] < 40 ? 2000 : 1900) + +x[3] : +x[3];
    const dt = new Date(y, m - 1, d); if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return t;
    return String(d).padStart(2, '0') + '/' + String(m).padStart(2, '0') + '/' + y;
  }
  /* số CCCD gõ có khoảng trắng, chấm, gạch: bỏ ký tự thừa khi còn lại ít nhất 9 chữ số; ngoài ra giữ nguyên */
  function chuanHoaCccd(v) { const t = s(v), n = t.replace(/\D/g, ''); return n.length >= 9 && /^[\d\s.\-]+$/.test(t) ? n : t; }
  /* QUY TẮC CCCD DUY NHẤT (quyết định CHỦ 18/11, phiếu #14): hợp lệ khi có 9 (CMND) hoặc 12 (CCCD) chữ số, Ở MỌI NƠI. Mọi nơi dùng hàm này, không viết bản riêng.
   *  - cccdSo: chỉ lấy chữ số, KHÔNG tự thêm số 0 (CMND 9 số “049067005” và CCCD 12 số “000049067005” là HAI số khác nhau).
   *  - cccdHopLe: đúng 9 hoặc 12 chữ số.
   *  - cccdTuSo: ô SỐ của Excel/Google Sheets mất số 0 đầu: 8 số → 9 số (thêm một số 0); 10–11 số → 12 số (thêm số 0 đến đủ 12); mọi trường hợp khác giữ nguyên để báo lỗi. */
  const cccdSo = v => String(v == null ? '' : v).replace(/\D/g, '');
  const cccdHopLe = v => {
    const t = s(v);
    if (!t || !/^[\d\s.\-'’`]+$/.test(t)) return false;
    const n = cccdSo(t).length;
    return n === 9 || n === 12;
  };
  function cccdTuSo(n) { const d = String(Math.round(+n)); return d.length === 8 ? '0' + d : d.length === 10 || d.length === 11 ? d.padStart(12, '0') : d; }
  /* MST Việt Nam (10 hoặc 13 chữ số, nhiều tỉnh bắt đầu bằng 0) bị Excel/Sheets ép thành số nên mất số 0 đầu: 9 số → 10 số; 12 số → 13 số; mọi trường hợp khác (kể cả có dấu '-') giữ nguyên để báo lỗi. */
  function mstTuSo(n) {
    if (typeof n === 'number') { if (!Number.isInteger(n) || n < 0) return n; n = String(n); }
    else if (typeof n !== 'string' || !/^\d+$/.test(n)) return n;
    return n.length === 9 || n.length === 12 ? '0' + n : n;
  }
  /* 3.9.14 — FSC bước 1 (QT-FSC-01): giấy CMND 9 số. Vẫn HỢP LỆ khi nhập (quy tắc 18/11 ở trên), chỉ để màn Kiểm tra trước khi xuất nêu “cần đối chiếu”. */
  const laCmnd = v => cccdHopLe(v) && cccdSo(v).length === 9;
  /* 3.9.14 — FSC bước 1: MỤC ĐÍCH SỬ DỤNG ĐẤT / loại rừng ghi trên giấy tờ đất. Đọc chữ đã bỏ dấu, cả tên đầy đủ và ký hiệu viết tắt thường gặp
   * (RPH, RDD, RSN, R.Tn, R.Tn.P…). Trả [] khi không thấy loại rừng bị loại; ngược lại mỗi loại một mục {loai, trong}: trong = ghi rõ là rừng TRỒNG. */
  const boDau = v => s(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const RUNG_CAM = [
    ['phong-ho', 'rừng phòng hộ', /phong\s*ho|(^|[^a-z0-9])(rph|dph)([^a-z0-9]|$)|(^|[^a-z])r\s*\.?\s*tn\s*\.\s*p([^a-z0-9]|$)/],
    ['dac-dung', 'rừng đặc dụng', /dac\s*dung|(^|[^a-z0-9])(rdd|ddd)([^a-z0-9]|$)/],
    ['tu-nhien', 'rừng tự nhiên', /tu\s*nhien|(^|[^a-z0-9])(rsn|rtn)([^a-z0-9]|$)|(^|[^a-z])r\s*\.\s*tn([^a-z0-9]|$)/],
    ['khoanh-nuoi', 'khu vực khoanh nuôi', /khoanh\s*nuoi/]
  ];
  function rungCam(v) {
    const t = boDau(v); if (!t) return [];
    const trong = /rung\s*trong|(^|[^a-z0-9])rt([^a-z0-9]|$)/.test(t);
    return RUNG_CAM.filter(r => r[2].test(t)).map(r => ({ma: r[0], loai: r[1], trong}));
  }
  /* giấy tờ đất của một lô: dòng nào ghi loại rừng bị loại (theo mục đích sử dụng đất hoặc tên giấy), có giấy chứng nhận / xác nhận chưa, dòng nào chưa ghi mục đích */
  const GIAY_DAT = ['Giấy chứng nhận QSDĐ', 'Giấy xác nhận'];
  function giayToDat(ds) {
    const L = Array.isArray(ds) ? ds.filter(g => g && typeof g === 'object') : [], cam = [];
    L.forEach((g, k) => { const x = rungCam([g.mucDich, g.ten].filter(Boolean).join(' · ')); if (x.length) cam.push({dong: k + 1, giay: (g.loai === 'Khác' && s(g.ten) ? s(g.ten) : s(g.loai) || 'Giấy tờ') + (s(g.so) ? ' số ' + s(g.so) : ''), mucDich: s(g.mucDich), loai: x}); });
    return {coGiay: L.some(g => GIAY_DAT.includes(s(g.loai))), cam, chuaGhiMucDich: L.filter(g => GIAY_DAT.includes(s(g.loai)) && !s(g.mucDich)).length};
  }
  const api = {kiemTra, chuanHoaNgay, chuanHoaCccd, cccdSo, cccdHopLe, cccdTuSo, mstTuSo, laCmnd, rungCam, giayToDat, GIAY_DAT, NGAY_EXP, NGAY_INFO};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HAKNhapLieu = api;
})(typeof self !== 'undefined' ? self : this);
