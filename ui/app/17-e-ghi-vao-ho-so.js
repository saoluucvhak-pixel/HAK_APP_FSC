/* ----- Ghi vào hồ sơ: kiểm tra đủ lựa chọn, áp dụng một lần, lưu trong một giao dịch ----- */
/* Tạo chủ rừng / lô mới: MỘT nơi duy nhất ghi db.rs mới, dùng chung cho lkApply (từng rừng) và hộp thoại hợp đồng (gsApply). Lô mới có thời điểm tạo `taoLuc` (QĐ8: thứ tự nhập của rừng mới; không điền ngược cho lô cũ). */
function lkNewOwner(ma, src, mark) {
  const id = newId('rs'), o = db.rs[id] = {id, info: {ma, danhXung: 'Ông', ten: '', ngaySinh: '', cccd: '', ngayCap: '', noiCap: '', diaChi: ''}, forests: {}};
  mark(o, 'ma', src); return o;
}
function lkNewForest(o, at) {
  const fid = newId('f'), n = forestList(o).length + 1;
  return o.forests[fid] = {id: fid, info: {maRung: '', tenRung: 'Rừng ' + n, diaDiem: '', lat: null, lng: null, dienTich: null, dinhMucTanHa: null, dinhMucNgayHa: null, cuLy: null, tuNgay: '', denNgay: '', donGia: null, giayTo: []},
    nc: [], dx: [], pc: [], exp: {}, ncFile: '', ncAt: '', dxFile: '', dxAt: '', taoLuc: at};
}
async function lkApply(luu) {
  if (lkApplyDangChay) return;
  if (stSaving || deletingRecord) {
    lk.msg = {kind: 'warn', text: 'Đợi thao tác lưu hoặc xóa hoàn tất rồi ghi thông tin tra cứu.'};
    return lkRender();
  }
  lkApplyDangChay = true;
  const box = $('#lkBox');
  box.setAttribute('aria-busy', 'true');
  let kq = null;
  try { kq = await lkApplySelection(luu); }
  finally {
    lkApplyDangChay = false;
    box.removeAttribute('aria-busy');
  }
  if (luu && kq) await lkLuuLo(kq);   // 3.9.12: “Ghi và lưu vào lô”: lưu khi việc ghi đã xong (stSave không chạy khi lkApplyDangChay)
}
async function lkApplySelection(luu) {
  const c = lk.cand, F = c.forests[lk.fi], s = lk.sel, errs = [];
  { const T0 = lk.mode === 'fill' ? lkTarget() : null;
  if (T0 && T0.f && loKhoa(T0.f)) { lk.msg = {kind: 'err', text: 'Chưa ghi: lô ' + ((T0.f.info || {}).maRung || '') + ' đã ' + (T0.f.dung ? 'dừng' : 'chốt') + ' (chỉ đọc). Mở khóa (nhập lý do) hoặc mở lại lô ở tab Xuất hồ sơ trước khi áp bản tra cứu. Hồ sơ giữ nguyên.'}; return lkRender(); } }
  Object.entries(s.owner).forEach(([k, v]) => { if (v == null) errs.push('Chủ rừng: chọn giữ hay thay “' + c.owner.fields.find(x => x.key === k).label + '”'); });
  Object.entries(s.forest).forEach(([k, v]) => { if (v == null) errs.push('Rừng: chọn giữ hay thay “' + F.fields.find(x => x.key === k).label + '”'); });
  if (F.area.length && s.area == null) errs.push('Chọn giá trị diện tích');
  if (errs.length) { lk.msg = {kind: 'err', text: 'Chưa lưu: ' + errs.join('; ')}; return lkRender(); }
  const T = lkTarget(), at = new Date().toISOString(), set = lk.st && lk.st.active ? lk.st.active.loadedAt : '';
  if (lk.mode === 'fill' && T.gone) { lk.msg = {kind: 'err', text: 'Chưa ghi: lô đích không còn tồn tại (đã xóa hoặc dữ liệu vừa được khôi phục). Hồ sơ giữ nguyên.'}; return lkRender(); }
  const chosen = lkChosenPhieu(), selected = new Map();
  for (const p of chosen) {
    const kp = HAKBks.khoaPhieu(p);
    if (!kp) continue;
    const previous = selected.get(kp);
    if (previous) {
      lk.msg = {kind: 'err', text: 'Phiếu ' + p.soPhieu + ' ngày ' + p.ngay + ' đang chọn cả dòng ' + previous.row + ' và ' + p.row + '. Chỉ chọn một dòng rồi ghi lại.'};
      return lkRender();
    }
    selected.set(kp, p);
  }
  const aliases = Object.entries(lk.alias || {}).filter(([k, v]) => db.bienAlias?.[k] !== v);
  const truocNhap = !!(T.f && stDirtyOf(stKeyOf(T.o.id, T.f.id)));
  // Bản nháp bảng riêng đã tách khỏi dữ liệu ghi. Chỉ giữ thay đổi tra cứu ở nháp khi phần thông tin dùng chung với DB đang sửa dở.
  const giuNhap = !!(T.f && loDirty.has(T.f.id)) || !!(T.o && chuNhap.has(T.o.id)) || aliases.some(([k]) => aliasNhap.has(k));
  const changes = (fields, selection, info) => fields.filter(x => selection[x.key] === 'new' && !same(info[x.key], x.value));
  const ownerChanges = changes(c.owner.fields, s.owner, T.oi);
  const forestChanges = changes(F.fields, s.forest, T.fi);
  const area = F.area[s.area], gps = F.gps[s.gps];
  if (typeof s.area === 'number' && area && !same(T.fi.dienTich, area.value)) forestChanges.push({key: 'dienTich', ...area});
  const dtGps = F.area.find(a => a?.src?.tab === 'ToaDoRung_QC');
  if (typeof dtGps?.value === 'number' && !same(T.fi.dienTichGps, dtGps.value)) forestChanges.push({key: 'dienTichGps', ...dtGps});
  const gpsDoi = typeof s.gps === 'number' && gps?.ok && (T.fi.lat !== gps.lat || T.fi.lng !== gps.lng);
  const docs = F.docs.filter((_, i) => s.docs[i]);
  const refs = c.owner.ref.concat(F.ref), ref = T.f?.ref;
  const refDoi = s.ref && refs.length && (ref?.hd !== c.hd || ref?.cccd !== c.cccd || JSON.stringify(ref?.fields) !== JSON.stringify(refs));
  const loDoi = !T.f || forestChanges.length || gpsDoi || docs.length || refDoi;
  const chuDoi = ownerChanges.length > 0;
  const coDoi = loDoi || chuDoi || aliases.length > 0;
  if (!coDoi && !chosen.length) {
    lkClose(true); lk.view = 'search';
    return note('Không có thay đổi nào cần ghi.', 'ok');
  }
  if (coDoi && !giuNhap) {
    const version = dataVer;
    const issue = await saoLuuTruocKhiLuuLo(T.f?.id, true);
    if (issue) { lk.msg = {kind: 'err', text: issue.error, code: issue.code}; return lkRender(); }
    const target = lkTarget();
    if (target.gone || target.o !== T.o || target.f !== T.f || dataVer !== version) {
      lk.msg = {kind: 'warn', text: 'Hồ sơ đã thay đổi trong lúc sao lưu. Hãy kiểm tra lại trước khi ghi.'};
      return lkRender();
    }
  }
  const mark = (obj, key, src) => { obj.src = obj.src || {}; obj.src[key] = {...src, at, set}; };
  const hd = c.owner.fields.find(x => x.key === 'soHopDong')?.value || c.hd;
  const nguon = {hd, maRung: F.maRung || '', at, ...(set ? {set} : {})};
  const snapshot = JSON.stringify(db), sNhap = nhapChup(), coNhap = !!(loDirty.size || loMoi.size || chuNhap.size || aliasNhap.size);
  const ganPhieuTruoc = pcGanBao;
  let lkRep = null, napPhieu = null;
  if (giuNhap && !savedSnap) savedSnap = (saveCache && saveCache.snap) || HAKDelta.snapshot(dbGhi());
  try {
    let o = T.o, f = T.f;
    if (lk.mode === 'new') {
      const fv = F.fields.find(x => x.key === 'maRung');
      if (fv && findForestByMa(fv.value)) throw new Error('Mã rừng ' + fv.value + ' đã có');
      if (!o) o = lkNewOwner(c.cccd, (c.owner.fields.find(x => x.key === 'cccd') || c.owner.fields[0] || {}).src || {tab: 'HoSoRung_QC', row: 0, col: 'Mã KH_CCCD'}, mark);
      f = lkNewForest(o, at); const n = forestList(o).length;
      if (!fv) { let k = n, code = (o.info.ma || 'CR') + '-R' + k; while (findForestByMa(code)) code = (o.info.ma || 'CR') + '-R' + (++k); f.info.maRung = code; }
    }
    for (const x of ownerChanges) { o.info[x.key] = x.value; mark(o, x.key, x.src); }
    for (const x of forestChanges) { f.info[x.key] = x.value; mark(f, x.key, x.src); }
    if (gpsDoi) {
      f.info.lat = gps.lat; f.info.lng = gps.lng;
      mark(f, 'latlng', {tab: 'ToaDoRung_QC', row: gps.row, col: 'Latitude_Vĩ độ / Longtitude_Kinh độ' + (gps.converted ? ' (đã quy đổi từ ' + gps.raw + ')' : ''), gps: gps.id});
    }
    for (const d of docs) {
      f.info.giayTo ||= [];
      f.info.giayTo.push({loai: d.loai, ten: d.ten, so: d.so, ngayCap: d.ngayCap, coQuan: '', hanDen: '', _src: {...d.src, at, set}});
    }
    if (chosen.length) {   // phiếu cân đi vào BẢN NHÁP của lô; chỉ thành dữ liệu của lô sau khi bấm “Lưu dữ liệu vào lô”
      const k0 = stKeyOf(o.id, f.id), current = stages[k0];
      // Merge vào bản riêng. Chỉ công bố bản nháp sau khi lần ghi thông tin tra cứu thành công.
      const stage = current ? JSON.parse(JSON.stringify(current)) : HAKStage.create({nc: f.nc || [], dx: f.dx || [], pc: f.pc || []});
      napPhieu = {key: k0, stage};
      const rows = chosen.map(p => Object.assign(HAKPhieuCan.chuanHoaNgay2(normPC({
      maRung: f.info.maRung, ngay: p.ngay, bienSo: p.bien, soPhieu: p.soPhieu, kl: p.kl, noiGiao: '', gioCan1: p.gioCan1, gioCan2: p.gioCan2, can1: p.can1, can2: p.can2, klKg: p.klKg, khachHang: p.khachHang, diaChi: p.diaChi, nguonGoc: p.nguonGoc, donGia: p.donGia, thanhTien: p.thanhTien})), {
      _ngay2Suy: true, _src: {tab: 'HoSoKeo_QC', row: p.row, ...nguon}}));
      // phiếu đã có mà bảng tính có biển khác, chọn “chỉ đổi biển số”: người dùng đã chọn đúng phiếu → coi là cùng chuyến, chỉ đổi biển số
      const isPlate = (p, i) => s.plateOnly && p.bienDoi;
      const plateRows = rows.flatMap((r, i) => isPlate(chosen[i], i) ? [{soPhieu: r.soPhieu, ngay: r.ngay, bienSo: r.bienSo, targetId: chosen[i].targetId, _src: r._src}] : []);
      const restRows = rows.filter((r, i) => !isPlate(chosen[i], i));
      lkRep = HAKStage.merge(stage, 'pc', restRows, {source: 'Google Sheets', plateSource: 'Google Sheets', suyNgay2: HAKPhieuCan.suyNgay2});
      if (NAV.curF === f.id) ganPhieuHopDong(stage, lkRep.ids, f);   // 3.0: phiếu mới vào hợp đồng vận chuyển đang mở
      if (plateRows.length) { const pr = HAKStage.mergePlates(stage, plateRows); lkRep.upd += pr.upd; lkRep.same += pr.same; lkRep.pending += pr.pending; }
    }
    if (refDoi) f.ref = {at, set, hd: c.hd, cccd: c.cccd, fields: refs};
    if (loDoi) f.info.nguon = nguon;
    if (aliases.length) {
      if (giuNhap) {
        for (const [k] of aliases) {
          const prev = aliasNhap.get(k);
          if (prev) prev.lots.add(f.id);
          else aliasNhap.set(k, {had: Object.hasOwn(db.bienAlias || {}, k), old: db.bienAlias?.[k], lots: new Set([f.id])});
        }
      }
      db.bienAlias = {...db.bienAlias, ...Object.fromEntries(aliases)};
    }
    if (coDoi && giuNhap) {
      if (!T.f) loMoi.add(f.id);
      if (!T.o) chuNhap.set(o.id, {moi: true});
      else if (chuDoi && !chuNhap.has(o.id)) chuNhap.set(o.id, {moi: false});
      persistLo(f);
      loCanSaoLuuSheets.add(f.id);
    } else if (coDoi) {
      const r = await persistNow();
      if (!r.ok) throw new Error('lưu vào cơ sở dữ liệu thất bại: ' + r.error);
      if (!napPhieu && !stages[stKeyOf(o.id, f.id)]) loCanSaoLuuSheets.delete(f.id);
    }
    if (napPhieu) { stages[napPhieu.key] = napPhieu.stage; loCanSaoLuuSheets.add(f.id); }   // 3.9.9: phiếu cân Google Sheets vào bản nháp (kể cả khi không có gì ghi ngay, canLuu = false): đánh dấu cần sao lưu trước khi lưu bản nháp
    nhapTamGhi();
    const veHd = NAV.curF === f.id && NAV.ftab === 'dx' && hdMo('dx');   // 3.0: tra cứu từ hợp đồng vận chuyển: lưu xong ở lại đúng hợp đồng
    NAV.cur = o.id; NAV.curF = f.id; NAV.tab = 'rung'; NAV.ftab = veHd ? 'dx' : 'finfo'; NAV.view = 'owner';
    lkClose(true); lk.view = 'search';
    if (chosen.length) NAV.ftab = 'dx';
    if (luu && chosen.length) return {o: o.id, f: f.id, ma: f.info.maRung || '', ten: o.info.ten || '', n: chosen.length, rep: lkRep, truoc: truocNhap || giuNhap};
    if (giuNhap) return note('Thông tin tra cứu còn ở bản nháp của lô ' + f.info.maRung + '. Hãy xem lại rồi bấm “Lưu dữ liệu vào lô”.', 'warn');
    note('Đã ghi thông tin tra cứu vào ' + esc(o.info.ten) + ' · rừng ' + f.info.maRung + '.' + (chosen.length ? ' ' + chosen.length + ' phiếu cân đã đưa vào BẢN NHÁP (thêm ' + lkRep.add + ', cập nhật ' + lkRep.upd + ', giữ nguyên ' + lkRep.same + (lkRep.pending ? ', CẦN ĐỐI CHIẾU ' +
    lkRep.pending : '') + '): xem trước ở tab Vận chuyển rồi bấm “Lưu dữ liệu vào lô” (chưa lưu thì chưa dùng để tạo hồ sơ).' : ''),
    chosen.length ? 'warn' : undefined);
  } catch (e) {
    db = withDefaults(JSON.parse(snapshot));   // trả lại đúng trạng thái trước khi ghi
    if (HB && !coNhap) { const back = HB.loadSync(); if (back && back.ok) db = withDefaults(back.db); }   // còn bản nháp trong bộ nhớ (Google Sheets): không nạp lại từ đĩa (sẽ mất bản nháp)
    nhapKhoiPhuc(sNhap);
    if (napPhieu) pcGanBao = ganPhieuTruoc;
    lk.msg = {kind: 'err', text: 'Không lưu, hồ sơ giữ nguyên: ' + e.message}; lkRender();
  }
}
/* 3.9.12: “Ghi và lưu vào lô”: ghi thông tin tra cứu rồi lưu luôn phiếu cân từ bản nháp vào lô, cùng kiểm tra như nút “Lưu dữ liệu vào lô”.
 * Lô còn thay đổi chưa lưu từ trước thì không tự lưu (để người dùng xem lại); lưu không được thì phiếu vẫn ở bản nháp và báo lý do. */
async function lkLuuLo(kq) {
  const dau = 'Đã áp dụng thông tin tra cứu vào ' + esc(kq.ten) + ' · rừng ' + esc(kq.ma) + '. ', nhap = ' Phiếu cân vẫn ở BẢN NHÁP: xem ở tab Vận chuyển rồi bấm “Lưu dữ liệu vào lô”.';
  if (kq.truoc) return note(dau + 'Chưa tự lưu ' + kq.n + ' phiếu cân vì lô còn thay đổi chưa lưu từ trước.' + nhap, 'warn');
  if (kq.rep && kq.rep.pending) return note(dau + 'Chưa lưu: CẦN ĐỐI CHIẾU ' + kq.rep.pending + ' phiếu cân.' + nhap, 'warn');
  if (NAV.cur !== kq.o || NAV.curF !== kq.f) return note(dau + 'Chưa tự lưu vì đang mở lô khác.' + nhap, 'warn');
  let r; try { r = await stSave({tuKhung: true}); } catch (e) { r = {ok: false, error: e && e.message}; }
  if (r && r.ok && !r.none) return note(dau + 'Đã lưu ' + kq.n + ' phiếu cân vào lô' + (kq.rep ? ' (thêm ' + kq.rep.add + ', cập nhật ' + kq.rep.upd + ', giữ nguyên ' + kq.rep.same + ')' : '') + '. Có thể tạo hồ sơ ngay.', 'ok');
  if (r && r.ok) return note(dau + 'Các phiếu cân đã có sẵn trong lô, không có gì mới cần lưu.', 'ok');
  const lyDo = r && r.errs && r.errs.length ? r.errs.slice(0, 3).join(' • ') : (r && r.error) || 'ứng dụng chưa trả về lý do';
  note(dau + 'Chưa lưu được vào lô: ' + esc(lyDo) + '.' + nhap, 'warn');
}
/* Chỉ lô nhận thay đổi từ Google Sheets cần bản sao dự phòng trước khi ghi. */
async function saoLuuTruocKhiLuuLo(fid, ghiNgay = false) {
  if (!HB || (!ghiNgay && !loCanSaoLuuSheets.has(fid))) return null;
  const r = await HB.saoLuu.truocSheets().catch(e => ({ok: false, error: e.message}));
  if (r?.ok) return null;
  return {ok: false, code: 'BACKUP_SHEETS', error: 'Không sao lưu được trước khi lưu dữ liệu từ Google Sheets. ' +
    (r?.error || '') + ' Bản nháp còn nguyên. Chọn thư mục sao lưu SQLite có quyền ghi và đủ chỗ, rồi bấm “Thử lưu lại”.'};
}
async function persistNow() {
  doiDuLieu();
  if (!HB) { persist(); return {ok: storeOk}; }
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  showSave('… Đang lưu');
  const r = await storeSave();
  trackBulkSave(r);
  if (r && r.ok) { storeOk = true; showSave('Đã lưu vào máy lúc ' + hhmm()); } else { storeOk = false; showSave(r?.code === 'BULK_DELETE' ? 'Chưa lưu · xem hướng dẫn xử lý' : 'Lỗi lưu: ' + ((r && r.error) || ''), true); }
  return r || {ok: false, error: 'không rõ'};
}

document.addEventListener('click', async e => {
  const t = e.target; if (lkApplyDangChay || !t.closest || !t.closest('#lkBox,[data-act=lkOpen]')) return;
  const tb = t.closest('[data-lktab]'); if (tb) { lk.tab = tb.dataset.lktab; lk.q = ($('#lkQ') || {}).value ?? lk.q; lkReadFilters(); await lkSearch(); return lkRender(); }
  const lyo = t.closest('[data-lklayout]'); if (lyo) { lkReadFilters(); lk.q = ($('#lkQ') || {}).value ?? lk.q; lk.layout = lyo.dataset.lklayout; await lkSearch(); return lkRender(); }
  const rmv = t.closest('[data-lkrm]'); if (rmv) { lkFromSf(HAKCore.sf.remove(lkSf(), lk.conds[+rmv.dataset.lkrm])); await lkSearch(); return lkRender(); }
  const grp = t.closest('[data-lkgrp]'); if (grp) { lk.gsel = grp.dataset.lkgrp; lk.dt = 'rung'; lkRender(); await lkLoadDetail(); return lkRender(); }
  const dtb = t.closest('[data-lkdt]'); if (dtb) { lk.dt = dtb.dataset.lkdt; return lkRender(); }
  const rl = t.closest('[data-lkrelax]'); if (rl) { lk.q = lk.res.relax[+rl.dataset.lkrelax].q; await lkSearch(); return lkRender(); }
  const stb = t.closest('[data-lkstatus]'); if (stb) { lkReadFilters(); lk.f.status = lk.f.status === stb.dataset.lkstatus ? '' : stb.dataset.lkstatus; await lkSearch(); return lkRender(); }
  const pk = t.closest('[data-lkpick]'); if (pk) { const [tabN, row] = pk.dataset.lkpick.split('|'); return lkPick(tabN, row); }
  const hd = t.closest('[data-lkhd]'); if (hd) return lkContract(hd.dataset.lkhd);
  const el = t.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'lkOpen') return lkOpen();
  if (a === 'lkClose') return lkClose();
  if (a === 'lkPresetSave') { lkReadFilters(); lk.q = ($('#lkQ') || {}).value ?? lk.q; const nm = ($('#lkPresetName') || {}).value || ''; let r = lkPresets().save(LK_SF.screenId, nm, lkSf());
    if (!r.ok && r.corrupt && confirm('Kho bộ lọc đã lưu trên máy bị lỗi hoặc thuộc phiên bản khác nên chưa ghi đè.\n\nSao lưu nguyên văn bản cũ (không mất dữ liệu) rồi tạo kho mới để lưu bộ lọc này?')) { const d = lkPresets().discardCorrupt();
    r = d.ok ? lkPresets().save(LK_SF.screenId, nm, lkSf()) : d; }
    lk.msg = r.ok ? {kind: 'ok', text: 'Đã lưu bộ lọc “' + nm.trim() + '”.'} : {kind: 'err', text: r.msg}; return lkRender(); }
  if (a === 'lkPresetDel') { const nm = lk.presetSel || ($('#lkPreset') || {}).value || ''; if (nm && lkPresets().remove(LK_SF.screenId, nm)) { lk.presetSel = ''; lk.msg = {kind: 'ok', text: 'Đã xóa bộ lọc “' + nm + '”.'}; } else lk.msg = {kind: 'err', text: 'Chọn một bộ lọc đã lưu để xóa.'};
  return lkRender(); }
  if (a === 'lkGLogin') { lk.busy = 'Đang chờ đăng nhập Google trong trình duyệt…'; lk.msg = null; lkRender(); const r = await HB.google.login(); lk.busy = ''; lk.g = r.status;
  lk.msg = r.ok ? {kind: 'ok', text: 'Đã đăng nhập Google (quyền chỉ đọc). Bấm “Đồng bộ ngay” để tải bảng tính.'} : {kind: 'err', text: r.error}; return lkRender(); }
  if (a === 'lkGLogout') {
    const r = await HB.google.logout();
    lk.g = r.status || await HB.google.status().catch(() => null);
    lk.msg = r.ok ? {kind:'ok', text:'Đã đăng xuất Google.'} : {kind:'err', text:r.error || 'Chưa hoàn tất đăng xuất Google.'};
    return lkRender();
  }
  if (a === 'lkFind') { lk.q = $('#lkQ').value; lkReadFilters(); lk.adv = !!($('#lkAdv') || {}).open; await lkSearch(); return lkRender(); }
  if (a === 'lkClearAll') { lk.q = ''; lk.tab = ''; lk.f = {from: '', to: '', minTan: '', maxTan: '', status: '', onlyIssues: false, sort: 'relevance'}; await lkSearch(); return lkRender(); }
  if (a === 'lkClear') { lk.f = {from: '', to: '', minTan: '', maxTan: '', status: '', onlyIssues: false, sort: 'relevance'}; lk.q = ($('#lkQ') || {}).value ?? lk.q; await lkSearch(); return lkRender(); }
  if (a === 'lkTemplate') { const r = await HB.lookup.template(); if (!r.ok) { lk.msg = {kind: 'err', text: 'Không tạo được file mẫu: ' + r.error}; return lkRender(); } download(new Blob([r.bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), r.file);
  lk.msg = {kind: 'ok', text: 'Đã tạo file mẫu ' + r.file + ' (3 tab HoSoKeo, HoSoRung, ToaDoRung và trang HUONG_DAN).'}; return lkRender(); }
  if (a === 'lkPendPick') { if (lk.pend) lk.pend.choice[el.dataset.role] = el.dataset.tab; return; }
  if (a === 'lkCancelTabs') { await HB.lookup.cancelTabs(); lk.pend = null; lk.msg = {kind: 'warn', text: 'Đã hủy, vẫn dùng bản tra cứu đã lưu.'}; return lkRender(); }
  if (a === 'lkConfirmTabs') {
    if (!lk.pend) return;
    lk.busy = 'Đang kiểm tra tab và nạp…'; lkRender();
    const r = await HB.lookup.confirmTabs(lk.pend.choice); lk.busy = '';
    lk.st = r.status || await HB.lookup.status(); lk.det = {};
    if (r.pending) { lk.pend = {pending: r.pending, conflicts: r.conflicts || [], sheets: r.sheets, choice: Object.fromEntries(Object.entries(r.pending).map(([k, v]) => [k, v.proposed]))}; lk.msg = {kind: 'err', text: 'Chưa nạp, vẫn dùng bản đã lưu. ' + (r.conflicts || []).join(' ')};
    return lkRender(); }
    if (r.ok) { lk.pend = null; lk.msg = {kind: 'ok', text: 'Đã nạp và ghi nhớ tab đã chọn cho bảng tính này. ' + Object.entries(r.counts).map(([k, v]) => TL(k) + ' ' + fmt(v) + ' dòng').join(', ') + '.'}; await lkSearch(); }
    else lk.msg = {kind: 'err', text: 'Chưa nạp, vẫn dùng bản đã lưu. ' + (r.errors || []).join('; ')};
    return lkRender();
  }
  if (a === 'lkSync') return lkLoad('sync');
  if (a === 'lkExcel') return lkLoad('excel');
  if (a === 'lkToSettings') { lkClose(); NAV.cur = null; NAV.curF = null; NAV.view = 'setgs'; setgs.msg = null; setgs.st = await HB.lookup.status(); return render(); }
  if (a === 'lkBack') { lk.view = 'search'; lk.msg = null; return lkRender(); }
  if (a === 'lkBackCand') { lk.view = 'cand'; lk.msg = null; return lkRender(); }
  if (a === 'lkModeFill') { lk.mode = 'fill'; lk.tgt = {o: NAV.cur, f: NAV.curF, epoch: dbEpoch}; lk.alias = {}; lk.plateOv = {}; lkInitSel(); lk.view = 'preview'; lk.msg = null; return lkRender(); }
  if (a === 'lkModeNew') { lk.owner = $('#lkOwner').value; lk.mode = 'new'; lk.alias = {}; lk.plateOv = {}; lkInitSel(); lk.view = 'preview'; lk.msg = null; return lkRender(); }
  if (a === 'lkOpenDup') { const d = findForestByMa(lk.cand.forests[lk.fi].maRung); NAV.cur = d.o.id; NAV.curF = d.f.id; NAV.tab = 'rung'; NAV.view = 'owner'; render(); lk.mode = 'fill'; lk.tgt = {o: NAV.cur, f: NAV.curF, epoch: dbEpoch}; lk.alias = {}; lk.plateOv = {}; lkInitSel();
  lk.view = 'preview'; return lkRender(); }
  if (a === 'lkPcAll') { lkPhieuRows().forEach(p => { const on = p.st === 'new' || p.st === 'upd'; lk.sel.phieu[p._lkKey] = on; }); return lkRender(); }
  if (a === 'lkPcFilter') { lk.pcFilter = (($('#lkPcFilter') || {}).value || '').trim(); return lkRender(); }
  if (a === 'lkPcFilterClear') { lk.pcFilter = ''; return lkRender(); }
  if (a === 'lkPcFilterTick' || a === 'lkPcFilterUntick') { lk.pcFilter = (($('#lkPcFilter') || {}).value || '').trim(); const on = a === 'lkPcFilterTick'; lkPcFiltered(lkPhieuRows()).forEach(p => { if (p.st === 'new' || p.st === 'upd') { lk.sel.phieu[p._lkKey] = on; } }); return lkRender(); }
  if (a === 'lkBulk') {
    const nw = (($('#lkBulkNew') || {}).value || '').trim().toUpperCase(), T = lkBulkTargets();
    if (!nw) { lk.msg = {kind: 'err', text: 'Gõ biển số mới trước khi áp dụng.'}; return lkRender(); }
    if (!T.length) { lk.msg = {kind: 'warn', text: 'Nhóm đã chọn không có phiếu nào (tích phiếu trước, hoặc chọn nhóm theo biển).'}; return lkRender(); }
    lk.plateOv = lk.plateOv || {}; T.forEach(p => { lk.plateOv[p._lkKey] = nw; }); lkPhieuDefaultsKeep();
    lk.msg = {kind: 'ok', text: 'Đã đổi biển ' + T.length + ' phiếu thành ' + nw + ' (chưa ghi vào hồ sơ). Kiểm tra cột Biển số rồi bấm “Ghi và lưu vào lô”.'}; return lkRender();
  }
  if (a === 'lkBulkUndo') { const T = lkBulkTargets(); lk.plateOv = lk.plateOv || {}; T.forEach(p => { delete lk.plateOv[p._lkKey]; }); lkPhieuDefaultsKeep(); lk.msg = {kind: 'ok', text: 'Đã trả lại biển gốc cho ' + T.length + ' phiếu.'}; return lkRender(); }
  if (a === 'lkPcNone') { Object.keys(lk.sel.phieu).forEach(k => { lk.sel.phieu[k] = false; }); return lkRender(); }
  if (a === 'lkBackupDir') {
    const issue = lk.msg;
    el.disabled = true;
    let r;
    try { r = await HB.settings.setBackup(false); }
    catch (e) { r = {ok: false, error: e.message}; }
    finally { el.disabled = false; }
    if (r.canceled || lk.msg !== issue) return;
    lk.msg = r.ok
      ? {kind: 'ok', text: 'Đã đổi thư mục sao lưu SQLite. Bấm “Ghi vào lô” để thử lại.'}
      : {kind: 'err', code: 'BACKUP_SHEETS', text: 'Không đổi được thư mục sao lưu SQLite. ' + (r.error || '')};
    return lkRender();
  }
  if (a === 'lkApply') return lkApply();
  if (a === 'lkApplySave') return lkApply(true);
});
document.addEventListener('change', e => {
  const t = e.target; if (lkApplyDangChay || !t.closest || !t.closest('#lkBox')) return;
  if (t.name === 'lkF') { lk.fi = +t.value; return lkRender(); }
  if (t.id === 'lkOwner') { lk.owner = t.value; return; }
  if (t.id === 'lkPreset') { lk.presetSel = t.value; if (!t.value) return; const r = HAKCore.sf.applyPreset(LK_SF, lkPresets().get(LK_SF.screenId, t.value)); if (!r.ok) { lk.msg = {kind: 'err', text: 'Không mở được bộ lọc đã lưu.'}; return lkRender(); } lkFromSf(r.state);
  lk.msg = r.dropped.length ? {kind: 'warn', text: 'Bộ lọc đã mở nhưng bỏ điều kiện không dùng được ở màn hình này: ' + r.dropped.join(', ')} : null; lkSearch().then(lkRender); return; }
  const sel = t.dataset; const s = lk.sel;
  if (sel.lksel) { const [g, k] = sel.lksel.split('|'); s[g][k] = t.checked ? 'new' : 'skip'; return; }
  if (sel.lkrad) { const [g, k, v] = sel.lkrad.split('|'); s[g][k] = v; return lkRender(); }
  if (sel.lkarea != null) { s.area = /^\d+$/.test(sel.lkarea) ? +sel.lkarea : sel.lkarea; return lkRender(); }
  if (sel.lkgps != null) { s.gps = /^\d+$/.test(sel.lkgps) ? +sel.lkgps : sel.lkgps; return; }
  if (sel.lkdoc != null) { s.docs[sel.lkdoc] = t.checked; return; }
  if (sel.lkpc != null) { s.phieu[sel.lkkey] = t.checked; return lkRender(); }
  if ('lkplonly' in sel) { s.plateOnly = t.checked; return lkRender(); }
  if ('lkref' in sel) { s.ref = t.checked; return; }
  if (sel.lkov != null) {
    lk.plateOv = lk.plateOv || {};
    const v = t.value.trim().toUpperCase(), k = sel.lkkey;
    if (v) lk.plateOv[k] = v; else delete lk.plateOv[k];
    lkPhieuDefaultsKeep(); return lkRender();
  }
  if (sel.lkalias != null) { lk.alias = lk.alias || {}; const v = t.value.trim().toUpperCase(); if (v) lk.alias[sel.lkalias] = v; else delete lk.alias[sel.lkalias]; lkPhieuDefaultsKeep(); return lkRender(); }
});
function lkPhieuDefaultsKeep() { lkPhieuRows().forEach(p => { if (!(p._lkKey in lk.sel.phieu) || (p.st === 'new' && p.sourceRows.length < 2 && p.assignable && !/danh sách xe/.test(p.warn) && lk.sel.phieu[p._lkKey] === false && p.bien)) lk.sel.phieu[p._lkKey] = p.st === 'new' && p.sourceRows.length < 2 && p.assignable && !/danh sách xe/.test(p.warn);
}); }
/* UI-05: nhớ phần tử đang giữ tiêu điểm TRƯỚC khi một hộp thoại mở, đóng hộp thì trả tiêu điểm về đó (hộp hợp đồng tự trả bằng gs.opener) */
const HOP_TRA_FOCUS = ['guideBox', 'lkBox', 'rpBox', 'impBox', 'stBox', 'dlgBox', 'hdAsk', 'tkBox', 'thBox'];
(() => {
  const trongHop = el => !!(el && el.closest && el.closest(HOP_TRA_FOCUS.map(i => '#' + i).join(',')));
  let ngoai = null; const nho = new Map();
  document.addEventListener('focusin', e => { if (!trongHop(e.target) && !(e.target.closest && e.target.closest('#hdBox'))) ngoai = e.target; });
  new MutationObserver(ms => ms.forEach(m => {
    const b = m.target; if (!b.id || !HOP_TRA_FOCUS.includes(b.id) || b.id === 'tkBox' || b.id === 'thBox') return;
    const on = b.classList.contains('on'), was = nho.has(b.id);
    if (on && !was) nho.set(b.id, ngoai);
    else if (!on && was) {
      const el = nho.get(b.id); nho.delete(b.id);
      if (el && el.isConnected && (!document.activeElement || document.activeElement === document.body || b.contains(document.activeElement))) { try { el.focus(); } catch (er) { /* phần tử không nhận tiêu điểm */ } }
    }
  })).observe(document.body, {attributes: true, attributeFilter: ['class'], subtree: true});
})();
document.addEventListener('keydown', async e => {
  if (e.key === 'Enter' && e.target.id === 'lkPcFilter') { e.preventDefault(); lk.pcFilter = e.target.value.trim(); lkRender(); const n = document.getElementById('lkPcFilter'); if (n) { n.focus(); try { const L = n.value.length; n.setSelectionRange(L, L);
  } catch (er) { /* ô không có vùng chọn */ } } return; }
  if (e.key === 'Enter' && /^lk(Q|From|To|Min|Max)$/.test(e.target.id)) {
    const id = e.target.id; lk.q = ($('#lkQ') || e.target).value; lkReadFilters(); await lkSearch(); lkRender();
    const n = document.getElementById(id); if (n) { n.focus(); try { const L = n.value.length; n.setSelectionRange(L, L); } catch (er) { /* ô ngày không có vùng chọn */ } }   // vẽ lại không làm mất tiêu điểm bàn phím
    return;
  }
  /* phiếu #10 & lô 9c (T-23): hộp thoại đang mở giữ tiêu điểm bên trong — Tab / Shift+Tab đi vòng trong hộp, không ra trang bên dưới */
  if (e.key === 'Tab') {
    const hop = ['guideBox', 'lkBox', 'rpBox', 'impBox', 'stBox', 'dlgBox', 'hdBox', 'hdAsk', 'tkBox', 'thBox'].map(id => document.getElementById(id)).filter(b => b && (b.classList.contains('on') || b.id === 'tkBox' || b.id === 'thBox')).pop();
    if (hop) {
      const ds = [...hop.querySelectorAll('button, input:not([type=hidden]), select, textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && (x.checkVisibility ? x.checkVisibility() : x.offsetWidth > 0));
      if (ds.length) { const i = ds.indexOf(document.activeElement), j = i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + ds.length) % ds.length; if (i < 0 || (e.shiftKey ? i === 0 : i === ds.length - 1)) { ds[j].focus(); e.preventDefault(); return; } }
    }
  }
  if (e.key === 'Escape' && !e.defaultPrevented) {   // Esc đóng hộp thoại trên cùng (hộp nhập/khôi phục → báo cáo → tra cứu → hướng dẫn); hộp nhập/khôi phục = Hủy, không ghi gì
    const open = id => { const b = document.getElementById(id); return b && b.classList.contains('on') ? b : null; };
    { const sb = open('stBox'), nut = sb && (sb.querySelector('#stGBack') || sb.querySelector('[data-act=stClose]')); if (nut) { nut.click(); e.preventDefault(); return; } }   // phiếu #10: hộp Lưu / Bỏ / Quay lại → Quay lại; hộp có nút Đóng → Đóng
    { const ak = open('hdAsk'); if (ak) { const no = ak.querySelector('[data-act=gsAskNo]'); if (no) no.click(); e.preventDefault(); return; } if (open('hdBox')) { gsClose(); e.preventDefault(); return; } }   // hộp xác nhận trên cùng → hộp thoại hợp đồng
    if (open('impBox')) { window.__imp = null; $('#impBox').classList.remove('on'); e.preventDefault(); return; }
    if (open('rpBox')) { rpClose(); e.preventDefault(); return; }
    if (open('lkBox')) { lkClose(); e.preventDefault(); return; }
    if (open('guideBox')) { document.getElementById('guideBox').classList.remove('on'); e.preventDefault(); return; }
  }
});
window.addEventListener('online', () => { if ($('#lkBox').classList.contains('on') && lk.view !== 'preview') lkRender(); });
window.addEventListener('offline', () => { if ($('#lkBox').classList.contains('on') && lk.view !== 'preview') lkRender(); });

