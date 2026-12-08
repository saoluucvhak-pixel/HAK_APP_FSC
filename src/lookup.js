'use strict';
/* Bản tra cứu: đọc 3 tab HoSoKeo, HoSoRung, ToaDoRung (hoặc tên cũ có hậu tố _QC; từ Google Sheets xuất .xlsx hoặc file Excel cùng cấu trúc),
 * kiểm tra tên tab + tiêu đề cột, lưu vào SQLite, tìm kiếm có dấu/không dấu và dựng "kết quả" để điền vào hồ sơ rừng. */
const XLSX = require('xlsx');
const D = require('./dates');   // quy tắc ngày lịch dùng chung (31/02/2026 không có thật)
const NL = require('./nhaplieu');   // quy tắc CCCD duy nhất (phiếu #14): 9 hoặc 12 chữ số, không tự thêm số 0

const TABS = {
  /* QĐ5 (22/11/2026): `min` = cột ĐẶC TRƯNG BẮT BUỘC TỐI THIỂU của từng tab (thiếu thì không nạp); `req` = bộ cột đầy đủ của v3.2.0 (file mẫu, cột ưu tiên/kiểm tra, giữ tên cũ).
   * Sheet cũ đủ cột vẫn đọc y như v3.2.0; thiếu cột ngoài `min` thì ô đó coi như trống. */
  HoSoKeo_QC: {
    min: ['Mã hợp đồng', 'SỐ PHIẾU CÂN', 'Ngày nhập'],
    req: ['Mã khách hàng', 'Mã hợp đồng', 'SỐ PHIẾU CÂN', 'Ngày nhập', 'SỐ XE', 'Biển số 1', 'Đơn giá', 'Thanh toán', 'Họ và tên chủ rừng', 'ĐỊA CHỈ RỪNG'],
    anyOf: [['KL hàng (KG)', 'Khối lượng (Tấn)']],   // cần ít nhất một trong hai cột khối lượng
    text: ['Mã khách hàng', 'Mã hợp đồng', 'SỐ PHIẾU CÂN', 'SỐ PHIẾU CHI', 'SỐ XE', 'Biển số 1', 'Số BKLS'],
    time: ['Giờ cân 1', 'Giờ cân 2'],
    cccd: ['Mã khách hàng'],
    search: ['Mã khách hàng', 'Mã hợp đồng', 'SỐ PHIẾU CÂN', 'SỐ XE', 'Biển số 1', 'Họ và tên chủ rừng', 'ĐỊA CHỈ RỪNG']
  },
  HoSoRung_QC: {
    min: ['Mã hợp đồng', 'HECTA'],
    req: ['Mã KH_CCCD', 'Họ và tên chủ rừng', 'Mã hợp đồng', 'Ngày ký hợp đồng', 'Địa chỉ thường trú', 'Địa chỉ hiện tại', 'Ngày cấp', 'Nơi cấp', 'SĐT', 'ĐỊA CHỈ RỪNG', 'HECTA', 'Định mức tấn/Ha', 'Pháp lý rừng'],
    text: ['Mã KH_CCCD', 'Mã hợp đồng', 'Mã thanh lý hợp đồng', 'SĐT'],
    cccd: ['Mã KH_CCCD'],
    search: ['Mã KH_CCCD', 'Họ và tên chủ rừng', 'Mã hợp đồng', 'ĐỊA CHỈ RỪNG', 'Địa chỉ thường trú']
  },
  ToaDoRung_QC: {
    min: ['Mã rừng', 'Số hợp đồng', 'Latitude_Vĩ độ', 'Longtitude_Kinh độ'],
    req: ['Mã rừng', 'Số hợp đồng', 'HoVaTenChuRung', 'SoCCCD', 'ThuongTru', 'DiaChiRungTrong', 'DienTich_m2', 'HoSoNguonGoc', 'SoGiayTo', 'NgayGiayTo', 'Latitude_Vĩ độ', 'Longtitude_Kinh độ'],
    text: ['ID_RUNG', 'ID_GPS', 'Mã rừng', 'Số hợp đồng', 'SoCCCD', 'SoGiayTo'],
    cccd: ['SoCCCD'],
    search: ['Mã rừng', 'Số hợp đồng', 'HoVaTenChuRung', 'SoCCCD', 'DiaChiRungTrong', 'SoGiayTo']
  }
};
const TAB_NAMES = Object.keys(TABS);

const fold = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
const clean = v => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();
const pad2 = n => String(n).padStart(2, '0');
const maskCccd = c => { const d = String(c == null ? '' : c).replace(/\D/g, ''); return d.length > 6 ? d.slice(0, 3) + '…' + d.slice(-3) : d; };   // che giữa CCCD trong chuỗi cảnh báo (3 số đầu…3 số cuối)
const normHd = v => clean(v).toUpperCase();   // khóa hợp đồng: không phân biệt hoa/thường, gọn khoảng trắng (S1)
const baseCccd = v => clean(v).replace(/_\d+$/, '');
const stripSuffix = v => clean(v).replace(/_\d+$/, '');

/* Đọc 1 ô: ngày -> dd/mm/yyyy; cột văn bản -> chuỗi (giữ số 0 đầu; CCCD dạng số mất số 0 đầu thì bù theo NL.cccdTuSo: 8 số → 9, 10–11 số → 12) */
/* giờ cân: ô giờ (phần ngày của Excel 0..1) → HH:MM:SS; chuỗi giữ nguyên */
/* Giờ cân: chỉ lấy PHẦN GIỜ. Ô giờ của Google Sheets/Excel có thể là số giờ (0..1), ngày-giờ (46300,35 định dạng dd/mm/yyyy hh:mm:ss) hoặc chữ “05/10/2026 08:25:30”; không bao giờ hiện ngày vào cột giờ. Ô chỉ có ngày thì không có giờ. */
const hms = sec => { const t = Math.round(sec) % 86400; return pad2(Math.floor(t / 3600)) + ':' + pad2(Math.floor(t % 3600 / 60)) + ':' + pad2(t % 60); };
const timeText = v => {
  if (typeof v === 'number') { const f = v - Math.floor(v); return f < 1e-9 || !isFinite(v) ? '' : hms(f * 86400); }
  const t = clean(v), m = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t); return m ? pad2(+m[1]) + ':' + m[2] + (m[3] ? ':' + m[3] : '') : /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(t) ? '' : t;
};
function cellValue(cell, isText, isCccd, isTime) {
  if (!cell || cell.v == null || cell.v === '') return '';
  if (isTime) { if (cell.t === 'd') { const d = cell.v; return hms(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()); } if (cell.t === 'n') return cell.v; }   // ô giờ: giữ số để timeText lấy phần giờ, kể cả khi ô có định dạng ngày
  if (cell.t === 'd' || (cell.t === 'n' && cell.z && XLSX.SSF.is_date(cell.z))) {
    if (cell.t === 'd') { const d = cell.v; return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear(); }
    const p = XLSX.SSF.parse_date_code(cell.v); if (!p) return '';
    const time = (p.H || p.M || p.S) && !p.y ? pad2(p.H) + ':' + pad2(p.M) + ':' + pad2(p.S) : '';
    return time || (pad2(p.d) + '/' + pad2(p.m) + '/' + p.y);
  }
  if (cell.t === 'n') {
    if (isCccd && Number.isInteger(cell.v) && String(cell.v).length <= 12) return NL.cccdTuSo(cell.v);
    if (isText) return Number.isInteger(cell.v) ? String(cell.v) : String(cell.v);
    return cell.v;
  }
  if (cell.t === 'b') return cell.v ? 'TRUE' : 'FALSE';
  return clean(cell.v);
}

/* ===== Vai trò dữ liệu tách khỏi tên tab =====
 * Ba VAI TRÒ dữ liệu (mã vai trò giữ nguyên tên cũ HoSoKeo_QC… vì đã nằm trong dữ liệu tra cứu, bộ lọc đã lưu và nguồn của từng trường):
 *   phiếu cân/khối lượng, chủ rừng/rừng/hợp đồng, mã rừng/tọa độ/giấy tờ.
 * TÊN TAB chuẩn hiển thị là HoSoKeo, HoSoRung, ToaDoRung; file đang dùng hậu tố _QC vẫn nhận. Tab đặt tên khác được nhận theo CỘT (không theo tên). */
const STD = {HoSoKeo_QC: 'HoSoKeo', HoSoRung_QC: 'HoSoRung', ToaDoRung_QC: 'ToaDoRung'};
const STD_NAMES = TAB_NAMES.map(r => STD[r]);
const roleLabel = r => STD[r] || r;
/* So tên tab khoan dung: bỏ dấu, không phân biệt hoa thường, bỏ khoảng trắng, gạch dưới, gạch nối (“HoSoKeo_QC ” = “hosokeo-qc”) */
const normTab = v => fold(String(v == null ? '' : v)).replace(/[^a-z0-9]+/g, '');
function headerRow(ws) {
  if (!ws || !ws['!ref']) return [];
  const rg = XLSX.utils.decode_range(ws['!ref']), head = [];
  for (let c = rg.s.c; c <= rg.e.c; c++) { const h = ws[XLSX.utils.encode_cell({r: rg.s.r, c})]; head.push(h ? clean(h.v) : ''); }
  return head;
}
/* Danh sách cột đầy đủ của file mẫu: cột bắt buộc + các cột “một trong” (khối lượng KG/Tấn) đặt trước “Đơn giá”. */
const allCols = role => { const t = TABS[role], base = t.req, extra = [].concat(...(t.anyOf || [])); if (!extra.length) return base.slice(); const i = base.indexOf('Đơn giá'); return base.slice(0, i).concat(extra, base.slice(i)); };
const fmtMiss = m => (m.startsWith('một trong') ? m : '“' + m + '”');
const missingCols = (ws, role) => {
  const h = headerRow(ws), miss = TABS[role].min.filter(c => !h.includes(c));
  (TABS[role].anyOf || []).forEach(g => { if (!g.some(c => h.includes(c))) miss.push('một trong hai cột ' + g.map(c => '“' + c + '”').join(' hoặc ')); });
  return miss;
};
/* Tên tab có phải tên của vai trò không: 'std' (HoSoKeo), 'legacy' (HoSoKeo_QC), 'fold' (khác hoa/thường, dấu, khoảng trắng, gạch) */
function nameKind(sheet, role) {
  const std = STD[role];
  if (sheet === std) return 'std';
  if (sheet === role) return 'legacy';
  const k = normTab(sheet);
  return k === normTab(std) || k === normTab(role) ? 'fold' : null;
}

/* Xác định tab cho từng vai trò. o = {saved: {vaiTro: tenTab đã ghi nhớ}, choices: {vaiTro: tenTab người dùng chọn}}.
 * Thứ tự: (0) người dùng chọn (kiểm tra lại cột) → (1) ánh xạ đã nhớ còn đúng cấu trúc → (2) theo tên (chuẩn, _QC, khác hoa/thường) → (3) tên khác hẳn nhưng ĐỦ CỘT.
 * Kết quả: pick (vaiTro → tab), pending (vaiTro → {kind: 'confirm'|'choose', candidates, proposed, invalid}) khi cần người dùng quyết định, errors (nêu tên tab và tên cột thiếu), notes. */
function resolveTabs(wb, o = {}) {
  const saved = o.saved || {}, choices = o.choices || {}, sheets = wb.SheetNames;
  const pick = {}, how = {}, pending = {}, notes = [], errors = [], used = new Set();
  const take = (role, sheet, h) => { pick[role] = sheet; how[role] = h; used.add(sheet); };
  /* Một tab không được giữ hai vai trò: kiểm tra cả lựa chọn mới của người dùng lẫn ánh xạ đã nhớ. Trùng → không nạp, báo tên tab + hai vai trò, cho chọn lại. */
  const conflicts = [], blocked = new Set(), want = {};
  TAB_NAMES.forEach(role => { const c = choices[role] || saved[role]; if (c && wb.Sheets[c]) (want[c] = want[c] || []).push({role, src: choices[role] ? 'chọn' : 'đã nhớ'}); });
  Object.keys(want).filter(t => want[t].length > 1).forEach(t => {
    conflicts.push('Tab “' + t + '” đang được gán cho cả “' + want[t].map(w => roleLabel(w.role)).join('” và “') + '” (' + want[t].map(w => w.src).filter((x, i, a) => a.indexOf(x) === i).join('/') + '). Mỗi vai trò cần một tab riêng, hãy chọn lại.');
    want[t].forEach(w => blocked.add(w.role));
  });
  TAB_NAMES.forEach(role => {            // 0. người dùng chọn
    if (blocked.has(role)) return;
    const c = choices[role]; if (!c) return;
    if (!wb.Sheets[c]) { errors.push('Tab “' + c + '” bạn chọn cho “' + roleLabel(role) + '” không có trong file'); return; }
    const miss = missingCols(wb.Sheets[c], role);
    if (miss.length) { errors.push('Tab “' + c + '” (chọn làm “' + roleLabel(role) + '”) thiếu cột: ' + miss.map(fmtMiss).join(', ')); return; }
    take(role, c, 'user');
  });
  TAB_NAMES.filter(r => !pick[r] && !blocked.has(r)).forEach(role => {            // 1. ánh xạ đã nhớ
    const sv = saved[role]; if (blocked.has(role)) return;
    if (sv && wb.Sheets[sv] && !used.has(sv) && !missingCols(wb.Sheets[sv], role).length) take(role, sv, 'saved');
  });
  blocked.forEach(role => {
    const cands = sheets.filter(x => !used.has(x) && !missingCols(wb.Sheets[x], role).length);
    pending[role] = {kind: 'choose', candidates: cands, proposed: '', invalid: [], why: 'tab đã chọn/nhớ bị trùng với vai trò khác, cần chọn lại'};
  });
  const nameMatched = x => TAB_NAMES.some(r => nameKind(x, r));
  TAB_NAMES.filter(r => !pick[r] && !pending[r] && !errors.some(e => e.includes('“' + roleLabel(r) + '”'))).forEach(role => {   // 2. theo tên
    const cands = sheets.filter(x => !used.has(x) && nameKind(x, role));
    if (!cands.length) return;
    const valid = cands.filter(x => !missingCols(wb.Sheets[x], role).length), invalid = cands.filter(x => !valid.includes(x));
    if (cands.length === 1) {
      if (valid.length) { take(role, cands[0], nameKind(cands[0], role)); if (nameKind(cands[0], role) === 'fold') notes.push('Tab “' + cands[0] + '” được nhận là “' + roleLabel(role) + '” (khác chữ hoa/thường, dấu hoặc khoảng trắng)'); }
      else errors.push('Tab “' + cands[0] + '” (vai trò “' + roleLabel(role) + '”) thiếu cột: ' + missingCols(wb.Sheets[cands[0]], role).map(fmtMiss).join(', '));
      return;
    }
    // nhiều tab cùng tên vai trò (ví dụ có cả HoSoKeo và HoSoKeo_QC)
    if (!valid.length) { invalid.forEach(x => errors.push('Tab “' + x + '” (vai trò “' + roleLabel(role) + '”) thiếu cột: ' + missingCols(wb.Sheets[x], role).map(fmtMiss).join(', '))); return; }
    const first = valid.find(x => nameKind(x, role) === 'std') || valid[0];
    pending[role] = {kind: valid.length > 1 ? 'choose' : 'confirm', candidates: valid, proposed: first, invalid: invalid.map(x => ({tab: x, missing: missingCols(wb.Sheets[x], role)})), why: 'có nhiều tab cùng tên vai trò này'};
  });
  TAB_NAMES.filter(r => !pick[r] && !pending[r] && !errors.some(e => e.includes('“' + roleLabel(r) + '”'))).forEach(role => {   // 3. tên khác hẳn nhưng đủ cột
    const cands = sheets.filter(x => !used.has(x) && !nameMatched(x) && !Object.values(pending).some(p => p.candidates.includes(x)) && !missingCols(wb.Sheets[x], role).length);
    if (cands.length === 1) pending[role] = {kind: 'confirm', candidates: cands, proposed: cands[0], invalid: [], why: 'tab này có đủ các cột bắt buộc của “' + roleLabel(role) + '”'};
    else if (cands.length > 1) pending[role] = {kind: 'choose', candidates: cands, proposed: cands[0], invalid: [], why: 'có nhiều tab đủ cột của “' + roleLabel(role) + '”'};
  });
  TAB_NAMES.filter(r => !pick[r] && !pending[r] && !errors.some(e => e.includes('“' + roleLabel(r) + '”'))).forEach(role =>
    errors.push('Thiếu tab “' + roleLabel(role) + '” (tên cũ “' + role + '” cũng được; hoặc một tab tên bất kỳ có đủ cột: ' + TABS[role].min.slice(0, 4).map(c => '“' + c + '”').join(', ') + '…)'));
  return {pick, how, pending, notes, errors, conflicts};
}

/* Đọc workbook (Buffer) -> {tabs, errors, notes, picks, pending}. Chỉ trả tabs khi cả ba vai trò đã xác định và đủ cột.
 * Cần người dùng quyết định (xác nhận tab khác tên / chọn giữa nhiều tab): trả pending, KHÔNG đọc dữ liệu. */
function parseWorkbook(buf, o = {}) {
  const wb = XLSX.read(buf, {type: 'buffer', cellDates: false, cellNF: true, dense: false});
  const r0 = resolveTabs(wb, o), errors = r0.errors.slice(), tabs = {}, notes = r0.notes.slice();
  if (r0.conflicts.length) return {tabs, errors: [], conflicts: r0.conflicts, notes, picks: r0.pick, pending: r0.pending, sheets: wb.SheetNames};
  if (errors.length || Object.keys(r0.pending).length) {
    if (errors.length) errors.push('File đang có các tab: ' + (wb.SheetNames.map(x => '“' + x + '”').join(', ') || '(không có tab nào)') + '. Tên tab chuẩn: ' + STD_NAMES.join(', ') + ' (chấp nhận thêm hậu tố _QC).');
    return {tabs, errors, notes, picks: r0.pick, pending: errors.length ? null : r0.pending, sheets: wb.SheetNames};
  }
  TAB_NAMES.forEach(name => {
    const sheet = r0.pick[name], ws = wb.Sheets[sheet];
    if (!ws['!ref']) { errors.push('Tab “' + sheet + '” (' + roleLabel(name) + ') trống'); return; }
    const rg = XLSX.utils.decode_range(ws['!ref']), head = headerRow(ws);
    const T = new Set(TABS[name].text), C = new Set(TABS[name].cccd), TM = new Set(TABS[name].time || []), rows = [];
    for (let r = rg.s.r + 1; r <= rg.e.r; r++) {
      const o2 = {}; let any = false;
      head.forEach((h, i) => {
        if (!h) return;
        let v = cellValue(ws[XLSX.utils.encode_cell({r, c: rg.s.c + i})], T.has(h), C.has(h), TM.has(h));
        if (TM.has(h)) v = timeText(v);   // cột giờ chỉ giữ phần giờ
        if (v !== '') any = true;
        o2[h] = v;
      });
      if (any) { o2._row = r + 1; rows.push(o2); }
    }
    tabs[name] = rows;
  });
  return {tabs, errors, notes, picks: r0.pick, pending: null, sheets: wb.SheetNames};
}

function keysOf(tab, o) {
  if (tab === 'HoSoKeo_QC') return {cccd: baseCccd(o['Mã khách hàng']), hd: clean(o['Mã hợp đồng']), rung: '', phieu: clean(o['SỐ PHIẾU CÂN'])};
  if (tab === 'HoSoRung_QC') return {cccd: baseCccd(o['Mã KH_CCCD']), hd: clean(o['Mã hợp đồng']), rung: '', phieu: ''};
  return {cccd: baseCccd(o['SoCCCD']), hd: clean(o['Số hợp đồng']), rung: clean(o['Mã rừng']), phieu: ''};
}

/* ===== Tọa độ ===== */
const VN = {lat: [8, 24], lng: [102, 110]};
function parseCoord(v, kind) {
  if (v === '' || v == null) return {ok: false, reason: 'trống'};
  if (typeof v === 'number') return checkRange(v, kind, false, v);
  const s = clean(v).toUpperCase();
  const dec = s.replace(',', '.');
  if (/^-?\d+(\.\d+)?$/.test(dec)) return checkRange(Number(dec), kind, false, v);
  // Độ thập phân kèm chữ bán cầu: 15.605254N, 108.104989E
  const h = /^(\d+(?:\.\d+)?)\s*([NSEW])$/.exec(dec);
  if (h) return checkRange((h[2] === 'S' || h[2] === 'W' ? -1 : 1) * Number(h[1]), kind, true, v);
  // Độ-phút-giây: 15.48.56.109N | 15°48'56.109"N | 15 48 56.109 N
  const m = /^(\d{1,3})[°.\s]+(\d{1,2})['′.\s]+(\d{1,2}(?:[.,]\d+)?)["″]?\s*([NSEW])?$/.exec(s);
  if (m && +m[2] < 60 && parseFloat(m[3].replace(',', '.')) < 60) {
    let d = +m[1] + +m[2] / 60 + parseFloat(m[3].replace(',', '.')) / 3600;
    if (m[4] === 'S' || m[4] === 'W') d = -d;
    return checkRange(Math.round(d * 1e6) / 1e6, kind, true, v);
  }
  return {ok: false, reason: 'không đọc được "' + s + '"'};
}
function checkRange(n, kind, converted, raw) {
  const [lo, hi] = VN[kind];
  if (!(n >= lo && n <= hi)) {
    const other = kind === 'lat' ? VN.lng : VN.lat;
    return {ok: false, value: n, reason: (n >= other[0] && n <= other[1] ? 'có thể nhầm cột vĩ độ/kinh độ' : 'ngoài phạm vi Việt Nam') + ' (' + raw + ')'};
  }
  return {ok: true, value: n, converted, raw: String(raw)};
}

/* ===== Biển số ===== */
const plateKey = v => require('./bks.js').khoa(clean(v));   // một quy tắc chuẩn hóa BKS (src/bks.js)
const isPlate = v => /^\d{2}[A-Z]{1,2}\d?\d{3,5}$/.test(plateKey(v));

/* ===== Lưu trữ trong SQLite ===== */
const MIGRATION = db => db.exec(`
  CREATE TABLE lookup_sets (id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, detail TEXT NOT NULL, loaded_at TEXT NOT NULL, counts TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE lookup_rows (set_id INTEGER NOT NULL REFERENCES lookup_sets(id) ON DELETE CASCADE, tab TEXT NOT NULL, row_no INTEGER NOT NULL,
    data TEXT NOT NULL, search TEXT NOT NULL, k_cccd TEXT NOT NULL, k_hd TEXT NOT NULL, k_rung TEXT NOT NULL, k_phieu TEXT NOT NULL);
  CREATE INDEX idx_lr_tab ON lookup_rows(set_id, tab);
  CREATE INDEX idx_lr_cccd ON lookup_rows(set_id, k_cccd);
  CREATE INDEX idx_lr_hd ON lookup_rows(set_id, k_hd);
  CREATE INDEX idx_lr_rung ON lookup_rows(set_id, k_rung);
  CREATE INDEX idx_lr_phieu ON lookup_rows(set_id, k_phieu);`);

/* ===== Tìm kiếm thông minh ===== */
const FIELD_ALIAS = {cccd: 'cccd', cmnd: 'cccd', hd: 'hd', hopdong: 'hd', rung: 'rung', marung: 'rung', phieu: 'phieu', sophieu: 'phieu', bien: 'bien', xe: 'bien', ten: 'ten', chu: 'ten', churung: 'ten', dc: 'dc', diachi: 'dc', tinhtrang: 'tinhtrang', tt: 'tinhtrang'};
function parseQuery(q) {
  const out = {terms: [], fields: [], not: []};
  const re = /(^|\s)(-)?(?:([a-z]+):(?=\S))?(?:"([^"]+)"|(\S+))/g; let m;
  let text = fold(q);
  if ((text.match(/"/g) || []).length % 2) { const i = text.lastIndexOf('"'); text = text.slice(0, i) + text.slice(i + 1); } // dấu ngoặc kép lẻ: bỏ dấu cuối
  text = text.replace(/(^|\s)([a-z]+):\s+(?=\S)/g, '$1$2:');                                                         // "hd: 101" = "hd:101"
  text = text.replace(/(^|\s)(\d{3,4})[ .-](\d{3,4})[ .-](\d{3,4})(?=\s|$)/g, (all, sp, a, b, c) => [9, 12].includes((a + b + c).length) ? sp + a + b + c : all); // CCCD (9 hoặc 12 số) gõ có dấu cách/chấm
  while ((m = re.exec(text))) {
    const neg = !!m[2], field = m[3] && FIELD_ALIAS[m[3]], val = (m[4] || m[5] || '').trim();
    let value = val, fname = field;
    if (m[3] && !field) { value = (m[3] + ':' + val); fname = null; } // "abc:xyz" không phải trường đã biết: coi như từ thường
    if (!value || /^-+$/.test(value)) continue;
    if (neg) { out.not.push(value); continue; }
    if (fname) { out.fields.push({f: fname, v: value, raw: m[3] + ':' + (m[4] ? '"' + value + '"' : value)}); continue; }
    if (/^(\d{9}|\d{12})$/.test(value)) out.fields.push({f: 'cccd', v: value, raw: value, auto: true});   // CMND 9 số hoặc CCCD 12 số
    else if (/^\d{10,11}$/.test(value)) out.fields.push({f: 'cccd', v: value.padStart(12, '0'), raw: value, auto: true}); // CCCD bị mất số 0 đầu
    else if (isPlate(value)) out.fields.push({f: 'bien', v: value, raw: value, auto: true});
    else out.terms.push({v: value, raw: m[4] ? '"' + value + '"' : value});
  }
  return out;
}
function viDate(v) { // dd/mm/yyyy hoặc yyyy-mm-dd -> yyyymmdd; 0 nếu không có thật
  const s = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? D.key(D.fromIso(s)) : D.key(s);
}
function normAdv(o) {
  const warns = [];
  const num = (v, label) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(',', '.')); if (isFinite(n)) return n; warns.push(label + ' “' + v + '” không phải số nên bị bỏ qua.'); return null; };
  const date = (v, label) => { if (v === '' || v == null) return 0; const d = viDate(v); if (!d) warns.push(label + ' “' + v + '” không đúng định dạng ngày (dd/mm/yyyy) nên bị bỏ qua.'); return d; };
  const a = {from: date(o.from, 'Ngày bắt đầu'), to: date(o.to, 'Ngày kết thúc'), minTan: num(o.minTan, 'Khối lượng tối thiểu'), maxTan: num(o.maxTan, 'Khối lượng tối đa'), status: fold(o.status || ''), onlyIssues: !!o.onlyIssues};
  if (a.from && a.to && a.from > a.to) warns.push('Ngày bắt đầu sau ngày kết thúc: không có phiếu cân nào thỏa.');
  if (a.minTan != null && a.maxTan != null && a.minTan > a.maxTan) warns.push('Khối lượng tối thiểu lớn hơn tối đa: không có phiếu cân nào thỏa.');
  Object.defineProperty(a, 'warns', {value: warns, enumerable: false});
  return a;
}
const hasAdv = a => !!(a.from || a.to || a.minTan != null || a.maxTan != null || a.status || a.onlyIssues);

/* Tóm tắt 1 dòng + cờ chất lượng dữ liệu */
function describe(tab, o) {
  const base = summary(tab, o), flags = [];
  if (tab === 'HoSoKeo_QC') {
    const tan = typeof o['Khối lượng (Tấn)'] === 'number' ? o['Khối lượng (Tấn)'] : null, kg = typeof o['KL hàng (KG)'] === 'number' ? o['KL hàng (KG)'] : null;
    base.kg = kg; base.dk = viDate(o['Ngày nhập']);
    base.tanNum = tan > 0 ? tan : kg > 0 ? Math.round(kg) / 1000 : null;
    if (!(base.tanNum > 0)) flags.push('Thiếu khối lượng');
    else if (tan > 0 && kg > 0 && Math.abs(kg / 1000 - tan) > 0.0005) flags.push('Lệch tấn–kg');
    if (!base.dk) flags.push(clean(o['Ngày nhập']) ? 'Ngày cân không có thật' : 'Thiếu ngày cân');
    if (base.bien && !isPlate(base.bien)) flags.push('Biển số là tên xe');
    if (!base.bien) flags.push('Thiếu biển số');
    if (!base.cccd) flags.push('Thiếu CCCD');
  } else if (tab === 'HoSoRung_QC') {
    base.tinhTrang = clean(o['Tình trạng Hợp đồng']);
    if (!NL.cccdHopLe(base.cccd)) flags.push('CCCD không đúng 9 hoặc 12 số');
    if (typeof o['HECTA'] !== 'number') flags.push('Thiếu diện tích');
  } else {
    const la = parseCoord(o['Latitude_Vĩ độ'], 'lat'), lo = parseCoord(o['Longtitude_Kinh độ'], 'lng');
    if (!(la.ok && lo.ok)) flags.push('Tọa độ không dùng được');
    if (!base.maRung) flags.push('Thiếu mã rừng');
  }
  base.flags = flags;
  return base;
}
const wordStart = (h, t) => (' ' + h).includes(' ' + t);
function fieldTexts(tab, d, f) {
  const k = f === 'ten' ? d.ten : f === 'cccd' ? d.cccd : f === 'hd' ? d.hd : f === 'rung' ? d.maRung : f === 'phieu' ? d.phieu : f === 'bien' ? d.bien : f === 'dc' ? d.diaChi : f === 'tinhtrang' ? d.tinhTrang : '';
  return k == null ? null : fold(k);
}
function termScore(d, t) { // điểm cho 1 từ khóa: khớp chính xác trường khóa > bắt đầu > đầu từ > chứa
  let best = 0;
  [['cccd', 5], ['hd', 4], ['maRung', 4], ['phieu', 4], ['bien', 4], ['ten', 3], ['diaChi', 1]].forEach(([k, w]) => {
    const h = fold(d[k] || ''); if (!h) return;
    const exactPlate = k === 'bien' && plateKey(h) === plateKey(t);
    const sc = (h === t || exactPlate) ? 10 : h.startsWith(t) ? 6 : wordStart(h, t) ? 4 : h.includes(t) ? 2 : 0;
    if (sc) best = Math.max(best, sc * w);
  });
  return best;
}

/* Gom các dòng tìm được theo hợp đồng (CCCD + mã hợp đồng) thành "cha"; dòng của 3 tab là các "con" của cha đó. Dòng không đủ khóa tự thành một cha riêng. */
function groupContracts(rows) {
  const m = new Map(), rank = {HoSoRung_QC: 0, ToaDoRung_QC: 1, HoSoKeo_QC: 2};
  rows.forEach(r => {
    const key = r.cccd && r.hd ? r.cccd + '|' + r.hd : r.tab + '#' + r.row;
    let g = m.get(key);
    if (!g) { g = {key, cccd: r.cccd || '', hd: r.hd || '', ten: '', diaChi: '', tinhTrang: '', hecta: null, rungs: [], phieu: 0, tan: 0, flags: 0, matched: {HoSoKeo_QC: 0, HoSoRung_QC: 0, ToaDoRung_QC: 0}, pick: null, score: 0}; m.set(key, g); }
    g.matched[r.tab]++;
    if (!g.ten && r.ten) g.ten = r.ten;
    if (r.tab === 'HoSoRung_QC') { g.tinhTrang = g.tinhTrang || r.tinhTrang || ''; if (g.hecta == null && typeof r.hecta === 'number') g.hecta = r.hecta; if (r.diaChi) g.diaChi = r.diaChi; }
    else if (!g.diaChi && r.diaChi) g.diaChi = r.diaChi;
    if (r.tab === 'ToaDoRung_QC' && r.maRung && !g.rungs.includes(r.maRung)) g.rungs.push(r.maRung);
    if (r.tab === 'HoSoKeo_QC') { g.phieu++; g.tan = Math.round((g.tan + (r.tanNum || 0)) * 1000) / 1000; }
    if (r.flags && r.flags.length) g.flags++;
    if (!g.pick || rank[r.tab] < rank[g.pick.tab]) g.pick = {tab: r.tab, row: r.row};
    if ((r.score || 0) > g.score) g.score = r.score;
  });
  return Array.from(m.values());
}

function runSearch(db, setId, pq, tab, adv, sort, limit, group) {
  const conds = [], args = [setId];
  const esc = t => '%' + t.replace(/[\\%_]/g, m => '\\' + m) + '%';
  pq.terms.forEach(t => { conds.push("search LIKE ? ESCAPE '\\'"); args.push(esc(t.v)); });
  pq.fields.forEach(f => { if (f.f !== 'bien' && f.f !== 'tinhtrang') { conds.push("search LIKE ? ESCAPE '\\'"); args.push(esc(f.v)); } });
  pq.not.forEach(t => { conds.push("search NOT LIKE ? ESCAPE '\\'"); args.push(esc(t)); });
  const needJs = !!group || pq.fields.length || hasAdv(adv) || (sort && sort !== 'relevance') || pq.terms.length || pq.not.length;
  const where = 'set_id=?' + (conds.length ? ' AND ' + conds.join(' AND ') : '');
  const empty = {tab: {}, status: {}, issues: 0};
  // Đường nhanh: không từ khóa, không bộ lọc -> đếm bằng SQL, chỉ đọc số dòng cần hiển thị
  if (!needJs) {
    const facetTab = {}; db.prepare('SELECT tab, COUNT(*) c FROM lookup_rows WHERE set_id=? GROUP BY tab').all(setId).forEach(r => { facetTab[r.tab] = r.c; });
    const total = tab && TABS[tab] ? (facetTab[tab] || 0) : Object.values(facetTab).reduce((x, y) => x + y, 0);
    const rows = limit ? db.prepare('SELECT tab, row_no, data FROM lookup_rows WHERE set_id=?' + (tab && TABS[tab] ? ' AND tab=?' : '') + ' ORDER BY tab, row_no LIMIT ' + limit).all(...(tab && TABS[tab] ? [setId, tab] : [setId]))
      .map(r => ({tab: r.tab, row: r.row_no, ...describe(r.tab, JSON.parse(r.data))})) : [];
    return {rows, total, facets: {tab: facetTab, status: {}, issues: 0}, stats: {phieu: 0, tan: 0}, relax: [], fast: true};
  }
  const raw = db.prepare('SELECT tab, row_no, data FROM lookup_rows WHERE ' + where).all(...args);
  const hits = [];
  for (const r of raw) {
    const d = describe(r.tab, JSON.parse(r.data));
    let score = r.tab === 'HoSoRung_QC' ? 3 : r.tab === 'ToaDoRung_QC' ? 1 : 0, ok = true;
    for (const t of pq.terms) { const sc = termScore(d, t.v); score += sc; }
    for (const f of pq.fields) {
      if (f.f === 'tinhtrang' && r.tab !== 'HoSoRung_QC') { ok = false; break; }
      if ((f.f === 'bien' || f.f === 'phieu') && r.tab !== 'HoSoKeo_QC') { ok = false; break; }
      if (f.f === 'rung' && r.tab === 'HoSoKeo_QC') { ok = false; break; }
      const h = fieldTexts(r.tab, d, f.f);
      if (!h) { ok = false; break; }
      const match = f.f === 'bien' ? plateKey(h).includes(plateKey(f.v)) : h.includes(f.v);
      if (!match) { ok = false; break; }
      score += (h === f.v || (f.f === 'bien' && plateKey(h) === plateKey(f.v))) ? 60 : 30;
    }
    if (!ok) continue;
    // Từ khóa trong SQL đã khớp cột tìm kiếm; từ không khớp trường nào vẫn hợp lệ (ví dụ cột phụ) nên không loại.
    if ((adv.from || adv.to || adv.minTan != null || adv.maxTan != null) && r.tab !== 'HoSoKeo_QC') continue;
    if (r.tab === 'HoSoKeo_QC') {
      if (adv.from && !(d.dk >= adv.from)) continue;
      if (adv.to && !(d.dk && d.dk <= adv.to)) continue;
      if (adv.minTan != null && !(d.tanNum != null && d.tanNum >= adv.minTan)) continue;
      if (adv.maxTan != null && !(d.tanNum != null && d.tanNum <= adv.maxTan)) continue;
    }
    hits.push({tab: r.tab, row: r.row_no, score, ...d});
  }
  const passStatus = h => !adv.status || (h.tab === 'HoSoRung_QC' && fold(h.tinhTrang) === adv.status);
  const passIssue = h => !adv.onlyIssues || h.flags.length > 0;
  const passTab = h => !tab || h.tab === tab;
  const facets = {tab: {}, status: {}, issues: 0};
  hits.forEach(h => {
    if (passStatus(h) && passIssue(h)) facets.tab[h.tab] = (facets.tab[h.tab] || 0) + 1;
    if (passTab(h) && passIssue(h) && h.tab === 'HoSoRung_QC' && h.tinhTrang) facets.status[h.tinhTrang] = (facets.status[h.tinhTrang] || 0) + 1;
    if (passTab(h) && passStatus(h) && h.flags.length) facets.issues++;
  });
  const out = hits.filter(h => passTab(h) && passStatus(h) && passIssue(h));
  const cmp = {
    relevance: (x, y) => y.score - x.score || (x.tab < y.tab ? -1 : x.tab > y.tab ? 1 : 0) || x.row - y.row,
    ngay: (x, y) => (y.dk || 0) - (x.dk || 0) || x.row - y.row,
    tan: (x, y) => (y.tanNum || 0) - (x.tanNum || 0) || x.row - y.row,
    ten: (x, y) => String(x.ten).localeCompare(String(y.ten), 'vi') || x.row - y.row
  }[sort] || null;
  if (cmp) out.sort(cmp);
  const keo = out.filter(h => h.tab === 'HoSoKeo_QC');
  const stats = {phieu: keo.length, tan: Math.round(keo.reduce((s, h) => s + (h.tanNum || 0), 0) * 1000) / 1000};
  const rows = (limit ? out.slice(0, limit) : []).map(h => { const {score, dk, tanNum, ...rest} = h; return {...rest, tanNum, dk, score}; });
  const res = {rows, total: out.length, facets: facets.tab && facets, stats, relax: []};
  if (group === 'contract') { const gs = groupContracts(out); res.groupTotal = gs.length; res.groups = limit ? gs.slice(0, limit) : []; res.rows = []; }
  return res;
}

/* File Excel MẪU cho bản tra cứu: trang HUONG_DAN + ba tab tên chuẩn HoSoKeo, HoSoRung, ToaDoRung chỉ có dòng tiêu đề (các cột bắt buộc; có thể thêm cột, đổi thứ tự).
 * Các cột mã/CCCD/số phiếu định dạng văn bản để giữ số 0 đầu. Không chứa dữ liệu thật. Trả Buffer .xlsx. */
function buildTemplate(version) {
  const wb = XLSX.utils.book_new();
  const guide = [['MẪU BẢN TRA CỨU HAKQN' + (version ? ' (phần mềm ' + version + ')' : '')], [''],
    ['Ba tab chuẩn (tên không phân biệt chữ hoa/thường): ' + STD_NAMES.join(', ') + '. Tên cũ có hậu tố _QC (HoSoKeo_QC…) vẫn được nhận.'],
    ['HoSoKeo: phiếu cân và khối lượng. HoSoRung: chủ rừng, thông tin rừng, hợp đồng. ToaDoRung: mã rừng, tọa độ, diện tích, giấy tờ nguồn gốc.'],
    ['Phần mềm nhận cột theo TIÊU ĐỀ (dòng 1): được đổi thứ tự cột và thêm cột; không được sửa hoặc xóa tiêu đề của cột bắt buộc tối thiểu (' + TAB_NAMES.map(r => STD[r] + ': ' + TABS[r].min.join(', ') + (TABS[r].anyOf ? ', một trong ' + TABS[r].anyOf[0].join(' / ') : '')).join('; ') + '). Các cột còn lại của file mẫu là cột ưu tiên/kiểm tra: thiếu thì ô đó coi như trống.'],
    ['Tab đặt tên khác hẳn nhưng đủ cột bắt buộc được đề xuất để bạn xác nhận; có nhiều tab phù hợp thì bạn chọn. Bản tra cứu chỉ được thay khi cả ba tab đã xác định và đọc đúng.'],
    ['Phần mềm chỉ ĐỌC bảng tính, không ghi vào Google Sheets.'], [''], ['Cột của file mẫu (đầy đủ) của từng tab:']];
  TAB_NAMES.forEach(r => guide.push([STD[r] + ': ' + allCols(r).join(' | ') + (TABS[r].anyOf ? '   (cần ít nhất một trong hai cột ' + TABS[r].anyOf[0].join(' / ') + ')' : '')]));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(guide), 'HUONG_DAN');
  TAB_NAMES.forEach(r => {
    const ws = XLSX.utils.aoa_to_sheet([allCols(r)]);
    ws['!cols'] = allCols(r).map(h => ({wch: Math.max(14, Math.min(34, h.length + 4))}));
    ws['!autofilter'] = {ref: XLSX.utils.encode_range({s: {r: 0, c: 0}, e: {r: 0, c: allCols(r).length - 1}})};
    // cột văn bản: định dạng @ cho 1000 dòng đầu để giữ số 0 đầu khi dán/nhập
    allCols(r).forEach((h, c) => { if (TABS[r].text.includes(h)) for (let i = 1; i <= 1000; i++) ws[XLSX.utils.encode_cell({r: i, c})] = {t: 's', v: '', z: '@'}; });
    ws['!ref'] = XLSX.utils.encode_range({s: {r: 0, c: 0}, e: {r: 1000, c: allCols(r).length - 1}});
    XLSX.utils.book_append_sheet(wb, ws, STD[r]);
  });
  return XLSX.write(wb, {type: 'buffer', bookType: 'xlsx'});
}

class Lookup {
  constructor(store) { this.db = store.db; }

  setMeta(k, v) { this.db.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('lk:' + k, JSON.stringify(v)); }
  getMeta(k) { const r = this.db.prepare('SELECT value FROM meta WHERE key=?').get('lk:' + k); return r ? JSON.parse(r.value) : null; }
  activeSet() { return this.db.prepare('SELECT * FROM lookup_sets WHERE active=1 ORDER BY id DESC LIMIT 1').get() || null; }

  status() {
    const a = this.activeSet();
    return {active: a ? {source: a.source, detail: a.detail, loadedAt: a.loaded_at, counts: JSON.parse(a.counts)} : null, last: this.getMeta('lastAttempt')};
  }

  /* Nạp workbook: chỉ thay bản đang dùng khi cả ba vai trò đã xác định và đọc + kiểm tra thành công. Lỗi thì giữ bản cũ (và mốc cập nhật thành công cũ).
   * opts.sheetKey: định danh bảng tính (ID Google hoặc 'excel:tên file') để nhớ ánh xạ vai trò → tab; opts.choices: tab người dùng đã chọn.
   * Cần người dùng quyết định: trả {ok: false, pending, sheets} và KHÔNG đổi gì (kể cả bản ghi “lần cập nhật gần nhất”). */
  load(buf, source, detail, opts = {}) {
    const at = new Date().toISOString(), key = opts.sheetKey || '';
    const saved = (key && (this.getMeta('tabmap') || {})[key]) || {};
    let parsed;
    try { parsed = parseWorkbook(buf, {saved, choices: opts.choices || {}}); } catch (e) { parsed = {errors: ['Không đọc được file: ' + e.message]}; }
    if (parsed.pending) return {ok: false, pending: parsed.pending, conflicts: parsed.conflicts || [], sheets: parsed.sheets, notes: parsed.notes || [], status: this.status()};
    if (parsed.errors.length) {
      this.setMeta('lastAttempt', {at, source, detail, ok: false, error: parsed.errors.join('; ')});
      return {ok: false, errors: parsed.errors, status: this.status()};
    }
    const counts = {}; TAB_NAMES.forEach(t => { counts[t] = parsed.tabs[t].length; });
    const ins = this.db.prepare('INSERT INTO lookup_rows(set_id,tab,row_no,data,search,k_cccd,k_hd,k_rung,k_phieu) VALUES(?,?,?,?,?,?,?,?,?)');
    this.db.transaction(() => {
      const id = this.db.prepare('INSERT INTO lookup_sets(source,detail,loaded_at,counts,active) VALUES(?,?,?,?,0)').run(source, detail, at, JSON.stringify(counts)).lastInsertRowid;
      TAB_NAMES.forEach(t => parsed.tabs[t].forEach(o => {
        const k = keysOf(t, o);
        const search = fold(TABS[t].search.map(h => o[h]).join(' | ') + ' | ' + k.cccd);
        ins.run(id, t, o._row, JSON.stringify(o), search, k.cccd, k.hd, k.rung, k.phieu);
      }));
      this.db.prepare('DELETE FROM lookup_sets WHERE id<>?').run(id);
      this.db.prepare('UPDATE lookup_sets SET active=1 WHERE id=?').run(id);
      this._hdKs = null;
      this._hdRowsCache = null;
      if (key) { const tm = this.getMeta('tabmap') || {}; tm[key] = parsed.picks; this.setMeta('tabmap', tm); }   // ghi nhớ ánh xạ sau khi đã kiểm tra cấu trúc
    })();
    this.setMeta('lastAttempt', {at, source, detail, ok: true, notes: parsed.notes || [], picks: parsed.picks});
    return {ok: true, counts, notes: parsed.notes || [], picks: parsed.picks, status: this.status()};
  }

  failAttempt(source, detail, error) {
    this.setMeta('lastAttempt', {at: new Date().toISOString(), source, detail, ok: false, error});
    return {ok: false, errors: [error], status: this.status()};
  }

  rows(where, args) {
    const a = this.activeSet(); if (!a) return [];
    /* KHÔNG ORDER BY trong SQL: có ORDER BY tab,row_no thì SQLite chọn idx_lr_tab (quét cả bản) thay vì idx_lr_hd/cccd → mỗi lần tra O(N). Sắp xếp trong JS. */
    return this.db.prepare('SELECT tab, row_no, data FROM lookup_rows WHERE set_id=? AND ' + where).all(a.id, ...args)
      .sort((x, y) => (x.tab < y.tab ? -1 : x.tab > y.tab ? 1 : x.row_no - y.row_no)).map(r => Object.assign(JSON.parse(r.data), {_tab: r.tab, _row: r.row_no}));
  }

  /* Tìm kiếm thông minh.
   * q: từ khóa (không phân biệt dấu). Cú pháp: nhiều từ = phải có đủ; "cụm từ"; -từ loại trừ; trường:giá trị
   *    (cccd: hd: rung: phieu: bien: ten: dc: tinhtrang:); số 9 hoặc 12 chữ số tự nhận là CCCD, biển số tự nhận là biển số.
   * opts: {limit, from, to (ngày cân), minTan, maxTan, status (tình trạng hợp đồng), onlyIssues, sort: relevance|ngay|tan|ten}
   * Trả về {rows, total, facets:{tab,status,issues}, stats:{phieu,tan}, relax:[...]}. */
  search(q, tab, opts) {
    if (typeof opts === 'number') opts = {limit: opts};
    opts = opts || {};
    const a = this.activeSet(); if (!a) return {rows: [], total: 0, facets: {tab: {}, status: {}, issues: 0}, stats: {phieu: 0, tan: 0}, relax: []};
    const pq = parseQuery(q);
    const adv = normAdv(opts);
    const res = runSearch(this.db, a.id, pq, tab, adv, opts.sort || 'relevance', +opts.limit > 0 ? +opts.limit | 0 : 300, opts.group);
    res.warns = adv.warns.slice();
    if (!res.total && !opts._noRelax) {
      const parts = [...pq.terms, ...pq.fields.map(f => ({raw: f.raw}))];
      if (parts.length >= 2 || (parts.length === 1 && (pq.not.length || hasAdv(adv) || tab))) {
        const tries = [];
        parts.forEach((p, i) => {
          const rest = parts.filter((_, j) => j !== i).map(x => x.raw).concat(pq.not.map(n => '-' + n)).join(' ');
          const r = runSearch(this.db, a.id, parseQuery(rest), tab, adv, 'relevance', 0);
          if (r.total) tries.push({drop: p.raw, q: rest, total: r.total});
        });
        tries.sort((x, y) => x.total - y.total); // ít kết quả nhất = còn sát ý tìm nhất
        res.relax = tries.slice(0, 3);
        if (!tries.length && (tab || hasAdv(adv))) {
          const r = runSearch(this.db, a.id, pq, '', {}, 'relevance', 0);
          if (r.total) res.relax = [{drop: 'bộ lọc', q, total: r.total, clearFilters: true}];
        }
      }
    }
    return res;
  }

  /* Dựng các kết quả (mỗi kết quả = 1 rừng đề xuất) từ 1 dòng tìm được */
  candidates(tab, row) {
    const hit = this.rows('tab=? AND row_no=?', [tab, row])[0];
    if (!hit) return {ok: false, error: 'Không tìm thấy dòng ' + row + ' của tab ' + tab + ' trong bản tra cứu.'};
    const k = keysOf(tab, hit);
    if (!k.cccd) return {ok: false, error: 'Dòng ' + row + ' (' + tab + ') không có CCCD / mã khách hàng nên không xác định được chủ rừng.'};
    if (!k.hd && tab !== 'ToaDoRung_QC') return {ok: false, error: 'Dòng ' + row + ' (' + tab + ') không có mã hợp đồng.'};
    return {ok: true, hit: {tab, row}, ...this.build(k.cccd, k.hd, tab === 'ToaDoRung_QC' ? k.rung : '')};
  }

  /* Đối chiếu ba tab của bản tra cứu đang dùng, nối theo CCCD + mã hợp đồng (cùng quy tắc với “Chọn”), và xuống CẤP LÔ khi hợp đồng có nhiều lô (nhiều “Mã rừng” ở ToaDoRung):
   *  - rungThieuToaDo: từng lô (hoặc cả hợp đồng nếu chưa có dòng tọa độ nào) thiếu tọa độ (kind 'thieu') hoặc có dòng nhưng tọa độ sai (kind 'sai'); dòng ToaDoRung không ghi Mã rừng (kind 'thieuMa');
   *  - toaDoThieuHoSoRung: dòng ToaDoRung mà HoSoRung không có hồ sơ rừng tương ứng;
   *  - phieuThieuHoSoRung: phiếu cân HoSoKeo mà HoSoRung không có hồ sơ rừng (gộp theo chủ rừng + hợp đồng, kèm gợi ý);
   *  - phieuChuaXacDinhLo: hợp đồng có từ 2 lô trở lên mà phiếu cân không ghi mã lô: KHÔNG tự gán, nêu tab, dòng, mã hợp đồng và các lô có thể;
   *  - rungChuaCoPhieu: lô chưa có phiếu cân (chỉ khi hợp đồng một lô, hoặc hợp đồng nhiều lô mà không có phiếu nào). */
  audit() {
    const a = this.activeSet(); if (!a) return {ok: false, noData: true};
    const T = {HoSoRung_QC: new Map(), ToaDoRung_QC: new Map(), HoSoKeo_QC: new Map()}, byCccd = new Map();
    this.rows('1=1', []).forEach(r => {
      const m = T[r._tab]; if (!m) return; const k = keysOf(r._tab, r), key = k.cccd + '|' + k.hd;
      if (!m.has(key)) m.set(key, []); m.get(key).push(r);
      if (r._tab === 'HoSoRung_QC' && k.cccd) { if (!byCccd.has(k.cccd)) byCccd.set(k.cccd, new Set()); byCccd.get(k.cccd).add(k.hd); }
    });
    const nameOf = (tab, r) => stripSuffix(tab === 'ToaDoRung_QC' ? r['HoVaTenChuRung'] : r['Họ và tên chủ rừng']);
    const ton = r => typeof r['Khối lượng (Tấn)'] === 'number' && r['Khối lượng (Tấn)'] > 0 ? r['Khối lượng (Tấn)'] : (typeof r['KL hàng (KG)'] === 'number' && r['KL hàng (KG)'] > 0 ? r['KL hàng (KG)'] / 1000 : 0);
    const round3 = x => Math.round(x * 1000) / 1000, split = key => { const i = key.indexOf('|'); return [key.slice(0, i), key.slice(i + 1)]; };
    const out = {ok: true, setId: a.id, loadedAt: a.loaded_at || '', counts: {HoSoRung: 0, ToaDoRung: 0, HoSoKeo: 0}, rungThieuToaDo: [], toaDoThieuHoSoRung: [], phieuThieuHoSoRung: [], phieuChuaXacDinhLo: [], rungChuaCoPhieu: []};
    T.HoSoRung_QC.forEach(v => { out.counts.HoSoRung += v.length; }); T.ToaDoRung_QC.forEach(v => { out.counts.ToaDoRung += v.length; }); T.HoSoKeo_QC.forEach(v => { out.counts.HoSoKeo += v.length; });
    const coord = r => { const la = parseCoord(r['Latitude_Vĩ độ'], 'lat'), lo = parseCoord(r['Longtitude_Kinh độ'], 'lng'); return la.ok && lo.ok ? null : {row: r._row, why: (la.ok ? '' : 'vĩ độ ' + la.reason) + (la.ok || lo.ok ? '' : '; ') + (lo.ok ? '' : 'kinh độ ' + lo.reason)}; };
    T.HoSoRung_QC.forEach((rows, key) => {
      const [cccd, hd] = split(key), R = rows[0], base = {cccd, hd, ten: nameOf('HoSoRung_QC', R), diaChi: dedupe(R['ĐỊA CHỈ RỪNG']), dong: R._row, tinhTrang: clean(R['Tình trạng Hợp đồng'])};
      const td = T.ToaDoRung_QC.get(key) || [], byCode = new Map(); td.forEach(r => { const c = clean(r['Mã rừng']); if (!byCode.has(c)) byCode.set(c, []); byCode.get(c).push(r); });
      const codes = [...byCode.keys()].filter(Boolean), nLo = codes.length;
      if (!td.length) out.rungThieuToaDo.push({...base, maRung: '', kind: 'thieu', soDongToaDo: 0, soLo: 0, lyDo: 'ToaDoRung không có dòng nào của chủ rừng và hợp đồng này'});
      byCode.forEach((rs, code) => {
        const bad = rs.map(coord);
        if (!code) { out.rungThieuToaDo.push({...base, maRung: '', kind: 'thieuMa', soDongToaDo: rs.length, soLo: nLo, lyDo: 'Dòng ToaDoRung ' + rs.map(r => r._row).join(', ') + ' không ghi Mã rừng nên không biết thuộc lô nào'}); return; }
        if (bad.every(Boolean)) out.rungThieuToaDo.push({...base, maRung: code, kind: 'sai', soDongToaDo: rs.length, soLo: nLo, lyDo: 'Lô ' + code + ': có ' + rs.length + ' dòng ToaDoRung nhưng tọa độ không dùng được (dòng ' + bad.map(b => b.row).join(', ') + '): ' + bad[0].why});
      });
      const keo = T.HoSoKeo_QC.get(key) || [];
      if (nLo > 1 && keo.length) out.phieuChuaXacDinhLo.push({cccd, hd, ten: base.ten, loCoThe: codes.join(', '), soLo: nLo, soPhieu: keo.length, tan: round3(keo.reduce((t, r) => t + ton(r), 0)), tab: 'HoSoKeo_QC', dongKeo: keo.slice(0, 8).map(r => r._row).join(', ') + (keo.length > 8 ? ', …' : ''), vd: keo.slice(0, 5).map(r => clean(r['SỐ PHIẾU CÂN'])).join(', '),
        lyDo: 'Chưa xác định được lô: hợp đồng ' + hd + ' có ' + nLo + ' lô (' + codes.join(', ') + ') nhưng phiếu cân không ghi mã lô'});
      if (!keo.length) {   // lô chưa có phiếu: hợp đồng một lô thì rõ ràng; nhiều lô mà không có phiếu nào thì liệt kê từng lô
        if (nLo <= 1) out.rungChuaCoPhieu.push({...base, maRung: codes[0] || ''}); else codes.forEach(c => out.rungChuaCoPhieu.push({...base, maRung: c}));
      }
    });
    T.ToaDoRung_QC.forEach((rows, key) => {
      if (T.HoSoRung_QC.has(key)) return; const [cccd, hd] = split(key), R = rows[0];
      out.toaDoThieuHoSoRung.push({cccd, hd, ten: nameOf('ToaDoRung_QC', R), maRung: [...new Set(rows.map(r => clean(r['Mã rừng'])).filter(Boolean))].join(', '), soDongToaDo: rows.length, dong: R._row, goiY: byCccd.has(cccd) ? 'cùng CCCD có hợp đồng ' + [...byCccd.get(cccd)].join(', ') + ' ở HoSoRung' : ''});
    });
    T.HoSoKeo_QC.forEach((rows, key) => {
      if (T.HoSoRung_QC.has(key)) return; const [cccd, hd] = split(key), ngay = rows.map(r => r['Ngày nhập']).filter(v => D.isValid(v)).sort((x, y) => D.parse(x).key - D.parse(y).key);
      out.phieuThieuHoSoRung.push({cccd, hd, ten: nameOf('HoSoKeo_QC', rows[0]), soPhieu: rows.length, tan: round3(rows.reduce((t, r) => t + ton(r), 0)), tuNgay: ngay[0] || '', denNgay: ngay[ngay.length - 1] || '', vd: rows.slice(0, 5).map(r => clean(r['SỐ PHIẾU CÂN'])).join(', '), dong: rows[0]._row,
        goiY: byCccd.has(cccd) ? 'cùng CCCD có hợp đồng ' + [...byCccd.get(cccd)].join(', ') + ' ở HoSoRung (kiểm tra mã hợp đồng trên phiếu)' : 'CCCD này chưa có trong HoSoRung'});
    });
    const by = (x, y) => String(x.ten).localeCompare(String(y.ten), 'vi') || String(x.hd).localeCompare(String(y.hd)) || String(x.maRung || '').localeCompare(String(y.maRung || ''));
    ['rungThieuToaDo', 'toaDoThieuHoSoRung', 'phieuThieuHoSoRung', 'phieuChuaXacDinhLo', 'rungChuaCoPhieu'].forEach(k => out[k].sort(by));
    return out;
  }

  /* Đọc ba tab theo MÃ HỢP ĐỒNG đã chuẩn hóa (HOA, gọn khoảng trắng) mà KHÔNG cần migration: k_hd lưu nguyên văn nên chọn các giá trị k_hd phân biệt rồi so chuẩn hóa trong JS, truy vấn tiếp theo vẫn dùng idx_lr_hd. */
  hdRows(hd) {
    const a = this.activeSet(), none = {rung: [], toado: [], keo: []}; if (!a) return none;
    if (!this._hdRowsCache || this._hdRowsCache.setId !== a.id) this._hdRowsCache = {setId: a.id, map: new Map()};
    if (this._hdRowsCache.map.has(hd)) return this._hdRowsCache.map.get(hd);
    if (!this._hdKs || this._hdKs.setId !== a.id) {   // đệm theo set_id (AUTOINCREMENT nên không tái dùng); load() cũng xóa đệm. Chỉ mục Map<normHd, [k_hd thô]> dựng một lần: tra O(1), không lọc tuyến tính mỗi lần buildHd
      const idx = new Map();
      this.db.prepare("SELECT DISTINCT k_hd FROM lookup_rows WHERE set_id=? AND k_hd<>''").all(a.id).forEach(r => { const n = normHd(r.k_hd); if (!idx.has(n)) idx.set(n, []); idx.get(n).push(r.k_hd); });
      this._hdKs = {setId: a.id, idx};
      this._stmtHd1 = null;
    }
    const ks = this._hdKs.idx.get(hd) || [];
    if (!ks.length) { this._hdRowsCache.map.set(hd, none); return none; }
    let raw;
    if (ks.length === 1) {
      if (!this._stmtHd1) this._stmtHd1 = this.db.prepare('SELECT tab, row_no, data FROM lookup_rows WHERE set_id=? AND k_hd=?');
      raw = this._stmtHd1.all(a.id, ks[0]);
    } else {
      raw = this.db.prepare('SELECT tab, row_no, data FROM lookup_rows WHERE set_id=? AND k_hd IN (' + ks.map(() => '?').join(',') + ')').all(a.id, ...ks);
    }
    const all = raw.sort((x, y) => (x.tab < y.tab ? -1 : x.tab > y.tab ? 1 : x.row_no - y.row_no)).map(r => Object.assign(JSON.parse(r.data), {_tab: r.tab, _row: r.row_no}));
    const result = {rung: all.filter(r => r._tab === 'HoSoRung_QC'), toado: all.filter(r => r._tab === 'ToaDoRung_QC'), keo: all.filter(r => r._tab === 'HoSoKeo_QC')};
    this._hdRowsCache.map.set(hd, result);
    return result;
  }

  /* Tra cứu theo MÃ HỢP ĐỒNG (S1, QĐ1, QĐ4, QĐ10). Nhiều CCCD là CẢNH BÁO NẶNG (canhBaoNang), không phải lỗi. */
  buildHd(raw, light) {
    const hd = normHd(raw);
    if (!this.activeSet()) return {ok: false, hd, error: 'Chưa có bản tra cứu: hãy cập nhật dữ liệu Google Sheets hoặc mở file Excel.'};
    if (!hd) return {ok: false, hd, error: 'Mã hợp đồng trống.'};
    const {rung: Rg, toado: Td, keo: Ke} = this.hdRows(hd);
    if (!Rg.length && !Td.length && !Ke.length) return {ok: false, hd, error: 'Không có dòng nào của mã hợp đồng ' + hd + ' trong bản tra cứu.'};
    if (light) {
      const warns = [], notes = [], cKey = (tab, r) => { const c = keysOf(tab, r).cccd; return c ? (NL.cccdSo(c) || c) : ''; };
      const shown = new Map();
      Rg.forEach(r => { const k = cKey('HoSoRung_QC', r); if (k && !shown.has(k)) shown.set(k, keysOf('HoSoRung_QC', r).cccd); });
      let cccdList = [...shown.values()].sort(); const keys = new Set(shown.keys());
      const extra = new Map();
      if (!keys.size) [['ToaDoRung_QC', Td], ['HoSoKeo_QC', Ke]].forEach(([tab, rows]) => rows.forEach(r => { const k = cKey(tab, r); if (k && !extra.has(k)) extra.set(k, keysOf(tab, r).cccd); }));
      const noRung = !keys.size && extra.size > 1;
      if (noRung) cccdList = [...extra.values()].sort();
      const nhieuCccd = cccdList.length > 1 || extra.size > 1;
      const canhBaoNang = nhieuCccd ? [{ma: 'nhieu-cccd', cccd: cccdList.slice()}] : [];
      const lech = [], lechKeo = new Set();
      [['HoSoKeo_QC', Ke], ['ToaDoRung_QC', Td]].forEach(([tab, rows]) => rows.forEach(r => {
        const k = cKey(tab, r);
        if (k && keys.size && !keys.has(k)) { lech.push({tab: roleLabel(tab), row: r._row, cccd: keysOf(tab, r).cccd}); if (tab === 'HoSoKeo_QC') lechKeo.add(r._row); }
      }));
      const byCode = new Map();
      Td.forEach(r => { const code = clean(r['Mã rừng']); if (code) { if (!byCode.has(code)) byCode.set(code, []); byCode.get(code).push(r); } });
      const usedCode = new Set(), forests = [];
      Rg.forEach(R => {
        const hecta = typeof R['HECTA'] === 'number' ? R['HECTA'] : null;
        const dinhMuc = typeof R['Định mức tấn/Ha'] === 'number' ? R['Định mức tấn/Ha'] : null;
        let code = '', match = null;
        for (const [c, rows] of byCode) {
          if (usedCode.has(c)) continue;
          const m2 = rows.map(x => x['DienTich_m2']).find(v => typeof v === 'number' && v > 0);
          if (hecta != null && m2 != null && Math.abs(hecta - m2 / 10000) / (m2 / 10000) <= 0.005 + 1e-9) { code = c; match = rows; break; }
        }
        if (!code) {
          for (const [c, rows] of byCode) { if (!usedCode.has(c)) { code = c; match = rows; break; } }
        }
        if (code) usedCode.add(code);
        const duKienKg = hecta != null && dinhMuc != null && hecta > 0 && dinhMuc > 0 ? Math.round(hecta * dinhMuc * 1000) : null;
        const gps = (match || []).map(r => {
          const la = parseCoord(r['Latitude_Vĩ độ'], 'lat'), lo = parseCoord(r['Longtitude_Kinh độ'], 'lng');
          return {ok: la.ok && lo.ok};
        });
        forests.push({dong: R._row, maRung: code, duKienKg, ghepTam: false, gps});
      });
      byCode.forEach((rows, code) => { if (!usedCode.has(code)) forests.push({dong: null, maRung: code, duKienKg: null, ghepTam: false, gps: rows.map(r => { const la = parseCoord(r['Latitude_Vĩ độ'], 'lat'), lo = parseCoord(r['Longtitude_Kinh độ'], 'lng'); return {ok: la.ok && lo.ok}; })}); });
      if (nhieuCccd) warns.push('thuộc ' + cccdList.length + ' CCCD khác nhau');
      const primary = (noRung ? '' : cccdList[0]) || Td.map(r => keysOf('ToaDoRung_QC', r).cccd).find(Boolean) || Ke.map(r => keysOf('HoSoKeo_QC', r).cccd).find(Boolean) || '';
      const pk = primary ? (NL.cccdSo(primary) || primary) : '';
      const pick = (tab, rows) => rows.find(r => { const k = keysOf(tab, r).cccd; return pk && (NL.cccdSo(k) || k) === pk; }) || rows[0] || null;
      const R0 = pick('HoSoRung_QC', Rg), T0 = pick('ToaDoRung_QC', Td), K0 = pick('HoSoKeo_QC', Ke);
      const owner = ownerOf(primary, R0, T0, K0);
      const phieu = Ke.map(r => Object.assign(phieuOf(r, true), {lechCccd: lechKeo.has(r._row)}));
      return {ok: true, hd, cccd: primary, cccdList, nhieuCccd, canhBaoNang, lech, owner, forests, phieu, others: [], warns, notes};
    }
    const warns = [], notes = [];
    const cKey = (tab, r) => { const c = keysOf(tab, r).cccd; return c ? (NL.cccdSo(c) || c) : ''; };   // chỉ so chữ số, KHÔNG bù số 0 (CMND 9 ≠ CCCD 12)
    const shown = new Map();
    Rg.forEach(r => { const k = cKey('HoSoRung_QC', r); if (k && !shown.has(k)) shown.set(k, keysOf('HoSoRung_QC', r).cccd); });
    let cccdList = [...shown.values()].sort(); const keys = new Set(shown.keys());
    const extra = new Map();   // không có HoSoRung: lấy CCCD từ ToaDoRung/HoSoKeo (hợp đồng không rõ chủ)
    if (!keys.size) [['ToaDoRung_QC', Td], ['HoSoKeo_QC', Ke]].forEach(([tab, rows]) => rows.forEach(r => { const k = cKey(tab, r); if (k && !extra.has(k)) extra.set(k, keysOf(tab, r).cccd); }));
    const nhieuCccd = cccdList.length > 1 || extra.size > 1, noRung = !keys.size && extra.size > 1;
    if (noRung) cccdList = [...extra.values()].sort();
    const canhBaoNang = nhieuCccd ? [{ma: 'nhieu-cccd', cccd: cccdList.slice(), dong: noRung ? [...Td.map(r => r._row), ...Ke.map(r => r._row)] : Rg.filter(r => cKey('HoSoRung_QC', r)).map(r => r._row)}] : [];
    if (noRung) warns.push('Mã hợp đồng ' + hd + ' không có HoSoRung nhưng thuộc ' + cccdList.length + ' CCCD khác nhau ở ToaDoRung/HoSoKeo (' + cccdList.map(maskCccd).join(', ') + '): cảnh báo nặng, cần xác nhận hai lần trước khi cập nhật.');
    else if (nhieuCccd) warns.push('Mã hợp đồng ' + hd + ' thuộc ' + cccdList.length + ' CCCD khác nhau ở HoSoRung (' + cccdList.map(maskCccd).join(', ') + ', dòng ' + canhBaoNang[0].dong.join(', ') + '): cảnh báo nặng, cần xác nhận hai lần trước khi cập nhật.');
    const lech = [], lechKeo = new Set(), thieu = {HoSoKeo: [], ToaDoRung: []};
    [['HoSoKeo_QC', Ke], ['ToaDoRung_QC', Td]].forEach(([tab, rows]) => rows.forEach(r => {
      const k = cKey(tab, r);
      if (!k) { thieu[roleLabel(tab)].push(r._row); return; }
      if (keys.size && !keys.has(k)) { lech.push({tab: roleLabel(tab), row: r._row, cccd: keysOf(tab, r).cccd}); if (tab === 'HoSoKeo_QC') lechKeo.add(r._row); }
    }));
    Object.keys(thieu).forEach(t => { if (thieu[t].length) notes.push(t + ': ' + thieu[t].length + ' dòng thiếu CCCD để đối chiếu (dòng ' + thieu[t].slice(0, 8).join(', ') + (thieu[t].length > 8 ? ', …' : '') + ').'); });
    if (lech.length) warns.push('Có ' + lech.length + ' dòng ở HoSoKeo/ToaDoRung có CCCD khác CCCD của hợp đồng ' + hd + ': ' + lech.slice(0, 6).map(x => x.tab + ' dòng ' + x.row).join(', ') + (lech.length > 6 ? ', …' : '') + '.');
    if (!keys.size && (Td.length || Ke.length)) notes.push('HoSoRung không có CCCD của hợp đồng ' + hd + ' nên không đối chiếu được CCCD.');

    // ghép dòng HoSoRung ↔ mã rừng ToaDoRung (QĐ10): (1) HECTA ≈ DienTich_m2/10.000 (±0,5 %), (2) địa chỉ không dấu, (3) thứ tự
    const byCode = new Map(); let khongMa = 0;
    Td.forEach(r => { const c = clean(r['Mã rừng']); if (!c) { khongMa++; return; } if (!byCode.has(c)) byCode.set(c, []); byCode.get(c).push(r); });
    if (khongMa) notes.push('ToaDoRung có ' + khongMa + ' dòng không ghi Mã rừng: bỏ qua khi ghép rừng.');
    const codes = [...byCode.keys()], cInfo = codes.map(c => { const rs = byCode.get(c), m2 = rs.map(r => r['DienTich_m2']).find(v => typeof v === 'number' && v > 0); return {ha: m2 == null ? null : m2 / 10000, dia: fold(dedupe(rs.map(r => r['DiaChiRungTrong']).find(v => clean(v)) || ''))}; });
    const rInfo = Rg.map(r => ({ha: typeof r['HECTA'] === 'number' ? r['HECTA'] : null, dia: fold(dedupe(r['ĐỊA CHỈ RỪNG']))}));
    const rowCode = Rg.map(() => -1), how = Rg.map(() => ''), codeTaken = codes.map(() => false);
    const give = (i, j, h) => { rowCode[i] = j; how[i] = h; codeTaken[j] = true; };
    const pairs = [];
    rInfo.forEach((ri, i) => cInfo.forEach((ci, j) => { if (ri.ha != null && ci.ha != null && ri.ha > 0 && ci.ha > 0) { const d = Math.abs(ri.ha - ci.ha) / ci.ha; if (d <= 0.005 + 1e-9) pairs.push({i, j, d}); } }));
    const nRow = new Map();   // số mã rừng ứng viên trong dung sai của mỗi dòng: ≥ 2 là HÒA, không đoán bằng HECTA (ghép theo thứ tự, ghép tạm)
    pairs.forEach(p => nRow.set(p.i, (nRow.get(p.i) || 0) + 1));
    const tie = new Set(pairs.filter(p => nRow.get(p.i) > 1).map(p => p.i));
    pairs.filter(p => !tie.has(p.i)).sort((x, y) => x.d - y.d || x.i - y.i || x.j - y.j).forEach(p => { if (rowCode[p.i] < 0 && !codeTaken[p.j]) give(p.i, p.j, 'hecta'); });
    rInfo.forEach((ri, i) => { if (rowCode[i] >= 0 || !ri.dia || tie.has(i)) return; const j = cInfo.findIndex((ci, jj) => !codeTaken[jj] && ci.dia && ci.dia === ri.dia); if (j >= 0) give(i, j, 'dia-chi'); });
    const freeCodes = codes.map((_, j) => j).filter(j => !codeTaken[j]);
    rowCode.map((c, i) => i).filter(i => rowCode[i] < 0).forEach((i, n) => { if (n < freeCodes.length) give(i, freeCodes[n], 'thu-tu'); });

    const mkForest = (code, R, ghep, hoa) => {
      const F = forestOf(code, code ? byCode.get(code) : [], R, [], 1, hd);   // nRung=1: không cảnh báo "HECTA của cả hợp đồng" (QĐ1)
      const hecta = R && typeof R['HECTA'] === 'number' ? R['HECTA'] : null, dinhMuc = R && typeof R['Định mức tấn/Ha'] === 'number' ? R['Định mức tấn/Ha'] : null;
      const duKienKg = hecta != null && dinhMuc != null && hecta > 0 && dinhMuc > 0 ? Math.round(hecta * dinhMuc * 1000) : null;
      const ten = code ? 'Rừng ' + code : 'Rừng ở HoSoRung dòng ' + (R ? R._row : '?');
      if (R && duKienKg == null) notes.push(ten + ': thiếu hecta hoặc định mức, không tính được dự kiến.');
      if (R && hoa && ghep) notes.push(ten + ': hòa — cần xác nhận mã rừng (HoSoRung dòng ' + R._row + ' có từ 2 ứng viên trùng HECTA/diện tích, ghép theo thứ tự xuất hiện).');
      else if (R && ghep && ghep !== 'hecta') notes.push(ten + ': ghép tạm với HoSoRung dòng ' + R._row + ' theo ' + (ghep === 'dia-chi' ? 'địa chỉ rừng' : 'thứ tự xuất hiện') + ', cần xác nhận.');
      if (R && !code) warns.push('HoSoRung dòng ' + R._row + ' chưa có mã rừng (ToaDoRung không có mã rừng tương ứng).');
      if (!R && code) notes.push('Mã rừng ' + code + ' (ToaDoRung) chưa có dòng HoSoRung: không có HECTA/dự kiến.');
      return Object.assign(F, {hecta, dinhMuc, duKienKg, ghep: ghep || '', ghepTam: !!ghep && ghep !== 'hecta', dong: R ? R._row : null});
    };
    const forests = Rg.map((R, i) => mkForest(rowCode[i] >= 0 ? codes[rowCode[i]] : '', R, rowCode[i] >= 0 ? how[i] : '', tie.has(i)));
    codes.forEach((c, j) => { if (!codeTaken[j]) forests.push(mkForest(c, null, '')); });

    const primary = (noRung ? '' : cccdList[0]) || Td.map(r => keysOf('ToaDoRung_QC', r).cccd).find(Boolean) || Ke.map(r => keysOf('HoSoKeo_QC', r).cccd).find(Boolean) || '';
    const pk = primary ? (NL.cccdSo(primary) || primary) : '', pick = (tab, rows) => rows.find(r => pk && cKey(tab, r) === pk) || rows[0] || null;
    const R0 = pick('HoSoRung_QC', Rg), owner = ownerOf(primary, R0, pick('ToaDoRung_QC', Td), pick('HoSoKeo_QC', Ke));
    const others = primary && !light ? this.rows('tab=? AND k_cccd=? AND k_hd<>?', ['HoSoRung_QC', primary, '']).filter(r => normHd(r['Mã hợp đồng']) !== hd).map(r => ({hd: clean(r['Mã hợp đồng']), diaChi: dedupe(r['ĐỊA CHỈ RỪNG']), hecta: r['HECTA'], tinhTrang: r['Tình trạng Hợp đồng'] || ''})) : [];
    const phieu = Ke.map(r => Object.assign(phieuOf(r, true), {lechCccd: lechKeo.has(r._row)}));
    return {ok: true, hd, cccd: primary, cccdList, nhieuCccd, canhBaoNang, lech, owner, forests, phieu, others, warns, notes};
  }

  /* Tóm tắt nhẹ NHIỀU hợp đồng một lượt (≤ 200 mã): {ok, items:[{hd, ok, status:'ok'|'warn'|'err', why:[…], ten, cccd, ngay, nRung, nPhieu, tan, nCccd}]}.
   * Cùng quy tắc trạng thái với bảng hợp đồng ở giao diện; KHÔNG trả phiếu/GPS. tan = tổng tấn phiếu hợp lệ (không lỗi, không lệch CCCD). */
  summaryHd(list) {
    if (!Array.isArray(list)) return {ok: false, error: 'Danh sách mã hợp đồng không hợp lệ.'};
    if (list.length > 200) return {ok: false, error: 'Tối đa 200 mã hợp đồng mỗi lần.'};
    return {ok: true, items: list.map(raw => {
      const hd = typeof raw === 'string' ? raw : '', d = hd.length > 64 ? {ok: false, error: 'Mã hợp đồng không hợp lệ.'} : this.buildHd(hd, true);
      if (!d.ok) return {hd, ok: false, status: 'err', why: [d.error || 'Không đọc được hợp đồng'], ten: '', cccd: '', ngay: '', nRung: 0, nPhieu: 0, tan: 0, nCccd: 0};
      const own = Object.fromEntries(d.owner.fields.map(x => [x.key, x.value])), F = d.forests, {status, why} = trangThaiHd(d);
      const tan = Math.round(d.phieu.filter(p => !p.issue && !p.lechCccd).reduce((t, p) => t + (p.kl || 0), 0) * 1000) / 1000;
      return {hd: d.hd, ok: true, status, why, ten: own.ten || '', cccd: d.cccd || '', ngay: own.ngayKyHopDong || '', nRung: F.length, nPhieu: d.phieu.length, tan, nCccd: d.cccdList.length};
    })};
  }

  /* PR D bước 3: báo cáo chất lượng — CHỈ SỐ ĐẾM (src/chatluong.js lọc cứng theo danh sách trắng). Chỉ đọc, không tham số. Không trả phiếu, tên, CCCD, mã. */
  chatLuong() {
    const a = this.activeSet(); if (!a) return {ok: false, noData: true, error: 'Chưa có dữ liệu Google Sheets.'};
    const t0 = Date.now(), CL = require('./chatluong');
    const ks = this.db.prepare("SELECT DISTINCT k_hd FROM lookup_rows WHERE set_id=? AND tab=? AND k_hd<>''").all(a.id, 'HoSoRung_QC').map(r => r.k_hd);
    /* phiếu ĐÃ CÓ trong các lô của ứng dụng, theo mã rừng của hợp đồng: dùng cho “nghi đổi số” (so với lô như màn cập nhật vào hồ sơ). Chỉ giải mã các lô có mã rừng nằm trong Sheet. */
    const maRungSheet = new Set(); this.db.prepare("SELECT DISTINCT k_rung FROM lookup_rows WHERE set_id=? AND tab=? AND k_rung<>''").all(a.id, 'ToaDoRung_QC').forEach(r => maRungSheet.add(r.k_rung));
    const loTheoMa = new Map(); try {
      this.db.prepare('SELECT ma_rung, data FROM forests').all().forEach(r => {
        if (!r.ma_rung || (maRungSheet.size && !maRungSheet.has(r.ma_rung))) return;
        let f; try { f = JSON.parse(r.data); } catch (e) { return; }
        const ps = (Array.isArray(f && f.pc) ? f.pc : []).map((p, i) => ({id: r.ma_rung + ':' + (p.id || p._id || i), so: p.soPhieu, ngay: p.ngay, bks: p.bienSo, kg: typeof p.klKg === 'number' ? p.klKg : Math.round((p.kl || 0) * 1000), soCu: p.soCu, lo: r.ma_rung}));
        if (!loTheoMa.has(r.ma_rung)) loTheoMa.set(r.ma_rung, []); loTheoMa.get(r.ma_rung).push(...ps);
      });
    } catch (e) { /* bảng lô chưa có (Sheets dùng riêng): không có phiếu đã có để so */ }
    const BKS = require('./bks');
    const savedAliases = this.db.prepare("SELECT value FROM meta WHERE key='bienAlias'").get();
    const aliases = savedAliases ? JSON.parse(savedAliases.value) : null;
    const seen = new Set(), hd = [];
    ks.forEach(k => {
      const n = normHd(k); if (seen.has(n)) return; seen.add(n);
      const d = this.buildHd(k, true);
      if (!d.ok) { hd.push({trangThai: 'err', nCccd: 0, rung: [], phieu: []}); return; }
      // Dùng ánh xạ đã lưu. Ánh xạ đang nhập trong hộp thoại chỉ có hiệu lực tại hộp thoại đó.
      const kn = new Set(), sheet = [];
      for (const p of d.phieu) {
        const kp = BKS.khoaPhieu(p);
        const duplicate = kp && kn.has(kp);
        if (kp) kn.add(kp);
        if (p.lechCccd || p.issue || !BKS.soPhieu(p.soPhieu) || duplicate) continue;
        const bks = BKS.bienTuSheet(p, aliases);
        if (bks) sheet.push({so: p.soPhieu, ngay: p.ngay, bks, kg: p.klKg});
      }
      const lo = []; d.forests.forEach(f => { if (f.maRung && loTheoMa.has(f.maRung)) lo.push(...loTheoMa.get(f.maRung)); });
      hd.push({trangThai: trangThaiHd(d).status, nCccd: d.cccdList.length, rung: d.forests.map(f => ({maRung: f.maRung, ghepTam: f.ghepTam})),
        phieu: d.phieu.map(p => ({soPhieu: p.soPhieu, ngay: p.ngay, bienRaw: p.bienRaw, klKg: p.klKg, issue: p.issue})), phieuSheet: sheet, phieuLo: lo});
    });
    const cnt = tab => this.db.prepare('SELECT COUNT(*) c FROM lookup_rows WHERE set_id=? AND tab=?').get(a.id, tab).c;
    const r = CL.tinh({hd, dong: {HoSoRung: cnt('HoSoRung_QC'), ToaDoRung: cnt('ToaDoRung_QC'), HoSoKeo: cnt('HoSoKeo_QC')}, ms: Date.now() - t0});
    return {ok: true, so: r.so, bang: CL.bang(r)};
  }

  build(cccd, hd, rungHint) {
    if (hd === undefined && rungHint === undefined) return this.buildHd(cccd);   // build('MÃ HỢP ĐỒNG'); chữ ký cũ build(cccd, hd, rungHint) giữ nguyên
    const rung = this.rows('tab=? AND k_cccd=? AND k_hd=?', ['HoSoRung_QC', cccd, hd]);
    const toado = this.rows('tab=? AND k_cccd=? AND k_hd=?', ['ToaDoRung_QC', cccd, hd]);
    const keo = this.rows('tab=? AND k_cccd=? AND k_hd=?', ['HoSoKeo_QC', cccd, hd]);
    const sameHdOther = this.db.prepare("SELECT DISTINCT k_cccd FROM lookup_rows WHERE set_id=? AND k_hd=? AND k_cccd<>'' AND k_cccd<>?").all(this.activeSet().id, hd, cccd).map(r => r.k_cccd);
    const others = this.rows('tab=? AND k_cccd=? AND k_hd<>?', ['HoSoRung_QC', cccd, hd]).map(r => ({hd: clean(r['Mã hợp đồng']), diaChi: dedupe(r['ĐỊA CHỈ RỪNG']), hecta: r['HECTA'], tinhTrang: r['Tình trạng Hợp đồng'] || ''}));
    const byRung = new Map();   // Map: Mã rừng '__proto__'/'constructor' không phá đối tượng
    toado.forEach(r => { const m = clean(r['Mã rừng']); if (!byRung.has(m)) byRung.set(m, []); byRung.get(m).push(r); });
    const rungCodes = [...byRung.keys()];
    const R = rung[0] || null;
    const warns = [];
    if (rung.length > 1) warns.push('HoSoRung_QC có ' + rung.length + ' dòng cùng CCCD và hợp đồng ' + hd + ': dùng dòng ' + R._row + '.');
    if (sameHdOther.length) warns.push('Số hợp đồng ' + hd + ' cũng được dùng cho ' + sameHdOther.length + ' CCCD khác: chỉ lấy dữ liệu đúng CCCD ' + cccd + '.');
    const owner = ownerOf(cccd, R, toado[0], keo[0]);
    const list = (rungCodes.length ? rungCodes : ['']).map(code => forestOf(code, byRung.get(code) || [], R, keo, rungCodes.length, hd));
    if (rungHint) list.sort((a, b) => (b.maRung === rungHint) - (a.maRung === rungHint));
    return {cccd, hd, owner, forests: list, others, warns};
  }
}

/* trạng thái một hợp đồng (Đủ / Cần xem / Lỗi) và lý do: MỘT nơi dùng chung cho summaryHd và báo cáo chất lượng (PR D bước 3) */
function trangThaiHd(d) {
  const F = d.forests, why = []; let status = 'ok';
  if (d.canhBaoNang.length) { status = 'err'; why.push('thuộc ' + d.cccdList.length + ' CCCD khác nhau'); }
  else {
    if (d.lech.length || d.phieu.some(p => p.lechCccd)) why.push('lệch CCCD');
    if (d.phieu.some(p => p.issue)) why.push('phiếu cân lỗi');
    if (!F.some(x => x.dong != null)) why.push('thiếu HoSoRung');
    else if (!F.some(x => x.maRung)) why.push('thiếu ToaDoRung (chưa có mã rừng)');
    else if (F.some(x => x.dong != null && !x.maRung)) why.push('rừng chưa có mã');
    if (F.some(x => x.ghepTam)) why.push('ghép mã rừng tạm');
    if (F.length > 1 && F.some(x => x.dong != null && x.duKienKg == null)) why.push('thiếu hecta/định mức');
    if (F.some(x => x.gps.some(g => !g.ok))) why.push('tọa độ cần xem');
    if (why.length) status = 'warn';
  }
  return {status, why};
}
function dedupe(v) {
  const s = clean(v); if (!s) return '';
  const parts = s.split(/\s*,\s*/); const half = parts.length / 2;
  if (parts.length % 2 === 0 && parts.slice(0, half).join(', ') === parts.slice(half).join(', ')) return parts.slice(0, half).join(', ');
  return [...new Set(parts)].join(', ') === s ? s : (parts.length === 2 && parts[0] === parts[1] ? parts[0] : s);
}
const src = (tab, row, col) => ({tab, row, col});
function summary(tab, o) {
  if (tab === 'HoSoKeo_QC') return {cccd: baseCccd(o['Mã khách hàng']), ten: stripSuffix(o['Họ và tên chủ rừng']), hd: clean(o['Mã hợp đồng']), maRung: '', diaChi: clean(o['ĐỊA CHỈ RỪNG']), phieu: clean(o['SỐ PHIẾU CÂN']), bien: clean(o['Biển số 1']), ngay: o['Ngày nhập'] || '', tan: o['Khối lượng (Tấn)']};
  if (tab === 'HoSoRung_QC') return {cccd: baseCccd(o['Mã KH_CCCD']), ten: stripSuffix(o['Họ và tên chủ rừng']), hd: clean(o['Mã hợp đồng']), maRung: '', diaChi: dedupe(o['ĐỊA CHỈ RỪNG']), hecta: o['HECTA']};
  return {cccd: baseCccd(o['SoCCCD']), ten: stripSuffix(o['HoVaTenChuRung']), hd: clean(o['Số hợp đồng']), maRung: clean(o['Mã rừng']), diaChi: clean(o['DiaChiRungTrong']), gps: clean(o['ID_GPS'])};
}
const field = (key, label, value, s, note) => ({key, label, value, src: s, note: note || ''});

function ownerOf(cccd, R, T, K) {
  const f = [];
  const name = R ? stripSuffix(R['Họ và tên chủ rừng']) : T ? stripSuffix(T['HoVaTenChuRung']) : K ? stripSuffix(K['Họ và tên chủ rừng']) : '';
  const nameSrc = R ? src('HoSoRung_QC', R._row, 'Họ và tên chủ rừng') : T ? src('ToaDoRung_QC', T._row, 'HoVaTenChuRung') : src('HoSoKeo_QC', K._row, 'Họ và tên chủ rừng');
  if (name) f.push(field('ten', 'Họ và tên', name, nameSrc));
  const rawId = R ? baseCccd(R['Mã KH_CCCD']) : T ? baseCccd(T['SoCCCD']) : cccd;
  if (/^(\d{9}|\d{12})$/.test(rawId)) f.push(field('cccd', 'CCCD', rawId, R ? src('HoSoRung_QC', R._row, 'Mã KH_CCCD') : T ? src('ToaDoRung_QC', T._row, 'SoCCCD') : src('HoSoKeo_QC', K._row, 'Mã khách hàng')));   // hợp đồng chỉ có HoSoKeo: nguồn là phiếu cân (trước đây T null làm ném lỗi)
  if (R) {
    if (R['Ngày cấp']) f.push(field('ngayCap', 'Ngày cấp CCCD', R['Ngày cấp'], src('HoSoRung_QC', R._row, 'Ngày cấp')));
    if (clean(R['Mã hợp đồng'])) f.push(field('soHopDong', 'Số hợp đồng', clean(R['Mã hợp đồng']), src('HoSoRung_QC', R._row, 'Mã hợp đồng')));
    if (R['Ngày ký hợp đồng']) f.push(field('ngayKyHopDong', 'Ngày ký hợp đồng', R['Ngày ký hợp đồng'], src('HoSoRung_QC', R._row, 'Ngày ký hợp đồng')));
    if (R['Nơi cấp']) f.push(field('noiCap', 'Nơi cấp CCCD', clean(R['Nơi cấp']), src('HoSoRung_QC', R._row, 'Nơi cấp')));
    if (R['Địa chỉ thường trú']) f.push(field('diaChi', 'Địa chỉ thường trú', clean(R['Địa chỉ thường trú']), src('HoSoRung_QC', R._row, 'Địa chỉ thường trú')));
  } else if (T && T['ThuongTru']) f.push(field('diaChi', 'Địa chỉ thường trú', clean(T['ThuongTru']), src('ToaDoRung_QC', T._row, 'ThuongTru')));
  const ref = [];
  if (R && R['Địa chỉ hiện tại']) ref.push(field('diaChiHienTai', 'Địa chỉ hiện tại', clean(R['Địa chỉ hiện tại']), src('HoSoRung_QC', R._row, 'Địa chỉ hiện tại')));
  if (R && clean(R['SĐT']) && clean(R['SĐT']) !== '0') f.push(field('sdt', 'Số điện thoại', clean(R['SĐT']), src('HoSoRung_QC', R._row, 'SĐT')));   // thành trường của chủ rừng (trước đây chỉ để tham chiếu)
  return {code: cccd, fields: f, ref};
}

function forestOf(code, T, R, keo, nRung, hd) {
  const f = [], ref = [], warns = [], T0 = T[0];
  if (code) f.push(field('maRung', 'Mã rừng', code, src('ToaDoRung_QC', T0._row, 'Mã rừng')));
  const diaR = R ? dedupe(R['ĐỊA CHỈ RỪNG']) : '';
  if (diaR) f.push(field('diaDiem', 'Địa điểm khai thác (rừng)', diaR, src('HoSoRung_QC', R._row, 'ĐỊA CHỈ RỪNG')));
  else if (T0 && clean(T0['DiaChiRungTrong'])) f.push(field('diaDiem', 'Địa điểm khai thác (rừng)', clean(T0['DiaChiRungTrong']), src('ToaDoRung_QC', T0._row, 'DiaChiRungTrong')));
  // Diện tích: hai nguồn
  const area = [];
  if (R && typeof R['HECTA'] === 'number') area.push({value: R['HECTA'], label: R['HECTA'] + ' ha (HECTA)', src: src('HoSoRung_QC', R._row, 'HECTA')});
  if (T0 && typeof T0['DienTich_m2'] === 'number') {
    const ha = Math.round(T0['DienTich_m2'] / 10000 * 1e6) / 1e6;
    area.push({value: ha, label: ha + ' ha (= ' + T0['DienTich_m2'] + ' m² ÷ 10.000)', src: src('ToaDoRung_QC', T0._row, 'DienTich_m2')});
  }
  const areaConflict = area.length === 2 && Math.abs(area[0].value - area[1].value) > 0.0001;
  if (areaConflict) warns.push('Diện tích khác nhau giữa hai nguồn: ' + area.map(a => a.label).join(' và ') + '. Hãy chọn giá trị đúng.');
  if (nRung > 1 && R && area[0] && area[0].src.tab === 'HoSoRung_QC') warns.push('HECTA trong HoSoRung_QC là của cả hợp đồng ' + hd + ' (' + nRung + ' rừng).');
  if (R && typeof R['Định mức tấn/Ha'] === 'number') f.push(field('dinhMucTanHa', 'Định mức (tấn/ha)', R['Định mức tấn/Ha'], src('HoSoRung_QC', R._row, 'Định mức tấn/Ha')));
  // Điểm GPS
  const gps = T.map(r => {
    const la = parseCoord(r['Latitude_Vĩ độ'], 'lat'), lo = parseCoord(r['Longtitude_Kinh độ'], 'lng');
    const ok = la.ok && lo.ok;
    return {id: clean(r['ID_GPS']) || String(r._row), row: r._row, lat: la.value, lng: lo.value, ok, converted: ok && (la.converted || lo.converted),
      reason: ok ? '' : [la.ok ? '' : 'vĩ độ ' + la.reason, lo.ok ? '' : 'kinh độ ' + lo.reason].filter(Boolean).join('; '),
      raw: clean(r['Latitude_Vĩ độ']) + ', ' + clean(r['Longtitude_Kinh độ']), noi: clean(r['Địa điểm tra GPS'] || '')};
  });
  // Giấy tờ nguồn gốc
  const docs = [], seen = new Set();
  T.forEach(r => {
    const loaiSrc = clean(r['HoSoNguonGoc']), so = clean(r['SoGiayTo']), ngay = r['NgayGiayTo'] || '';
    if (!loaiSrc && !so) return;
    const key = fold(loaiSrc) + '|' + so; if (seen.has(key)) return; seen.add(key);
    docs.push({...mapDoc(loaiSrc), so, ngayCap: ngay, src: src('ToaDoRung_QC', r._row, 'HoSoNguonGoc / SoGiayTo / NgayGiayTo')});
  });
  if (!docs.length && R && clean(R['Pháp lý rừng'])) [...new Set(clean(R['Pháp lý rừng']).split(/\s*,\s*/))].forEach(l => docs.push({...mapDoc(l), so: '', ngayCap: '', src: src('HoSoRung_QC', R._row, 'Pháp lý rừng')}));
  // Thông tin hợp đồng: giữ để đối chiếu
  if (R) {
    [['Mã hợp đồng', 'Mã hợp đồng'], ['Ngày ký hợp đồng', 'Ngày ký hợp đồng'], ['Ngày thanh lý', 'Ngày thanh lý'], ['Mã thanh lý hợp đồng', 'Mã thanh lý hợp đồng'], ['Tình trạng Hợp đồng', 'Tình trạng hợp đồng'],
      ['Định mức quy đổi Tấn/M3', 'Định mức quy đổi tấn/m³'], ['Quy cách đường kính', 'Quy cách đường kính'], ['Quy cách chiều dài', 'Quy cách chiều dài'], ['Phương án khai thác', 'Phương án khai thác'], ['Năm trồng', 'Năm trồng'], ['Tọa độ', 'Tọa độ (HoSoRung_QC)']]
      .forEach(([c, l]) => { const v = R[c]; if (v !== '' && v != null) ref.push(field('hd:' + c, l, v, src('HoSoRung_QC', R._row, c))); });
  } else if (T0) ref.push(field('hd:Số hợp đồng', 'Số hợp đồng', clean(T0['Số hợp đồng']), src('ToaDoRung_QC', T0._row, 'Số hợp đồng')));
  if (T0 && T0['ID_RUNG'] && clean(T0['ID_RUNG']) !== code) ref.push(field('ID_RUNG', 'ID_RUNG (không dùng làm mã rừng)', clean(T0['ID_RUNG']), src('ToaDoRung_QC', T0._row, 'ID_RUNG')));
  // Phiếu cân
  const assignable = nRung <= 1;
  if (!assignable && keo.length) warns.push('Hợp đồng ' + hd + ' có ' + nRung + ' rừng nhưng phiếu cân không ghi mã rừng: phiếu cân không được chọn sẵn, hãy chọn đúng phiếu của rừng này.');
  const phieu = keo.map(r => phieuOf(r, assignable));
  return {maRung: code, fields: f, area, areaConflict, gps, docs, ref, phieu, warns};
}
function phieuOf(r, assignable) {
  const tan = typeof r['Khối lượng (Tấn)'] === 'number' ? r['Khối lượng (Tấn)'] : null;
  const kg = typeof r['KL hàng (KG)'] === 'number' ? r['KL hàng (KG)'] : null;
  let kl = null, issue = '';
  if (tan > 0) kl = Math.round(tan * 1000) / 1000; else if (kg > 0) kl = Math.round(kg) / 1000;   // phiếu ghi vào hồ sơ: khối lượng chính xác đến kg như nạp Excel (một cách cộng: src/dinhmuc.js)
  if (tan > 0 && kg > 0 && Math.abs(kg / 1000 - tan) > 0.0005) issue = 'Phiếu cân ' + (clean(r['SỐ PHIẾU CÂN']) || '?') + ': khối lượng lệch, cột Tấn = ' + tan + ' và cột KG = ' + kg + ' (' + kg / 1000 + ' tấn); đang dùng cột Tấn';
  if (!(kl > 0)) issue = issue || 'Phiếu cân ' + (clean(r['SỐ PHIẾU CÂN']) || '?') + ': dòng không có khối lượng hợp lệ (cả hai cột trống hoặc không phải số dương)';
  const ngay = D.isValid(r['Ngày nhập']) ? r['Ngày nhập'] : '';
  if (!ngay && !issue) issue = clean(r['Ngày nhập']) ? 'Ngày cân sai: ' + D.why(r['Ngày nhập']) : 'Không có ngày cân (Ngày nhập)';
  const bienRaw = clean(r['Biển số 1'] || r['SỐ XE']);
  // thông tin cân: giờ cân 1/2, cân lần 1/2 (kg), khối lượng kg và tấn, khách hàng
  const kgOf = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : null);
  const klKg = kg > 0 ? kg : (kl > 0 ? Math.round(kl * 1000) : null);
  const tt = r['Thành tiền'] != null && r['Thành tiền'] !== '' ? ['Thành tiền', r['Thành tiền']] : ['Thanh toán', r['Thanh toán']];   // thành tiền: cột “Thành tiền” nếu có, không thì “Thanh toán” (chỉ nhận số)
  const soPh = clean(r['SỐ PHIẾU CÂN']) || '?', giaLoi = [Money.problem('Phiếu ' + soPh + ' dòng ' + r._row + ', cột “Đơn giá”', r['Đơn giá']),
    /^[\s]*[-−–\d]/.test(String(tt[1] == null ? '' : tt[1])) || typeof tt[1] === 'number' ? Money.problem('Phiếu ' + soPh + ' dòng ' + r._row + ', cột “' + tt[0] + '”', tt[1]) : ''].filter(Boolean);   // “Thanh toán” là chữ (đã/chưa thanh toán) thì không coi là lỗi
  const donGia = moneyOf(r['Đơn giá']), thanhTien = moneyOf(tt[1]);
  return {soPhieu: clean(r['SỐ PHIẾU CÂN']), ngay, bienRaw, isPlate: isPlate(bienRaw), kl, donGia, thanhTien, giaLoi, thanhToan: r['Thanh toán'], issue, row: r._row, assignable,
    gioCan1: timeText(r['Giờ cân 1']), gioCan2: timeText(r['Giờ cân 2']), can1: kgOf(r['Cân lần 1']), can2: kgOf(r['Cân lần 2']), klKg, klTan: kl,
    khachHang: stripSuffix(clean(r['Họ và tên chủ rừng'])), maKhachHang: clean(r['Mã khách hàng']), diaChi: clean(r['ĐỊA CHỈ RỪNG']), nguonGoc: clean(r['Nguồn gốc'])};
}
/* Số tiền trong bảng tính: dùng bộ đọc chặt chẽ chung (src/money.js): số âm, mũ, chữ lẫn trong số, định dạng mơ hồ bị từ chối (không tự đoán) */
const Money = require('./money');
const moneyOf = v => Money.positive(v);
function mapDoc(l) {
  const f = fold(l);
  if (/quyen su dung dat|qsdd|giay chung nhan/.test(f)) return {loai: 'Giấy chứng nhận QSDĐ', ten: ''};
  if (/xac nhan/.test(f)) return {loai: 'Giấy xác nhận', ten: clean(l)};
  return {loai: 'Khác', ten: clean(l) || 'Khác'};
}

/* Kiểm tham số từ khóa của lookup:search ở tầng IPC (tách ra để test không cần Electron). null = hợp lệ. */
function checkQuery(q) {
  if (q === undefined || q === null) return null;
  if (typeof q !== 'string') return {ok: false, error: 'Từ khóa không hợp lệ.'};
  if (q.length > 200) return {ok: false, error: 'Từ khóa quá dài (tối đa 200 ký tự).'};
  return null;
}

/* Làm sạch opts của lookup:search ở tầng IPC: limit chỉ nhận số nguyên dương ≤ 100000 (âm/NaN/chuỗi/vượt trần → bỏ, dùng mặc định). */
function cleanSearchOpts(opts) {
  if (typeof opts === 'number') opts = {limit: opts};
  if (!opts || typeof opts !== 'object' || Array.isArray(opts)) return {};
  const o = {...opts};
  if ('limit' in o && !(Number.isInteger(o.limit) && o.limit > 0 && o.limit <= 100000)) delete o.limit;
  return o;
}

module.exports = {checkQuery, cleanSearchOpts, maskCccd, describe, cellValue, moneyOf, parseQuery, Lookup, MIGRATION, TABS, TAB_NAMES, buildTemplate, STD, STD_NAMES, roleLabel, resolveTabs, allCols, nameKind, parseWorkbook, parseCoord, isPlate, plateKey, fold, dedupe};
