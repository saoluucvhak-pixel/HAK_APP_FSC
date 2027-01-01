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

/* ========== Khối lượng xe: đối chiếu ngay trong hộp thoại phiếu cân, và bảng biến động cân lần 2 theo xe (Danh mục xe) ==========
 * Đổi xe của phiếu chỉ đổi biển số: số cân là số của phiếu gốc nên phần mềm không tự sửa, chỉ so và báo. */
function pcSoCanHtml(v) {
  const so = x => { const n = HAKSo.toDec(x, {don: 'kg'}); return typeof n === 'number' && n > 0 ? n : null; }, c1 = so(v.can1), c2 = so(v.can2), kl = so(v.klKg), bien = trim(v.bienSo), dong = [];
  const x = bien && bien !== '__new' ? HAKXeDM.timBks(dmXE(), bien) : null, kx = x && typeof x.klXe === 'number' ? x.klXe : null;
  if (bien && bien !== '__new') {
    if (kx == null) dong.push(['mut', 'Danh mục xe chưa có khối lượng của xe ' + bien + '.']);
    else if (c2 == null) dong.push(['mut', 'Khối lượng xe ' + bien + ' trong danh mục: ' + fmt(kx) + ' kg. Phiếu chưa có cân lần 2: nhập theo phiếu gốc.']);
    else { const l = Math.abs(c2 - kx), qua = l > HAKXeDM.LECH_CAN2; dong.push([qua ? 'msg warn' : 'msg ok', 'Xe ' + bien + ' nặng ' + fmt(kx) + ' kg (danh mục), cân lần 2 trên phiếu ' + fmt(c2) + ' kg, lệch ' + fmt(l) + ' kg.' + (qua ? ' Kiểm tra lại biển số, hoặc sửa hai số cân theo phiếu gốc của xe này.' : '')]); }
  }
  if (c1 != null && c2 != null && kl != null && Math.abs(c1 - c2 - kl) > 1) dong.push(['msg warn', 'Cân lần 1 − cân lần 2 = ' + fmt(c1 - c2) + ' kg, khác khối lượng hàng ' + fmt(kl) + ' kg.']);
  return dong.map(([c, t]) => '<div class="' + c + '" style="margin-top:4px">' + esc(t) + '</div>').join('');
}
['input', 'change'].forEach(k => document.addEventListener(k, e => { const f = e.target.form, o = document.getElementById('pcSoCan'); if (o && f && f.id === 'stForm') o.innerHTML = pcSoCanHtml(Object.fromEntries(new FormData(f))); }));
function bienDongCanCard() {
  const ds = HAKXeDM.bienDongCan(db); if (!ds.length) return '';
  const so = n => '<td style="text-align:right">' + (n == null ? '<span class="mut">chưa có</span>' : fmt(n)) + '</td>', th = t => '<th style="text-align:right">' + t + '</th>';
  return '<div class="card" id="bienDongCan"><h3 style="margin-top:0">Biến động cân lần 2 theo xe <span class="mut" style="font-weight:400">tính từ phiếu cân đã lưu của mọi rừng (kg)</span></h3>' +
    '<div class="wrap" style="max-height:min(50vh,420px)"><table style="min-width:760px"><thead><tr><th>Số BKS</th>' + ['Khối lượng xe (danh mục)', 'Số phiếu', 'Nhẹ nhất', 'Nặng nhất', 'Trung bình', 'Dao động', 'Phiếu lệch quá ' + HAKXeDM.LECH_CAN2].map(th).join('') + '</tr></thead><tbody>' +
    ds.map(x => '<tr><td><b>' + esc(x.bks) + '</b></td>' + [x.klXe, x.n, x.min, x.max, x.tb, x.rong].map(so).join('') + '<td style="text-align:right">' + (x.klXe == null ? '<span class="mut">—</span>' : x.lech ? '<span class="pill warn">' + x.lech + '</span>' : '0') + '</td></tr>').join('') + '</tbody></table></div></div>';
}
