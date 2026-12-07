'use strict';
/* QA nâng cấp 3.9.0 -> 3.9.1 trên Windows, hồ sơ QA CÁCH LY (biến môi trường HAKQN_USERDATA riêng). Script này CHỈ chụp/so sánh/sao lưu hồ sơ QA;
 * KHÔNG cài đặt, KHÔNG chạy bộ cài, KHÔNG mở app, KHÔNG gọi mạng. Người QA tự chạy bộ cài/app theo docs/QA_NANG_CAP_390_391.md giữa các bước.
 * Không đọc, không in, không sao chép nội dung file .haksetup, mã kích hoạt HAK4./HAKA4. hay giấy phép (.haklic chỉ băm SHA-256 và kích thước).
 * Băm thông tin đăng nhập chỉ dùng dạng dấu vân tay SHA-256(salt:hash), không in salt/hash.
 *
 *   node scripts/qa-windows-upgrade-390-391.js plan
 *   node scripts/qa-windows-upgrade-390-391.js check
 *   node scripts/qa-windows-upgrade-390-391.js init            --profile D:\QA\hak-390
 *   node scripts/qa-windows-upgrade-390-391.js snapshot        --profile D:\QA\hak-390 --label before --out before.json
 *   node scripts/qa-windows-upgrade-390-391.js backup          --profile D:\QA\hak-390 --to D:\QA\hak-390-backup
 *   node scripts/qa-windows-upgrade-390-391.js compare         --before before.json --after after.json
 *   node scripts/qa-windows-upgrade-390-391.js verify-rollback --profile D:\QA\hak-390 --backup D:\QA\hak-390-backup
 * Đọc SQLite bằng better-sqlite3 (build cho Electron): chạy bằng  set ELECTRON_RUN_AS_NODE=1 && node_modules\electron\dist\electron.exe scripts\qa-windows-upgrade-390-391.js ...
 * Thoát: 0 đạt; 1 có mục KHÔNG ĐẠT; 2 thiếu điều kiện/tham số (không làm gì). */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {parseArgs} = require('./lib/qa-cli');

const MARKER = '.hak-qa-profile';
const SPEC = {
  plan: {}, check: {co: ['khong-sqlite']},
  init: {batBuoc: ['profile']},
  snapshot: {batBuoc: ['profile', 'label'], tuyChon: ['out'], co: ['khong-sqlite']},
  backup: {batBuoc: ['profile', 'to']},
  compare: {batBuoc: ['before', 'after'], co: ['cho-phep-doi-giay-phep']},
  'verify-rollback': {batBuoc: ['profile', 'backup']}
};
const LABELS = new Set(['before', 'after']);
const KHONG_SAO_CHEP = /\.(haksetup|tmp|lock)$/i;
const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');
const shaFile = f => sha256(fs.readFileSync(f));

/* ---- kiểm tra tham số/điều kiện (không đụng hệ thống ngoài việc đọc đường dẫn được đưa vào) ---- */
function kiemTraThamSo(p, {platform = process.platform} = {}) {
  const loi = [...p.loi];
  if (p.lenh === 'snapshot' && p.opts.label && !LABELS.has(p.opts.label)) loi.push('--label phải là before hoặc after.');
  for (const k of ['profile', 'to', 'backup', 'before', 'after', 'out']) {
    const v = p.opts[k];
    if (v !== undefined && /[\0]/.test(v)) loi.push('--' + k + ' chứa ký tự không hợp lệ.');
  }
  for (const k of ['profile', 'to', 'backup']) {
    if (p.opts[k] !== undefined && !path.isAbsolute(p.opts[k]) && !/^[A-Za-z]:[\\/]/.test(p.opts[k])) loi.push('--' + k + ' phải là đường dẫn tuyệt đối.');
  }
  const lap = (a, b) => a !== undefined && b !== undefined && (path.resolve(a) === path.resolve(b) || path.resolve(b).startsWith(path.resolve(a) + path.sep) || path.resolve(a).startsWith(path.resolve(b) + path.sep));
  if (p.lenh === 'backup' && lap(p.opts.profile, p.opts.to)) loi.push('--to không được trùng hoặc nằm trong/chứa --profile.');
  if (p.lenh === 'verify-rollback' && lap(p.opts.profile, p.opts.backup)) loi.push('--backup không được trùng hoặc nằm trong/chứa --profile.');
  if (platform !== 'win32' && ['init', 'snapshot', 'backup', 'verify-rollback', 'compare'].includes(p.lenh) && !process.env.HAK_QA_ALLOW_NON_WINDOWS)
    loi.push('Ca nâng cấp thật chỉ chạy trên Windows (đặt HAK_QA_ALLOW_NON_WINDOWS=1 chỉ để thử script, không phải bằng chứng nghiệm thu).');
  return loi;
}

/* Hồ sơ phải do lệnh init tạo (có file đánh dấu) và không được là thư mục dữ liệu thật mặc định của app. */
function kiemTraHoSoQa(dir) {
  const loi = [];
  const base = path.basename(path.resolve(dir)).toLowerCase();
  if (/hakqn-ho-so-khai-thac/.test(base)) loi.push('Từ chối: tên thư mục giống thư mục dữ liệu thật của app (hakqn-ho-so-khai-thac). Dùng thư mục QA riêng.');
  const appdata = [process.env.APPDATA, process.env.LOCALAPPDATA].filter(Boolean).map(x => path.resolve(x).toLowerCase());
  if (appdata.some(a => path.resolve(dir).toLowerCase() === a)) loi.push('Từ chối: không dùng thư mục AppData làm hồ sơ QA.');
  if (!fs.existsSync(path.join(dir, MARKER))) loi.push('Thư mục chưa phải hồ sơ QA (thiếu ' + MARKER + '). Chạy lệnh init trước.');
  return loi;
}

/* ---- chụp hồ sơ ---- */
const TEN_CHO_PHEP = [/^hakqn\.sqlite(-wal|-shm)?$/, /^local-account\.json$/, /^company-users\.json$/, /^companies\.json$/, /^settings\.json$/, /^license-clock\.bin$/,
  /^license(-\d{10}(\d{3})?)?\.haklic$/, /^company-switch-journal\.json$/, /^companies\.json\.bad$/];
function lietKeFile(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const f = path.join(dir, name); let st; try { st = fs.statSync(f); } catch (_) { continue; }
    if (st.isFile() && TEN_CHO_PHEP.some(re => re.test(name))) out.push({name, size: st.size, sha256: shaFile(f)});
  }
  const rj = path.join(dir, 'recovery-journal');
  if (fs.existsSync(rj)) for (const name of fs.readdirSync(rj).sort()) {
    const f = path.join(rj, name); let st; try { st = fs.statSync(f); } catch (_) { continue; }
    out.push({name: 'recovery-journal/' + name, size: st.isFile() ? st.size : 0, dir: st.isDirectory() || undefined, sha256: st.isFile() ? shaFile(f) : undefined});
  }
  return out;
}
const docJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return e.code === 'ENOENT' ? null : {loiDoc: e.code || 'PARSE'}; } };
const vanTay = r => r && typeof r.salt === 'string' && typeof r.hash === 'string' ? sha256(r.salt + ':' + r.hash).slice(0, 16) : null;

function chupSqlite(file) {
  let Database;
  try { Database = require('better-sqlite3'); } catch (e) { return {file: path.basename(file), loi: 'KHONG_NAP_DUOC_SQLITE: chạy bằng Electron ở chế độ Node (xem đầu file script).'}; }
  const out = {file: path.basename(file), sha256: shaFile(file), size: fs.statSync(file).size};
  const db = new Database(file, {readonly: true, fileMustExist: true});
  try {
    out.userVersion = db.pragma('user_version', {simple: true});
    out.quickCheck = db.pragma('quick_check', {simple: true});
    out.tables = {};
    for (const {name} of db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all())
      out.tables[name] = db.prepare('SELECT COUNT(*) c FROM "' + name.replace(/"/g, '""') + '"').get().c;
    try {
      const g = require('../src/congtygp').docDuLieu(file);   // chỉ đọc: MST gốc + databaseId do chính mã sản phẩm ghi
      out.mst = g.marker || null; out.databaseId = g.databaseId || null; out.productId = g.productId || null;
    } catch (e) { out.loiBinding = String(e && e.message).slice(0, 120); }
  } finally { db.close(); }
  return out;
}

function chup(dir, label, {khongSqlite = false} = {}) {
  const files = lietKeFile(dir);
  const ds = docJson(path.join(dir, 'companies.json')), la = docJson(path.join(dir, 'local-account.json')), cu = docJson(path.join(dir, 'company-users.json'));
  const dbs = [path.join(dir, 'hakqn.sqlite')];
  for (const it of (ds && Array.isArray(ds.items) ? ds.items : [])) if (it && typeof it.dataDir === 'string' && it.dataDir) dbs.push(path.join(it.dataDir, 'hakqn.sqlite'));
  const sqlite = khongSqlite ? [] : [...new Set(dbs)].filter(f => fs.existsSync(f)).map(chupSqlite);
  return {
    dinhDang: 'hak-qa-upgrade-snapshot-v1', label, chupLuc: new Date().toISOString(), nenTang: process.platform,
    tepHoSo: files,
    taiKhoan: {
      cucBo: la && !la.loiDoc ? {mode: la.mode, user: la.user || null, vanTay: vanTay(la), coLockout: !!la.lockout} : la,
      congTy: cu && Array.isArray(cu.users) ? cu.users.map(u => ({user: u.user, role: u.role, disabled: !!u.disabled, vanTay: vanTay(u)})) : cu
    },
    giayPhep: files.filter(f => /\.haklic$/.test(f.name)).map(f => ({name: f.name, size: f.size, sha256: f.sha256})),
    congTy: ds && Array.isArray(ds.items) ? ds.items.map(i => ({mst: i.mst, ten: i.ten, databaseId: i.databaseId || null, licenseFile: i.licenseFile || null, removed: !!i.removed})) : ds,
    sqlite,
    journal: {
      congTyDangCho: fs.existsSync(path.join(dir, 'company-switch-journal.json')),
      recoveryDangCho: fs.existsSync(path.join(dir, 'recovery-journal', 'recovery-journal.json')),
      tepTam: fs.readdirSync(dir).filter(n => /\.tmp$/i.test(n)),
      taiLieuBad: fs.readdirSync(dir).filter(n => /\.bad$/i.test(n))
    }
  };
}

/* ---- so sánh trước/sau: trả danh sách {id, ok, muc, chiTiet}; muc 'LOI' làm script thoát 1, 'CANH_BAO' chỉ báo ---- */
function soSanh(truoc, sau, {choPhepDoiGiayPhep = false} = {}) {
  const kq = [], them = (id, ok, chiTiet, muc = 'LOI') => kq.push({id, ok, muc: ok ? 'DAT' : muc, chiTiet});
  const mapDb = s => Object.fromEntries((s.sqlite || []).map(d => [d.file, d]));
  const A = mapDb(truoc), B = mapDb(sau);
  them('SQLITE-CO-MAT', Object.keys(A).every(k => B[k]) && Object.keys(A).length > 0, 'file SQLite trước: ' + Object.keys(A).join(', ') + '; sau: ' + Object.keys(B).join(', '));
  for (const k of Object.keys(A)) {
    const a = A[k], b = B[k];
    if (!b) continue;
    if (a.loi || b.loi) { them('SQLITE-DOC-DUOC ' + k, false, a.loi || b.loi); continue; }
    them('SQLITE-QUICK-CHECK ' + k, b.quickCheck === 'ok', 'quick_check sau nâng cấp: ' + b.quickCheck);
    const moiThem = !a.databaseId && !!b.databaseId;
    them('DATABASE-ID ' + k, moiThem || (a.databaseId || null) === (b.databaseId || null), 'databaseId trước ' + (a.databaseId || 'chưa có') + ' / sau ' + (b.databaseId || 'chưa có') + (moiThem ? ' (bản 3.9.0 chưa ghi, bản mới thêm: chấp nhận, ghi nhận trong báo cáo)' : ''));
    for (const t of Object.keys(a.tables || {})) {
      const x = a.tables[t], y = (b.tables || {})[t];
      them('SO-BAN-GHI ' + k + '.' + t, y !== undefined && y >= x, 'trước ' + x + ' / sau ' + (y === undefined ? 'MẤT BẢNG' : y) + (y > x ? ' (tăng: ghi nhận, cần giải thích)' : ''));
      if (y > x) kq[kq.length - 1].muc = 'CANH_BAO';
    }
    kq.push({id: 'BANG-BAM-SQLITE ' + k, ok: true, muc: 'THONG_TIN', chiTiet: 'SHA-256 trước ' + a.sha256.slice(0, 16) + '… / sau ' + b.sha256.slice(0, 16) + '… (khác là bình thường khi có migration; cần khớp ghi chú migration)'});
  }
  const ta = truoc.taiKhoan, tb = sau.taiKhoan;
  them('TAI-KHOAN-CUC-BO', JSON.stringify([ta.cucBo && ta.cucBo.mode, ta.cucBo && ta.cucBo.user, ta.cucBo && ta.cucBo.vanTay]) === JSON.stringify([tb.cucBo && tb.cucBo.mode, tb.cucBo && tb.cucBo.user, tb.cucBo && tb.cucBo.vanTay]), 'chế độ, tên và dấu vân tay mật khẩu quản trị cục bộ giữ nguyên');
  const cu = a => JSON.stringify((Array.isArray(a) ? a : []).map(u => [u.user, u.role, u.disabled, u.vanTay]).sort());
  them('TAI-KHOAN-CONG-TY', cu(ta.congTy) === cu(tb.congTy), 'danh sách người dùng công ty (tên, vai trò, trạng thái, dấu vân tay mật khẩu) giữ nguyên');
  const gp = a => JSON.stringify((a.giayPhep || []).map(g => [g.name, g.sha256]).sort());
  them('GIAY-PHEP', gp(truoc) === gp(sau), 'tên và SHA-256 các file giấy phép giữ nguyên (không ghi lại khi nâng cấp)' + (choPhepDoiGiayPhep ? ' [đã cho phép đổi]' : ''), choPhepDoiGiayPhep ? 'CANH_BAO' : 'LOI');
  const ct = a => JSON.stringify((Array.isArray(a.congTy) ? a.congTy : []).map(c => [c.mst, c.databaseId, c.licenseFile, c.removed]).sort());
  them('DANH-SACH-CONG-TY', ct(truoc) === ct(sau), 'MST, databaseId, file giấy phép, trạng thái gỡ của từng công ty giữ nguyên');
  them('JOURNAL-TRUOC', !truoc.journal.congTyDangCho && !truoc.journal.recoveryDangCho, 'điều kiện đầu vào: trước nâng cấp không còn giao dịch dở', 'CANH_BAO');
  them('JOURNAL-SAU', !sau.journal.congTyDangCho && !sau.journal.recoveryDangCho && !sau.journal.tepTam.length, 'sau nâng cấp không còn journal công ty/recovery dở, không còn file .tmp: ' + sau.journal.tepTam.join(', '));
  return kq;
}

/* ---- sao lưu / kiểm rollback ---- */
function lietKeHoSo(dir, rel = '') {
  const out = [];
  for (const name of fs.readdirSync(path.join(dir, rel)).sort()) {
    const r = rel ? rel + '/' + name : name;
    if (r === MARKER || KHONG_SAO_CHEP.test(name)) continue;
    const st = fs.statSync(path.join(dir, r));
    if (st.isDirectory()) out.push(...lietKeHoSo(dir, r)); else out.push(r);
  }
  return out;
}
function sao(dir, to) {
  fs.mkdirSync(to, {recursive: true});
  if (fs.readdirSync(to).length) throw new Error('Thư mục sao lưu phải trống: ' + to);
  const manifest = [];
  for (const r of lietKeHoSo(dir)) {
    const dest = path.join(to, r); fs.mkdirSync(path.dirname(dest), {recursive: true}); fs.copyFileSync(path.join(dir, r), dest);
    manifest.push({tep: r, size: fs.statSync(dest).size, sha256: shaFile(dest)});
  }
  fs.writeFileSync(path.join(to, '.hak-qa-manifest.json'), JSON.stringify({dinhDang: 'hak-qa-backup-manifest-v1', luc: new Date().toISOString(), tep: manifest}, null, 1));
  return manifest;
}
function kiemRollback(dir, backup) {
  const m = JSON.parse(fs.readFileSync(path.join(backup, '.hak-qa-manifest.json'), 'utf8')).tep;
  const hienTai = new Map(lietKeHoSo(dir).map(r => [r, shaFile(path.join(dir, r))]));
  const kq = [];
  for (const t of m) kq.push({tep: t.tep, ok: hienTai.get(t.tep) === t.sha256, chiTiet: hienTai.has(t.tep) ? (hienTai.get(t.tep) === t.sha256 ? 'khớp' : 'KHÁC bản sao lưu') : 'THIẾU'});
  for (const r of hienTai.keys()) if (!m.some(t => t.tep === r)) kq.push({tep: r, ok: false, chiTiet: 'THỪA so với bản sao lưu (file mới do bản 3.9.1 tạo chưa được hoàn tác)'});
  return kq;
}

const KE_HOACH = [
  'KẾ HOẠCH CA THẬT (đọc docs/QA_NANG_CAP_390_391.md trước). Script này không cài đặt và không mở app.',
  '1. Máy Windows QA riêng (hoặc VM). Cài bản production 3.9.0 chính thức.',
  '2. init: tạo hồ sơ QA cách ly  ->  đặt HAKQN_USERDATA=<hồ sơ QA> cho MỌI lần chạy app trong ca này (không dùng %APPDATA% thật).',
  '3. Chạy app 3.9.0 với hồ sơ QA: tạo công ty thử + dữ liệu thử + tài khoản thử, kích hoạt bằng giấy phép QA do chủ sở hữu cấp (không dán mã vào tài liệu/commit). Đóng app hoàn toàn.',
  '4. snapshot --label before  +  backup (để rollback).',
  '5. Cài đè 3.9.1 bằng bộ cài, mở app với CÙNG hồ sơ QA, đăng nhập, xem dữ liệu, đóng app hoàn toàn.',
  '6. snapshot --label after  +  compare --before --after.',
  '7. Rollback: gỡ 3.9.1, cài lại 3.9.0, đưa hồ sơ về bản sao lưu, verify-rollback.',
  '8. Ghi kết quả vào docs/QA_NANG_CAP_390_391.md (bảng kết quả); KHÔNG đưa mã kích hoạt, file .haksetup, nội dung giấy phép vào repo.'
];

function chay(argv, {out = console.log, err = console.error} = {}) {
  const p = parseArgs(argv, SPEC);
  const loi = p.lenh ? kiemTraThamSo(p) : p.loi;
  if (loi.length) { err('Không chạy được:\n - ' + loi.join('\n - ')); return 2; }
  const o = p.opts;
  try {
    switch (p.lenh) {
      case 'plan': KE_HOACH.forEach(l => out(l)); return 0;
      case 'check': {
        const thieu = [];
        if (process.platform !== 'win32') thieu.push('Không phải Windows.');
        if (!o['khong-sqlite']) { try { require('better-sqlite3'); } catch (_) { thieu.push('Không nạp được better-sqlite3: chạy bằng Electron ở chế độ Node (xem đầu file script) hoặc dùng --khong-sqlite (chỉ để thử).'); } }
        if (process.env.HAKQN_USERDATA) out('HAKQN_USERDATA đang đặt: ' + process.env.HAKQN_USERDATA + ' (phải là hồ sơ QA)');
        else out('Chưa đặt HAKQN_USERDATA trong shell này (đặt khi chạy app, không cần cho script).');
        if (thieu.length) { err('Thiếu điều kiện:\n - ' + thieu.join('\n - ')); return 2; }
        out('Đủ điều kiện chạy script.'); return 0;
      }
      case 'init': {
        const dir = path.resolve(o.profile);
        if (/hakqn-ho-so-khai-thac/i.test(path.basename(dir))) { err('Từ chối: tên thư mục giống thư mục dữ liệu thật.'); return 2; }
        if (fs.existsSync(dir) && fs.readdirSync(dir).some(n => n !== MARKER)) { err('Thư mục đã có dữ liệu; init chỉ dùng cho thư mục trống/chưa tồn tại.'); return 2; }
        fs.mkdirSync(dir, {recursive: true}); fs.writeFileSync(path.join(dir, MARKER), 'hồ sơ QA cách ly ' + new Date().toISOString() + '\n');
        out('Đã tạo hồ sơ QA: ' + dir + '\nĐặt:  set HAKQN_USERDATA=' + dir); return 0;
      }
      case 'snapshot': {
        const e = kiemTraHoSoQa(path.resolve(o.profile)); if (e.length) { err(e.join('\n')); return 2; }
        const s = chup(path.resolve(o.profile), o.label, {khongSqlite: !!o['khong-sqlite']});
        if (s.sqlite.some(d => d.loi)) { err(s.sqlite.find(d => d.loi).loi); return 2; }
        const text = JSON.stringify(s, null, 1);
        if (o.out) fs.writeFileSync(path.resolve(o.out), text + '\n'); else out(text);
        err('Đã chụp ' + o.label + ': ' + s.tepHoSo.length + ' file, ' + s.sqlite.length + ' SQLite, ' + (s.congTy && s.congTy.length || 0) + ' công ty.'); return 0;
      }
      case 'backup': {
        const e = kiemTraHoSoQa(path.resolve(o.profile)); if (e.length) { err(e.join('\n')); return 2; }
        const m = sao(path.resolve(o.profile), path.resolve(o.to)); out('Đã sao lưu ' + m.length + ' file (bỏ *.haksetup, *.tmp, *.lock).'); return 0;
      }
      case 'compare': {
        const kq = soSanh(JSON.parse(fs.readFileSync(path.resolve(o.before), 'utf8')), JSON.parse(fs.readFileSync(path.resolve(o.after), 'utf8')), {choPhepDoiGiayPhep: !!o['cho-phep-doi-giay-phep']});
        for (const r of kq) out((r.muc === 'DAT' ? 'ĐẠT      ' : r.muc === 'LOI' ? 'KHÔNG ĐẠT ' : r.muc === 'CANH_BAO' ? 'CẢNH BÁO  ' : 'THÔNG TIN ') + r.id + ' — ' + r.chiTiet);
        const hong = kq.filter(r => r.muc === 'LOI').length; out(hong ? hong + ' mục KHÔNG ĐẠT.' : 'Không có mục KHÔNG ĐẠT.'); return hong ? 1 : 0;
      }
      case 'verify-rollback': {
        const e = kiemTraHoSoQa(path.resolve(o.profile)); if (e.length) { err(e.join('\n')); return 2; }
        const kq = kiemRollback(path.resolve(o.profile), path.resolve(o.backup));
        for (const r of kq.filter(x => !x.ok)) out('KHÔNG ĐẠT ' + r.tep + ' — ' + r.chiTiet);
        const hong = kq.filter(r => !r.ok).length; out(hong ? hong + ' file khác bản sao lưu.' : 'Hồ sơ khớp bản sao lưu (' + kq.length + ' file).'); return hong ? 1 : 0;
      }
    }
  } catch (e) { err('Lỗi: ' + (e && e.message)); return 2; }
  return 2;
}

if (require.main === module) process.exitCode = chay(process.argv.slice(2));
module.exports = {SPEC, MARKER, kiemTraThamSo, kiemTraHoSoQa, chup, soSanh, sao, kiemRollback, chay, vanTay};
