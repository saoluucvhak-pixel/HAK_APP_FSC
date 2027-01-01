/* ========== Quy trình hồ sơ theo đợt (src/quytrinh.js): trạng thái dữ liệu, in ấn và phát hiện dữ liệu đổi sau khi in ========== */
const QT_DATA = {du: ['ok', 'Đủ dữ liệu'], nhap: ['warn', 'Bản nháp'], thieu: ['err', 'Chưa đủ']};
const QT_IN = {chua: ['', 'Chưa in'], da: ['ok', 'Đã in, còn khớp'], doi: ['err', 'Đã in nhưng dữ liệu đã đổi: in lại']};
/* chữ ký nội dung của một mẫu: băm các file sẽ in (phần thân, chân trang, nhãn BẢN NHÁP) — đổi dữ liệu thì đổi chữ ký */
function qtSig(rec, kind) {
  const files = buildFiles(rec, kind).filter(f => !f.biChan), IA = HAKInAn2; let acc = '';
  files.forEach(f => { const o = docOpts(f, rec); acc += f.path + '\u0001' + o.footer + '\u0001' + (o.landscape ? 'L' : 'P') + '\u0001' + (f.draft ? 'N' : '') + '\u0001' + withMode('day', () => bodyXml(tidySign(f.blocks))) + '\u0002'; });
  return IA.hash(acc);
}
/* HIỆU NĂNG: chữ ký (sig) TÍNH KHI ĐỌC và nhớ lại — dựng và băm cả file sẽ in là phần tốn công nhất khi duyệt mọi lô (Tổng quan, Báo cáo, Việc cần làm).
 * HAKQuyTrinh.evaluate chỉ đọc sig của mẫu đã có xác nhận in, nên lô chưa in mẫu nào không phải dựng file. Danh sách nhớ theo phiên bản dữ liệu (nhoTam, ui/app/10):
 * dữ liệu không đổi thì không tính lại; dữ liệu đổi thì có danh sách mới, chữ ký mới. */
function qtItemsTinh(rec) {
  const g = gate(rec), ok = kindOk(g), c = draftCtx(rec), Q = HAKQuyTrinh;
  return Q.applicable(allDirect(rec) ? 'tructiep' : 'giaokhoan').map(f => {
    const iss = HAKBanNhap.issues(f.code, c), ready = !ok[f.kind] ? 'thieu' : iss.length ? 'nhap' : 'du';
    const it = {code: f.code, ready, why: iss.map(x => x.text).join('; ')}; let sig;
    Object.defineProperty(it, 'sig', {enumerable: true, configurable: true, get() { if (sig === undefined) { sig = ''; if (ok[f.kind]) { try { sig = qtSig(rec, f.kind); } catch (e) { sig = 'loi:' + e.message; } } } return sig; }});
    return it;
  });
}
function qtItems(rec) { return nhoTam('qtItems', rec, () => qtItemsTinh(rec)); }
function qtEval(rec, f) { const L = HAKQuyTrinh.evaluate(qtItems(rec), HAKQuyTrinh.peek(f || curForest())); return {list: L, sum: HAKQuyTrinh.summary(L)}; }
function qtPrep(rec) {
  const g = gate(rec), miss = [];
  if (!(theCompany() || {}).ten) miss.push('chưa khai Công ty mua hàng (Cài đặt → Công ty)');
  if (g.info.length) miss.push('thông tin chủ rừng, rừng còn thiếu hoặc lỗi (' + g.info.length + ' mục)');
  if (g.normErrs.length) miss.push('định mức BHLĐ chưa đủ');
  { const t = HAKKiemTra.tomTat(exportCheck(rec).items); if (t.chan && !g.info.length && !g.normErrs.length) miss.push('còn ' + t.chan + ' mục chặn xuất ở Kiểm tra trước khi xuất'); }   // cùng một bộ kiểm tra với màn Kiểm tra
  return miss;
}
function qtPanel(rec) {
  const {list, sum} = qtEval(rec), Q = HAKQuyTrinh, prep = qtPrep(rec), E2 = d2Eval(rec);
  const c2 = a => E2.list.filter(x => x.advice === a).length;
  const d2 = {nenReady: E2.list.filter(x => x.nenReady).length, nenPrinted: E2.list.filter(x => x.printed).length, deReady: c2('de') + c2('kiemtra'), cho: c2('cho'), doibocuc: c2('doibocuc'), trang: c2('trang')};
  const nx = Q.next(sum, {chuaChuanBi: prep.join('; '), coPhieuCan: (rec.pc || []).length > 0, d2});
  const stepCls = (done, cur) => done ? 'ok' : cur ? 'warn' : '';
  const d1 = sum.dot1, dd2 = sum.dot2;
  const steps = [['chuanbi', '1. Chuẩn bị', prep.length ? prep.length + ' việc còn thiếu' : 'Đủ'], ['dot1', '2. In đợt 1', d1.xong ? 'Xong' : d1.daIn + '/' + d1.total + ' đã in'], ['khaithac', '3. Khai thác, cân', (rec.pc || []).length ? (rec.pc.length + ' phiếu cân') : 'Chờ phiếu cân'],
    ['dot2', '4. In đợt 2: giấy trắng hoặc nền + in đè', dd2.xong ? 'Xong' : dd2.daIn + '/' + dd2.total + ' đã in · ' + Q.d2Text(d2)], ['xong', '5. Hoàn tất', nx.step === 'xong' ? 'Đã khớp' : 'Chưa']];
  const cur = nx.step, order = ['chuanbi', 'dot1', 'khaithac', 'dot2', 'xong'];
  const tbl = dot => '<table class="qtTbl" id="qtDot' + dot + '"><thead><tr><th>Mẫu</th><th>Dữ liệu</th>' + (dot === 2 ? '<th>Hướng in đợt 2</th>' : '') + '<th>In ấn</th><th>Chữ ký</th><th><span class="sro">Thao tác</span></th></tr></thead><tbody>' + list.filter(x => x.form.dot === dot).map(x => {
    const dd = QT_DATA[x.ready], ii = QT_IN[x.printed], rt = dot === 2 ? Q.route(E2.list.filter(y => y.code === x.code)) : null;
    return '<tr data-qt="' + x.code + '" data-ready="' + x.ready + '" data-printed="' + x.printed + '"' + (rt ? ' data-route="' + rt.key + '"' : '') + '><td><b>BM-' + x.code + '</b> ' + esc(x.form.name) + '</td><td class="' + dd[0] + '" title="' + esc(x.why || '') + '">' + dd[1] +
    (x.ready === 'nhap' && x.why ? ' <span class="mut">(' + esc(x.why.slice(0,
    60)) + (x.why.length > 60 ? '…' : '') + ')</span>' : '') + '</td>' +
      (rt ? '<td class="' + rt.cls + '">' + esc(rt.text) + '</td>' : '') + '<td class="' + ii[0] + '">' + ii[1] + (x.at ? ' <span class="mut">' + esc(x.at.slice(0,
      10).split('-').reverse().join('/')) + '</span>' : '') + '</td><td data-ky="' + (x.daKy ? 'da' : x.kyDoi ? 'doi' : 'chua') + '" class="' + (x.daKy ? 'ok' : x.kyDoi ? 'warn' : '') + '">' + (x.daKy ? 'Đã ký ' + esc(x.kyAt.slice(0, 10).split('-').reverse().join('/')) +
      ' <button class="btn sm ghost" data-act="qtHuyKy" data-codes="' + x.code + '">Bỏ ký</button>' : x.kyDoi ? 'Đã ký nhưng dữ liệu đã đổi: in và ký lại' : x.printed === 'da' ? '<button class="btn sm ghost" data-act="qtKy" data-codes="' + x.code + '">Đánh dấu đã ký</button>' :
      '<span class="mut">chưa in</span>') + '</td><td class="d2act">' +
      (x.ready !== 'thieu' ? '<button class="btn sm ghost" data-act="qtMark" data-codes="' + x.code + '"' + (x.printed === 'da' ? ' disabled' : '') + ' title="' + (dot === 2 ? 'Bấm sau khi in xong (in đè hoặc giấy trắng)' : 'Bấm sau khi in') + '">' + (dot === 2 ? 'Đã in xong' : 'Đánh dấu đã in') +
      '</button>' : '') + (x.printed !== 'chua' ? ' <button class="btn sm ghost" data-act="qtUnmark" data-codes="' + x.code + '">Bỏ</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table>';
  const bulk = dot => { const codes = list.filter(x => x.form.dot === dot && x.ready !== 'thieu' && x.printed !== 'da').map(x => x.code);
  return '<button class="btn sm" data-act="qtMark" data-codes="' + codes.join(',') + '"' + (codes.length ? '' : ' disabled') + '>' + (dot === 2 ? 'Đánh dấu cả đợt 2 đã in xong' : 'Đánh dấu cả đợt 1 đã in') + ' (' + codes.length + ' mẫu)</button>'; };
  return '<div class="card" id="qtCard"><h3 style="margin-top:0">Quy trình hồ sơ theo đợt</h3>' +
    '<div class="qtSteps">' + steps.map(([k, l, st]) => '<div class="qtStep ' + stepCls(order.indexOf(k) < order.indexOf(cur), k === cur) + '"><b>' + l + '</b><small>' + esc(st) + '</small></div>').join('') + '</div>' +
    '<div class="msg ' + (nx.step === 'xong' ? 'ok' : 'warn') + '" id="qtNext"><b>Việc nên làm tiếp:</b> ' + esc(nx.text) + '</div>' +
    '<p class="mut" style="margin:6px 0">Mỗi mẫu thuộc đúng một đợt. <b>Đợt 1</b> chỉ dùng dữ liệu có trước khi khai thác nên bản in không đổi khi sau này nhập phiếu cân, khối lượng thực tế. <b>Đợt 2</b> (BM-08, 09, 10, 14) in sau khi cân, xem hướng dẫn ở mục “In hồ sơ đợt 2” bên dưới. “Đã in” do bạn xác nhận; nếu sau đó dữ liệu đổi, mẫu hiện <b>“dữ liệu đã đổi: in lại”</b>.</p>' +
    '<div class="row" style="justify-content:space-between;align-items:center"><h4 style="margin:8px 0 4px">Đợt 1 – làm trước khi khai thác</h4>' + bulk(1) + '</div>' + tbl(1) +
    '<div class="row" style="justify-content:space-between;align-items:center"><h4 style="margin:12px 0 4px">Đợt 2 – sau khi khai thác, cân (giấy trắng hoặc nền + in đè)</h4>' + bulk(2) + '</div>' + tbl(2) + soInBox(rec) + '</div>';
}
/* Đánh dấu đã ký / bỏ ký: ghi vào Sổ in của lô */
function qtKyAct(codes, on) {
  const f = curForest(), rec = curRec(); if (!f || !rec) return; if (loKhoa(f)) return loKhoaNote(f); const st = HAKQuyTrinh.stateOf(f), now = new Date().toISOString(), all = qtItems(rec);
  codes.forEach(c => { if (!on) HAKQuyTrinh.huyKy(st, c, now); else { const it = all.find(x => x.code === c); if (it) HAKQuyTrinh.ky(st, c, it.sig, now); } });
  if (loDirty.has(f.id)) persistLo(f); else persist();
}
/* SỔ IN của lô: mỗi lần xác nhận đã in, đã ký, hủy ghi thêm một dòng, không ghi đè */
function soInBox(rec) {
  const f = curForest(), st = f && HAKQuyTrinh.peek(f), ds = (st && st.soIn) || [];
  const HANH = {in: 'Đã in', ky: 'Đã ký', huyky: 'Bỏ ký', huyin: 'Bỏ xác nhận in'};
  return '<details class="card" id="soIn" style="margin-top:10px"><summary><b>Sổ in</b> <span class="mut">(' + ds.length + ' dòng, ghi thêm mỗi lần xác nhận in, ký, hủy)</span></summary>' +
    (ds.length ? '<table class="normTbl" style="min-width:0;table-layout:auto"><thead><tr><th>Thời điểm</th><th>Mẫu</th><th>Hành động</th><th>Lý do</th></tr></thead><tbody>' + ds.slice().reverse().slice(0, 100).map(x => '<tr><td>' + esc(new Date(x.at).toLocaleString('vi-VN')) + '</td><td>BM-' +
    esc(x.ma) + '</td><td>' + esc(HANH[x.hanh] || x.hanh) + '</td><td>' + esc(x.lyDo || '') + '</td></tr>').join('') + '</tbody></table>' : '<p class="mut">Chưa có dòng nào.</p>') + '</details>';
}
function qtMarkAct(codes, on) {
  const f = curForest(), rec = curRec(); if (!f || !rec) return; if (loKhoa(f)) return loKhoaNote(f); const st = HAKQuyTrinh.stateOf(f), now = new Date().toISOString(), all = qtItems(rec);
  codes.forEach(c => { if (!on) HAKQuyTrinh.unmark(st, c, now); else { const it = all.find(x => x.code === c); if (it && it.ready !== 'thieu') HAKQuyTrinh.mark(st, c, it.sig, now); } });
  if (loDirty.has(f.id)) persistLo(f); else persist();   // ghi nhận đã làm: ghi ngay khi lô không có thay đổi chưa lưu
}
/* In phiếu cân theo rừng (giống xuất hồ sơ): dùng đúng phiếu cân của rừng đang mở, bất kể phiếu đến từ file nhập ở rừng, Dữ liệu Google Sheets hay cập nhật biển số */
/* 3.9.9: bộ lọc gắn với lô (fid): đổi lô thì bỏ bộ lọc của lô trước (không lọc nhầm hợp đồng / xe của lô khác).
 * Bản đã lưu của lô đọc từ SQLite (HB.loadSync, đồng bộ, đọc cả cơ sở dữ liệu) MỘT lần cho mỗi (lô, lần lưu thành công, lần thay dữ liệu): vẽ lại khi đổi bộ lọc không đọc lại đĩa. */
let pcInLoc = null, pcInDuLieu = null, pcInDaLuu = null, pcInGhiChu = false;   // 3.9.25: pcInGhiChu: in chi tiết ghi chú của từng phiếu (mặc định không in)
const pcInBoLoc = () => { if (pcInLoc && pcInLoc.fid !== NAV.curF) pcInLoc = null; return pcInLoc || {}; };
function pcInBanDaLuu() {
  const k = [NAV.cur, NAV.curF, daLuuLan, dbEpoch].join('|');
  if (!pcInDaLuu || pcInDaLuu.k !== k) pcInDaLuu = {k, f: HB?.loadSync()?.db?.rs?.[NAV.cur]?.forests?.[NAV.curF] || null};
  return pcInDaLuu.f;
}
function panelInPhieuCan() {
  const saved = pcInBanDaLuu();
  if (!saved) return '<div class="msg warn">Chưa có lô đã lưu để in phiếu cân.</div>';
  const rec = jobView(curOwner(), saved), loc = pcInBoLoc();
  const from = loc.tu ? Number(loc.tu.replaceAll('-', '')) : 0;
  const to = loc.den ? Number(loc.den.replaceAll('-', '')) : Infinity;
  const pc = (rec.pc || []).filter(p => {
    const d = HAKDates.parse(p.ngay);
    const day = d ? d.y * 10000 + d.m * 100 + d.d : 0;
    return (!loc.hd || p.hdvcId === loc.hd) && (!loc.xe || HAKStage.bienKey(p.bienSo) === loc.xe) &&
      ((!loc.tu && !loc.den) || (day && day >= from && day <= to));
  });
  pcInDuLieu = HAKPhieuCan.aoa({...rec, pc});
  pcInGhiChu = loc.gc === '1';
  // Đếm theo đúng nội dung sẽ in (HAKPhieuCan.aoa → ghiChuIn): ghi chú riêng của phiếu HOẶC dòng “Khối lượng xe theo …” của phiếu có số cân tính lại (canDm)
  const coGhiChu = pc.filter(p => p.canDm || String(p.ghiChu == null ? '' : p.ghiChu).trim()).length, canXe = pc.filter(p => p.canDm).length;
  const opt = (value, label, current) => '<option value="' + esc(value) + '"' + (value === current ? ' selected' : '') + '>' + esc(label) + '</option>';
  const xe = new Map((rec.pc || []).filter(p => p.bienSo && (!loc.hd || p.hdvcId === loc.hd)).map(p => [HAKStage.bienKey(p.bienSo), p.bienSo]));
  return '<div class="card"><h3>In phiếu cân</h3><form id="pcInLoc" class="row pcInLoc">' +
    '<label>Hợp đồng <select name="hd">' + opt('', 'Cả rừng', loc.hd) + (rec.hdvc || []).map(h => opt(h.id, tenDoiVc(rec, h), loc.hd)).join('') + '</select></label>' +
    '<label>Xe <select name="xe">' + opt('', 'Tất cả xe', loc.xe) + [...xe].map(([id, bks]) => opt(id, bks, loc.xe)).join('') + '</select></label>' +
    '<label>Từ ngày <input type="date" name="tu" value="' + esc(loc.tu || '') + '"></label>' +
    '<label>Đến ngày <input type="date" name="den" value="' + esc(loc.den || '') + '"></label>' +
    '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="gc" value="1"' + (pcInGhiChu ? ' checked' : '') + '> In chi tiết ghi chú của từng phiếu <span class="mut">(' +
    (coGhiChu ? coGhiChu + ' phiếu có ghi chú' + (canXe ? ', trong đó ' + canXe + ' phiếu có số cân tính theo khối lượng xe' : '') : 'chưa phiếu nào có ghi chú') + ')</span></label></form>' +
    '<p class="mut">' + pc.length + ' phiếu đã lưu. Chọn phiếu trong bản xem trước để in.</p>' +
    '<button class="btn ghost sm" data-act="ktGo" data-go="' + esc(JSON.stringify({ftab: 'dx', focus: 'pc', hdId: loc.hd})) + '">Mở bảng phiếu cân</button></div>' +
    (pc.length ? '<iframe id="pcInFrame" name="phieuCanNhung" class="pcInFrame" title="Xem trước phiếu cân" src="PhieuCan.html?nhung=1"></iframe>' : '<div class="empty">Không có phiếu cân trong phạm vi đã chọn.</div>');
}
function pcPrintCard(rec) {
  const g = HAKPhieuCan.gaps(rec.pc), n = g.total, co = theCompany();
  const head = '<div class="card" id="pcPrintCard"><h3 style="margin-top:0">In phiếu cân <span class="mut" style="font-weight:400">giấy lỗ 240 × 279 mm, công cụ PhieuCan nguyên bản</span></h3>';
  if (!HB) return head + '<p class="mut" style="margin:0">Chỉ có ở bản cài đặt trên máy tính (Windows).</p></div>';
  const miss = Object.entries(g.by).map(([k, v]) => esc(k) + ' (' + v + ' phiếu)').join('; ');
  return head + '<div class="docrow"><div><b>' + (n ? n + ' phiếu cân của rừng này' : 'Rừng này chưa có phiếu cân') + '</b><div class="mut">' + (n ? (g.full === n ? 'Phiếu nào cũng đủ thông tin để in.' : g.full + ' phiếu đủ thông tin; còn thiếu: ' + miss +
  '. Phiếu thiếu vẫn in được, phần thiếu để trống.') : 'Nhập file phiếu cân ở tab Vận chuyển, hoặc đưa từ Dữ liệu Google Sheets sang rừng này.') +
    (n && g.full < n ? ' Bổ sung bằng <b>Dữ liệu Google Sheets</b> (chọn các phiếu đã có để cập nhật) hoặc nhập lại file phiếu cân của rừng.' : '') + '</div>' +
    '<div class="mut">Tiêu đề phiếu lấy từ <b>Cài đặt → Công ty</b>' + (co && co.ten ? ': ' + esc(co.ten) : ' (chưa khai: dùng tiêu đề mặc định của công cụ)') + '. Địa chỉ rừng và khách hàng lấy theo hồ sơ rừng.</div></div>' +
    '<div class="d2btns"><button class="btn" style="white-space:nowrap" data-act="pcPrint"' + (n ? '' : ' disabled') + '>In phiếu cân</button>' + (n ? '' : '<button class="btn ghost sm" data-act="ktGo" data-go="' + esc(JSON.stringify({ftab: 'dx'})) + '">Mở tab Vận chuyển</button>') + '</div></div></div>';
}
function panelDoiChieuPcVC(rec, groups) {
  const kq = doiChieuPcVanChuyen(rec, groups);
  if (!kq.pc.length) return '';
  const chua = [...kq.canSua, ...kq.hetHan], tong = a => a.length + ' phiếu · ' + fmt(totalKg(a)) + ' kg';
  const rows = [...chua, ...kq.ngoaiPhamVi].map(({p, index, hdId, lyDo, ngoai}) => '<tr><td>' + esc(p.soPhieu || '(không số)') + '</td><td>' +
    esc(p.bksNguon || p.bienSo || '—') + '</td><td>' + fmt(totalKg([p])) + '</td><td>' +
    (ngoai ? 'Ngoài phạm vi · ' : '') + esc(lyDo) +
    '</td><td><button class="btn ghost sm" data-act="ktGo" data-go="' +
    esc(JSON.stringify({ftab: 'dx', focus: 'pc', hdId, pcIndex: index})) + '">Mở phiếu</button></td></tr>').join('');
  return '<div class="card" id="doiChieuPcVC"><h3 style="margin-top:0">Đối chiếu khối lượng BM-09/10</h3>' +
    '<div class="row" style="flex-wrap:wrap;gap:12px"><span>Tổng rừng <b id="pcVCTong">' + tong(kq.pc) +
    '</b></span><span>Đủ điều kiện về xe và hợp đồng <b id="pcVCDu">' + tong(kq.daGhep) +
    '</b></span><span>Cần xử lý <b id="pcVCThieu">' + tong(chua.map(x => x.p)) +
    '</b></span><span>Ngoài phạm vi mẫu <b id="pcVCNgoai">' + tong(kq.ngoaiPhamVi.map(x => x.p)) + '</b></span></div>' +
    (rows ? '<div class="wrap" style="margin-top:8px;max-height:240px"><table><thead><tr><th>Số phiếu</th><th>BKS nguồn</th><th>Kg</th><th>Lý do</th><th>Thao tác</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>' : '') + '</div>';
}

/* 3.9.12: phần in nhiều đợt (đợt 1, đợt 2, in nền / in đè) gập lại dưới nút “Tải toàn bộ hồ sơ”. Tự mở khi lô chưa có phiếu cân (chưa xong khai thác) hoặc đang in dở theo đợt;
 * người dùng tự mở/gập thì nhớ theo từng lô trong phiên làm việc. */
const xndMo = {};
document.addEventListener('toggle', e => { const d = e.target; if (d && d.id === 'xuatNhieuDot' && d.dataset.fid) xndMo[d.dataset.fid] = d.open; }, true);
function xndDangIn(rec) {
  if (!(rec.pc || []).length) return true;
  try { const s = qtEval(rec).sum, nen = d2Eval(rec).list.some(x => x.printed); return !!((s.dot1.daIn || s.dot2.daIn || nen) && !s.dot2.xong); } catch (e) { return false; }
}
function panelXuat(rec) {
  const g = gate(rec);
  const tSel = rec.doi && rec.doi.length > 1 ? curTeam() : null, ex = tSel ? Object.assign({}, rec.exp, tSel.exp) : (rec.exp || {});   // lô nhiều đội: ô số văn bản hiện và ghi của ĐỘI ĐANG CHỌN
  const dd = destOf(rec);
  const btn = (label, kind, idx, ok) => '<button class="btn sm ghost" ' + (ok ? '' : 'disabled') + ' data-act="dl" data-kind="' + kind + '"' + (idx != null ? ' data-idx="' + idx + '"' : '') + '>' + label + '</button>';
  const hdld = hdldList(rec);
  const pay = payrollPlan(rec, ex);
  const groups = groupsDX(rec), gpc = groupsPC(rec, groups), coPhieu = !!rec.pc?.length;
  const why = [];
  if (g.info.length) why.push('Thông tin chủ rừng: ' + g.info.join('; '));
  if (g.nc.errs.length) why.push('Nhân công: ' + g.nc.errs.length + ' lỗi');
  if (g.dx.errs.length) why.push('Vận chuyển: ' + g.dx.errs.length + ' lỗi');
  if (g.normErrs.length) why.push('BHLĐ: ' + g.normErrs.join('; '));
  if (g.vc.length) why.push('Vận chuyển: ' + g.vc.join('; '));
  const params = (title, list) => '<div class="card"><h3 style="margin-top:0">' + title + (tSel && list.some(x => HAKModel.DOI_EXP.includes(x[0])) ? ' — đội “' + esc(tSel.ten || '') + '” (chọn đội ở tab Nhân công)' : '') + ' <span class="mut" style="font-weight:400">· để trống thì in dòng chấm để điền tay</span></h3>' +
    '<div class="grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">' +
    list.map(x => '<label>' + x[1] + '<input data-exp="' + x[0] + '" value="' + esc(ex[x[0]] || '') + '" placeholder="' + esc(x[2] || '') + '"></label>').join('') + '</div></div>';
  const row = (t, sub, b) => '<div class="docrow"><div><b>' + t + '</b><div class="mut">' + sub + '</div></div>' + b + '</div>';
  const S = {};
  const sua = (ftab, label) => '<button class="btn ghost sm" data-act="ktGo" data-go="' + esc(JSON.stringify({ftab})) + '">' + label + '</button>';
  S.hd = params('Ngày ký các hợp đồng của lô', [
      ['ngayKy', 'Ngày ký hợp đồng khai thác và vận chuyển của lô', rec.info.ngayKyHopDong ? 'mặc định: ' + rec.info.ngayKyHopDong + ' (ngày ký HĐ mua bán gỗ ở Thông tin chủ rừng)' : 'dd/mm/yyyy']]) +
    '<div class="card"><div class="row" style="justify-content:space-between"><b>Số HĐ giao khoán, giấy ủy quyền, nghiệm thu, kỳ thanh toán là của từng đội</b>' + sua('nc', 'Sửa ở màn đội (tab Nhân công)') + '</div></div>' +
    '<div class="card"><h3 style="margin-top:0">Số hợp đồng đầy đủ sẽ in (xem trước)</h3><div id="soPreviewHd">' + soPreviewHtml(rec, null, 'hd') + '</div></div>' +
    '<div class="card"><h3 style="margin-top:0">Hợp đồng khai thác và nghiệm thu</h3>' +
    (g.direct ? row('Hợp đồng khai thác (giao khoán)', 'Không dùng: chủ rừng ký hợp đồng lao động trực tiếp với từng người', '')
      : row('Hợp đồng khai thác gỗ keo (giao khoán tổ trưởng)', 'Bên A: chủ rừng · Bên B: tổ trưởng', btn('Tải .docx', 'gk', null, g.ok('gk')))) +
    row('Biên bản nghiệm thu, thanh lý khai thác', g.direct ? 'Chủ rừng và đại diện tổ khai thác · theo hợp đồng lao động' : 'Chủ rừng và tổ trưởng · sản lượng chia đều × đơn giá khoán theo vai trò', btn('Tải .docx', 'nttl', null, g.ok('nttl'))) + '</div>' +
    (g.direct
      ? '<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Hợp đồng lao động (chủ rừng ký trực tiếp với từng người)</h3>' + btn('Tải tất cả (.zip)', 'hdld', null, g.ok('hdld')) + '</div>' +
        (hdld.length ? hdld.map((r, i) => row(esc(personName(r.danhXung, r.ten)), esc(r.chucDanh) + ' · ' + fmt(rateOf(infoRow(rec, r), r)) + ' ' + basisOf(infoRow(rec, r)).short, btn('.docx', 'hdld', i, g.ok('hdld')))).join('') : '<p class="mut">Chưa có nhân công.</p>') + '</div>'
      : '<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Giấy ủy quyền (công nhân ủy quyền cho Tổ trưởng)</h3>' + btn('Tải .docx', 'uq', null, g.ok('uq')) + '</div>' +
        '<p class="mut">Một giấy cho cả tổ: ' + ucList(rec).length + ' công nhân cùng ký (danh sách kèm họ tên, ngày sinh, giới tính, nơi cư trú, chữ ký). Người ủy quyền phải từ đủ 18 tuổi' + (minorsOf(rec).length ? ' — <b style="color:var(--err)">hiện có ' + minorsOf(rec).length +
        ' người dưới 18 tuổi, chưa xuất được</b>' : '') + '. Mẫu do phần mềm soạn theo Bộ luật Dân sự 2015 và Điều 18 Bộ luật Lao động 2019, cần đối chiếu pháp lý.</p></div>');
  S.ld = params('Thông số bảo hộ, đào tạo, kiểm tra thiết bị', [
      ['capNgay', 'BHLĐ: ngày cấp phát', 'dd/mm/yyyy'], ['capHan', 'BHLĐ: thời hạn sử dụng', 'VD: 06 tháng'], ['capNguoi', 'BHLĐ: người cấp phát', 'mặc định: chủ rừng'],
      ['dtNgay', 'ATLĐ: ngày đào tạo', 'dd/mm/yyyy'], ['dtDiaDiem', 'ATLĐ: địa điểm', 'VD: tại rừng khai thác'], ['dtThoiLuong', 'ATLĐ: thời lượng', 'VD: 04 giờ'],
      ['dtNguoi', 'ATLĐ: người đào tạo', 'mặc định: chủ rừng'], ['dtNoiDung', 'ATLĐ: nội dung (cách nhau dấu ;)', 'trống = nội dung mặc định'],
      ['tbNgay', 'Kiểm tra thiết bị: ngày kiểm tra', 'dd/mm/yyyy'], ['tbNguoi', 'Kiểm tra thiết bị: người kiểm tra', 'trống = ký tay'], ['tbSoBinh', 'Kiểm tra thiết bị: số bình chữa cháy', 'mặc định: 2']]) +
    '<div class="card"><h3 style="margin-top:0">Bảo hộ, đào tạo, chấm công, tiền công, an toàn</h3>' +
    row('Danh sách cấp phát BHLĐ', rec.nc.length ? rec.nc.length + ' người' : 'Cần nạp nhân công', btn('Tải .docx', 'bhld', null, g.ok('bhld'))) +
    row('Biên bản xác nhận đào tạo ATLĐ', 'Người đào tạo: chủ rừng (theo mẫu)', btn('Tải .docx', 'xn', null, g.ok('xn'))) +
    row('Danh sách đội khai thác', 'Lấy từ file nhân công', btn('Tải .docx', 'dsd', null, g.ok('dsd'))) +
    row('Bảng chấm công', 'Tháng <input data-exp="thang" value="' + esc(ex.thang || '') + '" style="width:70px" placeholder="MM hoặc MM/yyyy"> · nhập tháng (hoặc MM/yyyy để có năm) · bảng trống để chấm tay', btn('Tải .docx', 'cc', null, g.ok('cc'))) +
    '<div class="docrow"><div><b>Bảng thanh toán tiền công</b><div class="mut">Từ ' + esc(ex.tuNgayTT || rec.info.tuNgay || '…') + ' đến ' + esc(ex.denNgayTT || rec.info.denNgay || '…') + ' (kỳ thanh toán của đội: sửa ở tab Nhân công) · để trống thì lấy thời gian khai thác của rừng</div>' +
      '<div class="' + (pay.issues.length ? 'msg warn' : 'mut') + '" style="margin-top:4px">' + (pay.issues.length ? 'Chưa tính được tiền: ' + esc(pay.issues.join('; ')) + '. Cột tiền sẽ để trống.'
        : pay.ngc ? 'Tự tính: ' + pay.cong + ' công (từ ' + esc(pay.tu) + ' đến ' + esc(pay.den) + ', trừ Chủ nhật)' : 'Tự tính: ' + fmtTan(pay.vol.v) + (pay.basis === 'ha' ? ' ha (' : ' tấn (') + pay.vol.src + ') chia đều ' + (rec.nc.length || 0) + ' người') + '</div></div>' + btn('Tải .docx',
        'tc', null, g.ok('tc')) + '</div>' +
    row('Sổ theo dõi tai nạn lao động, sự cố', 'Sổ trống để ghi tại hiện trường, có xác nhận cuối đợt (in ngang)', btn('Tải .docx', 'stai', null, g.ok('stai'))) +
    row('Biên bản kiểm tra, bảo dưỡng thiết bị', 'Cưa xăng, phương tiện (lấy từ tab Vận chuyển), bình chữa cháy (in ngang)', btn('Tải .docx', 'tbi', null, g.ok('tbi'))) + '</div>';
  S.vc = '<div class="card"><div class="row" style="justify-content:space-between"><b>Số HĐ vận chuyển, chi phí, xác nhận khối lượng: số chung và số riêng từng đội xe</b>' + sua('dx', 'Sửa ở tab Vận chuyển') + '</div></div>' +
    '<div class="card"><h3 style="margin-top:0">Số hợp đồng đầy đủ sẽ in (xem trước)</h3><div id="soPreviewVc">' + soPreviewHtml(rec, null, 'vc') + '</div></div>' +
    (g.dx.warns.length ? '<div class="msg warn">Vận chuyển có ' + g.dx.warns.length + ' dòng cần lưu ý (giấy tờ thiếu hoặc sắp hết hạn). Xem tab Vận chuyển, không chặn xuất hồ sơ.</div>' : '') +
    '<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Hợp đồng vận chuyển (mỗi đội xe một hợp đồng)</h3>' + btn('Tải tất cả (.zip)', 'hdvc', null, g.ok('hdvc')) + '</div>' +
    (groups.length ? groups.map((x, i) => row(esc(x.ten), x.vaiTro + ' ký · ' + x.xe.length + ' xe · ' + fmt(x.donGia) + ' đ/tấn', btn('.docx', 'hdvc', i, g.ok('hdvc') && bmXeOk(rec, '04', x)))).join('') : '<p class="mut">Chưa có vận chuyển.</p>') + '</div>' +
    '<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Xác nhận khối lượng và thanh toán tiền vận chuyển</h3>' + (coPhieu ? btn('Biên bản (.zip)', 'xnvc', null, gpc.length && g.ok('xnvc')) + btn('Bảng thanh toán (.zip)', 'ttvc', null, gpc.length &&
    g.ok('ttvc')) : '') + '</div>' +
    (!(rec.pc || []).length ? '<p class="mut">Chưa có phiếu cân. Nạp file phiếu cân ở tab Vận chuyển (mỗi chuyến một dòng).</p>'
      : g.pc.errs.length ? '<div class="msg err">Phiếu cân còn ' + g.pc.errs.length + ' lỗi, xem tab Vận chuyển.</div>' : '') +
    (g.pc.warns.length ? '<div class="msg warn">' + esc(g.pc.warns.join(' · ')) + '</div>' : '') +
    (coPhieu ? groups.map(x => {
      const i = gpc.indexOf(x), py = payVC(rec, x);
      const sub = i < 0 ? 'Chưa có chuyến đủ điều kiện xuất. Xem bảng đối chiếu khối lượng.' : py.n + ' chuyến · ' + fmtT(py.kg) + ' tấn · ' + fmt(py.tien) + ' đồng';
      return row(esc(x.ten), sub, '<div class="row">' + btn('Biên bản', 'xnvc', i, i >= 0 && g.ok('xnvc') && bmXeOk(rec, '09', x)) + btn('Thanh toán', 'ttvc', i, i >= 0 && g.ok('ttvc') && bmXeOk(rec, '10', x)) + '</div>');
    }).join('') : '') + '</div>';
  S.fsc = params('Thông số hồ sơ FSC và giám sát', [
      ['tdNgay', 'Thẩm định: ngày thẩm định', 'dd/mm/yyyy'], ['tdNguoi', 'Thẩm định: người thẩm định', 'trống = ký tay'],
      ['ckNhan', 'Cam kết: đơn vị nhận (Kính gửi)', buyerName(rec) ? 'mặc định: ' + buyerName(rec) + ' (Công ty mua hàng)' : 'VD: Công ty TNHH ... (hoặc khai Công ty mua hàng để tự điền)'], ['ckNgay', 'Cam kết: ngày lập', 'dd/mm/yyyy'],
      ['ktNgayTruoc', 'Kiểm tra hiện trường: ngày trước KT', 'dd/mm/yyyy'], ['ktNgaySau', 'Kiểm tra hiện trường: ngày sau KT', 'dd/mm/yyyy'], ['ktNguoi', 'Kiểm tra hiện trường: người kiểm tra', 'trống = ký tay'],
      ['fscNgay', 'Phổ biến FSC: thời gian', 'dd/mm/yyyy'], ['fscDiaDiem', 'Phổ biến FSC: địa điểm', 'VD: tại rừng khai thác'], ['fscNguoi', 'Phổ biến FSC: người phổ biến', 'trống = ký tay'], ['fscDauMoi', 'Phổ biến FSC: đầu mối nhận khiếu nại', 'tên, số điện thoại']]) +
    '<div class="card"><h3 style="margin-top:0">Hồ sơ FSC tại rừng</h3>' +
    row('Phiếu thẩm định chủ rừng và rừng', 'Checklist trước khai thác (QT-FSC-01 bước 1) · tự điền giấy tờ, tọa độ, khối lượng', btn('Tải .docx', 'tdcr', null, !g.info.length)) +
    row('Cam kết nguồn gốc gỗ rừng trồng', 'Chủ rừng cam kết · lấy giấy tờ, tọa độ, thời gian khai thác của rừng', btn('Tải .docx', 'ckng', null, !g.info.length)) +
    row('Cam kết sử dụng lao động', 'Không lao động trẻ em, cưỡng bức, phân biệt đối xử · kèm danh sách ký', btn('Tải .docx', 'cklc', null, g.ok('cklc'))) +
    row('Biên bản phổ biến chính sách FSC', 'Chủ rừng, tổ khai thác, bên vận chuyển cùng ký', btn('Tải .docx', 'fsc', null, g.ok('fsc'))) +
    row('Biên bản kiểm tra hiện trường khai thác', 'Checklist trước và sau khai thác (in ngang)', btn('Tải .docx', 'kthn', null, g.ok('kthn'))) +
    row('Nhật ký khai thác hằng ngày', 'Tự lập các ngày từ thời gian khai thác (bỏ Chủ nhật) · in ngang', btn('Tải .docx', 'nkkt', null, g.ok('nkkt'))) + '</div>';
  const TABS = [['hd', '1. Hợp đồng'], ['ld', '2. Lao động, an toàn'], ['vc', '3. Vận chuyển'], ['fsc', '4. FSC, giám sát'], ['all', 'Tất cả']];
  const cur = TABS.some(t => t[0] === NAV.xtab) ? NAV.xtab : 'hd';
  const INTRO = {hd: 'Nhập số, ngày, thông số hợp đồng và nghiệm thu, rồi tải từng mẫu.', ld: 'Bảo hộ lao động, đào tạo ATLĐ, chấm công, tiền công, sổ tai nạn và kiểm tra thiết bị.',
    vc: 'Hợp đồng vận chuyển theo người ký; xác nhận khối lượng và thanh toán lấy từ phiếu cân.', fsc: 'Thẩm định, cam kết, phổ biến, kiểm tra hiện trường, nhật ký khai thác phục vụ giám sát FSC.', all: 'Hiển thị toàn bộ thông số và mẫu của cả 4 nhóm.'};
  const dl = draftList(rec).filter(x => x.issues.length);
  const draftCard = '<div class="card" id="draftCard"><h3 style="margin-top:0">Bản chính thức hay bản nháp</h3>' + (dl.length ?
  '<p class="mut" style="margin:0 0 6px">Các mẫu dưới đây vẫn tải được để soạn trước nhưng mang nhãn <b>BẢN NHÁP</b> (tên file, đầu tài liệu, tên gói). Bổ sung dữ liệu rồi tải lại để có bản chính thức.</p>' + dl.map(x => '<div style="margin:4px 0"><b>' + esc(x.label) + '</b>: ' +
  x.issues.map(i => esc(i.text) + ' <span class="mut">→ ' + esc(i.where) + '</span>').join('; ') + '</div>').join('') : '<div class="msg ok" style="margin:0">Mọi biểu mẫu có điều kiện riêng (BM-01, 04, 08, 09, 10, 11, 14, 20) đã đủ để in bản chính thức.</div>') + '</div>';
  return (stBlockText() ? '<div class="msg err" id="stGate"><b>Chưa tạo, xuất, in được hồ sơ.</b> ' + esc(stBlockText()) + ' <button class="btn sm" data-act="stGo">Quay lại mục đang chỉnh sửa</button></div>' : '') + (why.length ? '<div class="msg err">Chưa xuất được:<br>' + esc(why.join(' · ')) +
  '</div>' : '<div class="msg ok">Hồ sơ đủ dữ liệu để xuất.</div>') +
    /* 3.9.12: một nút chính “Tải toàn bộ hồ sơ” ở đầu; in nhiều đợt (đợt 1, đợt 2, in nền / in đè) gập trong “In nhiều đợt” */
    '<div class="card row" id="xuatChinh" style="justify-content:space-between"><div><b>Toàn bộ hồ sơ (.zip)</b><div class="mut">Gồm ' + (g.direct ? '' : 'HĐ giao khoán, ') +
    'BHLĐ, các HĐLĐ, HĐVC, các mẫu FSC và các mẫu in bổ sung. <b>Hồ sơ đã đủ dữ liệu thì in một lần bằng nút này</b>; mục nào chưa đủ (phiếu cân, khối lượng thực tế, ngày lập, địa chỉ giao…) sẽ được nêu ngay sau khi tải.</div></div>' +
    '<button class="btn" ' + (g.ok('all') ? '' : 'disabled ') + 'data-act="dl" data-kind="all">Tải toàn bộ hồ sơ</button></div>' +
    '<details class="card" id="xuatNhieuDot" data-fid="' + esc(NAV.curF || '') + '"' + ((NAV.curF in xndMo ? xndMo[NAV.curF] : xndDangIn(rec)) ? ' open' : '') + '><summary><b>In nhiều đợt</b> <span class="mut">· chỉ dùng khi chưa xong khai thác: in đợt 1 trước, đợt 2 sau khi cân (giấy trắng hoặc in nền rồi in đè)</span></summary>' +
    '<div class="card"><h3 style="margin-top:0">Tải hồ sơ theo đợt</h3><p class="mut" style="margin:0 0 8px">Chưa xong khai thác thì in <b>đợt 1</b> trước; khi rừng xong, cập nhật phiếu cân và khối lượng thực tế rồi in <b>đợt 2</b> (mỗi biểu mẫu là một file Word riêng nên thay hoặc chèn vào bộ hồ sơ đã in rất dễ). Đợt 2 muốn in nền rồi in đè thì dùng mục “In hồ sơ đợt 2” ngay bên dưới.</p>' +
      '<div class="docrow"><div><b>Đợt 1 – hồ sơ làm ngay (.zip)</b><div class="mut">Tất cả trừ tiền công BM-08, xác nhận khối lượng BM-09, thanh toán vận chuyển BM-10 và nghiệm thu, thanh lý BM-14.</div></div>' + btn('Tải đợt 1', 'dau', null, g.ok('dau')) + '</div>' +
      '<div class="docrow"><div><b>Đợt 2 – sau khi xong rừng (.zip)</b><div class="mut">Chỉ BM-08 bảng thanh toán tiền công, BM-09, BM-10 (cần phiếu cân hợp lệ) và BM-14 nghiệm thu, thanh lý.' + (g.canPC ? '' : ' <b>Hiện chưa đủ phiếu cân hợp lệ nên BM-09 và BM-10 chưa có trong đợt này.</b>') +
      '</div></div>' + btn('Tải đợt 2',
      'cuoi', null, g.ok('cuoi')) + '</div></div>' +
    qtPanel(rec) + d2Panel(rec) + '</details>' + panelDoiChieuPcVC(rec, groups) + pcPrintCard(rec) + bangKeCard(rec) +
    draftCard +
    '<div class="tabs" style="margin-top:6px">' + TABS.map(([k, l]) => '<button class="' + (cur === k ? 'on' : '') + '" data-xtab="' + k + '">' + l + '</button>').join('') + '</div>' +
    '<p class="mut" style="margin:0 0 10px">' + INTRO[cur] + '</p>' +
    (cur === 'all' ? S.hd + S.ld + S.vc + S.fsc : S[cur]);
}

function renderCtx() {
  const o = curOwner(), f = curForest();
  const nh = document.getElementById('navHome'); if (nh) nh.classList.toggle('on', !o && NAV.view !== 'norm' && NAV.view !== 'bld' && !DM_VIEWS.includes(NAV.view) && !SET_VIEWS.includes(NAV.view));
  const ns = document.getElementById('navSet'); if (ns) ns.classList.toggle('on', SET_VIEWS.includes(NAV.view));
  { const ly = document.querySelector('.layout'); if (ly) ly.classList.toggle('khongSide', SET_VIEWS.includes(NAV.view) || DM_VIEWS.includes(NAV.view)); }   // Danh mục & Cài đặt không hiện cột chủ rừng
  const nd = document.getElementById('navDm'); if (nd) nd.classList.toggle('on', DM_VIEWS.includes(NAV.view));
  { const nb = document.getElementById('navBld'); if (nb) { nb.classList.toggle('on', NAV.view === 'bld'); const d = HAKTienIch.huongDan(db); nb.textContent = 'Bàn làm việc (' + d.filter(z => z.xong).length + '/' + d.length + ')'; } }
  const nn = document.getElementById('navNorm'); if (nn) nn.classList.toggle('on', NAV.view === 'norm');
  $('#ctxOwner').innerHTML = 'Chủ rừng: <b>' + esc(o ? (o.info.ten || '(chưa đặt tên)') : 'chưa mở') + '</b>';
  $('#ctxForest').innerHTML = 'Rừng: <b>' + esc(f ? ((f.info.maRung || '(chưa có mã)') + (f.info.tenRung ? ' · ' + f.info.tenRung : '')) : 'chưa mở') + '</b>';
  if (!saveSt.text) showSave(HB ? (storeOk ? 'Dữ liệu lưu trong SQLite trên máy' : 'Chưa đọc được cơ sở dữ liệu') : 'Dữ liệu lưu trong trình duyệt', !storeOk);
  else showSave(saveSt.text, saveSt.err);
}
function render() {
  if (dataIssueUi) return renderIssue();
  numStyle = (db && db.dinhDangSo === 'en') ? 'en' : 'vi';
  renderSide();
  renderMain();
  const muc = document.querySelector('.mucNoiDung'), crumb = document.getElementById('loCrumbMuc');
  if (muc && crumb) crumb.textContent = ' › ' + muc.getAttribute('aria-label');
  renderCtx();
  stApplyGate();
  loKhoaVoHieu();
  const frame = document.getElementById('pcInFrame');
  if (frame) frame.addEventListener('load', async () => {
    const payload = pcInDuLieu;
    if (!payload || !frame.isConnected) return;
    const r = await HB.phieuCanNhung(payload, HAKPhieuCan.company(theCompany()), document.documentElement.dataset.theme === 'dark', {ghiChu: pcInGhiChu});
    if (!r?.ok && frame.isConnected) {
      const msg = document.createElement('div');
      msg.className = 'msg err';
      msg.textContent = 'Không tải được bản xem trước: ' + (r?.error || '');
      frame.replaceWith(msg);
    }
  }, {once: true});
}

