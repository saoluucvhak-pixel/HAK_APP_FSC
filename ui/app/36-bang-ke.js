/* ========== Bảng kê thu mua 02/TNDN và Bảng tổng hợp nhập kho của rừng đang mở (src/bangke.js) ========== */
const bangKe = {fid: '', ngay: '', so: '', tenHang: ''};   // ô nhập của thẻ: chỉ dùng khi tải file, không lưu vào lô
function bangKeCard(rec) {
  if (bangKe.fid !== rec.fid) Object.assign(bangKe, {fid: rec.fid, ngay: todayStr(), so: ''});
  const n = (rec.pc || []).length, co = theCompany(), nut = (loai, nhan) => '<button class="btn" data-act="bangKe" data-loai="' + loai + '"' + (n ? '' : ' disabled') + '>' + nhan + '</button>';
  const o = (id, nhan, v, rong, ph) => '<label>' + nhan + ' <input id="' + id + '" value="' + esc(v) + '" style="width:' + rong + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>';
  const dong = loai => { const t = HAKBangKe.thieu(loai, rec, co); return n && t.length ? '<div class="mut" data-bkthieu="' + loai + '">' + HAKBangKe.LOAI[loai].ten + ' còn thiếu: ' + t.map(esc).join('; ') + '. Vẫn tải được, phần thiếu để trống.</div>' : ''; };
  return '<div class="card" id="bangKeCard"><h3 style="margin-top:0">Bảng kê thu mua và nhập kho <span class="mut" style="font-weight:400">file Excel, số liệu từ phiếu cân đã lưu</span></h3>' +
    '<div class="row" style="flex-wrap:wrap;gap:8px 14px;margin-bottom:8px">' + o('bkNgay', 'Ngày lập', bangKe.ngay, '120px', 'dd/mm/yyyy') + o('bkSo', 'Số bảng nhập kho', bangKe.so, '120px', 'VD: 021/NK') + o('bkTenHang', 'Tên hàng', bangKe.tenHang || HAKBangKe.TEN_HANG, '380px') + '</div>' +
    '<div class="row" style="flex-wrap:wrap;gap:8px">' + nut('tndn', 'Tải bảng kê 02/TNDN') + nut('nhapkho', 'Tải bảng tổng hợp nhập kho') + '<span class="mut">' + (n ? n + ' phiếu cân' : 'Rừng này chưa có phiếu cân') + '</span></div>' + dong('tndn') + dong('nhapkho') + '</div>';
}
document.addEventListener('input', e => { const k = {bkNgay: 'ngay', bkSo: 'so', bkTenHang: 'tenHang'}[e.target.id]; if (k) bangKe[k] = trim(e.target.value); });
async function bangKeTai(loai) {
  const rec = curRec(); if (!rec || stBlockNote()) return;
  if (!HAKDates.isValid(bangKe.ngay)) return note('Ngày lập “' + bangKe.ngay + '” không phải ngày có thật (dd/mm/yyyy).', 'err');
  try {
    const L = HAKBangKe.LOAI[loai], t = HAKBangKe.thieu(loai, rec, theCompany());
    const bytes = await HAKBangKe.xlsx(loai, rec, {cty: theCompany(), ngay: bangKe.ngay, so: bangKe.so, tenHang: bangKe.tenHang, docTien: n => moneyWords(n).replace(/ chẵn\.$/, '.')}, JSZip);
    const ten = L.file + '_' + trim(rec.info.maRung || rec.info.ten).replace(/[^\p{L}\p{N}-]+/gu, '_') + '.xlsx';
    download(new Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), ten);
    note('Đã tạo ' + ten + '.' + (t.length ? ' Còn để trống: ' + t.join('; ') + '.' : ''), t.length ? 'warn' : 'ok');
  } catch (e) { note('Lỗi khi tạo bảng kê: ' + e.message, 'err'); }
}
