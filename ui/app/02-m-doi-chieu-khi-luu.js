/* ========== 3.9.27: LƯU KHI DỮ LIỆU TRÊN MÁY ĐÃ ĐỔI TỪ NƠI KHÁC ==========
 * saveOnce (02-luu-tru-trang-thai.js) gửi lưu toàn bộ kèm phiên bản dự kiến; tầng lưu lệch phiên bản thì từ chối STALE và KHÔNG ghi gì.
 * Khi đó không tự thử lại bằng dữ liệu cũ: đọc lại bản trên máy, đối chiếu ba phía (src/delta.js doiChieu: bản đã lưu gốc / bản định ghi / bản trên máy),
 * chỉ ghi phần đã đối chiếu (kèm kiểm phiên bản mới). Dòng cả hai bên cùng sửa là xung đột: giữ bản trên máy; bản của người dùng
 *  - lô rừng: để nguyên trong bộ nhớ làm BẢN NHÁP của lô (Chưa lưu: bấm Lưu để ghi đè có chủ đích, hoặc Bỏ thay đổi để lấy bản trên máy);
 *  - chủ rừng, danh mục, cài đặt, công ty: bộ nhớ lấy bản trên máy;
 * và mọi bản xung đột đều cất trong db.xungDotLuu (ghi cùng giao dịch, có trong bản sao lưu) để khôi phục ở Tổng quan → “Thay đổi chưa ghi vì trùng”. */
const XD_KHOA = 'xungDotLuu';
let xdDangDoiChieu = false;
const xdLoaiTen = {chu: 'Chủ rừng', lo: 'Lô rừng', muc: 'Danh mục, cài đặt'};
const xdKhoaChot = j => typeof j === 'string' && /"(chot|dung)":\{/.test(j);
function xdTen(x, W, dbMay) {
  const doc = j => { try { return j ? JSON.parse(j) : null; } catch (e) { return null; } };
  if (x.loai === 'chu') { const o = doc(x.cuaBan) || doc(x.banMay) || {}; return trim((o.info || {}).ten) || trim((o.info || {}).ma) || x.id; }
  if (x.loai === 'lo') { const f = doc(x.cuaBan && x.cuaBan.json) || doc(x.banMay && x.banMay.json) || {}; return trim((f.info || {}).maRung) || trim((f.info || {}).tenRung) || x.id; }
  const k = String(x.id), ten = {'c:': 'Công ty ', 'd:': 'Danh mục ', 'm:': 'Cài đặt '}[k.slice(0, 2)] || '';
  return ten + k.slice(2);
}
/* áp kết quả đã ghi (M) vào bộ nhớ: dòng nào khác bản định ghi thì lấy theo M; lô đang nháp, chủ rừng đang nháp giữ nguyên (chỉ bản đã lưu đổi) */
function xdApVaoBoNho(M, W, cuaBan, giuNhap) {
  doiDuLieu();
  const sM = HAKDelta.snapshot(M);
  new Set([...cuaBan.owners.keys(), ...sM.owners.keys()]).forEach(id => {
    const kj = sM.owners.get(id); if (kj === cuaBan.owners.get(id) || chuNhap.has(id)) return;
    if (kj === undefined) { delete db.rs[id]; if (NAV.cur === id) { NAV.cur = null; NAV.curF = null; } return; }
    const moi = JSON.parse(kj), o = db.rs[id];
    if (!o) { db.rs[id] = Object.assign(moi, {forests: {}}); return; }
    Object.keys(o).filter(k => k !== 'forests').forEach(k => delete o[k]); Object.assign(o, moi);
  });
  const viTri = id => { for (const [oid, o] of Object.entries(db.rs || {})) for (const [fk, f] of Object.entries((o && o.forests) || {})) if (fk === id || (f && f.id === id)) return [oid, fk]; return null; };
  new Set([...cuaBan.forests.keys(), ...sM.forests.keys()]).forEach(id => {
    if (loDirty.has(id) || giuNhap.has(id)) return;
    const m = cuaBan.forests.get(id), k = sM.forests.get(id);
    if (m && k && m.owner === k.owner && m.json === k.json) return;
    const cu = viTri(id); if (cu) delete db.rs[cu[0]].forests[cu[1]];
    if (k && db.rs[k.owner]) (db.rs[k.owner].forests ||= {})[cu && cu[0] === k.owner ? cu[1] : id] = JSON.parse(k.json);
    else if (NAV.curF === id) NAV.curF = null;
  });
  new Set([...Object.keys(M), ...Object.keys(W)]).forEach(k => {
    if (k === 'rs' || k === 'v' || (k === 'bienAlias' && aliasNhap.size)) return;
    const a = JSON.stringify(M[k]); if (k !== XD_KHOA && a === JSON.stringify(W[k])) return;
    if (M[k] === undefined) delete db[k]; else db[k] = JSON.parse(a);
  });
}
async function luuSauKhiLech(r0, expectRev) {
  const giu = (m, code) => Object.assign({}, r0, {ok: false, code: code || 'STALE', error: m + ' Bản đang sửa vẫn còn nguyên trên màn hình.'});
  if (xdDangDoiChieu) return giu('Dữ liệu trên máy vẫn đang đổi từ nơi khác nên chưa ghi (không đè bản mới hơn).');
  let may = null; try { may = HB.loadSync(); } catch (e) { may = {ok: false, error: e.message}; }
  if (!may || !may.ok || !may.db || typeof may.rev !== 'string') return giu('Dữ liệu trên máy đã đổi từ nơi khác nên chưa ghi (không đè bản mới hơn); đọc lại bản trên máy không được: ' + ((may && may.error) || 'lỗi không rõ') + '.');
  if (dbInfo && dbInfo.file && may.file && may.file !== dbInfo.file) return giu('Thư mục dữ liệu vừa đổi: chưa ghi bản đang sửa vào cơ sở dữ liệu mới.');
  if (may.rev === expectRev) return giu('Chưa ghi được (phiên bản dữ liệu không rõ).');
  const W = dbGhi(), goc = savedSnap || (saveCache && saveCache.snap) || null;
  let cuaBan = null; try { cuaBan = HAKDelta.snapshot(W); } catch (e) { cuaBan = null; }
  if (!goc || !cuaBan || cuaBan.dup) return giu('Dữ liệu trên máy đã đổi từ nơi khác nên chưa ghi (không đè bản mới hơn); không đối chiếu được bản đang sửa. Đóng và mở lại ứng dụng để nạp bản mới.');
  const dbMay = withDefaults(may.db && may.db.rs ? may.db : {v: 2, rs: {}}), banMay = HAKDelta.snapshot(dbMay);
  const kq = HAKDelta.doiChieu(goc, cuaBan, banMay), M = HAKDelta.dungDb(kq, dbMay), at = new Date().toISOString();
  const moiXd = kq.xungDot.map(x => ({at, loai: x.loai, id: x.id, ten: xdTen(x, W, dbMay), cuaBan: x.cuaBan, banMay: x.banMay}));
  if (!kq.side) {   // phần ngoài hồ sơ không chụp được để đối chiếu: ghi theo bản trên máy, cất nguyên phần của người dùng nếu khác
    let a = null, b = null; try { a = JSON.stringify(HAKDelta.side(W)); b = JSON.stringify(HAKDelta.side(dbMay)); } catch (e) { /* không tuần tự hóa được: không cất được */ }
    if (a && a !== b) moiXd.push({at, loai: 'muc', id: '*', ten: 'Toàn bộ danh mục và cài đặt', cuaBan: a, banMay: b});
  }
  if (moiXd.length) M[XD_KHOA] = (Array.isArray(M[XD_KHOA]) ? M[XD_KHOA] : []).concat(moiXd);
  /* lô xung đột: bản của người dùng ở lại bộ nhớ làm bản nháp nếu lô vẫn thuộc cùng chủ và bản trên máy chưa chốt / dừng */
  const giuNhap = new Set(kq.xungDot.filter(x => x.loai === 'lo' && x.cuaBan && x.banMay && x.cuaBan.owner === x.banMay.owner && !xdKhoaChot(x.banMay.json)).map(x => x.id));
  const delO = [...new Set([...kq.xoaChu, ...(window.__hakDelO ? [...window.__hakDelO] : [])])].filter(id => banMay.owners.has(id) && !kq.owners.has(id));
  xdDangDoiChieu = true; let r;
  try { r = await Promise.resolve().then(() => HB.save(M, {preserveMissingOwners: true, delO: delO.length ? delO : undefined, expectRev: may.rev})).catch(e => ({ok: false, code: e && e.code, error: (e && e.message) || String(e)})); }
  finally { xdDangDoiChieu = false; }
  if (!r || !r.ok) return r && r.code === 'STALE' ? giu('Dữ liệu trên máy vẫn đang đổi từ nơi khác nên chưa ghi (không đè bản mới hơn). Thử lưu lại sau ít phút.') : giu('Chưa ghi phần đã đối chiếu: ' + ((r && r.error) || 'lỗi không rõ') + '.', r && r.code);
  xdApVaoBoNho(M, W, cuaBan, giuNhap);
  giuNhap.forEach(id => loDirty.add(id));
  const sn = HAKDelta.snapshot(M);
  savedSnap = sn; saveCache = {rev: r.rev, snap: sn}; if (dbInfo && r.rev) dbInfo.rev = r.rev;
  if (window.__hakDelO) delO.forEach(id => window.__hakDelO.delete(id));
  if (Array.isArray(r.preservedOwners)) window.__hakPreservedOwners = r.preservedOwners;
  CONG_KT.saveStats.full++; CONG_KT.saveStats.doiChieu = (CONG_KT.saveStats.doiChieu || 0) + 1; CONG_KT.saveStats.last = 'doichieu';
  daLuuLan++; nhapChotSo();
  const tom = 'Dữ liệu trên máy vừa được ghi từ nơi khác: đã đối chiếu, lấy ' + kq.layMay + ' thay đổi mới trên máy và lưu phần của bạn không trùng.';
  if (moiXd.length) pushNote(tom + ' Có ' + moiXd.length + ' mục cả hai bên cùng sửa (' + moiXd.slice(0, 5).map(x => x.ten).join(', ') + (moiXd.length > 5 ? '…' : '') + '): giữ bản trên máy, bản của bạn được cất lại' + (giuNhap.size ? ' (lô xung đột để ở bản nháp “Chưa lưu”)' : '') + '. Xem ở Tổng quan → Thay đổi chưa ghi vì trùng.', 'warn');
  else pushNote(tom, 'ok');
  if (typeof render === 'function') setTimeout(render, 0);
  return Object.assign({}, r, {doiChieu: true, xungDot: moiXd.length});
}
/* khôi phục từ db.xungDotLuu: “Dùng bản của tôi” đặt lại bản của người dùng vào bộ nhớ rồi lưu (ghi đè có chủ đích); “Bỏ” xóa mục đã cất */
function xdThongBaoHtml() {
  const ds = Array.isArray(db[XD_KHOA]) ? db[XD_KHOA] : [];
  if (!ds.length) return '';
  return '<div class="msg warn" id="xungDotNotice"><b>Thay đổi chưa ghi vì trùng (' + ds.length + '):</b> lúc lưu, trên máy đã có bản mới hơn của các mục dưới đây nên phần mềm giữ bản trên máy và cất lại bản của bạn. ' +
    'Bấm “Dùng bản của tôi” để thay bản trên máy bằng bản của bạn, hoặc “Bỏ” nếu không cần.' +
    '<table style="margin-top:6px"><tbody>' + ds.map((x, i) => '<tr><td>' + esc(xdLoaiTen[x.loai] || x.loai) + '</td><td><b>' + esc(x.ten || x.id) + '</b></td><td class="mut">' + esc(String(x.at || '').replace('T', ' ').slice(0, 16)) + '</td>' +
      '<td style="text-align:right;white-space:nowrap">' + (x.cuaBan == null ? '<span class="mut">Bản của bạn: đã xóa</span> ' : '<button type="button" class="btn sm" data-act="xdDung" data-i="' + i + '">Dùng bản của tôi</button> ') +
      '<button type="button" class="btn ghost sm" data-act="xdBo" data-i="' + i + '">Bỏ</button></td></tr>').join('') + '</tbody></table></div>';
}
function xdBo(i) {
  const ds = Array.isArray(db[XD_KHOA]) ? db[XD_KHOA] : [], x = ds[i]; if (!x) return;
  if (!confirm('Bỏ bản đã cất của “' + (x.ten || x.id) + '”? Bản trên máy giữ nguyên.')) return;
  const con = ds.filter((_, j) => j !== i);
  if (con.length) db[XD_KHOA] = con; else delete db[XD_KHOA];
  persist(); render();
}
function xdDung(i) {
  const ds = Array.isArray(db[XD_KHOA]) ? db[XD_KHOA] : [], x = ds[i]; if (!x || x.cuaBan == null) return;
  if (!confirm('Thay bản trên máy của “' + (x.ten || x.id) + '” bằng bản của bạn lúc ' + String(x.at || '').replace('T', ' ').slice(0, 16) + '?')) return;
  try {
    if (x.loai === 'chu') {
      const moi = JSON.parse(x.cuaBan), o = db.rs[x.id];
      if (o) { Object.keys(o).filter(k => k !== 'forests').forEach(k => delete o[k]); Object.assign(o, moi); } else db.rs[x.id] = Object.assign(moi, {forests: {}});
    } else if (x.loai === 'lo') {
      const o = db.rs[x.cuaBan.owner]; if (!o) return note('Chủ rừng của lô này không còn trong danh sách làm việc: đưa hồ sơ vào danh sách (Cài đặt → Dọn dẹp hồ sơ) rồi thử lại.', 'err');
      const f = JSON.parse(x.cuaBan.json);
      Object.values(db.rs).forEach(oo => Object.keys((oo && oo.forests) || {}).forEach(fk => { if (fk === x.id || (oo.forests[fk] && oo.forests[fk].id === x.id)) delete oo.forests[fk]; }));
      (o.forests ||= {})[x.id] = f; loDirty.delete(x.id);
    } else {
      const k = String(x.id), v = JSON.parse(x.cuaBan);
      if (k === '*') Object.keys(v).filter(kk => kk !== XD_KHOA).forEach(kk => { db[kk] = v[kk]; });
      else if (k.startsWith('c:')) (db.congTy ||= {})[k.slice(2)] = v; else db[k.slice(2)] = v;
    }
  } catch (e) { return note('Không đọc được bản đã cất: ' + e.message, 'err'); }
  const con = ds.filter((_, j) => j !== i);
  if (con.length) db[XD_KHOA] = con; else delete db[XD_KHOA];
  persist(); render();
}
