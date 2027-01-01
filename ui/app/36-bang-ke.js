/* ========== Bảng kê thu mua 02/TNDN và Bảng tổng hợp nhập kho của rừng đang mở (src/bangke.js); phiếu nhập kho theo từng phiếu cân (src/phieunhapkho.js, 3.9.26) ========== */
const bangKe = {fid: '', ngay: '', so: '', tenHang: '', pnkSo: '', pnkGiao: '', pnkThuKho: '', pnkKho: '', pnkGiay: '240x279'};   // pnkGiay: khổ giấy như công cụ in phiếu cân   // ô nhập của thẻ: chỉ dùng khi tải file, không lưu vào lô
function bangKeCard(rec) {
  if (bangKe.fid !== rec.fid) Object.assign(bangKe, {fid: rec.fid, ngay: todayStr(), so: '', pnkSo: ''});   // người giao, thủ kho, kho nhập giữ qua các rừng trong phiên
  const n = (rec.pc || []).length, co = theCompany(), nut = (loai, nhan) => '<button class="btn" data-act="bangKe" data-loai="' + loai + '"' + (n ? '' : ' disabled') + '>' + nhan + '</button>';
  const o = (id, nhan, v, rong, ph) => '<label style="max-width:100%">' + nhan + ' <input id="' + id + '" value="' + esc(v) + '" style="width:' + rong + ';max-width:100%;box-sizing:border-box"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>';
  const dong = loai => { const t = loai === 'pnk' ? HAKPhieuNhapKho.thieu(rec, co) : HAKBangKe.thieu(loai, rec, co); return n && t.length ? '<div class="mut" data-bkthieu="' + loai + '">' + (loai === 'pnk' ? 'Phiếu nhập kho' : HAKBangKe.LOAI[loai].ten) + ' còn thiếu: ' + t.map(esc).join('; ') + '. Vẫn tải được, phần thiếu để chấm ghi tay.</div>' : ''; };
  return '<div class="card" id="bangKeCard"><h3 style="margin-top:0">Bảng kê thu mua và nhập kho <span class="mut" style="font-weight:400">file Excel, số liệu từ phiếu cân đã lưu</span></h3>' +
    '<div class="row" style="flex-wrap:wrap;gap:8px 14px;margin-bottom:8px">' + o('bkNgay', 'Ngày lập', bangKe.ngay, '120px', 'dd/mm/yyyy') + o('bkSo', 'Số bảng nhập kho', bangKe.so, '120px', 'VD: 021/NK') + o('bkTenHang', 'Tên hàng', bangKe.tenHang || HAKBangKe.TEN_HANG, '380px') + '</div>' +
    '<div class="row" style="flex-wrap:wrap;gap:8px">' + nut('tndn', 'Tải bảng kê 02/TNDN') + nut('nhapkho', 'Tải bảng tổng hợp nhập kho') + '<span class="mut">' + (n ? n + ' phiếu cân' : 'Rừng này chưa có phiếu cân') + '</span></div>' + dong('tndn') + dong('nhapkho') +
    '<h4 style="margin:14px 0 6px">Phiếu nhập kho theo từng phiếu cân <span class="mut" style="font-weight:400">file Word, hai phiếu trên một trang như phiếu cân, ngày phiếu nhập là ngày cân</span></h4>' +
    '<div class="row" style="flex-wrap:wrap;gap:8px 14px;margin-bottom:8px">' + o('pnkSo', 'Số phiếu nhập đầu tiên', bangKe.pnkSo, '140px', 'VD: 1/012027/KL') + o('pnkGiao', 'Người giao hàng', bangKe.pnkGiao, '180px', 'trống = ghi tay') +
    o('pnkThuKho', 'Thủ kho', bangKe.pnkThuKho, '180px', 'trống = ký tay') + o('pnkKho', 'Nhập tại kho', bangKe.pnkKho, '300px', 'Kho nguyên liệu ' + upper(co && co.ten || 'công ty')) +
    '<label>Khổ giấy <select id="pnkGiay">' + Object.entries(HAKPhieuNhapKho.GIAY).map(([k, g]) => '<option value="' + k + '"' + (k === bangKe.pnkGiay ? ' selected' : '') + '>' + esc(g.ten) + '</option>').join('') + '</select></label></div>' +
    '<div class="row" style="flex-wrap:wrap;gap:8px">' + nut('pnk', 'Tải phiếu nhập kho') + '<span class="mut">Số phiếu nhập tăng dần theo thứ tự ngày cân; để trống thì ghi tay. Tên hàng lấy ở ô Tên hàng phía trên.</span></div>' + dong('pnk') + '</div>';
}
const BK_O = {bkNgay: 'ngay', bkSo: 'so', bkTenHang: 'tenHang', pnkSo: 'pnkSo', pnkGiao: 'pnkGiao', pnkThuKho: 'pnkThuKho', pnkKho: 'pnkKho', pnkGiay: 'pnkGiay'};
['input', 'change'].forEach(ev => document.addEventListener(ev, e => { const k = BK_O[e.target && e.target.id]; if (k) bangKe[k] = trim(e.target.value); }));   // 3.9.26: ô chọn (khổ giấy) có trình duyệt chỉ báo change
async function bangKeTai(loai) {
  const rec = curRec(); if (!rec || stBlockNote()) return;
  if (loai === 'pnk') return phieuNhapKhoTai(rec);
  if (!HAKDates.isValid(bangKe.ngay)) return note('Ngày lập “' + bangKe.ngay + '” không phải ngày có thật (dd/mm/yyyy).', 'err');
  try {
    const L = HAKBangKe.LOAI[loai], t = HAKBangKe.thieu(loai, rec, theCompany());
    const bytes = await HAKBangKe.xlsx(loai, rec, {cty: theCompany(), ngay: bangKe.ngay, so: bangKe.so, tenHang: bangKe.tenHang, docTien: n => moneyWords(n).replace(/ chẵn\.$/, '.')}, JSZip);
    const ten = L.file + '_' + trim(rec.info.maRung || rec.info.ten).replace(/[^\p{L}\p{N}-]+/gu, '_') + '.xlsx';
    download(new Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), ten);
    note('Đã tạo ' + ten + '.' + (t.length ? ' Còn để trống: ' + t.join('; ') + '.' : ''), t.length ? 'warn' : 'ok');
  } catch (e) { note('Lỗi khi tạo bảng kê: ' + e.message, 'err'); }
}
/* Phiếu nhập kho (Word): một trang cho mỗi phiếu cân đã lưu của rừng, số và tiền theo Cài đặt → Hiển thị số */
async function phieuNhapKhoTai(rec) {
  try {
    const co = theCompany(), t = HAKPhieuNhapKho.thieu(rec, co);
    const bytes = await HAKPhieuNhapKho.docx(rec, {cty: co, soDau: bangKe.pnkSo, nguoiGiao: bangKe.pnkGiao, thuKho: bangKe.pnkThuKho, kho: bangKe.pnkKho, tenHang: bangKe.tenHang, giay: bangKe.pnkGiay,
      docTien: n => moneyWords(n).replace(/ chẵn\.$/, '.'), fmt: {tan: fmtT, tien: n => fmt(Math.round(n))}}, JSZip);
    const ten = HAKPhieuNhapKho.FILE + '_' + trim(rec.info.maRung || rec.info.ten).replace(/[^\p{L}\p{N}-]+/gu, '_') + '.docx';
    download(new Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}), ten);
    note('Đã tạo ' + ten + ' (' + (rec.pc || []).length + ' phiếu nhập).' + (t.length ? ' Còn để chấm ghi tay: ' + t.join('; ') + '.' : ''), t.length ? 'warn' : 'ok');
  } catch (e) { note('Lỗi khi tạo phiếu nhập kho: ' + e.message, 'err'); }
}
