/* ========== Thao tác ========== */
function openRs(id) { NAV.cur = id; NAV.curF = null; NAV.tab = 'info'; NAV.view = 'owner'; render(); }
function openForest(fid) { NAV.curF = fid; NAV.ftab = 'finfo'; NAV.tab = 'rung'; NAV.view = 'owner'; render(); }
/* 3.9.29: ô tọa độ đọc như số thập phân (dấu chấm hoặc phẩy, hoặc độ-phút-giây), không bao giờ coi dấu chấm là dấu nhóm nghìn: 
 * trước đây 15.123 bị đọc thành 15123 (toDec) nên không lưu được thông tin rừng. Trống: null; không đọc được: 'x' (báo lỗi như cũ). */
const toaDoO = v => { const t = trim(v == null ? '' : v); if (!t) return null; const n = HAKRanhGioi.docSo(t); return n == null || !isFinite(n) ? 'x' : n; };

function newRs() {
  const id = 'rs' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  db.rs[id] = {id, info: {ma: '', danhXung: 'Ông', ten: '', ngaySinh: '', cccd: '', ngayCap: '', noiCap: '', diaChi: ''}, forests: {}};
  persist();
  NAV.cur = id; NAV.curF = null; NAV.tab = 'info'; NAV.view = 'owner';
  note('Đã tạo chủ rừng mới. Nhập thông tin rồi bấm Lưu thông tin (hoặc Enter).');
}

function newForest() {
  const o = curOwner(); if (!o) return;
  const n = forestList(o).length + 1, base = (o.info.ma || 'CR') + '-R';
  let k = n, code = base + k;
  while (HAKLoRung.lotsByMa(db, code).length) code = base + (++k);
  const fid = newId('f');
  o.forests[fid] = {id: fid, taoLuc: new Date().toISOString(), info: {maRung: code, tenRung: 'Rừng ' + k, diaDiem: '', lat: null, lng: null, dienTich: null,
    dinhMucTanHa: null, cuLy: null, tuNgay: '', denNgay: '', giayTo: []},
    nc: [], dx: [], pc: [], exp: {}, ncFile: '', ncAt: '', dxFile: '', dxAt: ''};
  NAV.curF = fid; NAV.ftab = 'finfo'; NAV.tab = 'rung';
  persist();
  note('Đã tạo rừng mới. Nhập thông tin rừng rồi bấm Lưu dữ liệu vào lô (hoặc Enter).');
}

function readForest(form) {
  const fd = new FormData(form);
  return {
    maRung: trim(fd.get('maRung')), tenRung: trim(fd.get('tenRung')), diaDiem: trim(fd.get('diaDiem')),
    lat: toaDoO(fd.get('lat')), lng: toaDoO(fd.get('lng')), dienTich: readInputNumber(fd.get('dienTich')),
    dinhMucTanHa: readInputNumber(fd.get('dinhMucTanHa')), dinhMucNgayHa: readInputNumber(fd.get('dinhMucNgayHa')), cuLy: readInputNumber(fd.get('cuLy')),
    tuNgay: readInputDate(fd.get('tuNgay')), denNgay: readInputDate(fd.get('denNgay')),
    ...dienTichPhu(fd), ...(typeof ranhGioiPhu === 'function' ? ranhGioiPhu(fd) : {})   // 3.9.24: ranh giới lô nhiều điểm (ui/app/34-mini-gis-ban-do.js)
  };
}
/* hai ô diện tích đối soát (Sổ đỏ, đo GPS): chỉ tạo khóa khi có giá trị (hoặc để xóa giá trị cũ) — lô chưa khai không có thêm khóa mới */
function dienTichPhu(fd) {
  const cf = curForest(), ci = (cf && cf.info) || {}, out = {};
  ['dienTichSoDo', 'dienTichGps'].forEach(k => { const v = readInputNumber(fd.get(k)); if (v != null) out[k] = v; else if (k in ci) out[k] = null; });
  return out;
}

function readLuong(form) {
  const fd = new FormData(form), f = curForest(), cur = (f && fInfo(f)) || {}, cds = chucDanhAll();
  const rHa = HAKSo.docBangDonGia(cds.map((cd, k) => [cd, readInputNumber(fd.get('ha_' + k), true)]), cur.donGiaHa);
  const rNgay = HAKSo.docBangDonGia(cds.map((cd, k) => [cd, readInputNumber(fd.get('dn_' + k), true)]), cur.donGiaNgay);
  const rTan = HAKSo.docBangDonGia(cds.map((cd, k) => [cd, readInputNumber(fd.get('dt_' + k), true)]), cur.donGiaTan);
  return {
    hinhThucLuong: ['ha', 'ngaycong'].includes(fd.get('hinhThucLuong')) ? fd.get('hinhThucLuong') : 'sanluong',
    donGiaHa: rHa.map,
    donGiaNgay: rNgay.map,
    donGiaTan: rTan.map,
    ngayBDLD: readInputDate(fd.get('ngayBDLD')),
    moHinhKy: fd.get('moHinhKy') === 'tructiep' ? 'tructiep' : 'giaokhoan',
    _errs: rHa.errs.concat(rNgay.errs, rTan.errs)
  };
}

function readVc(form) {
  const fd = new FormData(form), old = ((curForest() || {}).info || {}).vanChuyen || {};
  return {
    vanChuyen: {
      ...old,   // giữ dữ liệu bậc cũ (không dùng nữa) để không mất dữ liệu
      mode: ['tanKm', 'coDinh'].includes(fd.get('vcMode')) ? fd.get('vcMode') : 'tanKm',   // tanDoan chỉ còn khi hồ sơ cũ chưa chọn lại
      donGiaKm: readTienVc(fd.get('vcKm')), coDinh: readTienVc(fd.get('vcCoDinh')),   // theo Cài đặt → Hiển thị số (kiểu quốc tế: 180,000 = 180000)
      tuNgay: trim(fd.get('vcTu'))
    }
  };
}

// Lỗi hiển thị ngay trong form, không render lại, để không mất dữ liệu đang nhập
const chuaLuu = nhap => nhap ? 'Chưa áp dụng vào bản nháp: ' : 'Chưa lưu: ';   // sửa ô thì thay đổi vào bản nháp của lô; chỉ bấm Lưu dữ liệu vào lô (hoặc Enter) mới ghi SQLite
function formMsg(form, text) {
  let m = form.querySelector('.formMsg');
  if (!m) { m = document.createElement('div'); m.className = 'formMsg msg err'; m.style.gridColumn = '1/-1'; form.prepend(m); }
  m.textContent = text;
}
const clearFormMsg = form => { const m = form.querySelector('.formMsg'); if (m) m.remove(); };

/* Nút điền nhanh ở form Thông tin rừng: chỉ điền vào ô (chưa lưu); người dùng vẫn tự sửa được rồi bấm Lưu */
function forestFill(act, el) {
  const f = curForest(), form = document.getElementById('forestForm'); if (!f || !form) return;
  const setv = (name, v) => {
    const inp = form.elements[name]; if (!inp) return;
    inp.value = ['tuNgay', 'denNgay'].includes(name) ? displayInputDate(v) : v;
    inp.dispatchEvent(new Event('input', {bubbles: true}));
    inp.dispatchEvent(new Event('change', {bubbles: true}));
  };
  const hint = t => { let h = document.getElementById('forestHint'); if (!h) { h = document.createElement('div'); h.id = 'forestHint'; h.className = 'msg warn'; h.style.gridColumn = '1/-1'; form.prepend(h); } h.textContent = t; };
  const pcs = (f.pc || []);
  if (act === 'soDoiAuto') { setv('soDoi', ''); const sn = document.getElementById('soDoiNote'); if (sn) sn.innerHTML = soDoiNote(readForest(form), (curForest() || {}).nc); const nt = document.getElementById('tgNote');
  if (nt) nt.innerHTML = tgDuKienHtml(readForest(form), (curForest() || {}).pc, nDoiOf(readForest(form), (curForest() || {}).nc)); return; }
  if (act === 'tgDefault') { setv('dinhMucNgayHa', ''); const k = HAKDinhMuc.tgPick(db, readInputDate(form.elements.tuNgay.value)); document.getElementById('tgDmNote').textContent = k.found ? 'Sẽ dùng định mức mặc định ' + fmtTan(k.item.ngayHa) + ' ngày/ha sau khi lưu.' : 'Chưa có định mức mặc định.';
  return; }
  if (act === 'fillDenDk') { const ii = readForest(form), d = ngayHaEff(ii), n = d ? HAKDinhMuc.soNgay(haDoi(ii, nDoiOf(ii, (curForest() || {}).nc)), d.v) : null, kt = n && HAKDates.isValid(ii.tuNgay) ? HAKDinhMuc.ngayKetThuc(ii.tuNgay, n) : '';
  if (!kt) return hint('Chưa tính được ngày kết thúc: cần diện tích, định mức thời gian khai thác và ngày bắt đầu hợp lệ.'); setv('denNgay', kt);
  return hint('Đã điền ngày kết thúc dự kiến ' + kt + ' (' + n + ' ngày khai thác, không tính Chủ nhật). Bấm Lưu dữ liệu vào lô (hoặc Enter) để ghi nhận, hoặc sửa ngày.'); }
  if (act === 'dmDefault') { setv('dinhMucTanHa', ''); const k = HAKDinhMuc.keoPick(db, readInputDate(form.elements.tuNgay.value)); document.getElementById('dmNote').textContent = k.found ? 'Sẽ dùng định mức gỗ keo mặc định ' + fmtTan(k.item.tanHa) + ' tấn/ha sau khi lưu.' : 'Chưa có định mức mặc định.';
  return; }
  if (act === 'boKlCu') { const f = curForest(); if (!f) return; delete f.info.klHoSoCu; (f.doi || []).forEach(d => { delete d.klHoSoCu; }); persistLo(); note('Đã bỏ số khối lượng của hồ sơ cũ: khối lượng lô lấy theo tổng phiếu cân.', 'ok'); return render(); }
  const ds = pcs.map(p => HAKDates.parse(p.ngay)).filter(Boolean); if (!ds.length) return hint('Chưa có phiếu cân có ngày hợp lệ của rừng này.');
  const pick = ds.reduce((a, b) => (act === 'fillTu' ? (b.key < a.key ? b : a) : (b.key > a.key ? b : a)));
  setv(act === 'fillTu' ? 'tuNgay' : 'denNgay', HAKDates.format(pick)); hint('Đã điền ' + (act === 'fillTu' ? 'ngày cân nhỏ nhất ' : 'ngày cân lớn nhất ') + HAKDates.format(pick) + ' (từ ' + ds.length + ' phiếu cân). Bấm Lưu dữ liệu vào lô (hoặc Enter) để ghi nhận, hoặc sửa ngày.');
}
/* trường của đội trên form thông tin rừng (đơn giá Tổ trưởng hồ sơ cũ) ghi vào ĐỘI ĐẦU; thông tin lô giữ phần còn lại */
function ghiDoiLo(f, info0, rf) { const t = {}; HAKModel.DOI_INFO.forEach(k => { if (k in rf) t[k] = rf[k]; }); ghiDoi(f, t, 'info', f.doi && f.doi[0]); const out = Object.assign({}, info0); HAKModel.DOI_INFO.forEach(k => { delete out[k]; }); return out; }
function saveForest(form, nhap) {
  const f = curForest(); if (!f) return;
  const rf = readForest(form), info0 = Object.assign({}, f.info, rf), info = Object.assign({}, fInfo(f), rf);
  const errs = forestErrors(info, f.id);
  if (errs.length) { formMsg(form, chuaLuu(nhap) + errs.join('; ')); return; }
  clearFormMsg(form);
  const maCu = trim(f.info.maRung);
  let msg = 'Đã lưu thông tin rừng.', kind = 'ok';
  if (maCu && maCu !== info.maRung) {   // đổi mã lô: nhân công, xe, phiếu cân mang mã cũ đổi theo để dữ liệu vẫn thuộc đúng lô
    const rn = HAKLoRung.renameLot(f, info.maRung);   // f còn mã cũ: các dòng mang mã cũ đổi theo mã mới
    f.nc = rn.forest.nc; f.dx = rn.forest.dx; f.pc = rn.forest.pc; f.info = ghiDoiLo(f, info0, rf);
    msg = 'Đã đổi mã lô ' + maCu + ' → ' + info.maRung + ' và đổi theo ' + rn.doi.nc + ' dòng nhân công, ' + rn.doi.dx + ' xe, ' + rn.doi.pc + ' phiếu cân.' + (rn.khac.length ? ' Còn ' + rn.khac.length + ' dòng mang mã khác (' + [...new Set(rn.khac.map(x => x.ma))].join(', ') +
    '), không tự đổi: kiểm tra ở tab Nhân công / Vận chuyển.' : '');
    if (rn.khac.length) kind = 'warn';
  } else f.info = ghiDoiLo(f, info0, rf);
  if (nhap) { persistLo(); return; }
  luuLo().then(r => { if (r && r.ok) note(msg, kind); });   // chỉ báo đã lưu khi lưu cả lô thành công
}

/* ===== đội khai thác (bảng con của lô) ===== */
function themDoi() {
  const f = curForest(); if (!f) return;
  const inp = document.getElementById('doiMoiTen'), ten = trim(inp && inp.value) || 'Đội ' + ((f.doi || []).length + 1);   // hình thức, cách tính, đơn giá chép từ đội đang chọn; sửa lại sau nếu khác
  const loi = HAKModel.tenDoiLoi(f, ten, null, 'doi');
  if (loi) return note('Chưa thêm: ' + loi + '.', 'warn');
  const t0 = curTeam(f), r = HAKModel.addTeam(f, ten, t0 && t0.id);
  if (f.doi.length === 1 && !trim(f.doi[0].ten)) r.f.doi[0].ten = 'Đội 1';   // lô có từ 2 đội: mỗi đội một tên
  Object.assign(f, {doi: r.f.doi, nc: r.f.nc}); hdMoDat('nc', r.id); persistLo();   // 3.0: mở ngay hợp đồng (đội) mới
  note('Đã thêm đội “' + trim(ten) + '”. Thêm nhân công cho đội (tay hoặc nạp Excel) khi đội đang được chọn.'); render();
}
function xoaDoi() {
  const f = curForest(), t = f && curTeam(f); if (!t) return;
  const r = HAKModel.removeTeam(f, t.id); if (r.error) return note('Chưa xóa đội: ' + r.error, 'warn');
  if (!confirm('Xóa đội “' + (t.ten || '') + '” (không còn nhân công)?')) return;
  Object.assign(f, {doi: r.f.doi, nc: r.f.nc}); if (r.f.sttDaCap) f.sttDaCap = r.f.sttDaCap; NAV.curDoi = null; persistLo(); note('Đã xóa đội “' + (t.ten || '') + '”.'); render();
}
function saveDoi(form, nhap) {
  const f = curForest(), t = f && curTeam(f); if (!t) return;
  const dt = trim(form.elements.dienTich.value), v = dt ? readInputNumber(dt) : null;   // theo Cài đặt → Hiển thị số như các ô diện tích khác
  if (dt && !(typeof v === 'number' && v > 0)) return formMsg(form, chuaLuu(nhap) + 'diện tích của đội phải là số lớn hơn 0 (ha) hoặc để trống');
  const patch = {ten: trim(form.elements.ten.value), dienTich: v}; if (form.elements.benNK) { patch.benNhanKhoan = benTuGiaTri(form.elements.benNK.value);
  const daCo = t.benNhanKhoan && patch.benNhanKhoan && t.benNhanKhoan.doiTuongId === patch.benNhanKhoan.doiTuongId && (t.benNhanKhoan.nguoiId || '') === (patch.benNhanKhoan.nguoiId || '') && t.benNhanKhoanBan; patch.benNhanKhoanBan = daCo ? t.benNhanKhoanBan : benNhanKhoanChup(patch.benNhanKhoan); }   // chụp khi chọn bên mới; giữ bản chụp khi không đổi   // 3.0: liên kết bên nhận khoán
  const r = HAKModel.updateTeam(f, t.id, patch); if (r.error) return formMsg(form, chuaLuu(nhap) + r.error);
  clearFormMsg(form);
  const tenD = trim(form.elements.ten.value) || 'đội'; f.doi = r.f.doi; if (nhap) { persistLo(); return; } render(); luuLo().then(x => { if (x && x.ok) note('Đã lưu đội “' + tenD + '”.'); });
}
/* ===== hợp đồng vận chuyển, danh mục đơn vị vận chuyển ===== */
function saveDv(form) {
  const fd = new FormData(form), g = k => trim(fd.get(k));
  if (!g('ten')) return formMsg(form, 'Chưa lưu: cần tên doanh nghiệp');
  if (g('mst') && !/^\d{10}(-\d{3})?$/.test(g('mst'))) return formMsg(form, 'Chưa lưu: mã số thuế gồm 10 chữ số (hoặc 10 số - 3 số chi nhánh)');
  const list = (db.dmDoiTac || []).slice();   // ĐỐI TÁC: một nguồn cho doanh nghiệp vận chuyển, ở mọi màn
  const dup = list.find(d => d.loai === 'doanhnghiep' && d.id !== g('dvId') && g('mst') && d.mst === g('mst')); if (dup) return formMsg(form, 'Chưa lưu: mã số thuế đã có trong danh mục (' + dup.ten + ')');
  let id = g('dvId'); if (!id) { let k = list.filter(d => d.loai === 'doanhnghiep').length + 1; while (list.some(d => d.id === 'dn:dv' + k)) k++; id = 'dn:dv' + k; }
  const row = {id, loai: 'doanhnghiep', ten: g('ten'), mst: g('mst'), diaChi: g('diaChi'), daiDien: g('daiDien'), chucVu: g('chucVu'), sdt: g('sdt')}, ix = list.findIndex(d => d.id === id);
  if (ix >= 0) list[ix] = row; else list.push(row);
  db.dmDoiTac = list; persist(); note('Đã lưu “' + g('ten') + '” vào danh mục Đối tác.'); render();
}
function themHd() {
  const f = curForest(); if (!f) return;
  const ins = [...document.querySelectorAll('#hdMoiTen, #hdvcMoiTen')], inp = ins.find(x => trim(x.value)) || ins[0], n = ((f.hdvc || []).length + 1), ten = trim(inp && inp.value) || 'Đội xe ' + n;
  const loi = HAKModel.tenDoiLoi(f, ten, null, 'hdvc');
  if (loi) return note('Chưa thêm: ' + loi + '.', 'warn');
  const r = HAKModel.addHd(f, ten); Object.assign(f, {hdvc: r.f.hdvc, dx: r.f.dx}); hdMoDat('dx', r.id); persistLo();
  note('Đã thêm “' + ten + '”. Chọn đội này ở cột “Đội xe” của các xe, hoặc thêm xe khi đội đang được chọn; rồi chọn người ký của đội.'); render();
}
function saveHd(form, nhap) {
  const f = curForest(); if (!f || !NAV.curHd) return;
  const fd = new FormData(form), g = k => trim(fd.get(k)), e = [];
  let cuoc = null;
  if (fd.get('rieng')) {
    cuoc = {mode: ['tanKm', 'coDinh'].includes(fd.get('vcMode')) ? fd.get('vcMode') : 'tanKm', coDinh: readTienVc(g('vcCoDinh')), donGiaKm: readTienVc(g('vcKm')), tuNgay: g('vcTu')};
    if (cuoc.coDinh === 'x' || cuoc.donGiaKm === 'x') e.push('đơn giá vận chuyển phải là số' + goiYTien());
    if (cuoc.tuNgay && !parseVN(cuoc.tuNgay)) e.push('ngày vận chuyển phải đúng dd/mm/yyyy');
    if (cuoc.mode === 'coDinh' && !(cuoc.coDinh > 0)) e.push('chưa nhập đơn giá cố định');
    if (cuoc.mode === 'tanKm' && !(cuoc.donGiaKm > 0)) e.push('chưa nhập đơn giá tấn/km');
  }
  if (e.length) return formMsg(form, chuaLuu(nhap) + e.join('; '));
  clearFormMsg(form);
  const ky = String(fd.get('ky') || ''), dv = ky.startsWith('d:') ? HAKDanhMuc.timDoiTac(dmDoiTacAll(), ky.slice(2)) : null, cur = (f.hdvc || []).find(h => h.id === NAV.curHd) || {};
  const patch = {ten: g('ten'), cuoc};
  if (dv) { if (HAKDanhMuc.chuanDoiTacId(cur.donViId) !== dv.id) patch.donVi = dv; } else if (ky.startsWith('p:')) patch.key = ky.slice(2);   // người ký: người trong đội hoặc doanh nghiệp
  const r = HAKModel.updateHd(f, NAV.curHd, patch); if (r.error) return formMsg(form, chuaLuu(nhap) + r.error);
  { const h = (r.f.hdvc || []).find(x => x.id === NAV.curHd);   // 3.0: liên kết bên ký tới Danh mục đối tượng (ID), bản chụp h.ben vẫn dùng để in
    if (h) { const d = dv && dv.doiTuongId ? {doiTuongId: dv.doiTuongId, nguoiId: dv.nguoiId || ''} : !dv && ky.startsWith('p:') ? (a => a ? {doiTuongId: a.dt.id, nguoiId: a.ng.id} : null)(HAKDoiTuong.timCccd(dmDT(), ky.slice(2))) : null; if (d) h.benKy = d;
    else if (dv || ky.startsWith('p:')) delete h.benKy; } }
  Object.assign(f, {hdvc: r.f.hdvc, dx: r.f.dx}); if (nhap) { persistLo(); return; } render(); luuLo().then(x => { if (x && x.ok) note('Đã lưu đội xe và hợp đồng vận chuyển.'); });
}
function saveHdVb(form, nhap) {
  const f = curForest();
  if (!f || !NAV.curHd) return;
  const fd = new FormData(form);
  const exp = Object.fromEntries(['soVC', 'vcChiPhi', 'pcSo', 'pcNgay'].map(k => [k, trim(fd.get(k))]));
  if (exp.pcNgay && !parseVN(exp.pcNgay)) return formMsg(form, chuaLuu(nhap) + 'ngày lập xác nhận khối lượng phải đúng dd/mm/yyyy');
  const r = HAKModel.updateHd(f, NAV.curHd, {exp});
  if (r.error) return formMsg(form, chuaLuu(nhap) + r.error);
  clearFormMsg(form);
  f.hdvc = r.f.hdvc;
  if (nhap) return persistLo();
  return luuLo();
}
function xoaHd() {
  const f = curForest(); if (!f || !NAV.curHd) return;
  const h = (f.hdvc || []).find(x => x.id === NAV.curHd);
  const r = HAKModel.removeHd(f, NAV.curHd); if (r.error) return note('Chưa xóa: ' + r.error, 'warn');
  if (!confirm('Xóa hợp đồng vận chuyển (đội xe) “' + ((h && h.ten) || NAV.curHd) + '” (không còn xe và phiếu cân)?')) return;
  Object.assign(f, {hdvc: r.f.hdvc}); if (r.f.sttDaCap) f.sttDaCap = r.f.sttDaCap; NAV.curHd = null; persistLo(); note('Đã xóa hợp đồng vận chuyển.'); render();
}
function hdCapNhatDv() {
  const f = curForest(), h = f && (f.hdvc || []).find(x => x.id === NAV.curHd), dv = h && HAKDanhMuc.timDoiTac(dmDoiTacAll(), h.donViId); if (!dv) return;
  const r = HAKModel.updateHd(f, h.id, {ben: dv}); Object.assign(f, {hdvc: r.f.hdvc}); persistLo(); note('Đã cập nhật thông tin đối tác theo danh mục.'); render();
}
/* gán đội cho các phiếu cân đang lọc (ngày, biển số, số phiếu, chỉ phiếu chưa gán) */
function pcGanLoat() {
  const f = curForest(); if (!f || !f.doi || f.doi.length < 2) return;
  const v = id => trim((document.getElementById(id) || {}).value), hx = trim((document.getElementById('pgXe') || {}).value), tu = HAKDates.key(v('pgTu')), den = HAKDates.key(v('pgDen')), bien = HAKStage.bienKey(v('pgBien')), so = v('pgSo').toUpperCase(),
  chua = (document.getElementById('pgChua') || {}).checked, id = v('pgDoi');
  if ((v('pgTu') && !tu) || (v('pgDen') && !den)) return note('Ngày lọc phải đúng dd/mm/yyyy.', 'warn');
  const idx = (f.pc || []).map((p, i) => ({p, i})).filter(({p}) => { const k = HAKDates.key(p.ngay); return (!tu || (k && k >= tu)) && (!den || (k && k <= den)) && (!bien || HAKStage.bienKey(p.bienSo).includes(bien)) && (!hx || ((doiXeOfPc(f,
  p) || {}).hd || {}).id === hx) && (!so || String(p.soPhieu || '').toUpperCase().includes(so)) && (!chua || !f.doi.some(d => d.id === p.doiId)); }).map(x => x.i);
  if (!idx.length) return note('Không có phiếu cân nào khớp bộ lọc.', 'warn');
  const r = HAKModel.assignPc(f, idx, id); if (r.error) return note(r.error, 'err');
  f.pc = r.f.pc; persistLo(); note('Đã gán ' + r.n + ' phiếu cân vào đội “' + ((f.doi.find(d => d.id === id) || {}).ten || '') + '” (' + idx.length + ' phiếu khớp bộ lọc).'); render();
}
function saveLuong(form, nhap) {
  const f = curForest(); if (!f) return;
  const nl = readLuong(form), errs = (nl._errs || []).slice(); delete nl._errs;
  if (nl.ngayBDLD && !parseVN(nl.ngayBDLD)) errs.push('ngày bắt đầu phải đúng dd/mm/yyyy');
  if (errs.length) { formMsg(form, chuaLuu(nhap) + errs.join('; ')); return; }
  clearFormMsg(form);
  f.info = Object.assign({}, f.info, ghiDoi(f, nl, 'info'));
  if (nhap) { persistLo(); return; }
  luuLo().then(r => { if (r && r.ok) note('Đã lưu thông số hợp đồng lao động.'); });
}

function saveVc(form, nhap) {
  const f = curForest(); if (!f) return;
  const info = Object.assign({}, f.info, readVc(form));
  const vc = info.vanChuyen, e = [];
  if (vc.donGiaKm === 'x') e.push('Đơn giá vận chuyển (đ/tấn/km) không phải là số' + goiYTien());
  else if (typeof vc.donGiaKm === 'number' && vc.donGiaKm <= 0) e.push('Đơn giá vận chuyển (đ/tấn/km) phải là số dương');
  if (vc.coDinh === 'x') e.push('Đơn giá vận chuyển cố định không phải là số' + goiYTien());
  else if (typeof vc.coDinh === 'number' && vc.coDinh <= 0) e.push('Đơn giá vận chuyển cố định phải là số dương');
  if (vc.tuNgay && !parseVN(vc.tuNgay)) e.push('ngày vận chuyển phải đúng dd/mm/yyyy');
  if (e.length) { formMsg(form, chuaLuu(nhap) + e.join('; ')); return; }
  clearFormMsg(form);
  f.info = info;
  if (nhap) { persistLo(); return; }
  luuLo().then(r => { if (r && r.ok) note('Đã lưu thông số vận chuyển.'); });
}

function saveGiay(form, nhap) {
  const f = curForest(); if (!f) return;
  const rows = [], errs = [];
  form.querySelectorAll('.giayRow').forEach((row, idx) => {
    const v = k => trim(row.querySelector('[name=' + k + ']').value);
    const g = {loai: v('g_loai'), ten: v('g_ten'), so: v('g_so'), ngayCap: v('g_ngayCap'), coQuan: v('g_coQuan'), hanDen: v('g_hanDen'), mucDich: v('g_mucDich')};   // 3.9.14: mục đích sử dụng đất
    if (!g.loai && !g.ten && !g.so && !g.ngayCap && !g.coQuan && !g.hanDen && !g.mucDich) return;
    if (!g.loai) errs.push('Giấy tờ dòng ' + (idx + 1) + ': chưa chọn loại');
    else if (g.loai === 'Khác' && !g.ten) errs.push('Giấy tờ dòng ' + (idx + 1) + ': nhập tên giấy');
    rows.push(g);
  });
  if (errs.length) { formMsg(form, chuaLuu(nhap) + errs.join('; ')); return; }
  clearFormMsg(form);
  f.info.giayTo = rows;
  if (nhap) { persistLo(); return; }
  luuLo().then(r => { if (r && r.ok) note('Đã lưu hồ sơ pháp lý của rừng.'); });
}

function addGiayRow() {
  const list = $('#giayList'); if (!list) return;
  const p = list.querySelector('p'); if (p) p.remove();
  list.insertAdjacentHTML('beforeend', giayRowHtml({}));
}

let deletingRecord = false;
async function delForest() {
  if (deletingRecord || stSaving) return;
  const o = curOwner(), f = curForest(); if (!f) return;
  const fid = f.id, k = stKeyOf(o.id, fid), coNhap = loDirty.has(fid) || (stages[k] && HAKStage.dirty(stages[k]));
  const nNc = (f.nc || []).length, nDx = (f.dx || []).length, nPc = (f.pc || []).length;
  if (!confirm('Xóa rừng "' + (f.info.tenRung || f.info.maRung) + '" (có ' + nNc + ' nhân công, ' + nDx + ' xe, ' + nPc + ' phiếu cân' + (coNhap ? ' và thay đổi chưa lưu' : '') + ')?')) return;
  const removeDraft = () => {
    doiDuLieu();
    const cn0 = chuNhap.get(o.id);
    if (loDirty.has(fid) || loMoi.has(fid)) loVeBanDaLuu(fid);   // lô nháp: dọn các sổ nháp (lô mới, chủ rừng mới hết lô, ánh xạ biển số) trước khi xóa
    const o2 = db.rs[o.id]; if (o2) delete o2.forests[fid];
    delete stages[k]; if (typeof hdMoS !== 'undefined') delete hdMoS[fid];
    loDirty.delete(fid); loMoi.delete(fid); loCanSaoLuuSheets.delete(fid); aliasHoan(fid); if (NAV.curF === fid) NAV.curF = null; if (cn0 && !cn0.moi && !chuNhap.has(o.id)) pushNote('Đã xóa lô nháp cuối của chủ rừng: thông tin chủ rừng đang nháp (từ Google Sheets) được hoàn lại về bản đã lưu.', 'warn'); nhapTamGhi();
  };
  deletingRecord = true;
  try {
    const r = HB ? await storeSave(async () => {
      const result = await HB.lotRemove(o.id, fid);
      if (result?.ok) { if (dbInfo && result.rev) dbInfo.rev = result.rev; removeDraft(); saveCache = null; daLuuLan++; }
      return result;
    }) : (removeDraft(), await persistNow());
    note(r?.ok ? 'Đã xóa rừng thành công và lưu vào máy.' : 'Không thể xóa rừng. ' + (r?.error || 'Thử lại sau.'), r?.ok ? 'ok' : 'err');
  } catch (e) { note('Không thể xóa rừng. ' + e.message, 'err'); }
  finally { deletingRecord = false; }
}

function saveInfo(form) {
  const rec = curOwner(); if (!rec) return;
  const fd = new FormData(form);
  const info = {
    ma: trim(fd.get('ma')), danhXung: trim(fd.get('danhXung')), ten: trim(fd.get('ten')),
    soHopDong: trim(fd.get('soHopDong')), ngayKyHopDong: trim(fd.get('ngayKyHopDong')), cccd: normCccd(fd.get('cccd')), ngayCap: trim(fd.get('ngayCap')),
    noiCap: trim(fd.get('noiCap')), diaChi: trim(fd.get('diaChi')), sdt: trim(fd.get('sdt')), nguoiDmId: trim(fd.get('nguoiDmId'))   // phiếu #09: id người đã chọn từ Danh mục đối tượng (trống: nhập tay)
  };
  const errs = infoErrors(info, rec.id);
  if (errs.length) { formMsg(form, 'Chưa lưu: ' + errs.join('; ')); return; }
  const cn = chuNhap.get(rec.id); if (cn && !cn.moi) chuNhap.delete(rec.id);   // sửa tay chủ rừng đang có nháp (Google Sheets): gộp, ghi cùng lần lưu này (không để dbGhi ghi lại bản cũ)
  rec.info = Object.assign({}, rec.info, info);   // giữ các trường cũ không còn hiển thị (ví dụ ngày sinh đã lưu)
  persist();
  const canh = infoWarns(info, rec.id).concat(infoDmCanh(info) ? [infoDmCanh(info)] : []);   // phiếu #05, #09: cảnh báo, không chặn
  note((cn && cn.moi ? 'Chủ rừng này còn là BẢN NHÁP (tạo từ Google Sheets): thông tin vừa sửa sẽ được lưu cùng lô khi bấm “Lưu dữ liệu vào lô”.' : 'Đã lưu thông tin chủ rừng.') + (canh.length ? ' Lưu ý: ' + canh.join('; ') + '.' : ''), canh.length ? 'warn' : 'ok');
}

async function delRs() {
  if (deletingRecord || stSaving) return;
  const rec = curOwner(); if (!rec) return;
  const fs = forestList(rec), nLo = fs.length, nNc = fs.reduce((s, f) => s + (f.nc || []).length, 0), nDx = fs.reduce((s, f) => s + (f.dx || []).length, 0), nPc = fs.reduce((s, f) => s + (f.pc || []).length, 0);
  if (!confirm('Xóa chủ rừng "' + (rec.info.ten || '') + '" (' + nLo + ' lô rừng, ' + nNc + ' nhân công, ' + nDx + ' xe, ' + nPc + ' phiếu cân)?\n\nPhần mềm sẽ tự động sao lưu dữ liệu trước khi xóa.')) return;
  const id = rec.id, ten = rec.info.ten || '';
  const removeDraft = () => {
    doiDuLieu();
    fs.forEach(f => { delete stages[stKeyOf(id, f.id)]; loDirty.delete(f.id); loMoi.delete(f.id); loCanSaoLuuSheets.delete(f.id); aliasHoan(f.id); if (typeof hdMoS !== 'undefined') delete hdMoS[f.id]; });
    delete db.rs[id]; chuNhap.delete(id);
    if (window.__hakDelO) window.__hakDelO.delete(id);
    if (NAV.cur === id) { NAV.cur = null; NAV.curF = null; }
    nhapTamGhi();
  };
  deletingRecord = true;
  try {
    const r = HB ? await storeSave(async () => {
      const result = await HB.owners.remove(id);
      if (result?.ok) { if (dbInfo && result.rev) dbInfo.rev = result.rev; removeDraft(); saveCache = null; daLuuLan++; }
      return result;
    }) : (removeDraft(), await persistNow());
    note(r?.ok ? 'Đã xóa hồ sơ chủ rừng “' + ten + '”.' : 'Không thể xóa chủ rừng. ' + (r?.error || 'Thử lại sau.'), r?.ok ? 'ok' : 'err');
  } catch (e) { note('Không thể xóa chủ rừng. ' + e.message, 'err'); }
  finally { deletingRecord = false; }
}

// Mặc định nạp vào lô đang mở. File cũ có cột Mã rừng điền đúng một mã và lô đó tồn tại trong chủ rừng đang mở thì nạp vào lô đó; điền nhiều mã khác nhau thì nạp vào lô đang mở và báo lỗi các dòng lệch mã
function targetForestFor(rows, f) {
  const codes = [...new Set(rows.map(r => r.maRung).filter(Boolean))];   // chỉ tính các ô có điền mã (file mới không có cột này)
  const t = codes.length === 1 ? (forestList(curOwner()).find(x => x.info.maRung === codes[0]) || f) : f;
  rows.forEach(r => { if (!r.maRung) r.maRung = t.info.maRung; });   // ô trống: gán mã lô đích để các bản ghi luôn mang mã lô
  return t;
}

/* Trước khi ghi: số dòng hợp lệ/lỗi theo số dòng, và khi nạp lại thì số bản ghi sẽ thêm / cập nhật / giữ nguyên / bỏ */
const ROW_KEY = {nc: r => normCccd(r.cccd) || foldKey(r.ten), dx: r => bienKey(r.bienSo), pc: r => HAKBks.soPhieu(r.soPhieu)};
const foldKey = v => trim(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const rowSig = r => JSON.stringify(Object.keys(r).filter(k => k[0] !== '_').sort().map(k => [k, r[k]]));
function confirmImport(kind, f, rows, fileName) {
  const label = {nc: 'nhân công', dx: 'xe', pc: 'phiếu cân'}[kind];
  const chk = {nc: checkNC, dx: checkDX, pc: checkPC}[kind](jobView(curOwner(), Object.assign({}, f, {[kind]: rows})));
  const badRows = new Set(chk.errs.map(m => (m.match(/^Dòng (\d+)/) || [])[1]).filter(Boolean));
  const old = f[kind] || [], key = ROW_KEY[kind];
  const oldMap = new Map(old.map(r => [key(r), r])), newKeys = new Set(rows.map(key));
  let add = 0, upd = 0, same = 0;
  rows.forEach(r => { const o = oldMap.get(key(r)); if (!o) add++; else if (rowSig(o) === rowSig(r)) same++; else upd++; });
  const gone = old.filter(r => !newKeys.has(key(r))), goneSrc = gone.filter(r => r._src).length;
  const lines = ['Nạp ' + rows.length + ' dòng ' + label + ' từ ' + fileName + ' vào ' + (f.info.tenRung || f.info.maRung) + ':',
    '• Hợp lệ: ' + (rows.length - badRows.size) + ' dòng; có lỗi: ' + badRows.size + ' dòng' + (badRows.size ? ' (' + chk.errs.slice(0, 5).join('; ') + (chk.errs.length > 5 ? '; …' : '') + ')' : '')];
  if (old.length) lines.push('• So với dữ liệu đang có: thêm ' + add + ', cập nhật ' + upd + ', giữ nguyên ' + same + ', bỏ ' + gone.length + ' bản ghi không có trong file' + (goneSrc ? ' (gồm ' + goneSrc + ' phiếu lấy từ tra cứu Google Sheets)' : '') + '.');
  if (kind === 'pc') {   // phiếu mới có ngày không có thật: CHẶN lưu cả file (không ghi dở), nêu số phiếu và lý do để sửa file rồi nạp lại
    const badDate = rows.filter(r => !HAKDates.isValid(r.ngay));
    if (badDate.length) { alert('Chưa nạp file ' + fileName + ': có ' + badDate.length + ' phiếu cân sai ngày, dữ liệu hồ sơ giữ nguyên.\n\n' + badDate.slice(0,
    15).map(r => '• Dòng ' + r._row + ', phiếu ' + (r.soPhieu || '(không số)') + ': ' + HAKDates.why(r.ngay)).join('\n') + (badDate.length > 15 ? '\n• …' : '') + '\n\nSửa ngày trong file Excel rồi nạp lại.'); return false; }
  }
  if (!old.length && !badRows.size) return true;
  return confirm(lines.join('\n') + '\n\nGhi vào hồ sơ?');
}
async function importFile(kind, file) {
  const f0 = curForest(); if (!f0) return; if (kiemKhoa(f0)) return;
  const tgt = {o: NAV.cur, f: NAV.curF, ma: f0.info.maRung, epoch: dbEpoch};   // lô đích cố định ngay khi chọn file: không phụ thuộc lô đang mở khi đọc xong
  try {
    const spec = {nc: ['NHAN_CONG', H_NC, NC_REQ, normNC], dx: ['DOI_XE', H_DX, DX_REQ, normDX], pc: ['PHIEU_CAN', H_PC, PC_REQ, normPC, PC_ALIAS]}[kind];
    const r = await parseSheet(file, spec[0], spec[1], spec[2], spec[3], spec[4]);
    const o1 = db.rs[tgt.o], f1 = o1 && o1.forests && o1.forests[tgt.f];
    if (tgt.epoch !== dbEpoch || !f1) { pushNote('Đã dừng nạp file ' + file.name + ': lô ' + tgt.ma + ' không còn như lúc chọn file (đã bị xóa hoặc dữ liệu vừa được khôi phục). Không có gì được đưa vào bản nháp.', 'err'); return; }
    const ma = f1.info.maRung, other = [];   // file mang mã lô khác lô đích: KHÔNG tự chuyển lô, báo lỗi ở bản nháp
    r.rows.forEach(x => { if (!x.maRung) x.maRung = ma; if (kind === 'pc') { const co = !!String(x.ngay2 || '').trim(); HAKPhieuCan.chuanHoaNgay2(x); if (!co && x.ngay2) x._ngay2Suy = true; } });   // file không có hoặc để trống ngày cân 2: suy ra (cờ tạm _ngay2Suy chỉ dùng khi gộp, không lưu)
    stErrList = null; const st = stGetFor(tgt.o, tgt.f, true), nkSnap = nhatKyNapChup(st, kind), rep = HAKStage.merge(st, kind, r.rows, {source: 'Excel: ' + file.name, suyNgay2: HAKPhieuCan.suyNgay2});
    nhatKyNapGhi(st, kind, file.name, rep, nkSnap);
    if (kind === 'pc' && NAV.cur === tgt.o && NAV.curF === tgt.f) ganPhieuHopDong(st, rep.ids, f1);   // 3.0: phiếu mới vào hợp đồng vận chuyển đang mở, xe theo BKS khớp duy nhất
    const here = NAV.cur === tgt.o && NAV.curF === tgt.f;
    const msg = 'Đã đưa ' + r.rows.length + ' dòng ' + ST_LABEL[kind] + ' từ ' + file.name + ' vào BẢN NHÁP của lô ' + ma + ' (chưa lưu): thêm ' + rep.add + ', cập nhật ' + rep.upd + ', giữ nguyên ' + rep.same + (rep.kept ? ', giữ ' + rep.kept + ' bản ghi đã lưu không có trong file' : '') +
    (rep.pending ? ', CẦN ĐỐI CHIẾU ' + rep.pending + ' dòng trùng số phiếu nhưng khác dữ liệu (chưa áp dụng)' : '') + (rep.errors ? ', ' + rep.errors + ' ô sai định dạng (giữ giá trị cũ, xem chi tiết)' : '') + ((r.boQua || []).length ? '. CHÚ Ý: cột không nhận ra nên KHÔNG được nạp: ' + r.boQua.map(h => '“' + h + '”').join(', ') + ' (đổi đúng tên cột theo file mẫu rồi nạp lại nếu cần dữ liệu này)' : '') + (other.length ? '. Cảnh báo: file có mã rừng khác lô này (' + other.join(', ') +
    ') nên các dòng đó báo lỗi' : '') + '. Xem trước, chỉnh sửa rồi bấm “Lưu dữ liệu vào lô”.';
    if (!here) { pushNote('Lô ' + ma + ' có dữ liệu chờ xem trước (' + ST_LABEL[kind] + ' từ ' + file.name + '). Bạn đang xem lô khác nên màn hình giữ nguyên; mở lại lô ' + ma + ' để xem trước và lưu.', 'warn'); return; }
    NAV.ftab = ST_TAB[kind]; pushNote(msg, rep.pending || rep.errors || (r.boQua || []).length ? 'warn' : 'ok');   // hiển thị ở lần vẽ lại sau khi hàm này xong (.then(render))
  } catch (e) {
    pushNote('Không nạp được file: ' + e.message, 'err');
  }
}
const stamp = () => { const d = new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ' ' + pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1); };

/* File mẫu có định dạng, danh sách chọn và trang HUONG_DAN giải thích từng cột (src/xlsxmau.js); phần mềm chỉ đọc trang dữ liệu */
async function downloadTemplate(kind) {
  try {
    const bytes = await HAKXlsxMau.build(kind, JSZip, {version: dbInfo && dbInfo.version, chucDanh: chucDanhAll()});
    download(new Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), HAKXlsxMau.SPECS[kind].file);
    note('Đã tạo file mẫu ' + HAKXlsxMau.SPECS[kind].file + '. Mở trang HUONG_DAN để xem cách điền từng cột, điền dữ liệu ở trang ' + HAKXlsxMau.SPECS[kind].sheet + '.', 'ok');
  } catch (e) { note('Không tạo được file mẫu: ' + e.message, 'err'); }
}

let backupBusy = false;
async function backupAll() {
  if (HB) {
    if (backupBusy || ksl.busy) return note('Đang sao lưu, vui lòng đợi xong rồi bấm lại.', 'warn');
    if (!backupConfirmSaved()) return;
    backupBusy = true; note('Đang sao lưu và kiểm tra hai file…', 'warn');
    try {
      const r = await HB.backupTo();
      if (r.canceled) return;
      const copyIssue = r.copy2 && !r.copy2.skipped && !r.copy2.ok;
      const partial = r.json?.ok || r.sqlite?.ok;
      const message = (r.message || r.error || 'Sao lưu thất bại.') +
        (!r.ok && copyIssue ? ' Chép sang thư mục thứ hai cũng chưa hoàn tất. ' + r.copy2.error : '') +
        (copyIssue ? ' Kết nối lại ổ hoặc đổi thư mục sao lưu thứ hai rồi sao lưu lại.' : '');
      const kind = r.ok && !copyIssue ? 'ok' : partial ? 'warn' : 'err';
      ksl.loiToanBo = r.ok && !copyIssue ? null : {json: !r.json?.ok, sqlite: !r.sqlite?.ok, copy2: copyIssue};
      ksl.msg = [message, kind];
      return note(message, kind);
    } catch (e) {
      return note('Sao lưu thất bại. ' + e.message + ' Kiểm tra thư mục sao lưu rồi thử lại.', 'err');
    } finally { backupBusy = false; }
  }
  const blob = new Blob([JSON.stringify(db, null, 2)], {type: 'application/json'});
  download(blob, 'HoSoKhaiThac_SaoLuu_' + HAKDates.fileDay() + '.json');
}
const LO_ST = {moi: ['ok', 'THÊM'], trung: ['warn', 'TRÙNG']};
/* Giữ cả hai: mỗi lô trùng phải có mã mới; gợi ý sẵn, kiểm tra cùng quy tắc với lúc ghi (src/lorung.js: maTrung) */
function impMaHtml(plan) {
  const dup = plan.owners.flatMap(o => o.forests.filter(f => f.state === 'trung').map(f => Object.assign({chu: o.ten}, f)));
  if (!dup.length || plan.conflicts.length) return '';
  return '<div id="impMa" class="card" style="margin:6px 0 6px 22px"><div class="mut">Nhập mã mới cho từng lô được nhân bản. Mã phải chưa có ở lô nào trên máy và khác các lô khác trong file. Nhân công, xe, phiếu cân của lô được đổi theo mã mới.</div>' +
    dup.map(f => '<div class="row" style="margin-top:6px"><span style="min-width:200px">' + esc(f.chu) + ' · <b>' + esc(f.ma) + '</b> ' + esc(f.ten) + '</span> → <input data-mamoi="' + esc(f.id) + '" value="' + esc(f.maMoi || f.maGoiY) + '" size="16" aria-label="Mã mới cho lô ' + esc(f.ma) +
    '"> <span class="pill ' + (f.maLoi && f.maMoi ? 'err' : 'ok') + '" data-maloi="' + esc(f.id) + '">' + (f.maLoi && f.maMoi ? esc(f.maLoi) : 'hợp lệ') + '</span></div>').join('') + '</div>';
}
const impMaMoi = () => Object.fromEntries([...document.querySelectorAll('#impMa [data-mamoi]')].map(i => [i.dataset.mamoi, trim(i.value)]));
let impMaTimer = null;
function impMaCheck() {   // kiểm tra lại mã mới ngay khi gõ, bằng đúng quy tắc của bước ghi
  clearTimeout(impMaTimer);
  impMaTimer = setTimeout(async () => {
    if (!window.__imp || !HB) return;
    const r = await HB.importPreview(window.__imp, {strategy: 'both', maMoi: impMaMoi()});
    if (!r.ok) return;
    window.__plan = r.plan;
    r.plan.owners.forEach(o => o.forests.forEach(f => { const el = document.querySelector('#impMa [data-maloi="' + f.id + '"]'); if (el) { const bad = f.state === 'trung' && f.maLoi; el.className = 'pill ' + (bad ? 'err' : 'ok'); el.textContent = bad ? f.maLoi : 'hợp lệ'; } }));
  }, 200);
}
function impPlanHtml(plan) {
  if (!plan) return '';
  const conf = plan.conflicts.length ? '<div class="msg err"><b>Dừng: có ' + plan.conflicts.length + ' hồ sơ mâu thuẫn, cần đối chiếu trước khi khôi phục</b> (không có gì bị ghi):<br>' + plan.conflicts.slice(0, 10).map(c => '• ' + esc(c.moTa)).join('<br>') + (plan.conflicts.length > 10 ? '<br>• …' :
  '') + '</div>' : '';
  const rows = plan.owners.map(o => '<tr><td><b>' + esc(o.ten) + '</b><br><small class="mut">' + (o.state === 'trung' ? 'chủ đã có trên máy: giữ hồ sơ chủ rừng của máy' : 'chủ mới: sẽ thêm cùng các lô') + '</small></td><td>' +
    o.forests.map(f => '<div><span class="pill ' + (o.state === 'moi' ? 'ok' : LO_ST[f.state][0]) + '">' + (o.state === 'moi' ? 'THÊM' : LO_ST[f.state][1]) + '</span> ' + esc(f.ma || '(không mã)') + ' ' + esc(f.ten) + ' <small class="mut">· ' + f.nc + ' nhân công, ' + f.dx + ' xe, ' + f.pc +
    ' phiếu cân</small>' + (f.loi ? ' <span class="pill err">mâu thuẫn</span>' : '') + '</div>').join('') +
    o.giu.map(g => '<div><span class="pill">GIỮ</span> ' + esc(g.ma) + ' ' + esc(g.ten) + ' <small class="mut">· lô trên máy không có trong file, không bị đụng tới</small></div>').join('') + '</td></tr>').join('');
  return conf + '<div class="wrap" style="max-height:230px;overflow:auto"><table><tr><th>Chủ rừng</th><th>Lô: sẽ làm gì với lựa chọn “Giữ bản trên máy / Ghi đè / Giữ cả hai”</th></tr>' + rows + '</table></div>' +
    '<p class="mut" style="margin:6px 0">Lô TRÙNG: giữ bản trên máy (mặc định), hoặc ghi đè <b>đúng lô đó</b> bằng bản trong file. Lô THÊM luôn được thêm. Lô GIỮ không bao giờ bị xóa.</p>';
}
async function importWithPreview(inc) {
  const p = await HB.importPreview(inc, {strategy: 'both', maMoi: {}});
  if (!p.ok) return note('Không đọc được bản sao lưu: ' + p.error, 'err');
  const row = (l, a, b) => '<tr><td>' + l + '</td><td style="text-align:right">' + fmt(a) + '</td><td style="text-align:right">' + fmt(b) + '</td></tr>';
  const I = p.incoming, E = p.existing, blocked = p.plan.conflicts.length > 0, hong = p.plan.conflicts.some(c => c.loai === 'toanVen');   // hồ sơ đã chốt trong file không toàn vẹn: không cách xử lý nào được ghi
  const dmDiff = (() => {
    const sig = d => JSON.stringify([(d && d.dmDoiTuong || []).map(o => [o.id, o.ten, o.mst, (o.nguoi || []).map(x => [x.id, x.hoTen, x.cccd])]), (d && d.dmXe || []).map(x => [x.id, x.bks]), (d && d.dmViTri || []).map(v => [v.id, v.ten])]);
    const hasCur = ((db && db.dmDoiTuong || []).length + (db && db.dmXe || []).length) > 0;
    const hasInc = ((inc && inc.dmDoiTuong || []).length + (inc && inc.dmXe || []).length) > 0;
    return hasCur && hasInc && sig(db) !== sig(inc);
  })();
  $('#impBody').innerHTML = '<h2>Khôi phục bản sao lưu toàn bộ</h2><table><tr><th></th><th style="text-align:right">Trong file</th><th style="text-align:right">Đang có trên máy</th></tr>' +
    row('Chủ rừng', I.owners, E.owners) + row('Rừng', I.forests, E.forests) + row('Nhân công', I.nc, E.nc) + row('Xe', I.dx, E.dx) + row('Phiếu cân', I.pc, E.pc) + '</table>' +
    (dmDiff ? '<div class="msg warn" id="impDmKhac"><b>Lưu ý danh mục:</b> Danh mục đối tượng / xe / vị trí trong file khác với danh mục đang có trên máy. Khi chọn “Giữ bản trên máy”, “Ghi đè” hoặc “Giữ cả hai”, phần mềm sẽ tự nối theo CCCD / MST / BKS / tên vị trí và đưa mục lệch tên vào <b>Cần đối chiếu</b>.</div>' : '') +
    impPlanHtml(p.plan) +
    '<p><b>Cách xử lý:</b></p>' +
    (hong ? '<div class="msg err" id="impToanVen"><b>Không khôi phục được từ file này: có hồ sơ đã chốt không toàn vẹn</b> (xem danh sách trên). Mọi cách xử lý, kể cả thay toàn bộ, đều bị dừng; chưa ghi gì. Bấm Hủy rồi chọn bản sao lưu khác để đối chiếu.</div>' : '') +
    '<label><input type="radio" name="impStrat" value="skip"' + (blocked ? ' disabled' : ' checked') + '> <span>Giữ bản trên máy, chỉ thêm lô/chủ mới</span></label>' +
    '<label><input type="radio" name="impStrat" value="overwrite"' + (blocked ? ' disabled' : '') + '> <span>Ghi đè các lô TRÙNG bằng dữ liệu trong file (lô khác của chủ được giữ)</span></label>' +
    '<label><input type="radio" name="impStrat" value="both"' + (blocked ? ' disabled' : '') + '> <span>Giữ cả hai (lô trùng trong file được thêm thành lô MỚI với <b>mã lô mới do bạn xác nhận</b>)</span></label>' + impMaHtml(p.plan) +
    '<hr><label><input type="radio" name="impStrat" value="replace"' + (hong ? ' disabled' : '') + '> <span><b>Thay toàn bộ dữ liệu</b> trên máy bằng file này (khôi phục toàn bộ: xóa ' + fmt(E.owners) + ' chủ rừng và ' + fmt(E.forests) + ' lô hiện có trên máy)</span></label>' +
    '<p class="mut">Phần mềm tự sao lưu cơ sở dữ liệu hiện tại trước khi ghi và ghi trong một giao dịch: lỗi giữa chừng thì không đổi gì. Bản tra cứu Google Sheets không bị đổi.</p>' +
    '<div class="row" style="justify-content:flex-end"><button class="btn ghost" data-act="impCancel">Hủy</button>' + (hong ? '' : '<button class="btn" data-act="impGo">Thực hiện</button>') + '</div>';
  window.__imp = inc; window.__plan = p.plan; $('#impBox').classList.add('on');
}
async function importGo() {
  const strat = (document.querySelector('input[name=impStrat]:checked') || {}).value;
  if (!strat) return note('Chọn một cách xử lý trước khi bấm Thực hiện (khi file có hồ sơ mâu thuẫn, phần mềm không chọn sẵn “Thay toàn bộ dữ liệu”).', 'warn');
  const E = window.__plan ? window.__plan.owners : [];
  if (strat === 'replace' && !confirm('THAY TOÀN BỘ dữ liệu hồ sơ trên máy bằng file này?\n\nTất cả chủ rừng và lô hiện có trên máy sẽ bị thay bằng nội dung file (' + E.length + ' chủ rừng, ' + E.reduce((n, o) => n + o.forests.length, 0) + ' lô trong file). Lô nào có trên máy mà không có trong file sẽ MẤT khỏi ứng dụng (vẫn còn trong bản sao lưu tự động trước khi ghi).\n\nTiếp tục?')) return;
  let opts;
  if (strat === 'both') {   // giữ cả hai: xác nhận mã mới, kiểm tra trước khi ghi
    opts = {strategy: 'both', maMoi: impMaMoi()};
    const chk = await HB.importPreview(window.__imp, opts);
    if (chk.ok && chk.plan.maLoi.length) return note('Chưa ghi: ' + chk.plan.maLoi.slice(0, 4).map(m => 'lô ' + m.ma + ': ' + m.moTa).join(' | '), 'err');
    const nb = Object.entries(opts.maMoi);
    if (nb.length && !confirm('Giữ cả hai: ' + nb.length + ' lô trong file sẽ được thêm thành lô MỚI với mã đã xác nhận:\n' + chk.plan.owners.flatMap(o => o.forests.filter(f => f.state === 'trung').map(f => '• ' + f.ma + ' → ' + (opts.maMoi[f.id] || '?'))).join('\n') + '\n\nLô hiện có trên máy giữ nguyên. Tiếp tục?')) return;
  }
  const r = await HB.importApply(window.__imp, strat, opts);
  $('#impBox').classList.remove('on'); window.__imp = null; window.__plan = null;
  if (!r.ok) return note('Không nhập được, dữ liệu cũ giữ nguyên: ' + r.error, 'err');
  dbThayToanBo(r.db, r.rev); NAV.cur = null; NAV.curF = null;   // dữ liệu vừa được thay: bản nháp, dấu “chưa lưu” và bản đã lưu cũ không còn đích (ui/app/29)
  note('Đã nhập xong: ' + r.counts.owners + ' chủ rừng, ' + r.counts.forests + ' rừng, ' + r.counts.nc + ' nhân công, ' + r.counts.dx + ' xe, ' + r.counts.pc + ' phiếu cân' + (r.goiCu ? ', ' + r.goiCu + ' bản chụp chốt cũ' : '') + '. Bản sao lưu trước khi nhập: ' + r.backup);
  if (r.goiBoQua) pushNote('Có ' + r.goiBoQua + ' bản chụp chốt trong file bị hỏng hoặc sai dấu vân tay nên không chép (hồ sơ và các bản chụp còn lại đã nhập đủ).', 'warn');   // phiếu #11
}
/* đặt người ký (đối tượng có quyền ký Vận chuyển, giá trị 'd:<id>') cho một hợp đồng vận chuyển đã có, cùng quy tắc với biểu mẫu hợp đồng (saveHd); trả chuỗi lỗi hoặc '' */
function kyDatHd(hdId, ky) {
  const f = curForest(); if (!f || !hdId || !String(ky).startsWith('d:')) return 'không có hợp đồng hoặc người ký';
  const dv = HAKDanhMuc.timDoiTac(dmDoiTacAll(), String(ky).slice(2)); if (!dv) return 'người ký không còn trong Danh mục đối tượng';
  const cur = (f.hdvc || []).find(h => h.id === hdId); if (!cur) return 'chưa có hợp đồng vận chuyển này trong lô đã lưu';
  if (HAKDanhMuc.chuanDoiTacId(cur.donViId) === dv.id) return '';
  const r = HAKModel.updateHd(f, hdId, {donVi: dv}); if (r.error) return r.error;
  const h = (r.f.hdvc || []).find(x => x.id === hdId); if (h) { if (dv.doiTuongId) h.benKy = {doiTuongId: dv.doiTuongId, nguoiId: dv.nguoiId || ''}; else delete h.benKy; }
  f.hdvc = r.f.hdvc; persistLo(); return '';
}
