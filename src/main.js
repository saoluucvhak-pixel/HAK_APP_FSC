'use strict';
const {app, BrowserWindow, ipcMain, dialog, Menu, shell, net, safeStorage, session} = require('electron');
const path = require('path');
const fs = require('fs');
const {Store, SCHEMA_VERSION} = require('./store');
const {Lookup, checkQuery, cleanSearchOpts} = require('./lookup');
const LoRung = require('./lorung');
const Settings = require('./settings');
const DM = require('./datamove');
const Backup = require('./backup');
const AutoBackup = require('./autobackup');
const KhoSaoLuu = require('./khosaoluu');
const {GoogleAuth, fileIdOf} = require('./google-auth');
const {LocalAccount} = require('./local-account');
const CompanyAccount = require('./company-account');
const {CompanyUsers} = require('./company-users');
const {allows} = require('./account-permissions');
const {requestAdmin} = require('./admin-prompt');
const {GiayPhep, FILE_NAME} = require('./giayphep');
const {LicenseClock} = require('./license-clock');
const CompanyJournal = require('./company-journal');
const {moGoogleAnToan} = require('./mo-url-ngoai');
const HAKR1 = require('./hakr1');
const {RecoveryGrant, getInstallationId} = require('./recovery-grant');
let sharedLicenseClock = null;
let recoveryGate = null;
let relaunchingCompany = false, drainingCompany = false, businessInFlight = 0;
const LICENSE_POLICY = require('./license-policy.json');

/* Biến môi trường CHỈ dành cho kiểm thử tự động (giả lập lỗi, thay hộp thoại, đổi nguồn tải bảng tính...): bị xóa trong bản đã đóng gói (bộ cài),
 * để không tiến trình nào trên máy đặt được chúng nhằm bỏ qua hộp thoại xác nhận hay đổi nguồn dữ liệu. HAKQN_USERDATA/HAKQN_DB/HAKQN_SMOKE* vẫn dùng cho kiểm tra khói bản cài. */
const TEST_ONLY_ENV = ['HAKQN_TEST_GOOGLE_BASE', 'HAKQN_CHECK_MODEL', 'HAKQN_FAIL_SAVE', 'HAKQN_SHEET_URL', 'HAKQN_TEST_BACKUP_FAIL', 'HAKQN_LOT_DIR', 'HAKQN_LOT_FILE', 'HAKQN_PICK_DIR', 'HAKQN_PICK_CHOICE',
  'HAKQN_RELOC_DELAY_MS', 'HAKQN_TEST_FAIL_STEP', 'HAKQN_CONFIRM_DEFAULT', 'HAKQN_DOWNLOAD_DIR', 'HAKQN_CLOSE', 'HAKQN_PRINT_DIR', 'HAKQN_TEST_LEGACY_IMPORT', 'HAKQN_RESTORE_FILE', 'HAKQN_SAVEAS_FILE', 'HAKQN_LICENSE_ISSUER', 'HAKQN_LICENSE_ENFORCE', 'HAKQN_LICENSE_PLAIN', 'HAKQN_LICENSE_MACHINE', 'HAKQN_RECOVERY_HAKR1_KEY', 'HAKQN_PHYSICAL_RESTORE_QA', 'HAKQN_TEST_DOI_CHO_MS', 'HAKQN_TEST_AUTOBK_HANG_MS', 'HAKQN_TEST_TREO_DANG_KY', 'HAKQN_TEST_CLOCK_OFFSET_FILE', 'HAKQN_TEST_NO_EXTERNAL_OWNER'];
if (app.isPackaged) TEST_ONLY_ENV.forEach(k => { delete process.env[k]; });
/* TC-58 (chỉ chạy từ mã nguồn): treo tiến trình chính tại một pha đăng ký công ty để kiểm thử bắn SIGKILL tiến trình thật.
 * Bản đóng gói đã xóa biến ở dòng trên và app.isPackaged chặn thêm một lần. */
/* TC-04/05/47 (chỉ chạy từ mã nguồn): đồng hồ giả cho giấy phép = giờ máy + độ lệch (ms) đọc từ tệp. Bản đóng gói dùng Date.now. */
const licenseNow = (!app.isPackaged && process.env.HAKQN_TEST_CLOCK_OFFSET_FILE)
  ? () => { let off = 0; try { off = Number(fs.readFileSync(process.env.HAKQN_TEST_CLOCK_OFFSET_FILE, 'utf8')) || 0; } catch (_) { /* chưa có tệp: lệch 0 */ } return Date.now() + off; }
  : Date.now;
function treoThuDangKy(pha) {
  if (app.isPackaged || process.env.HAKQN_TEST_TREO_DANG_KY !== pha) return;
  fs.writeFileSync(path.join(app.getPath('userData'), 'tc58-treo.txt'), pha + ' ' + process.pid);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 600000);
}
/* Đường dẫn file do giao diện gửi lên (thay hộp thoại chọn file) chỉ nhận khi chạy từ mã nguồn (kiểm thử); bản cài luôn hỏi qua hộp thoại của hệ điều hành */
const rendererPath = p => (!app.isPackaged && typeof p === 'string' && p) ? p : null;

// Kiểm thử/ chạy thử có thể đặt thư mục dữ liệu riêng, không đụng dữ liệu thật
if (process.env.HAKQN_USERDATA) app.setPath('userData', process.env.HAKQN_USERDATA);

const SHEET_ID = '1QD_VeaUgR0_unMb7NzLykFqvGGgUUrWPvSeaff_OPVc';
const DEFAULT_SHEET = 'https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit?usp=sharing';
let lookup = null;
/* Link chia sẻ -> link tải .xlsx chỉ đọc (bảng tính để chế độ "Ai có liên kết đều xem được", không cần đăng nhập) */
function exportUrl(link) {
  if (process.env.HAKQN_SHEET_URL) return process.env.HAKQN_SHEET_URL;
  const id = fileIdOf(link);
  return id ? 'https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx' : null;
}
let gauth = null;
let googleBusy = 0;
let googleLogoutEpoch = 0;
let pendingTabs = null;
function workspaceSession() {
  const currentStore = store, currentLookup = lookup, account = localAccount, member = memberSession, gp = license;
  const scope = accountScope, mode = account?.mode, role = sessionRole(), parent = win;
  return () => !!role && !!currentStore && !!currentLookup && parent === win && !parent?.isDestroyed() &&
    currentStore === store && currentLookup === lookup && account === localAccount && member === memberSession &&
    gp === license && scope === accountScope && scope === congTyDangDung && mode === account?.mode && role === sessionRole() &&
    !manChon && !themCongTy && !dangDoi && !relocating && !drainingCompany && !relaunchingCompany && licenseOk();
}
function clearLookupSession() {
  gauth?.abort();
  gauth = null;
  pendingTabs = null;
}
function googleForWorkspace(current) {
  if (!current()) return null;
  if (!gauth?.isCurrent()) buildGoogleAuth(app.getPath('userData'), store, current);
  return gauth;
}
function lookupSessionChanged() {
  const error = 'Phiên công ty đã thay đổi. Hãy thực hiện lại thao tác.';
  return {ok: false, code: 'SESSION_CHANGED', error, errors: [error]};
}
async function googleTask(fn) {
  const current = workspaceSession();
  if (googleBusy || !current()) return {ok: false, code: 'DANG_BAN', error: 'Chưa mở công ty hoặc đang xử lý một thao tác Google.'};
  const auth = googleForWorkspace(current);
  if (!auth) return lookupSessionChanged();
  const epoch = googleLogoutEpoch;
  const activeTask = () => current() && gauth === auth && epoch === googleLogoutEpoch;
  googleBusy++;
  try {
    const result = await fn(auth, activeTask);
    return activeTask() ? result : lookupSessionChanged();
  } finally { googleBusy--; }
}
/* Giữ bảng tải về trong phiên đã đọc dữ liệu cho tới lúc người dùng chọn đủ ba tab. */
function loadLookup(buf, source, detail, sheetKey, current) {
  if (!current()) return lookupSessionChanged();
  const r = lookup.load(buf, source, detail, {sheetKey});
  pendingTabs = r.pending ? {buf, source, detail, sheetKey, current} : null;
  return r;
}
const sheetKeyOf = link => 'google:' + (fileIdOf(link) || link);
const fetchPublic = async (url, signal) => {
  const res = await net.fetch(url, {signal, redirect: 'follow'});
  if (!res.ok) { const e = new Error('Máy chủ trả lỗi HTTP ' + res.status + (res.status === 401 || res.status === 403 || res.status === 404 ? ' (bảng tính chưa để "Ai có liên kết đều xem được" hoặc sai liên kết; có thể dùng "Đăng nhập Google")' : '')); e.http = res.status; throw e; }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.slice(0, 2).toString() !== 'PK') { const e = new Error('Nội dung tải về không phải bảng tính (bảng tính yêu cầu đăng nhập; có thể dùng "Đăng nhập Google")'); e.http = 401; throw e; }
  return buf;
};
/* Đồng bộ: đã đăng nhập Google -> tải qua Drive API (chỉ đọc); không thì (hoặc API lỗi quyền) tải qua liên kết công khai.
 * Bản tra cứu chỉ được thay khi lookup.load đọc và kiểm tra đủ 3 tab; mọi lỗi đều giữ bản cũ. */
async function syncSheets(targetAuth, current) {
  const targetLookup = lookup;
  if (targetAuth.logoutPending()) {
    const error = 'Chưa hoàn tất đăng xuất Google. Hãy thử đăng xuất lại.';
    return {ok:false, code:'token_storage', error, errors:[error]};
  }
  const link = targetLookup.getMeta('sheetUrl') || DEFAULT_SHEET, url = exportUrl(link);
  if (!url) return targetLookup.failAttempt('google', link, 'Liên kết Google Sheets không hợp lệ');
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 45000);
  const fail = msg => current() ? targetLookup.failAttempt('google', link, msg + '. Bản tra cứu cũ vẫn được dùng.') : lookupSessionChanged();
  try {
    let apiErr = null;
    if (targetAuth.status().signedIn && !process.env.HAKQN_SHEET_URL) {
      try {
        const buf = await targetAuth.exportXlsx(fileIdOf(link), ctl.signal);
        return loadLookup(buf, 'google', link + ' (tài khoản Google)', sheetKeyOf(link), current);
      }
      catch (e) { apiErr = e; if (e.code === 'aborted' || !current()) return lookupSessionChanged(); if (e.code === 'network' || e.code === 'timeout' || e.code === 'token_storage') return fail(e.message); }
    }
    try {
      const buf = await fetchPublic(url, ctl.signal);
      return loadLookup(buf, 'google', link, sheetKeyOf(link), current);
    }
    catch (e) {
      const why = e.name === 'AbortError' ? 'Hết thời gian chờ kết nối' : e.http ? e.message : 'Không kết nối được (' + e.message + ')';
      return fail(apiErr ? 'Đăng nhập Google: ' + apiErr.message + ' · Liên kết công khai: ' + why : why);
    }
  } finally { clearTimeout(timer); }
}

const TITLE = 'HAKQN – Hồ sơ khai thác và vận chuyển gỗ keo';
let store = null, win = null, loc = null;
let localAccount = null, accountScope = null, requireAccountSetup = false;
let companyUsers = null, memberSession = null, installAdmin = null, renewal = null, recoveryOnly = null;
const installAuthorized = () => !!installAdmin && installAdmin.mode === 'account' && installAdmin.unlocked;
const installStatus = () => installAdmin ? {mode: installAdmin.mode, unlocked: installAuthorized(), recoveryQa: !!getRecoveryGate()} : {mode:'unavailable',unlocked:false};
let adminPromptBusy = false;
const sessionRole = () => memberSession ? memberSession.role : localAccount && localAccount.unlocked ? 'admin' : null;
const sessionUnlocked = () => !!sessionRole();
function clearAccountSession() {
  clearLookupSession();
  localAccount = null; accountScope = null; resetAuthAt = 0; companyUsers = null; memberSession = null;
  if (license) license.pendingReset = null;
}
/* TC-67 / TC-23: dấu "hồ sơ đã có quản trị" lưu trong chính SQLite của công ty (khóa lk: — không thuộc hồ sơ, lần lưu hồ sơ không xóa).
 * Tệp tài khoản quản trị (company-accounts/<MST>/local-account.json) bị mất mà dấu còn: KHÔNG cho thiết lập quản trị mới âm thầm —
 * chỉ khi Quản trị bản cài đã đăng nhập ở màn chọn công ty ngay trước khi mở công ty này (quyenDatLaiHoSo). Máy chưa có Quản trị bản cài
 * (chuyển dữ liệu sang máy mới): vẫn cho thiết lập nhưng ghi nhật ký kiểm toán. */
const DAU_QUAN_TRI = 'lk:taiKhoanHoSo';
let quyenDatLaiHoSo = null;
function hoSoDaCoQuanTri() {
  try { return !!(store && store.db.prepare('SELECT 1 FROM meta WHERE key=?').get(DAU_QUAN_TRI)); } catch (e) { return false; }
}
function ghiDauQuanTri() {
  try { if (store && accountScope) store.db.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO NOTHING').run(DAU_QUAN_TRI, JSON.stringify({v: 1, mst: accountScope, at: new Date().toISOString()})); }
  catch (e) { log('WARN', 'Không ghi được dấu quản trị hồ sơ: ' + e.message); }
}
function chanDatLaiQuanTri(account, scope) {
  if (!scope || account?.mode !== 'setup' || !hoSoDaCoQuanTri()) return null;
  if (installAdmin?.mode === 'account' && quyenDatLaiHoSo !== scope) {
    log('WARN', 'AUDIT COMPANY_ADMIN_MISSING_DENIED mst=' + scope, true);
    return {ok: false, code: 'QUAN_TRI_HO_SO_MAT', error: 'Tài khoản quản trị của hồ sơ công ty này đã bị mất hoặc bị xóa. Để thiết lập lại, Quản trị bản cài cần đăng nhập ở màn chọn công ty rồi mở lại công ty này.'};
  }
  log('WARN', 'AUDIT COMPANY_ADMIN_RESETUP mst=' + scope + (installAdmin?.mode === 'account' ? ' by=install-admin' : ' by=no-install-admin'), true);
  return null;
}
function selectAccountScope() {
  const ud = app.getPath('userData'), mst = congTyDangDung;
  if (localAccount && accountScope === mst) return;
  clearAccountSession();
  if (mst) {
    const gp = CongTyGp.docCauHinh(license.config);
    if (!license.valid || !gp.ok || gp.mst !== mst) throw new Error('Không xác minh được phạm vi tài khoản công ty.');
    const ds = DsCongTy.docDs(ud);
    if (!ds.loi && !ds.hong && ds.items.length === 1 && ds.items[0].mst === mst && !fs.existsSync(path.join(CompanyAccount.accountDir(ud, mst), 'local-account.json')) && fs.existsSync(path.join(ud, 'local-account.json'))) {
      const du = CongTyGp.docDuLieu(dbFileHienTai());
      if (du.marker === mst) CompanyAccount.migrateLegacyAccount(ud, mst, mst);
      else throw new Error('Chưa xác minh được chủ sở hữu tài khoản cũ; giữ nguyên tài khoản nguồn.');
    }
    localAccount = CompanyAccount.openCompanyAccount(ud, mst);
    // Kiểm thử E2E (chỉ chạy từ mã nguồn): coi quản trị thành viên là quản trị cuối (hasExternalOwner=false) để chạm nhánh bảo vệ của CompanyUsers qua IPC thật. Bản đóng gói bỏ biến này (TEST_ONLY_ENV).
    companyUsers = new CompanyUsers(CompanyAccount.accountDir(ud, mst), !app.isPackaged && process.env.HAKQN_TEST_NO_EXTERNAL_OWNER === '1' ? {hasExternalOwner: false} : undefined);
  } else localAccount = new LocalAccount(ud, {requireSetup: requireAccountSetup});
  accountScope = mst;
}
/* Cấp phép offline HAK v4 (xem src/capphep.js, src/giayphep.js). Mã app cố định, ổn định giữa các phiên bản: KHÔNG đổi (đổi là mọi giấy phép đã cấp mất hiệu lực).
 * Tên hiển thị lấy từ package.json (productName). Cổng cấp phép đứng TRƯỚC cổng tài khoản: chưa kích hoạt thì không mở được hồ sơ, không gọi được kênh IPC nào khác. */
const LICENSE_PRODUCT = 'com.hakgroup.hakqn';
const BAT_BUOC_CONG_TY = LICENSE_POLICY.batBuocCongTy === true;   // chính sách: giấy phép không có thông tin công ty bị chặn (mặc định: chỉ thông báo)
const THIEU_CONG_TY_MSG = 'Giấy phép chưa có thông tin công ty. Nhờ HAK cấp lại giấy phép có thông tin công ty mua hàng để HAKQN đối chiếu mã số thuế.';
const ARG_ACTIVATE_INSTALL = process.argv.includes('--hakqn-activate-install');   // bộ cài (Setup) gọi: chỉ hiện màn kích hoạt, thoát 0 khi xong, 1 khi hủy
const ARG_LICENSE_CHECK = process.argv.includes('--hakqn-license-check');         // bộ cài gọi khi cập nhật: không hiện cửa sổ, thoát 0 nếu giấy phép đã lưu còn hợp lệ
let license = null;
/* Setup còn truyền --hakqn-install-mode=moi|capnhat nhưng hai chế độ chạy như nhau: luôn đối chiếu MST giấy phép với dữ liệu; Cài mới không gắn dữ liệu cũ sang công ty khác,
 * công ty của giấy phép chưa có trong danh sách được thêm như công ty mới (khung "Tạo dữ liệu cho công ty này"). */
let resetAuthAt = 0;   // thời điểm HAK phê duyệt đặt lại mật khẩu (xác minh giấy phép đạt); 0 = chưa có / đã dùng
const licenseOk = () => !!license && license.valid;
const CongTyGp = require('./congtygp');
const DsCongTy = require('./congty-ds');
const CongTyChuyen = require('./congty-chuyen');
/* Nhiều công ty trên một máy (companies.json, src/congty-ds.js): MST công ty đang dùng theo danh sách; '' = luồng một công ty cũ (giấy phép license.haklic,
 * không dùng danh sách — vd giấy phép chưa có thông tin công ty). settings.json vẫn là nơi đọc thư mục dữ liệu / sao lưu: đổi công ty ghi thư mục của công ty đích vào đó. */
let congTyDangDung = '';
const CongTyTao = require('./congty-tao');
/* Setup truyền --hakqn-data-dir=<thư mục> (thư mục dữ liệu chọn trong bộ cài): tạo dữ liệu cho công ty mới ở đó, không hỏi chọn thư mục. */
const ARG_DATA_DIR = (() => { const a = process.argv.find(x => x.startsWith('--hakqn-data-dir=')); const v = a ? a.slice('--hakqn-data-dir='.length).trim() : ''; return v && path.isAbsolute(v) ? path.resolve(v) : ''; })();
/* Giấy phép vừa nhận ở màn kích hoạt được ghi vào file tạm này trước, rồi mới đổi sang tên của công ty (license-<MST>.haklic) khi biết đích:
 * không bao giờ ghi đè file giấy phép của công ty khác (vd công ty đang dùng có giấy phép hết hạn). */
const GP_TAM = 'license-moi.haklic';
/* Danh sách công ty không dùng được để đổi (đọc lỗi / hỏng): trả {ok: false, ...} để nơi gọi dừng mà KHÔNG đổi gì; null = dùng được. */
function dsKhongDung(ds, ud) {
  if (ds.loi) return {ok: false, code: 'DS_LOI', error: DsCongTy.moTaLoiDoc(ud, ds)};
  if (ds.hong) return {ok: false, code: 'DS_HONG', error: 'Danh sách công ty (' + path.join(ud, DsCongTy.FILE) + ') bị hỏng. Đã giữ bản .bad; hãy thêm lại công ty.'};
  return null;
}
/* Đổi thư mục dữ liệu của công ty đang dùng (Cài đặt → Đổi thư mục dữ liệu; màn lỗi dữ liệu → Chọn cơ sở dữ liệu khác / Dùng vị trí mặc định), dùng chung:
 * chayThuThuMucDuLieu: chạy thử TRƯỚC khi đổi gì — thư mục đích đã là của công ty khác trong danh sách (hoặc danh sách đọc lỗi) → trả lỗi; null = được đổi.
 * ghiThuMucDuLieuVaoDs: SAU khi đã đổi xong, ghi thư mục mới vào mục công ty đang dùng trong companies.json; lỗi không hoàn tác việc đổi, trả câu cảnh báo ('' = ổn).
 * Không có danh sách / công ty đang dùng không có trong danh sách (máy một công ty cũ): bỏ qua. */
function chayThuThuMucDuLieu(userDir, want) {
  if (!congTyDangDung) return null;
  const ds = DsCongTy.docDs(userDir);
  if (ds.loi) return {ok: false, code: 'DS_LOI', error: DsCongTy.moTaLoiDoc(userDir, ds) + ' Chưa đổi thư mục dữ liệu.'};
  if (ds.hong || !DsCongTy.tim(ds, congTyDangDung)) return null;
  try { DsCongTy.kiemTraVungDuLieu(ds,userDir,congTyDangDung,want); DsCongTy.capNhat(ds, congTyDangDung, {dataDir: CongTyChuyen.chuanThuMuc(userDir, want), chuaRoThuMuc: false}); return null; }
  catch (er) {
    if (er.code === 'TRUNG_THU_MUC') return {ok: false, code: er.code, error: er.message + ' Mỗi công ty cần một thư mục dữ liệu riêng; không chuyển gì cả. Hãy chọn thư mục khác.'};
    throw er;
  }
}
function ghiThuMucDuLieuVaoDs(userDir, want) {
  try {
    const ds = DsCongTy.docDs(userDir);
    if (ds.loi) throw new Error(DsCongTy.moTaLoiDoc(userDir, ds));
    if (ds.hong) return 'Danh sách công ty (' + path.join(userDir, DsCongTy.FILE) + ') bị hỏng nên chưa cập nhật được thư mục dữ liệu.';
    if (congTyDangDung && DsCongTy.tim(ds, congTyDangDung)) DsCongTy.ghiDs(userDir, DsCongTy.capNhat(ds, congTyDangDung, {dataDir: CongTyChuyen.chuanThuMuc(userDir, want), chuaRoThuMuc: false}));
    return '';
  } catch (er) {
    log('ERROR', 'Không cập nhật được thư mục dữ liệu trong danh sách công ty: ' + er.message);
    return 'Dữ liệu đã chuyển nhưng chưa cập nhật được thư mục mới vào danh sách công ty (' + er.message + '). Ở màn chọn công ty, bấm “Đổi thư mục…” và chọn lại ' + (want || userDir) + '.';
  }
}
/* Thư mục sao lưu (SQL / JSON / thứ hai) mới chọn cho công ty đang dùng không được là thư mục sao lưu của công ty khác trong danh sách:
 * bản tự sao lưu đặt tên theo ngày nên công ty này sẽ ghi đè / xoay vòng xóa bản của công ty kia. Trả câu lỗi, hoặc '' nếu được. */
function loiThuMucSaoLuu(dir) {
  if (!dir || !congTyDangDung) return '';
  const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud);
  if (ds.loi) return DsCongTy.moTaLoiDoc(ud, ds) + ' Chưa đổi thư mục sao lưu.';
  if (ds.hong) return '';
  const t = CongTyChuyen.congTyDungThuMucSaoLuu(ds, ud, congTyDangDung, dir);
  return t ? 'Thư mục “' + dir + '” đang là thư mục sao lưu của công ty “' + t.ten + '” (MST ' + CongTyGp.hienMst(t.mst) + '). Bản tự sao lưu đặt tên theo ngày nên hai công ty dùng chung một thư mục sẽ ghi đè và xóa bản của nhau; hãy chọn thư mục khác cho công ty này. Không đổi gì.' : '';
}
/* Giấy phép hợp lệ của công ty CHƯA có trong danh sách, đang chờ người dùng tạo dữ liệu (khung "Tạo dữ liệu cho công ty này"): {gp: GiayPhep, cfg: docCauHinh}.
 * Không phải `license` (cổng IPC vẫn đóng cho đến khi dữ liệu được tạo và công ty được kích hoạt). */
let gpCho = null;
/* Màn chọn công ty (renderer/congty.html): manChon = cửa sổ đang ở màn đó (chỉ lúc này mới chọn / thêm công ty được, dữ liệu đã đóng).
 * themCongTy = đang ở màn kích hoạt do bấm "Thêm công ty": {license} của công ty trước đó, trả lại khi người dùng quay lại danh sách. */
let manChon = false, themCongTy = null, dangDoi = false, moTuManChon = false;
const dbFileHienTai = () => Settings.resolve(app.getPath('userData'), process.env).dbFile;
/* Công ty trong giấy phép phải KHỚP dữ liệu trên máy theo mã số thuế (src/congtygp.js). Không khớp: giấy phép bị đánh dấu không dùng được kèm lý do rõ ràng
 * và app đề nghị cấp phép lại. Bản QA / chạy từ mã nguồn (bypass) không đối chiếu. Setup "Cài mới" cũng đối chiếu (không gắn dữ liệu sang công ty khác). */
function kiemTraCongTy() {
  if (!license || !license.valid || license.trangThai.bypass) return {ok: true};
  const gp = CongTyGp.docCauHinh(license.config);
  if (!gp.ok && gp.code === 'GP_THIEU_CONG_TY') {
    if (BAT_BUOC_CONG_TY) { license.tuChoi(gp.code, THIEU_CONG_TY_MSG); log('WARN', 'Giấy phép thiếu công ty (chính sách bắt buộc)'); return {ok: false, code: gp.code, error: THIEU_CONG_TY_MSG}; }
    log('INFO', 'Giấy phép chưa có thông tin công ty: chạy như trước, chưa đối chiếu mã số thuế.');
    thongBaoCongTy.push('Giấy phép chưa có thông tin công ty nên HAKQN chưa đối chiếu mã số thuế. Nhờ HAK cấp lại giấy phép có thông tin công ty mua hàng để bật kiểm tra.');
    return {ok: true, hanhDong: 'chua-co-cong-ty'};
  }
  let r = gp;
  if (gp.ok) {
    try { r = CongTyGp.doiChieuChuSoHuu(gp, CongTyGp.docDuLieu(dbFileHienTai())); }
    catch (e) { log('WARN', 'Không đọc được dữ liệu để đối chiếu công ty: ' + e.message); r = {ok: true, hanhDong: 'bo-qua'}; }   // lỗi dữ liệu do chính màn mở dữ liệu báo
  }
  if (!r.ok) { license.tuChoi(r.code, r.error); log('WARN', 'Giấy phép không khớp công ty (' + r.code + ')'); return r; }
  return r;
}
/* Cơ sở dữ liệu `st` (đang mở) có cùng công ty với giấy phép không? Trả thông báo lỗi, hoặc null nếu khớp / không cần đối chiếu. Dùng khi MỞ hoặc ĐỔI cơ sở dữ liệu
 * giữa phiên (đổi thư mục dữ liệu, chọn dữ liệu khác): không để dữ liệu của công ty khác lặng lẽ được gắn với giấy phép này. */
function lechCongTyCuaStore(st) {
  if (!license || !license.valid || license.trangThai.bypass) return null;
  const gp = CongTyGp.docCauHinh(license.config);
  if (!gp.ok) return null;
  const r = CongTyGp.doiChieuChuSoHuu(gp, CongTyGp.docTuDb(st.db));
  return r.ok ? null : r.error;
}
/* Bản sao lưu / gói nhập từ bên ngoài có cùng công ty với giấy phép không (lỗi thì trả thông báo, không thì null). */
function lechDuLieuNgoaiCongTy(companies, marker) {
  if (!license || !license.valid || license.trangThai.bypass) return null;
  return CongTyGp.lechDuLieuNgoai(CongTyGp.docCauHinh(license.config), companies, marker);
}
function lechFileNgoaiCongTy(file) {
  if (/\.json$/i.test(file)) { const d = JSON.parse(fs.readFileSync(file, 'utf8')); return lechDuLieuNgoaiCongTy(d && d.congTy, null); }
  const du = CongTyGp.docDuLieu(file); return lechDuLieuNgoaiCongTy(du.companies, du.marker);
}
/* Ghi công ty từ giấy phép vào dữ liệu đang mở `st` (MST gốc + công ty cùng MST). Gọi sau khi đối chiếu đạt. */
let thongBaoCongTy = [];   // thông báo cho người dùng sau khi mở dữ liệu (lấy một lần qua congty:thongBao)
function ganCongTyVaoDuLieu(st) {
  if (!license || !license.valid || license.trangThai.bypass) return;
  const gp = CongTyGp.docCauHinh(license.config);
  if (!gp.ok) return;
  const kq = {thongBao: []}; CongTyGp.ganVaoStore(st, gp, undefined, kq); kq.thongBao.forEach(t => log('INFO', 'CONG_TY_GIAY_PHEP ' + t)); thongBaoCongTy.push(...kq.thongBao);
}
let dataIssue = null;        // khác null khi vị trí dữ liệu đã cấu hình không mở được: KHÔNG tự dùng bản mặc định, chờ người dùng chọn
let relocating = null;       // Promise khi đang đổi thư mục dữ liệu: mọi thao tác ghi chờ xong rồi mới chạy trên cơ sở dữ liệu mới
let notice = null;           // thông báo hiện sau khi cửa sổ tải lại từ cơ sở dữ liệu mới (không phụ thuộc vào renderer kịp lưu trước khi tải lại)
let backingUp = false;       // đang sao lưu toàn bộ: chặn bấm hai lần

/* Nhật ký lỗi: không ghi dữ liệu cá nhân (che dãy từ 6 chữ số liên tiếp: CCCD, số điện thoại...) và không ghi nội dung hồ sơ */
function log(level, msg, required = false) {
  try {
    const dir = path.join(app.getPath('userData'), 'logs'); fs.mkdirSync(dir, {recursive: true});
    const clean = String(msg).replace(/\d{6,}/g, '***').slice(0, 300);
    fs.appendFileSync(path.join(dir, 'app.log'), new Date().toISOString() + ' ' + level + ' ' + clean + '\n');
  } catch (e) { if (required) throw e; }
}

function buildGoogleAuth(dir, currentStore, current) {
  if (gauth) { try { gauth.abort(); } catch (_) {} gauth = null; }
  const googleDir = congTyDangDung ? path.join(dir, 'company-auth', congTyDangDung) : dir;
  let databaseId = '';
  try { if (currentStore?.db) databaseId = CongTyGp.docTuDb(currentStore.db).databaseId || ''; } catch (_) {}
  const accountId = memberSession ? 'member:' + memberSession.user
    : localAccount?.mode === 'account' ? 'owner:' + (localAccount.record?.user || '')
    : localAccount?.mode === 'single' ? 'single'
    : '';
  const context = {
    product: LICENSE_PRODUCT,
    installation: path.resolve(dir),
    companyId: congTyDangDung || '',
    databaseId: databaseId || currentStore.writerLease?.target || path.resolve(currentStore.file),
    accountId
  };
  // Kiểm thử E2E (chỉ chạy từ mã nguồn): trỏ Google về máy chủ giả trên localhost. Bản đóng gói bỏ biến này (TEST_ONLY_ENV).
  const gBase = !app.isPackaged && process.env.HAKQN_TEST_GOOGLE_BASE;
  const gOpts = gBase ? {authUrl: gBase + '/auth', tokenUrl: gBase + '/token', driveBase: gBase + '/drive/v3', allowUntrustedEndpoints: true,
    openExternal: async u => { const r = await fetch(u, {redirect: 'manual'}); const loc = r.headers.get('location'); if (loc) await fetch(loc, {redirect: 'manual'}); }} : {};
  gauth = new GoogleAuth({dir: googleDir, configDir: dir, context, isCurrent: current, fetch: (u, o) => net.fetch(u, o), openExternal: moGoogleAnToan(u => shell.openExternal(u), log), safeStorage, ...gOpts});
  // Token Google legacy (google-token.bin) không được tự chuyển/nạp (quyết định chính sách 3.9.1): người dùng chủ động kết nối Google.
}

function openStore() {
  const dir = app.getPath('userData'); fs.mkdirSync(dir, {recursive: true});
  clearLookupSession();
  if (store) { try { store.db.close(); } catch (e) { /* đã đóng */ } store = null; }
  autoBkRev = null;
  loc = Settings.resolve(dir, process.env);
  // Kiểm tra cả thư mục lẫn file hakqn.sqlite đã cấu hình TRƯỚC khi mở (Store sẽ tự tạo file trống nếu thiếu): không tự chuyển sang bản mặc định
  const chk = Settings.checkConfigured(dir, process.env);
  if (chk.state !== 'ok') { dataIssue = chk; lookup = null; log('ERROR', 'Không truy cập được dữ liệu đã cấu hình (' + chk.code + ')'); return false; }
  try {
    // Verify the existing database before Store can create or migrate it.
    if (congTyDangDung && !fs.existsSync(loc.dbFile)) throw Error('Không tìm thấy dữ liệu công ty đã đăng ký; không tạo cơ sở dữ liệu trắng.');
    if (fs.existsSync(loc.dbFile)) {
      if (congTyDangDung) {
        const ds = DsCongTy.docDs(dir);
        if (ds.loi || ds.hong) throw Error('Danh sách công ty không hợp lệ.');
        const item = DsCongTy.tim(ds, congTyDangDung);
        if (!item || item.removed) throw Error('Không xác minh được hồ sơ công ty.');
        DsCongTy.kiemTraVungDuLieu(ds,dir,item.mst,path.dirname(loc.dbFile));
        DsCongTy.kiemTraDatabaseId(item, CongTyGp.docDuLieu(loc.dbFile));
      }
      const insp = DM.inspect(loc.dbFile, SCHEMA_VERSION);
      if (!insp.ok) throw Error(insp.error);
      if (license?.valid && !license.trangThai.bypass) {
        const gp = CongTyGp.docCauHinh(license.config);
        if (gp.ok) {
          const checked = CongTyGp.doiChieuChuSoHuu(gp, CongTyGp.docDuLieu(loc.dbFile));
          if (!checked.ok) throw Error(checked.error);
        }
      }
    }
    fs.mkdirSync(path.dirname(loc.dbFile), {recursive: true});
    store = setupLock?.matchesDb?.(loc.dbFile)
      ? setupLock.handoffDb(() => new Store(loc.dbFile, {log, backupDir: loc.backupDir}), loc.dbFile)
      : new Store(loc.dbFile, {log, backupDir: loc.backupDir});
    const lech = lechCongTyCuaStore(store);
    if (lech) {   // dữ liệu của công ty khác (vd chọn thư mục dữ liệu khác): không mở, không ghi đè mã số thuế gốc
      try { store.db.close(); } catch (e) { /* đã đóng */ }
      store = null; lookup = null;
      dataIssue = {state: 'unavailable', path: loc.dbFile, dir: path.dirname(loc.dbFile), code: 'COMPANY_MISMATCH', reason: lech};
      log('WARN', 'Dữ liệu không cùng công ty với giấy phép: ' + lech); return false;
    }
    ganCongTyVaoDuLieu(store); // failure must stop opening the company
    if (congTyDangDung && license?.valid && !license.trangThai.bypass) {
      const ds = DsCongTy.docDs(dir), item = DsCongTy.tim(ds, congTyDangDung);
      if (ds.loi || ds.hong || !item || item.removed) throw Error('Không xác minh được registry công ty.');
      const binding = CongTyGp.docTuDb(store.db);
      if (binding.marker !== item.mst || !binding.databaseId || binding.productId !== LICENSE_PRODUCT) throw Error('Thiếu định danh cơ sở dữ liệu.');
      DsCongTy.kiemTraDatabaseId(item, binding);
      if (!item.databaseId) DsCongTy.ghiDs(dir, DsCongTy.capNhat(ds, item.mst, {databaseId: binding.databaseId}));
    }
    lookup = new Lookup(store); dataIssue = null;
  } catch (e) {
    if (gauth) { try { gauth.abort(); } catch (_) {} gauth = null; }
    if (store) {
      try { store.close(); } catch (closeError) { log('ERROR', 'Không đóng được SQLite sau lỗi mở: ' + closeError.message); app.exit(3); }
    }
    store = null; lookup = null; gauth = null;
    dataIssue = {state: 'unavailable', path: loc.dbFile, dir: path.dirname(loc.dbFile), code: 'OPEN_FAILED', reason: Settings.describeError(e, loc.dbFile)};
    log('ERROR', 'Không mở được cơ sở dữ liệu: ' + e.message); return false;
  }
  loc.missing.forEach(m => log('WARN', 'Thư mục sao lưu đã chọn không còn: ' + m + ', dùng mặc định'));
  runAutoBackup();
  return true;
}

/* Tự sao lưu xoay vòng hằng ngày khi mở cơ sở dữ liệu (src/autobackup.js): chạy nền, không chặn khởi động; lỗi chỉ ghi nhật ký và hiện ở Cài đặt hệ thống */
let autoBk = null;   // kết quả lần chạy gần nhất trong phiên
let autoBkP = null;  // Promise của lần chạy đang dở (kiểm tra khói chờ xong rồi mới thoát)
let autoBkRev = null;   // phiên bản dữ liệu (store.rev) mà bản tự sao lưu của hôm nay đã chứa; khác store.rev = có thay đổi chưa vào bản tự sao lưu
/* lamMoi (đóng ứng dụng, hẹn giờ, bấm "Tự sao lưu ngay"): nếu dữ liệu đã đổi sau bản của hôm nay thì LÀM MỚI bản đó, để bản tự sao lưu chứa cả việc làm trong ngày
 * (trước đây bản của hôm nay chỉ tạo lúc mở lần đầu nên là dữ liệu của hôm trước). Các lần chạy xếp hàng, không chạy chồng. */
function runAutoBackup(lamMoi, chepLai = false) {
  let st; try { st = Settings.load(app.getPath('userData')); } catch (e) { return Promise.resolve(); }
  if (!st.autoKeep || st.autoChuKy === 'tat') { autoBk = {ok: true, skipped: true, reason: 'off'}; return Promise.resolve(); }
  const s = store, dir = loc.backupDir;
  const task = (autoBkP || Promise.resolve()).then(() => {
    if (!s || store !== s) return;   // cơ sở dữ liệu đã đổi (đổi thư mục dữ liệu) trong lúc chờ
    const rev = s.rev, refresh = !!lamMoi && rev !== autoBkRev;
    const thuChepLai = chepLai || autoBk?.copy2?.ok === false;
    return AutoBackup.tuDong(s, {keep: st.autoKeep, dir, refresh, chuKy: st.autoChuKy}).then(r => {   // phiếu #13a: chu kỳ ngày / tuần / 2 giờ
      autoBk = {...r, at: new Date().toISOString()};
      if (r.ok && (!r.skipped || autoBkRev === null)) autoBkRev = rev;   // lần đầu trong phiên: bản của hôm nay (nếu có) do lần đóng trước làm mới, coi như đã chứa dữ liệu lúc mở
      if (r.ok && r.file && st.backupDir2) { const c = AutoBackup.copyTo(r.file, st.backupDir2, st.autoKeep, {overwrite: !!r.refreshed || thuChepLai, chuKy: st.autoChuKy}); autoBk.copy2 = c; if (!c.ok) log('ERROR', 'Chép bản tự sao lưu sang thư mục thứ hai không được: ' + c.error); }   // ổ ngoài rút ra: bản chính vẫn còn
      if (!r.ok) log('ERROR', 'Tự sao lưu hằng ngày không được: ' + r.error);
      else if (!r.skipped) log('INFO', 'Tự sao lưu hằng ngày: ' + path.basename(r.file) + (r.refreshed ? ' (làm mới)' : '') + (r.removed.length ? ' (xóa ' + r.removed.length + ' bản cũ)' : ''));
    });
  }).catch(e => { autoBk = {ok: false, error: e.message}; });
  autoBkP = task;
  // Only the current queue tail may clear the pending marker.
  const clear = () => { if (autoBkP === task) autoBkP = null; };
  task.then(clear, clear);
  return task;
}
const autoBackupStale = () => !!store && autoBkRev !== null && store.rev !== autoBkRev;

const NO_STORE = () => 'Chưa mở được cơ sở dữ liệu' + (dataIssue ? ': ' + dataIssue.reason + ' (' + dataIssue.path + ')' : '') + '. Hãy xử lý ở màn hình thông báo trước.';
/* Tự kiểm cấu trúc 2.0 (chỉ khi chạy từ mã nguồn, HAKQN_CHECK_MODEL=<file nhật ký>): sau mỗi lần lưu, dữ liệu trong SQLite phải ĐÃ CHUẨN HÓA
 * (mọi lô có đội, mọi nhân công có doiId: chuẩn hóa lại không đổi gì) và dựng lại dạng cũ không lỗi; sai lệch ghi vào file nhật ký. CI chạy cả bộ e2e với biến này. */
function checkModel(where) {
  const f = process.env.HAKQN_CHECK_MODEL; if (!f || !store) return;
  try {
    const M = require('./model'), db = JSON.parse(JSON.stringify(store.load()));
    require('assert').deepStrictEqual(M.ensureDb(db), db); M.legacyDb(db);
    fs.appendFileSync(f, 'OK ' + where + '\n');
  } catch (e) { fs.appendFileSync(f, 'LECH ' + where + ' ' + String(e.message).slice(0, 4000).replace(/\n/g, ' ⏎ ') + '\n'); }
}
/* TC-40: nhật ký kiểm toán khi tầng lưu (Store._kiemKhoaCongTy) chặn sửa/xóa trường khóa theo giấy phép; trả kèm số lần chặn cho giao diện */
function auditKhoa(r, kenh) {
  const ds = store && Array.isArray(store.auditKhoa) ? store.auditKhoa.splice(0) : [];
  ds.forEach(x => log('WARN', 'AUDIT TRUONG_KHOA ' + JSON.stringify({kenh, ...x}), true));
  return ds.length && r && typeof r === 'object' ? {...r, khoaDongBo: ds.length} : r;
}
function wrap(fn, anyState) { return (...a) => { try { if (!store && !anyState) throw Object.assign(new Error(NO_STORE()), {unavailable: true}); return {ok: true, ...fn(...a)}; } catch (e) { if (e.code !== 'STALE') log('ERROR', e.message); return {ok: false, error: e.message, code: e.code, unavailable: !!e.unavailable, ...(e.blockedOwners && {blockedOwners: e.blockedOwners})}; } }; }
/* Mọi thao tác ghi/đọc dữ liệu chờ nếu đang đổi thư mục dữ liệu: không mất thao tác lưu phát sinh lúc đó, và chạy trên cơ sở dữ liệu mới sau khi chuyển */
const licenseDenied = () => {
  const status = license?.status();
  return {ok:false,code:status?.code==='EXPIRED'?'EXPIRED':'LICENSE_REQUIRED',
    error:status?.reason || 'Chưa kích hoạt giấy phép HAK cho máy này.'};
};
const afterReloc = fn => async (...a) => {
  if (relocating) {
    const gp=license, account=localAccount, member=memberSession, scope=accountScope;
    try { await relocating; } catch (e) { /* lỗi đã được báo ở nơi đổi */ }
    if (gp!==license||account!==localAccount||member!==memberSession||scope!==accountScope||!sessionUnlocked())
      return {ok:false,code:'ACCOUNT_LOCKED',error:'Phiên làm việc đã thay đổi.'};
  }
  if (!licenseOk()) return licenseDenied();
  return fn(...a);
};

function registerIpc() {
  const fromMainFrame = e => win && !win.isDestroyed() && e.sender === win.webContents &&
    e.senderFrame != null && e.senderFrame === win.webContents.mainFrame;
  const denied = () => ({ok: false, error: 'Nguồn IPC không hợp lệ'});
  const forbidden = () => ({ok: false, code: 'FORBIDDEN', error: 'Tài khoản không có quyền thực hiện thao tác này.'});
  const locked = () => ({ok: false, code: 'ACCOUNT_LOCKED', error: 'Hãy đăng nhập để sử dụng hồ sơ.'});
  const unlicensed = licenseDenied;
  const accountChannels = new Set(['account:status', 'account:login', 'account:create', 'account:configureSingle', 'account:resetRequest', 'account:resetCopy', 'account:resetVerify', 'account:resetSet', 'account:resetCancel']);
  // chạy được khi chưa có giấy phép hợp lệ: giấy phép và danh sách công ty (chọn / tạo công ty, không đọc hồ sơ)
  const licenseChannels = new Set(['license:status', 'license:request', 'license:copy', 'license:submit', 'license:quit', 'congty:ds', 'congty:chon', 'congty:them', 'congty:veDs', 'congty:doiThuMuc', 'congty:taoMoi', 'congty:thuMucMoi', 'congty:huyMoi', 'congty:go', 'congty:ketNoiLai', 'congty:recovery']);
  const installChannels = new Set(['install:status','install:login','install:lock','install:create','install:resetRequest','install:resetCopy','install:resetVerify','install:resetSet','install:resetCancel','renew:request','renew:copy','renew:submit','renew:cancel']);
  const installMutations = new Set(['congty:them','congty:doiThuMuc','congty:taoMoi','congty:thuMucMoi','license:submit','congty:go','congty:ketNoiLai']);
  let activationBusy = false;
  const activationChannels = new Set(['license:request','license:copy','license:submit','license:quit','congty:veDs','congty:taoMoi','congty:thuMucMoi','congty:huyMoi']);
  const recoveryChannels = new Set(['account:status','account:resetRequest','account:resetCopy','account:resetVerify','account:resetSet','account:resetCancel','account:resetBack']);
  const singleSensitive = new Set([
    'account:create','account:disable','settings:setData','data:pickOther','data:useDefault',
    'restore:pick','bk:restore','bk:restoreOwner','bk:restoreForest','bk:delete',
    'owners:purgeUnlisted','import:apply','lot:apply',
    'settings:setBackup','settings:setBackupJson','settings:setBackup2','settings:setBackup2Dir',
    'settings:setAutoKeep','settings:setAutoChuKy',
    'lookup:setSheet','lookup:importExcel','lookup:confirmTabs','google:login','google:logout'
  ]);
  // Authorization belongs to this pending IPC invocation, never a reusable global token.
  async function authorizeSingle(e, channel) {
    const account = localAccount, scope = accountScope, parent = win;
    const valid = () => fromMainFrame(e) && parent === win && account === localAccount &&
      scope === accountScope && scope === congTyDangDung && !!scope && licenseOk() &&
      account?.mode === 'single' && account.unlocked && !memberSession &&
      !manChon && !themCongTy && !recoveryOnly && !dangDoi && !drainingCompany && !relaunchingCompany;
    if (!valid()) return forbidden();
    if (adminPromptBusy) return {ok:false,code:'DANG_BAN',error:'Đang xác thực quản trị.'};
    if (!account.status().protectedSingle) return {ok:false,code:'STEP_UP_REQUIRED',error:'Chưa thiết lập mật khẩu quản trị.'};
    adminPromptBusy = true;
    try {
      const approved = await requestAdmin(parent, credentials => account.verifySingle(credentials), channel);
      if (!valid()) return locked();
      return approved.ok ? {ok:true} : approved;
    } finally {adminPromptBusy = false;}
  }
  const restoreSensitive = new Set(['restore:pick','bk:restore','bk:restoreOwner','bk:restoreForest','import:apply','bk:delete']);
  async function authorizeRestore(e,channel) {
    const account=localAccount, users=companyUsers, member=memberSession, scope=accountScope, parent=win, currentStore=store;
    const valid=()=>fromMainFrame(e)&&parent===win&&account===localAccount&&users===companyUsers&&member===memberSession&&scope===accountScope&&scope===congTyDangDung&&!!scope&&currentStore===store&&licenseOk()&&sessionUnlocked()&&sessionRole()==='admin'&&!manChon&&!themCongTy&&!recoveryOnly&&!dangDoi&&!drainingCompany&&!relaunchingCompany&&!relocating;
    if(!valid())return forbidden();
    if(adminPromptBusy)return {ok:false,code:'DANG_BAN',error:'Đang xác thực quản trị.'};
    adminPromptBusy=true;
    try{
      const approved=await requestAdmin(parent,async credentials=>{
        if(!valid())return forbidden();
        if(!member)return account.verifyAdmin(credentials);
        const result=await users.authenticate(credentials);
        return result.ok&&result.role==='admin'&&result.user===member.user?{ok:true}:forbidden();
      },channel);
      if(!valid())return locked();
      return approved.ok?{ok:true}:approved;
    }finally{adminPromptBusy=false;}
  }
  const handle = (channel, fn) => ipcMain.handle(channel, async (e, ...args) => {
    if (!fromMainFrame(e)) return denied();
    if (recoveryOnly) {
      if (!recoveryChannels.has(channel)) return forbidden();
      if (localAccount !== recoveryOnly.account || license !== recoveryOnly.gp || accountScope !== recoveryOnly.mst) return forbidden();
      return fn(e,...args);
    }
    if (drainingCompany || relaunchingCompany) return {ok:false,code:'DANG_BAN',error:'Đang đóng phiên công ty.'};
    if (activationChannels.has(channel)) {
      if (manChon || store || (licenseOk() && !themCongTy) || dangDoi || activationBusy) return forbidden();
      if (themCongTy && !installAuthorized()) return forbidden();
    }
    if (channel === 'congty:ds' && !manChon) return forbidden();
    if (installChannels.has(channel)) {
      if (channel === 'install:create' && localAccount?.mode === 'single') {
        const approved = await authorizeSingle(e, channel);
        if (!approved.ok) return approved;
      }
      return fn(e, ...args);
    }
    if (installMutations.has(channel)) {
      const ds = DsCongTy.docDs(app.getPath('userData'));
      if (ds.loi || ds.hong || ds.items.length || installAdmin?.mode !== 'setup') {
        if (!installAuthorized()) return {ok:false,code:'INSTALL_ADMIN_REQUIRED',error:'Cần đăng nhập quản trị bản cài.'};
      }
    }
    if (licenseChannels.has(channel)) {
      if (channel === 'license:request' || channel === 'license:submit') {
        activationBusy=true;
        try {return Promise.resolve(fn(e,...args)).finally(()=>activationBusy=false);}
        catch(err){activationBusy=false;throw err;}
      }
      if(channel==='license:quit' && (dangTao || gpCho)) return forbidden();
      return fn(e,...args);
    }
    if (!licenseOk()) return unlicensed();   // chưa có giấy phép hợp lệ: không kênh nào khác chạy (kể cả đăng nhập tài khoản)
    if (!localAccount || manChon || themCongTy || accountScope !== congTyDangDung) return locked();
    if (!sessionUnlocked() && !accountChannels.has(channel)) return locked();
    if (localAccount.mode === 'single' && accountScope && singleSensitive.has(channel)) {
      const approved = await authorizeSingle(e, channel);
      if (!approved.ok) return approved;
    }
    if (memberSession && !allows(sessionRole(), channel)) return forbidden();
    if (accountScope && localAccount.mode !== 'single' && restoreSensitive.has(channel)) {
      const approved=await authorizeRestore(e,channel);
      if(!approved.ok)return approved;
    }
    if (drainingCompany || relaunchingCompany) return {ok:false,code:'DANG_BAN',error:'Đang đóng phiên công ty.'};
    if (channel === 'congty:doi') return fn(e,...args);
    businessInFlight++;
    try { return Promise.resolve(fn(e,...args)).finally(()=>businessInFlight--); }
    catch(err){businessInFlight--;throw err;}
  });
  const on = (channel, fn) => ipcMain.on(channel, (e, ...args) => {
    if (!fromMainFrame(e)) e.returnValue = denied();
    else if (recoveryOnly || !licenseOk()) e.returnValue = unlicensed();
    else if (!localAccount || manChon || themCongTy || accountScope !== congTyDangDung || !sessionUnlocked()) e.returnValue = locked();
    else if (memberSession && !allows(sessionRole(), channel)) e.returnValue = forbidden();
    else if (drainingCompany || relaunchingCompany) e.returnValue = {ok:false,code:'DANG_BAN',error:'Đang đóng phiên công ty.'};
    else fn(e, ...args);
  });
  handle('install:status', () => installStatus());
  handle('install:login', async (e, credentials) => {
    if (!manChon || !installAdmin || dangDoi || dangTao) return forbidden();
    return installAdmin.request('login', credentials);
  });
  handle('install:lock', () => {
    if (!manChon || dangDoi || dangTao || themCongTy || installAdmin?.busy) return forbidden();
    if (installAdmin) installAdmin.unlocked = false;
    renewal = null;
    return {ok:true,...installStatus()};
  });
  handle('install:create', async (e, credentials) => {
    if (!installAdmin || installAdmin.mode !== 'setup' || !licenseOk() || manChon || themCongTy || dangDoi || memberSession || !localAccount || !['account','single'].includes(localAccount.mode) || !localAccount.unlocked || accountScope !== congTyDangDung) return forbidden();
    const result = await installAdmin.request('create', credentials);
    if (result.ok) installAdmin.unlocked = false;
    return result.ok ? {ok:true,...installStatus()} : result;
  });
  const installResetOk = () => manChon && installAdmin?.mode === 'account' && !installAdmin.unlocked && !installAdmin.busy && !dangDoi && !dangTao && !gpCho && !themCongTy && !store;
  const installResetDenied = () => ({ok: false, error: 'Chỉ đặt lại được mật khẩu quản trị bản cài khi đang khóa ở màn chọn công ty.'});
  const resolveInstallRecoveryContext = async () => {
    const account = installAdmin, gp = license;
    const validate = () => {
      if (account !== installAdmin || gp !== license || !installResetOk()) throw Error('Phiên khôi phục quản trị bản cài đã thay đổi.');
    };
    const machine = await gp.layMaMay();
    validate();
    const context = {
      product: LICENSE_PRODUCT, machine, installationId: getInstallationId(app.getPath('userData')),
      scope: {kind: 'INSTALL_ADMIN', accountId: account.record.user, companyId: '', databaseId: '', mst: ''}
    };
    return {context, validate};
  };
  handle('install:resetRequest', async () => {
    const gate = getRecoveryGate();
    if (!gate) return {ok: false, error: 'Chế độ khôi phục HAKR1 chưa bật trên bản này.'};
    if (!installResetOk()) return installResetDenied();
    try {
      const {context: ctx} = await resolveInstallRecoveryContext();
      const created = gate.issue(ctx);
      return {ok: true, protocol: 'HAKR1', wire: created.wire, expiresAt: created.request.expiresAt};
    } catch (err) {
      log('ERROR', 'INSTALL_RESET_REQUEST_FAILED ' + err.message);
      return {ok: false, error: err.message};
    }
  });
  handle('install:resetCopy', async () => {
    const gate = getRecoveryGate();
    if (!gate || !installResetOk()) return installResetDenied();
    try {
      const {context: ctx} = await resolveInstallRecoveryContext();
      const pending = gate.getPending(ctx);
      if (!pending) return {ok: false, error: 'Chưa có mã yêu cầu.'};
      require('electron').clipboard.writeText(pending.wire);
      return {ok: true};
    } catch (err) { return {ok: false, error: err.message}; }
  });
  handle('install:resetCancel', async () => {
    const gate = getRecoveryGate();
    if (!gate || !installResetOk()) return installResetDenied();
    try { gate.cancel((await resolveInstallRecoveryContext()).context); } catch (_) {}
    return {ok: true};
  });
  handle('install:resetVerify', async (e, reply) => {
    const gate = getRecoveryGate();
    if (!gate) return {ok: false, error: 'Chế độ khôi phục HAKR1 chưa bật trên bản này.'};
    if (!installResetOk()) return installResetDenied();
    try {
      const {context: ctx} = await resolveInstallRecoveryContext();
      const r = gate.authorize(reply, ctx);
      if (!r.ok) log('WARN', 'INSTALL_RESET_REJECTED ' + (r.code || 'DENIED'));
      return r;
    } catch (err) { return {ok: false, error: err.message}; }
  });
  handle('install:resetSet', async (e, credentials) => {
    const gate = getRecoveryGate();
    if (!gate) return {ok: false, error: 'Chế độ khôi phục HAKR1 chưa bật trên bản này.'};
    if (!installResetOk()) return installResetDenied();
    try {
      const {context: ctx, validate} = await resolveInstallRecoveryContext();
      const target = installAdmin;
      const r = await gate.reset(target, () => { validate(); return ctx; }, credentials, () => {
        if (installAdmin) installAdmin.unlocked = false;
        renewal = null;
      });
      if (r.ok) log('INFO', 'INSTALL_AUTH_RESET_BY_HAKR1 user=' + String(r.user).slice(0, 64));
      return r.ok ? {ok: true} : r;
    } catch (err) { return {ok: false, error: err.message}; }
  });
  const canRenew = () => manChon && installAuthorized() && !dangDoi && !dangTao && !gpCho && !themCongTy && !store && !installAdmin.busy;
  const renewItem = mst => {
    const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud);
    if (ds.loi || ds.hong) throw Error('Danh sách công ty bị lỗi.');
    const item = DsCongTy.tim(ds,mst);
    if (!item || item.chuaRoThuMuc || item.licenseFile !== DsCongTy.tenFileGiayPhep(item.mst)) throw Error('Chưa xác định được hồ sơ hoặc file giấy phép riêng của công ty.');
    const du = CongTyGp.docDuLieu(path.join(item.dataDir || ud,Settings.DB_NAME));
    if (du.marker !== item.mst) throw Error('Không xác minh được MST gốc trong SQLite.');
    return item;
  };
  handle('renew:request', async (e,mst) => {
    if (!canRenew()) return forbidden();
    if (typeof mst !== 'string' || !CongTyGp.chuanMst(mst)) return {ok:false,error:'MST không hợp lệ.'};
    dangDoi=true; renewal=null;
    try {
      const item=renewItem(mst), gp=makeLicense(item.licenseFile);
      if(gp.bypass) return forbidden();
      await gp.kiemTra();
      const old=gp.status();
      const req=await gp.taoYeuCau();
      renewal={mst:item.mst,gp,oldExpiry:old.valid?gp.trangThai.expiresAt:0};
      return {ok:true,mst:item.mst,ten:item.ten,...req};
    } catch(err) {return {ok:false,error:err.message};}
    finally {dangDoi=false;}
  });
  handle('renew:copy', () => {
    if(!canRenew() || !renewal?.gp.pending) return forbidden();
    require('electron').clipboard.writeText(renewal.gp.pending.wire);
    return {ok:true};
  });
  handle('renew:cancel', () => {
    if(!canRenew()) return forbidden();
    renewal=null;return {ok:true};
  });
  handle('renew:submit',async(e,reply,file)=>{
    if(!canRenew() || !renewal) return forbidden();
    if(typeof reply!=='string'||reply.length>2048||!(file instanceof Uint8Array)||!file.length||file.length>32768) return {ok:false,error:'Cần mã HAKA4 và file .haksetup hợp lệ.'};
    const request=renewal;
    dangDoi=true;
    try {
      const result=await request.gp.nhan(reply,Buffer.from(file),(config,expiry)=>{
        if(renewal!==request||!manChon||!installAuthorized()) return forbidden();
        const item=renewItem(request.mst), cfg=CongTyGp.docCauHinh(config);
        if(item.licenseFile!==request.gp.fileName||!cfg.ok||cfg.mst!==request.mst) return {ok:false,code:'GP_LECH_MST',error:'Giấy phép không thuộc công ty đã chọn.'};
        if(expiry<request.oldExpiry) return {ok:false,code:'GP_NGAN_HON',error:'Không thay giấy phép còn hạn bằng giấy phép có hạn ngắn hơn.'};
        return {ok:true};
      });
      if(result.ok) {
        if(congTyDangDung===request.mst) license=request.gp;
        renewal=null;
        log('INFO','LICENSE_RENEWED mst='+request.mst);
      }
      return result;
    } catch(err){return {ok:false,error:err.message};}
    finally{dangDoi=false;}
  });
  handle('license:status', () => ({ok: true, ...license.status(), install: ARG_ACTIVATE_INSTALL, tuDanhSach: !!themCongTy}));
  handle('license:request', async () => {
    if (licenseOk()) return {ok: false, error: 'Máy này đã được kích hoạt.'};
    try { return {ok: true, ...(await license.taoYeuCau())}; }
    catch (err) { log('ERROR', 'Không tạo được mã yêu cầu: ' + err.message); return {ok: false, error: 'Không tạo được mã yêu cầu trên máy này. ' + err.message}; }
  });
  handle('license:copy', () => {   // chỉ sao chép đúng mã yêu cầu của phiên đang chờ (không nhận văn bản tùy ý từ giao diện)
    if (!license.pending) return {ok: false, error: 'Chưa có mã yêu cầu.'};
    require('electron').clipboard.writeText(license.pending.wire);
    return {ok: true};
  });
  handle('license:submit', async (e, reply, file) => {
    if (licenseOk()) return {ok: false, error: 'Máy này đã được kích hoạt.'};
    if (gpCho) return {ok: false, error: 'Đang chờ tạo dữ liệu cho công ty “' + gpCho.cfg.congTy.ten + '”. Bấm Tạo dữ liệu, hoặc Hủy để nhập giấy phép khác.'};
    if (typeof reply !== 'string' || reply.length > 2048 || !(file instanceof Uint8Array) || file.length === 0 || file.length > 32768)
      return {ok: false, error: 'Cần dán mã phản hồi HAKA4 và chọn file .haksetup (tối đa 32 KB).'};
    /* Danh sách công ty đọc lỗi (file bị khóa...): dừng TRƯỚC khi dùng phiên yêu cầu, để thử lại được với cùng mã phản hồi. */
    { const ud = app.getPath('userData'), d0 = DsCongTy.docDs(ud); if (d0.loi) return {ok: false, code: 'DS_LOI', error: DsCongTy.moTaLoiDoc(ud, d0)}; }
    /* Nhận vào file tạm (không phải file của công ty đang dùng), rồi mới quyết định lưu dưới tên nào (nhanGiayPhep). */
    const gpMoi = makeLicense(GP_TAM);
    gpMoi.pending = license.pending;
    const r = await gpMoi.nhan(reply, Buffer.from(file));
    if (!r.ok) return r;
    license.pending = null;   // phiên yêu cầu đã dùng
    const xoaTam = () => { try { fs.rmSync(path.join(app.getPath('userData'), GP_TAM), {force: true}); } catch (err) { log('WARN', 'Không xóa được file giấy phép tạm: ' + (err.code || err.message)); } };
    try { return await nhanGiayPhep(gpMoi, r, xoaTam); }
    catch (err) { xoaTam(); gpCho = null; log('ERROR', 'Không lưu được giấy phép: ' + err.message); return {ok: false, error: 'Không lưu được giấy phép: ' + err.message}; }
  });
  handle('license:quit', () => { setImmediate(() => app.exit(ARG_ACTIVATE_INSTALL ? 1 : 0)); return {ok: true}; });
  handle('congty:thongBao', () => { const m = thongBaoCongTy; thongBaoCongTy = []; return {ok: true, thongBao: m}; });
  handle('congty:recovery', async(e,mst)=>{
    if(!manChon || dangDoi || dangTao || gpCho || themCongTy || store || installAdmin?.busy) return forbidden();
    if(typeof mst!=='string'||!CongTyGp.chuanMst(mst)) return forbidden();
    dangDoi=true;
    try {
      const ud=app.getPath('userData'),ds=DsCongTy.docDs(ud);
      if(ds.loi||ds.hong) return forbidden();
      const item=DsCongTy.tim(ds,mst);
      if(!item||item.removed||item.chuaRoThuMuc||item.licenseFile!==DsCongTy.tenFileGiayPhep(item.mst))return forbidden();
      const gp=makeLicense(item.licenseFile);
      await gp.kiemTra();
      if(gp.status().code!=='EXPIRED')return {ok:false,error:'Chỉ dùng chế độ này khi giấy phép đã hết hạn.'};
      const db=path.join(item.dataDir||ud,Settings.DB_NAME);
      if(CongTyGp.docDuLieu(db).marker!==item.mst)return {ok:false,error:'Không xác minh được MST gốc trong SQLite.'};
      const account=CompanyAccount.openCompanyAccount(ud,item.mst);
      if(account.mode!=='account'||account.unlocked)return {ok:false,error:'Không có tài khoản quản trị đã thiết lập.'};
      const previous={license,mst:congTyDangDung};
      clearAccountSession(); renewal=null;
      if(installAdmin)installAdmin.unlocked=false;
      license=gp;congTyDangDung=item.mst;localAccount=account;accountScope=item.mst;
      recoveryOnly={account,gp,mst:item.mst,db,previous};
      manChon=false;
      win.loadFile(path.join(__dirname,'..','renderer','account.html'));
      return {ok:true};
    }catch(err){return {ok:false,error:err.message};}
    finally{dangDoi=false;}
  });
  handle('account:resetBack',()=>{
    if(!recoveryOnly||localAccount?.busy)return forbidden();
    const prev=recoveryOnly.previous;
    clearAccountSession();recoveryOnly=null;license=prev.license;congTyDangDung=prev.mst;
    moManChon();return {ok:true};
  });
  handle('account:configureSingle', async (e, credentials) => {
    const account=localAccount, scope=accountScope;
    if (!scope || account.mode !== 'setup' || memberSession || !companyUsers?.available || companyUsers.users.length) return forbidden();
    { const chan = chanDatLaiQuanTri(account, scope); if (chan) return chan; }
    const result=await account.configureSingle(credentials);
    if (result.ok && account===localAccount && scope===accountScope) { ghiDauQuanTri(); quyenDatLaiHoSo = null; }
    if (account!==localAccount || scope!==accountScope || !licenseOk()) return locked();
    if(result.ok) setImmediate(()=>{if(account===localAccount && scope===accountScope && licenseOk()) openWorkspace();});
    return result;
  });
  handle('account:status', () => recoveryOnly ? {mode:'account',unlocked:false,recoveryOnly:true,mst:recoveryOnly.mst} : memberSession ? {mode: 'account', unlocked: true, user: memberSession.user, role: memberSession.role} : {...localAccount.status(),companyScoped:!!accountScope});
  const ownerOnly = () => companyUsers && localAccount && localAccount.mode === 'account' && localAccount.unlocked && !memberSession && !dangDoi;
  handle('users:list', () => ownerOnly() ? companyUsers.list() : forbidden());
  handle('users:add', (e, credentials) => ownerOnly() ? companyUsers.add('admin', credentials, localAccount.record.user) : forbidden());
  handle('users:setDisabled', (e, user, disabled) => ownerOnly() ? companyUsers.setDisabled('admin', user, disabled) : forbidden());
  handle('users:setRole', (e, user, role) => ownerOnly() ? companyUsers.setRole('admin', user, role) : forbidden());
  handle('users:changePassword', (e, user, credentials) => ownerOnly() ? companyUsers.changePassword('admin', user, credentials) : forbidden());
  /* Quên mật khẩu quản trị: khi bật HAKR1 (QA/cutover) dùng RecoveryGrant + HAKR1/HAKRA1 + journal bền vững; production mặc định giữ HAK4/HAKA4/.haksetup. */
  const resetOk = () => localAccount?.mode === 'account' && !localAccount.busy && !sessionUnlocked() && !(companyUsers && companyUsers.busy) && !manChon && !themCongTy && !dangDoi && accountScope === congTyDangDung;
  const resetDenied = () => ({ok: false, error: 'Chỉ đặt lại được mật khẩu ở màn đăng nhập khi đã bật tài khoản.'});
  const resolveCompanyRecoveryContext = async () => {
    const account = localAccount, gp = license, mst = accountScope, recovery = recoveryOnly;
    const ud = app.getPath('userData');
    const readScope = () => {
      if (!mst || localAccount !== account || license !== gp || recoveryOnly !== recovery || mst !== accountScope || !resetOk())
        throw Error('Phiên khôi phục công ty đã thay đổi.');
      const ds = DsCongTy.docDs(ud, {readOnly: true});
      const item = !ds.loi && !ds.hong ? DsCongTy.tim(ds, mst) : null;
      if (!item?.databaseId || item.removed || item.chuaRoThuMuc) throw Error('Chưa xác minh được định danh của hồ sơ công ty.');
      const file = recovery ? recovery.db : dbFileHienTai();
      DsCongTy.kiemTraDatabaseId(item, CongTyGp.docDuLieu(file));
      return {kind: 'COMPANY_ADMIN', accountId: account.record.user, companyId: mst, databaseId: item.databaseId, mst};
    };
    const machine = await gp.layMaMay();
    const getContext = () => ({product: LICENSE_PRODUCT, machine, installationId: getInstallationId(ud), scope: readScope()});
    return {context: getContext(), getContext};
  };
  handle('account:resetRequest', async () => {
    if (!resetOk()) return resetDenied();
    resetAuthAt = 0;
    const gate = getRecoveryGate();
    if (gate) {
      try {
        const {context: ctx} = await resolveCompanyRecoveryContext();
        const created = gate.issue(ctx);
        return {ok: true, protocol: 'HAKR1', wire: created.wire, expiresAt: created.request.expiresAt};
      } catch (err) {
        log('ERROR', 'Không tạo được mã yêu cầu HAKR1: ' + err.message);
        return {ok: false, error: 'Không tạo được mã yêu cầu HAKR1: ' + err.message};
      }
    }
    try { return {ok: true, protocol: 'HAK4', ...(await license.taoYeuCauDatLai())}; }
    catch (err) { log('ERROR', 'Không tạo được mã yêu cầu đặt lại mật khẩu: ' + err.message); return {ok: false, error: 'Không tạo được mã yêu cầu trên máy này. ' + err.message}; }
  });
  handle('account:resetCopy', async () => {   // chỉ sao chép đúng mã yêu cầu của phiên đang chờ
    if (!resetOk()) return resetDenied();
    const gate = getRecoveryGate();
    if (gate) {
      try {
        const {context: ctx} = await resolveCompanyRecoveryContext();
        const pending = gate.getPending(ctx);
        if (!pending) return {ok: false, error: 'Chưa có mã yêu cầu.'};
        require('electron').clipboard.writeText(pending.wire);
        return {ok: true};
      } catch (err) { return {ok: false, error: err.message}; }
    }
    if (!license.pendingReset) return {ok: false, error: 'Chưa có mã yêu cầu.'};
    require('electron').clipboard.writeText(license.pendingReset.wire);
    return {ok: true};
  });
  handle('account:resetCancel', async () => {
    if (!resetOk()) return resetDenied();
    resetAuthAt = 0;
    if (license) license.pendingReset = null;
    const gate = getRecoveryGate();
    if (gate) {
      try { gate.cancel((await resolveCompanyRecoveryContext()).context); } catch (_) {}
    }
    return {ok: true};
  });
  handle('account:resetVerify', async (e, reply, file) => {
    if (!resetOk()) return resetDenied();
    const account = localAccount, scope = accountScope, gpSession = license;
    const gate = getRecoveryGate();
    if (gate) {
      if (typeof reply !== 'string' || reply.length > HAKR1.MAX_RESPONSE_WIRE) {
        return {ok: false, error: 'Cần dán mã phản hồi HAKRA1 hợp lệ.'};
      }
      try {
        const {context: ctx} = await resolveCompanyRecoveryContext();
        if (localAccount !== account || accountScope !== scope || license !== gpSession || !resetOk()) return resetDenied();
        const r = gate.authorize(reply, ctx);
        if (!r.ok) log('WARN', 'AUTH_RESET_REJECTED ' + (r.code || 'ERROR'));
        return r;
      } catch (err) {
        log('WARN', 'AUTH_RESET_REJECTED ' + err.message);
        return {ok: false, error: err.message};
      }
    }
    if (typeof reply !== 'string' || reply.length > 2048 || !(file instanceof Uint8Array) || file.length === 0 || file.length > 32768)
      return {ok: false, error: 'Cần dán mã phản hồi HAKA4 và chọn file .haksetup (tối đa 32 KB).'};
    const r = await gpSession.xacMinhDatLai(reply, Buffer.from(file), config => {   // file cấp phép dùng để đặt lại mật khẩu phải cùng công ty (MST) với dữ liệu trên máy
      const gp = CongTyGp.docCauHinh(config); let ct = gp;
      if (!gp.ok && gp.code === 'GP_THIEU_CONG_TY') return (congTyDangDung || BAT_BUOC_CONG_TY) ? {ok: false, code: gp.code, error: THIEU_CONG_TY_MSG} : {ok: true};   // giấy phép chưa có công ty: chưa đối chiếu (trừ khi chính sách bắt buộc)
      if (gp.ok && congTyDangDung && gp.mst !== congTyDangDung) return {ok: false, code: 'GP_LECH_MST', error: 'Giấy phép khôi phục không thuộc công ty đang chọn.'};
      if (gp.ok) { try { ct = CongTyGp.doiChieu(gp, CongTyGp.docDuLieu(recoveryOnly ? recoveryOnly.db : dbFileHienTai())); } catch (err) { ct = {ok: false, code: 'GP_LECH_MST', error: 'Không đọc được dữ liệu trên máy để đối chiếu công ty: ' + err.message}; } }
      if (!ct.ok) log('WARN', 'AUTH_RESET_REJECTED ' + ct.code);
      return ct;
    });
    if (localAccount !== account || accountScope !== scope || license !== gpSession || !resetOk()) return resetDenied();
    if (r.ok) resetAuthAt = performance.now();
    else log('WARN', 'AUTH_RESET_REJECTED ' + (r.code || 'ERROR'));
    return r.ok ? {ok: true} : r;
  });
  handle('account:resetSet', async (e, credentials) => {
    if (!resetOk()) return resetDenied();
    const gate = getRecoveryGate();
    if (gate) {
      const account = localAccount, scope = accountScope;
      try {
        const {getContext} = await resolveCompanyRecoveryContext();
        const r = await gate.reset(account, getContext, credentials, () => {
          memberSession = null;
          resetAuthAt = 0;
          if (license) license.pendingReset = null;
        });
        if (localAccount !== account || accountScope !== scope) return resetDenied();
        if (r.ok) { log('INFO', 'AUTH_RESET_BY_HAKR1 user=' + String(r.user).slice(0, 64)); return {ok: true}; }
        return r;
      } catch (err) { return {ok: false, error: err.message}; }
    }
    if (!resetAuthAt || performance.now() - resetAuthAt > 15 * 60 * 1000) { resetAuthAt = 0; return {ok: false, error: 'Chưa có phê duyệt của HAK hoặc đã quá 15 phút. Hãy tạo mã yêu cầu và xác minh lại.'}; }
    // Invalid input has no authorization side effects. Consume only before an actual write attempt.
    const password = credentials?.password;
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 256)
      return {ok:false,error:'Mật khẩu phải có ít nhất 8 ký tự và tối đa 256 byte.'};
    if (password !== credentials.confirm) return {ok:false,error:'Mật khẩu nhập lại chưa khớp.'};
    const account = localAccount, scope = accountScope;
    resetAuthAt = 0; // consume before async write; a failed write requires fresh approval
    const r = await account.resetPassword(credentials);
    if (localAccount !== account || accountScope !== scope) return resetDenied();
    if (r.ok) { resetAuthAt = 0; log('INFO', 'AUTH_RESET_BY_LICENSE user=' + String(r.user).slice(0, 64)); return {ok: true}; }
    return r;
  });
  for (const action of ['login', 'create', 'disable']) {
    handle('account:' + action, async (e, credentials) => {
      const account = localAccount, scope = accountScope, wasUnlocked = account.unlocked;
      if (memberSession || account.busy || (companyUsers && companyUsers.busy)) return forbidden();
      if (action === 'disable' && companyUsers && (!companyUsers.available || companyUsers.users.length)) return forbidden();
      if (action === 'create') { const chan = chanDatLaiQuanTri(account, scope); if (chan) return chan; }
      let result;
      const users = companyUsers;
      const isMember = action === 'login' && !wasUnlocked && account.mode === 'account' && users && typeof credentials?.user === 'string' && credentials.user.normalize('NFKC').trim().toLowerCase() !== account.record.user.toLowerCase();
      if (isMember) {
        result = await users.authenticate(credentials);
        if (localAccount !== account || companyUsers !== users || accountScope !== scope || manChon || themCongTy) return locked();
        if (result.ok) { memberSession = {user: result.user, role: result.role}; resetAuthAt = 0; license.pendingReset = null; result = {ok:true, mode:'account', unlocked:true, ...memberSession}; }
      } else result = await account.request(action, credentials);
      if (localAccount !== account || accountScope !== scope || congTyDangDung !== scope) return locked();
      if (result.ok && !wasUnlocked) {
        if (scope && (action === 'create' || action === 'login')) { ghiDauQuanTri(); if (action === 'create') quyenDatLaiHoSo = null; }
        resetAuthAt = 0; if (license) license.pendingReset = null;
        setImmediate(() => { if (localAccount === account && accountScope === scope && sessionUnlocked() && !manChon && !themCongTy) openWorkspace(); });
      }
      return result;
    });
  }
  on('db:load', e => {
    if (!store) { e.returnValue = {ok: false, unavailable: true, issue: dataIssue, error: NO_STORE()}; return; }
    try { e.returnValue = {ok: true, db: store.load(), rev: store.rev, file: store.file, schema: SCHEMA_VERSION, version: app.getVersion(), notice, congTy: congTyDangDung}; notice = null; }
    catch (err) { log('ERROR', err.message); e.returnValue = {ok: false, error: err.message}; }
  });
  for (const operation of ['read', 'write', 'remove']) {
    on('draft:' + operation, (e, payload) => {
      if (!store || !accountScope || !allows(sessionRole(), 'draft:' + operation)) { e.returnValue = forbidden(); return; }
      try {
        const binding = CongTyGp.docTuDb(store.db);
        if (binding.marker !== accountScope || binding.productId !== LICENSE_PRODUCT || !binding.databaseId) {
          e.returnValue = forbidden(); return;
        }
        const principal = memberSession ? ['member', memberSession.user] :
          localAccount.mode === 'account' ? ['owner', localAccount.record.user] : ['single'];
        const data = require('./scoped-draft').access(app.getPath('userData'), binding, principal, operation, payload);
        e.returnValue = {ok: true, data};
      } catch (err) { e.returnValue = {ok: false, error: err.message}; }
    });
  }
  /* HAKQN_FAIL_SAVE=<đường dẫn file>: khi file đó tồn tại thì lần lưu giả lập thất bại (chỉ dùng để kiểm thử “lưu lỗi”) */
  handle('db:save', afterReloc((e, db, opts) => (process.env.HAKQN_FAIL_SAVE && fs.existsSync(process.env.HAKQN_FAIL_SAVE)) ? {ok: false, error: 'giả lập lỗi ghi (kiểm thử)'} : (() => {
    const r = wrap(() => store.save(db, {
      allowBulkDelete: !!(opts && opts.allowBulkDelete),
      preserveMissingOwners: opts && opts.preserveMissingOwners != null ? !!opts.preserveMissingOwners : true,
      delO: opts && Array.isArray(opts.delO) ? opts.delO : undefined
    }))();
    if (r.ok) checkModel('save');
    return auditKhoa(r, 'db:save');
  })()));
  /* Quản lý và dọn dẹp hồ sơ chủ rừng trên SQLite */
  handle('owners:list', () => wrap(() => ({ok: true, owners: store.danhSachChuRong()}))());
  handle('owners:get', (e, id) => wrap(() => ({ok: true, owner: store.docChuRong(id)}))());
  handle('owners:remove', afterReloc((e, id) => wrap(() => store.xoaChuRong(id))()));
  handle('lot:remove', afterReloc((e, oid, fid) => wrap(() => store.xoaLoRung(String(oid), String(fid)))()));
  handle('owners:purgeUnlisted', (e, ids) => wrap(() => ({ok: true, ...store.donDepChuRong(ids)}))());
  /* Lưu theo phần thay đổi (src/delta.js, Store.saveDelta): chỉ các chủ rừng / lô đã đổi; lệch phiên bản thì giao diện tự lưu toàn bộ */
  handle('db:saveDelta', afterReloc((e, d) => (process.env.HAKQN_FAIL_SAVE && fs.existsSync(process.env.HAKQN_FAIL_SAVE)) ? {ok: false, error: 'giả lập lỗi ghi (kiểm thử)'} : (() => { const r = wrap(() => store.saveDelta(d))(); if (r.ok) checkModel('delta'); return auditKhoa(r, 'db:saveDelta'); })()));
  /* B5: đọc gói đóng băng của lô đã chốt (bảng chot_goi); phienBan bỏ trống = bản mới nhất. Gói không nạp sẵn khi mở app. */
  handle('db:goiChot', (e, forestId, phienBan) => wrap(() => ({goi: store.docGoi(forestId, phienBan), ds: store.dsGoi(forestId)}))());
  /* kiểm gói đã chốt của một lô (cấu trúc, JSON, dấu vân tay) trên SQLite; giao diện so tiếp dữ liệu hiện tại (src/vongdoi.js kiemToanVen). Đồng bộ, không kèm dữ liệu gói. */
  on('db:kiemGoi', (e, forestId) => { try { e.returnValue = store ? store.kiemGoi(forestId) : {ok: false, ma: 'thieu-goi', lyDo: NO_STORE()}; } catch (err) { log('ERROR', err.message); e.returnValue = {ok: false, ma: 'thieu-goi', lyDo: err.message}; } });
  on('db:lichSuGoi', (e, forestId) => { try { e.returnValue = store ? store.lichSuGoi(forestId) : []; } catch (err) { log('ERROR', err.message); e.returnValue = []; } });   // lịch sử bản chụp của lô (mọi phiên bản chốt còn lưu), mỗi bản đã kiểm
  /* tùy chọn khôi phục từ giao diện chỉ qua LoRung.optsKhoiPhuc (cách xử lý, mã lô mới): tùy chọn nội bộ của tiến trình chính không lấy từ giao diện */
  const optsKhoiPhuc = o => LoRung.optsKhoiPhuc(o);
  let verifiedJson=null;
  const jsonHash=db=>require('node:crypto').createHash('sha256').update(JSON.stringify(db)).digest('hex');
  function readVerifiedJson(file){
    verifiedJson=null;
    if(!store)throw Error('Chưa mở cơ sở dữ liệu.');
    KhoSaoLuu.assertSnapshot(file);
    const kt=KhoSaoLuu.kiemTra(file,SCHEMA_VERSION);if(!kt.ok)throw Error(kt.error);
    const st=fs.statSync(file);if(st.size>512*1024*1024)throw Error('File quá lớn.');
    const text=fs.readFileSync(file,'utf8'), data=JSON.parse(text), manifest=require('./backup-manifest').verify(file);
    if(manifest && require('node:crypto').createHash('sha256').update(text,'utf8').digest('hex')!==manifest.files[0].sha256)throw Error('JSON đã thay đổi khi đọc.');
    const target=CongTyGp.docTuDb(store.db);
    if(target.databaseId&&!manifest)KhoSaoLuu.verifyLegacyJson(store,file,data,SCHEMA_VERSION);
    if(target.databaseId&&manifest&&(manifest.mst!==target.marker||manifest.productId!==target.productId||manifest.databaseId!==target.databaseId))throw Error('Định danh JSON đã thay đổi trong lúc đọc.');
    if(!target.databaseId&&manifest)throw Error('Database đích chưa xác minh.');
    verifiedJson={store,scope:accountScope,session:memberSession,account:localAccount,
      mode:localAccount?.mode,license,hash:jsonHash(data),databaseId:target.databaseId,expires:Date.now()+120000};
    return {text,verified:!!target.databaseId};
  }
  handle('import:preview', afterReloc((e, db, opts) => wrap(() => store.previewImport(db, optsKhoiPhuc(opts)))()));
  handle('import:apply', afterReloc((e, db, strategy, opts) => wrap(() => { const l = lechDuLieuNgoaiCongTy(db && db.congTy, null); if (l) throw new Error(l); if(CongTyGp.docTuDb(store.db).databaseId){const v=verifiedJson;verifiedJson=null;if(!v||v.store!==store||v.scope!==accountScope||v.session!==memberSession||v.account!==localAccount||v.mode!==localAccount?.mode||v.license!==license||v.databaseId!==CongTyGp.docTuDb(store.db).databaseId||Date.now()>v.expires||v.hash!==jsonHash(db))throw Error('JSON chưa được xác minh trong phiên hiện tại hoặc nội dung đã thay đổi. Chọn lại bản sao lưu.');} return {...store.applyImport(db, strategy, optsKhoiPhuc(opts)), db: store.load()}; })()));
  handle('backup:to', afterReloc(async () => {
    if (!store) return {ok: false, error: NO_STORE(), unavailable: true};
    if (backingUp) return {ok: false, error: 'Đang sao lưu, vui lòng đợi xong rồi bấm lại.'};
    backingUp = true;
    try {
      /* phiếu #13a: .sqlite vào thư mục sao lưu SQLite, .json vào thư mục sao lưu JSON (Cài đặt → Sao lưu và khôi phục), không hỏi hộp thoại */
      const outDir = loc.backupDirSql, outDirJson = loc.backupDirJson;
      const t = process.env.HAKQN_TEST_BACKUP_FAIL;   // chỉ dùng khi kiểm thử: json | sqlite | enospc | space
      const hooks = {};
      if (t === 'json' || t === 'enospc') hooks.beforeJson = () => { throw Object.assign(new Error('giả lập'), {code: t === 'enospc' ? 'ENOSPC' : 'EIO'}); };
      if (t === 'sqlite') hooks.beforeSqlite = () => { throw Object.assign(new Error('giả lập'), {code: 'EIO'}); };
      if (t === 'space') hooks.freeBytes = 1024;
      const data = () => ({...store.load({kemGoi: true}), goiLichSu: store.goiTatCa()});
      let outDir2 = ''; try { outDir2 = Settings.load(app.getPath('userData')).backupDir2 || ''; } catch (er) { /* không có cài đặt */ }   // BK-01: thư mục sao lưu thứ hai (USB/ổ ngoài)
      const res = await Backup.backupAll({db: store.db, data, outDir, outDirJson, outDir2, createDirs: true, dbBytes: () => sizeWithWal(store.file), hooks});
      if (res.ok) { try { const ud = app.getPath('userData'); Settings.save(ud, {...Settings.load(ud), lastBackup: new Date().toISOString()}); } catch (er) { log('WARN', 'Không ghi được ngày sao lưu: ' + er.message); } }   // chỉ khi cả hai file đã ghi và qua kiểm tra
      else log('ERROR', 'Sao lưu không đầy đủ: ' + res.message);
      if (res.copy2 && !res.copy2.skipped && !res.copy2.ok) log('WARN', 'Chưa chép được bản sao lưu sang thư mục thứ hai: ' + res.copy2.error);
      return {ok: res.ok, error: res.ok ? undefined : res.message, message: res.message, jsonFile: res.json.file, sqlFile: res.sqlite.file, json: res.json, sqlite: res.sqlite, copy2: res.copy2};
    } catch (e) { log('ERROR', e.message); return {ok: false, error: e.message}; }
    finally { backingUp = false; }
  }));
  /* Xuất bản sao lưu toàn bộ ra tệp do người dùng chọn trực tiếp (Desktop, ổ D, USB…) qua hộp thoại Lưu của Windows (.sqlite hoặc .json). */
  handle('backup:saveAs', afterReloc(async () => {
    if (!store) return {ok: false, error: NO_STORE(), unavailable: true};
    if (backingUp) return {ok: false, error: 'Đang sao lưu, vui lòng đợi xong rồi bấm lại.'};
    backingUp = true;
    try {
      const defName = 'HoSoKhaiThac_SaoLuu_' + Backup.stampOf(new Date()).slice(0, 15) + '.sqlite';
      let file = process.env.HAKQN_SAVEAS_FILE || '';
      if (!file) {
        const r = await dialog.showSaveDialog(win, {title: 'Lưu bản sao lưu toàn bộ dữ liệu ra máy / USB', defaultPath: path.join(app.getPath('documents'), defName),
          filters: [{name: 'Cơ sở dữ liệu sao lưu HAKQN (.sqlite)', extensions: ['sqlite']}, {name: 'Bản sao lưu JSON (.json)', extensions: ['json']}]});
        if (r.canceled || !r.filePath) return {ok: true, canceled: true};
        file = r.filePath;
      }
      file = Backup.backupDestination(file, store.file);
      fs.mkdirSync(path.dirname(file), {recursive: true});
      const binding = CongTyGp.docTuDb(store.db), backupTime = new Date();
      if (/\.json$/i.test(file)) {
        const data = store.load({kemGoi: true}); data.goiLichSu = store.goiTatCa();
        const tmp = file + '.tmp-' + process.pid;
        try {
          fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
          const back = JSON.parse(fs.readFileSync(tmp, 'utf8'));
          if (!back || typeof back !== 'object' || !back.rs) throw new Error('JSON sao lưu thiếu dữ liệu hồ sơ');
          Backup.backupDestination(file, store.file);
          Backup.publishFile(tmp,file,binding,store.db.pragma('user_version',{simple:true}),backupTime,true);
        } catch (er) { try { fs.unlinkSync(tmp); } catch (_) {} throw new Error(Settings.describeError(er, file)); }
      } else {
        const tmp = file + '.tmp-' + process.pid;
        try {
          await store.db.backup(tmp);
          const bi = DM.inspect(tmp, undefined, {cleanSidecars: true});
          if (!bi.ok) throw new Error('Bản sao lưu SQLite không qua kiểm tra (' + bi.error + ')');
          Backup.backupDestination(file, store.file);
          const snapshot = CongTyGp.docDuLieu(tmp);
          DM.cleanSidecars(tmp);
          DM.assertSameBinding(binding,snapshot);
          Backup.publishFile(tmp,file,snapshot,bi.version,backupTime,true);
        } catch (er) { for (const x of ['', '-wal', '-shm', '-journal']) { try { fs.unlinkSync(tmp + x); } catch (_) {} } throw new Error(Settings.describeError(er, file)); }
      }
      try { const ud = app.getPath('userData'); Settings.save(ud, {...Settings.load(ud), lastBackup: new Date().toISOString()}); } catch (_) {}
      log('INFO', 'Xuất bản sao lưu ra tệp: ' + path.basename(file));
      return {ok: true, file};
    } catch (e) { log('ERROR', e.message); return {ok: false, error: e.message}; }
    finally { backingUp = false; }
  }));
  /* Sao lưu / khôi phục MỘT lô rừng: chạy hoàn toàn trên máy, không cần mạng. Khi kiểm thử tự động: HAKQN_LOT_DIR (thư mục lưu) và HAKQN_LOT_FILE (file mở) thay cho hộp thoại. */
  const sha = txt => require('crypto').createHash('sha256').update(txt).digest('hex');
  const sizeWithWal = f => { let n = 0; for (const x of ['', '-wal']) try { n += fs.statSync(f + x).size; } catch (e) { /* không có */ } return n; };
  handle('lot:save', async (e, pkg) => {
    try {
      const parsed0 = LoRung.parsePackage(pkg); if (!parsed0.ok) throw new Error(parsed0.error);
      const p0 = parsed0.pkg;
      if (store && p0.lo && p0.lo.chot && p0.lo.chot.goi == null) { const g = store.docGoi(p0.lo.id, p0.lo.chot.phienBan); if (g) p0.lo.chot.goi = g.data; }   // B5: gói đóng băng ở bảng chot_goi, file sao lưu lô vẫn mang gói
      const sealed = LoRung.seal(p0, sha), name = LoRung.fileName(sealed);
      let file = process.env.HAKQN_LOT_DIR ? path.join(process.env.HAKQN_LOT_DIR, name) : null;
      if (!file) {
        const r = await dialog.showSaveDialog(win, {title: 'Lưu sao lưu lô rừng', defaultPath: path.join(loc.customBackupJson ? loc.backupDirJson : app.getPath('documents'), name.replace(/\.json$/i, '.fscpkg')), filters: [{name: 'Gói hồ sơ lô rừng HAKQN (.fscpkg)', extensions: ['fscpkg']}, {name: 'Sao lưu lô rừng HAKQN (.json)', extensions: ['json']}]});   // 3.5.1: gói lô di động .fscpkg (cùng nội dung niêm phong như .json; tên mặc định của kiểm thử HAKQN_LOT_DIR giữ .json)
        if (r.canceled || !r.filePath) return {ok: true, canceled: true};
        file = r.filePath;
      }
      // ghi qua file tạm, đọc lại kiểm tra gói lô; tên tự đặt (kiểm thử) không ghi đè bản có sẵn; chọn qua hộp thoại thì hệ điều hành đã hỏi ghi đè
      const out = Backup.saveLotFile({file, text: JSON.stringify(sealed, null, 2), unique: !!process.env.HAKQN_LOT_DIR, verify: t => { const pp = LoRung.parsePackage(t, sha); if (!pp.ok) throw new Error('gói lô ghi ra không hợp lệ: ' + pp.error); }});
      const tv = LoRung.loiToanVen(p0.lo);   // lô chốt có gói hỏng vẫn sao lưu được (để đối chiếu) nhưng báo rõ: file này sẽ không khôi phục được
      return {ok: true, file: out, canhBao: tv ? tv.moTa : ''};
    } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  handle('lot:open', async (e, filePath) => {
    try {
      if (!store) throw new Error(NO_STORE());
      if (relocating) await relocating.catch(() => {});
      let p = rendererPath(filePath) || process.env.HAKQN_LOT_FILE;
      if (!p) {
        const r = await dialog.showOpenDialog(win, {title: 'Chọn file sao lưu lô rừng', filters: [{name: 'Gói / sao lưu lô rừng HAKQN (.fscpkg, .json)', extensions: ['fscpkg', 'json']}], properties: ['openFile']});
        if (r.canceled || !r.filePaths[0]) return {ok: true, canceled: true};
        p = r.filePaths[0];
      }
      const parsed = LoRung.parsePackage(fs.readFileSync(p, 'utf8'), sha);
      if (!parsed.ok) return {ok: false, error: parsed.error, file: p};
      return {ok: true, file: p, pkg: parsed.pkg, plan: store.previewLot(parsed.pkg)};
    } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  handle('lot:apply', afterReloc((e, pkg, action) => wrap(() => {
    const parsed = LoRung.parsePackage(pkg, sha); if (!parsed.ok) throw new Error(parsed.error);
    return {...store.applyLot(parsed.pkg, action), db: store.load(), rev: store.rev};
  })()));
  /* Mỗi tài liệu in có thư mục tạm riêng trong phạm vi công ty, SQLite và tài khoản.
   * Chromium chỉ cần CSS nội tuyến và ảnh tự chứa trong các biểu mẫu in. */
  const openedPrintScopes = new Set();
  const printCsp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">`;
  handle('print:html', async (e, html, ten) => {
    let pw = null, jobDir = '';
    const current = workspaceSession();
    if (!current()) return {ok: false, code: 'SESSION_CHANGED', error: 'Chưa mở phiên in báo cáo.'};
    try {
      if (typeof html !== 'string' || !html || html.length > 50 * 1024 * 1024) throw new Error('Nội dung in không hợp lệ.');
      const safe = String(ten || 'ban-in').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 80) || 'ban-in';
      const binding = CongTyGp.docTuDb(store.db);
      const principal = memberSession ? ['member', memberSession.user] :
        localAccount.mode === 'account' ? ['owner', localAccount.record.user] : ['single'];
      const identity = [LICENSE_PRODUCT, accountScope, binding.databaseId || store.writerLease?.target || store.file, principal];
      const scopeKey = require('node:crypto').createHash('sha256').update(JSON.stringify(identity)).digest('hex');
      const dir = path.join(app.getPath('userData'), 'in-tam', scopeKey);
      fs.mkdirSync(dir, {recursive: true, mode: 0o700});
      if (!openedPrintScopes.has(dir)) {
        // Chỉ dọn thư mục của tác vụ in đã bị gián đoạn ở phiên trước, trong đúng phạm vi.
        openedPrintScopes.add(dir);
        for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
          if (entry.isDirectory() && /^job-[A-Za-z0-9]{6}$/.test(entry.name)) {
            try { fs.rmSync(path.join(dir, entry.name), {recursive: true, force: true}); } catch (_) { /* thử lại lần mở sau */ }
          }
        }
      }
      jobDir = fs.mkdtempSync(path.join(dir, 'job-'));
      const file = path.join(jobDir, safe + '.html');
      fs.writeFileSync(file, '<!doctype html>' + printCsp + html.replace(/^\s*<!doctype html>/i, ''), {flag: 'wx', mode: 0o600});
      pw = new BrowserWindow({show: false, webPreferences: {javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false}});
      pw.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
      pw.webContents.on('will-frame-navigate', ev => ev.preventDefault());
      pw.webContents.on('will-navigate', ev => ev.preventDefault());
      await pw.loadFile(file);
      if (!current()) return lookupSessionChanged();
      const pdfDir = process.env.HAKQN_PRINT_DIR;
      if (pdfDir) {
        const pdf = await pw.webContents.printToPDF({printBackground: true, pageSize: 'A4'});
        if (!current()) return lookupSessionChanged();
        fs.mkdirSync(pdfDir, {recursive: true});
        const dest = path.join(pdfDir, safe + '.pdf');
        fs.writeFileSync(dest, pdf);
        return {ok: true, file: dest};
      }
      const r = await new Promise(res => pw.webContents.print({silent: false, printBackground: true}, (success, reason) => res({success, reason})));
      if (!r.success && /cancel/i.test(r.reason || '')) return {ok: false, canceled: true};
      return r.success ? {ok: true} : {ok: false, error: r.reason || 'máy in không nhận lệnh'};
    } catch (err) { log('ERROR', 'in: ' + err.message); return {ok: false, error: err.message}; }
    finally {
      // Trên Windows phải đóng cửa sổ trước khi xóa tài liệu tạm.
      try { if (pw && !pw.isDestroyed()) { const dong = new Promise(res => { pw.once('closed', res); setTimeout(res, 3000); }); pw.destroy(); await dong; } } catch (_) { /* đã đóng */ }
      try { if (jobDir) fs.rmSync(jobDir, {recursive: true, force: true, maxRetries: 20, retryDelay: 100}); }
      catch (err) { log('WARN', 'in: chưa xóa được thư mục tạm của tác vụ in: ' + err.message); }
    }
  });
  handle('lookup:audit', () => wrap(() => ({audit: lookup.audit()}))());
  handle('lookup:status', () => wrap(() => ({...lookup.status(), sheetUrl: lookup.getMeta('sheetUrl') || DEFAULT_SHEET}))());
  handle('lookup:setSheet', afterReloc((e, link) => wrap(() => { if (!exportUrl(link)) throw new Error('Liên kết không phải Google Sheets'); lookup.setMeta('sheetUrl', link); return {}; })()));
  handle('lookup:sync', async () => { try { return await googleTask(syncSheets); } catch (e) { log('ERROR', e.message); return {ok: false, errors: [e.message]}; } });
  handle('lookup:importExcel', async (e, filePath) => {
    const current = workspaceSession();
    if (!current()) return lookupSessionChanged();
    try {
      let p = rendererPath(filePath);
      if (!p) {
        const r = await dialog.showOpenDialog(win, {title: 'Chọn file Excel tra cứu (HoSoKeo_QC.xlsx)', filters: [{name: 'Excel', extensions: ['xlsx', 'xlsm', 'xls']}], properties: ['openFile']});
        if (r.canceled || !r.filePaths[0]) return {ok: true, canceled: true};
        p = r.filePaths[0];
      }
      if (!current()) return lookupSessionChanged();
      return loadLookup(fs.readFileSync(p), 'excel', path.basename(p), 'excel:' + path.basename(p), current);
    } catch (err) { log('ERROR', err.message); return {ok: false, errors: [err.message]}; }
  });
  handle('lookup:confirmTabs', (e, choices) => {
    try {
      if (!lookup) throw new Error(NO_STORE());
      if (!pendingTabs) return {ok: false, errors: ['Không còn bản tải về đang chờ xác nhận tab. Hãy đồng bộ hoặc nhập file lại.']};
      const p = pendingTabs;
      if (!p.current()) { pendingTabs = null; return lookupSessionChanged(); }
      const r = lookup.load(p.buf, p.source, p.detail, {sheetKey: p.sheetKey, choices: choices || {}});
      if (r.ok) pendingTabs = null;           // thành công: đã kiểm tra cấu trúc và ghi nhớ ánh xạ
      return r;                                // lỗi (ví dụ chọn tab thiếu cột): giữ bản chờ để người dùng chọn lại
    } catch (err) { log('ERROR', err.message); return {ok: false, errors: [err.message]}; }
  });
  handle('lookup:template', () => { try { return {ok: true, file: 'HAK_Mau_TraCuu.xlsx', bytes: require('./lookup').buildTemplate(app.getVersion())}; } catch (err) { return {ok: false, error: err.message}; } });
  handle('lookup:cancelTabs', () => { pendingTabs = null; return {ok: true}; });
  handle('google:status', () => googleForWorkspace(workspaceSession())?.status() || {configured: false, signedIn: false});
  handle('google:login', () => googleTask(async auth => { try { return {ok: true, status: await auth.login()}; } catch (e) { log('ERROR', 'google login: ' + e.code); return {ok: false, code: e.code, error: e.message, status: auth.status()}; } }));
  handle('google:logout', () => {
    const auth = googleForWorkspace(workspaceSession());
    if (!auth) return lookupSessionChanged();
    googleLogoutEpoch++;
    if (pendingTabs?.source === 'google') pendingTabs = null;
    try {
      const status = auth.logout();
      auth.abort();
      gauth = null;
      return {ok: true, status};
    } catch (e) {
      // Do not rebuild the blocked instance and silently reload a retained token.
      log('WARN', 'google logout: ' + (e.code || 'unknown'));
      return {ok:false, code:e.code || 'token_storage', error:e.message, status:auth.status()};
    }
  });
  handle('lookup:search', (e, q, tab, opts) => checkQuery(q) || wrap(() => lookup.search(q || '', tab || '', cleanSearchOpts(opts)))());
  handle('lookup:candidates', (e, tab, row) => { try { return lookup.candidates(tab, row); } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message}; } });
  handle('lookup:build', (e, cccd, hd) => wrap(() => lookup.build(cccd, hd, ''))());
  /* PR D bước 3: chỉ đọc, KHÔNG nhận tham số từ giao diện (bỏ qua mọi đối số), chỉ trả số đếm theo danh sách trắng (src/chatluong.js) */
  handle('lookup:chatLuong', () => wrap(() => lookup.chatLuong())());
  handle('lookup:summaryHd', (e, list) => wrap(() => lookup.summaryHd(list))());
  handle('lookup:buildHd', (e, hd) => wrap(() => { if (typeof hd !== 'string' || !hd.trim() || hd.length > 64) return {ok: false, error: 'Mã hợp đồng không hợp lệ.'}; return lookup.build(hd); })());
  /* ===== Cài đặt hệ thống: thư mục dữ liệu, thư mục sao lưu. Kiểm thử tự động: HAKQN_PICK_DIR (thư mục chọn) và HAKQN_PICK_CHOICE ('use' | 'overwrite') thay cho hộp thoại. ===== */
  const remind = () => { const ud = app.getPath('userData'), st = Settings.load(ud); let first = NaN; try { first = fs.statSync(loc.dbFile).birthtimeMs || fs.statSync(loc.dbFile).ctimeMs; } catch (er) { /* chưa có file */ } return {remindDays: st.remindDays, lastBackup: st.lastBackup, ...Settings.backupDue(st, Date.now(), first)}; };
  const dbInfo = () => { try { const st = fs.statSync(loc.dbFile); return {size: st.size, mtime: st.mtime.toISOString(), version: store ? store.db.pragma('user_version', {simple: true}) : null, open: !!store}; } catch (e) { return {size: 0, mtime: null, version: null, open: !!store}; } };
  const autoView = () => { let st = {}; try { st = Settings.load(app.getPath('userData')); } catch (e) { /* mặc định */ } const ls = AutoBackup.list(loc.backupDir, st.autoChuKy); return {chuKy: st.autoChuKy, keep: st.autoKeep, dir2: st.backupDir2 || '', count: ls.length, last: ls[0] ? {name: ls[0].name, day: ls[0].day, size: ls[0].size} : null, result: autoBk}; };
  /* BK-04: ổ chứa dữ liệu / thư mục sao lưu còn dưới 500 MB trống → cảnh báo vàng (không chặn). Tính khi giao diện đọc cài đặt (mở app, mở tab), không lặp theo giờ. */
  const dungLuongThap = () => { let st = {}; try { st = Settings.load(app.getPath('userData')); } catch (e) { /* mặc định */ } return Settings.kiemDungLuong([['Thư mục dữ liệu', loc.dataDir], ['Thư mục sao lưu SQLite', loc.backupDir], ['Thư mục sao lưu JSON', loc.backupDirJson], ['Thư mục sao lưu thứ hai', st.backupDir2]], Settings.NGUONG_DUNG_LUONG_MB); };
  const setView = () => ({issue: dataIssue, dbInfo: dbInfo(), remind: remind(), auto: autoView(), dbFile: loc.dbFile, dataDir: loc.dataDir, defaultDataDir: loc.defaultDataDir, customData: loc.customData, backupDir: loc.backupDir, defaultBackupDir: loc.defaultBackupDir, customBackup: loc.customBackup, backupDirJson: loc.backupDirJson, customBackupJson: loc.customBackupJson, lockedByEnv: loc.lockedByEnv, missing: loc.missing, dungLuong: dungLuongThap()});
  const pickFolder = async title => {
    if (process.env.HAKQN_PICK_DIR) return process.env.HAKQN_PICK_DIR;
    const r = await dialog.showOpenDialog(win, {title, properties: ['openDirectory', 'createDirectory']});
    return r.canceled || !r.filePaths[0] ? '' : r.filePaths[0];
  };
  /* ===== Công ty mới theo giấy phép vừa nhận (khung "Tạo dữ liệu cho công ty này" ở màn kích hoạt). Chạy được khi chưa có giấy phép hợp lệ (licenseChannels),
   * chỉ khi có giấy phép chờ (gpCho); không đọc hồ sơ. ===== */
  const CHUA_CO_GP_MOI = () => ({ok: false, code: 'KHONG_CHO', error: 'Chưa có giấy phép mới để tạo dữ liệu. Hãy kích hoạt giấy phép của công ty trước.'});
  handle('congty:thuMucMoi', async () => {
    if (!gpCho) return CHUA_CO_GP_MOI();
    if (ARG_DATA_DIR) return {ok: false, error: 'Thư mục dữ liệu đã chọn trong bộ cài (' + ARG_DATA_DIR + '); không chọn lại ở đây.'};
    try {
      const chon = await pickFolder('Chọn thư mục lưu dữ liệu cho công ty ' + gpCho.cfg.congTy.ten);
      if (!chon) return {ok: true, canceled: true};
      const dir = Settings.checkFolder(chon); Settings.checkSpace(dir, 0);
      const ud = app.getPath('userData');
      return {ok: true, dir, dich: CongTyTao.thuMucDich(dir, gpCho.cfg.mst, ud, DsCongTy.docDs(ud))};
    } catch (err) { return {ok: false, error: err.message}; }
  });
  handle('congty:taoMoi', async (e, chon) => {
    if (!gpCho) return CHUA_CO_GP_MOI();
    if (dangTao) return {ok: false, error: 'Đang tạo dữ liệu, vui lòng đợi.'};
    dangTao = true;
    try { return await taoDuLieuMoi(typeof chon === 'string' ? chon.trim() : ''); }
    catch (err) { log('ERROR', 'Tạo dữ liệu cho công ty mới: ' + err.message); return {ok: false, error: 'Không tạo được dữ liệu: ' + err.message}; }
    finally { dangTao = false; }
  });
  handle('congty:huyMoi', () => {   // bỏ giấy phép chờ: không lưu gì; muốn kích hoạt lại cần mã yêu cầu mới
    if (dangTao) return {ok: false, error: 'Đang tạo dữ liệu, vui lòng đợi.'};
    gpCho = null;
    try { fs.rmSync(path.join(app.getPath('userData'), GP_TAM), {force: true}); } catch (err) { log('WARN', 'Không xóa được file giấy phép tạm: ' + (err.code || err.message)); }
    return {ok: true};
  });
  /* ===== Màn chọn công ty (renderer/congty.html). Chạy được khi chưa có giấy phép hợp lệ (licenseChannels): chỉ trả tên, MST, thư mục, tình trạng — không đọc hồ sơ. ===== */
  handle('congty:ds', async () => {
    try { return {ok: true, ...(await dsChoManChon())}; }
    catch (err) { log('ERROR', 'Không đọc được danh sách công ty: ' + err.message); return {ok: false, error: 'Không đọc được danh sách công ty: ' + err.message}; }
  });
  for (const action of ['go','ketNoiLai']) {
    handle('congty:' + action, async (e, mst) => {
      if (!manChon || !installAuthorized() || dangDoi || dangTao || gpCho || installAdmin?.busy || store) return forbidden();
      if (typeof mst !== 'string' || !CongTyGp.chuanMst(mst)) return {ok:false,error:'Mã số thuế không hợp lệ.'};
      dangDoi = true;
      try {
        const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud);
        if (ds.loi || ds.hong) return {ok:false,code:'DS_LOI',error:'Danh sách công ty bị lỗi.'};
        const item = DsCongTy.tim(ds,mst);
        if (!item) return {ok:false,code:'KHONG_CO',error:'Không có công ty trong danh sách.'};
        let next;
        if (action === 'go') {
          const answer = await dialog.showMessageBox(win,{type:'warning',title:TITLE,message:'Gỡ công ty ' + item.ten + '?',detail:'Chỉ ẩn khỏi danh sách hoạt động. Không xóa dữ liệu, tài khoản, giấy phép hay bản sao lưu.',buttons:['Hủy','Gỡ công ty'],defaultId:0,cancelId:0,noLink:true});
          if (answer.response !== 1) return {ok:false,canceled:true};
          next = DsCongTy.goCongTy(ds,item.mst,new Date().toISOString());
        } else {
          if (!item.removed || item.chuaRoThuMuc) return {ok:false,error:'Công ty chưa được gỡ hoặc chưa xác định thư mục dữ liệu.'};
          const tt = DsCongTy.trangThai(item,ud);
          if (tt.thuMuc !== 'ok' || tt.giayPhep !== 'ok') return {ok:false,error:'Thiếu dữ liệu hoặc giấy phép gốc.'};
          const gp = makeLicense(item.licenseFile);
          await gp.kiemTra();
          const cfg = CongTyGp.docCauHinh(gp.config);
          if (!gp.valid || gp.trangThai.bypass || !cfg.ok || cfg.mst !== item.mst) return {ok:false,error:'Giấy phép không hợp lệ hoặc không đúng MST.'};
          const du = CongTyGp.docDuLieu(path.join(item.dataDir || ud,Settings.DB_NAME));
          if (du.marker !== item.mst) return {ok:false,error:'Không xác minh được MST gốc trong SQLite.'};
          DsCongTy.kiemTraDatabaseId(item, du);
          next = DsCongTy.ketNoiLai(ds,item.mst,du.marker);
        }
        if (!manChon || !installAuthorized()) return forbidden();
        DsCongTy.ghiDs(ud,next);
        log('INFO','COMPANY_' + (action==='go'?'REMOVED':'REATTACHED') + ' mst=' + item.mst);
        return {ok:true};
      } catch(err) { return {ok:false,code:err.code||'LOI',error:err.message}; }
      finally { dangDoi=false; }
    });
  }
  handle('congty:chon', async (e, mst) => {
    if (!manChon) return {ok: false, error: 'Chỉ chọn công ty ở màn chọn công ty (Tệp → Đổi công ty…).'};
    if (typeof mst !== 'string' || mst.length > 32) return {ok: false, error: 'Mã số thuế không hợp lệ.'};
    if (dangDoi || installAdmin?.busy) return {ok: false, error: 'Đang mở công ty hoặc xác thực quản trị, vui lòng đợi.'};
    renewal = null;
    dangDoi = true;
    try { return await chonCongTy(mst); }
    finally { dangDoi = false; }
  });
  handle('congty:them', () => {   // "Thêm công ty": màn kích hoạt với giấy phép trống; giấy phép công ty trước giữ lại để quay về danh sách
    if (!manChon) return {ok: false, error: 'Chỉ thêm công ty ở màn chọn công ty.'};
    if (gpCho || dangTao || dangDoi || installAdmin?.busy) return {ok: false, error: 'Đang xử lý công ty khác, vui lòng đợi.'};
    const moi = makeLicense();
    if (moi.trangThai.bypass) return {ok: false, error: 'Bản chạy không cần giấy phép (bản thử/mã nguồn): không thêm công ty bằng giấy phép ở đây.'};
    renewal = null;
    themCongTy = {license}; license = moi; manChon = false;
    if (win && !win.isDestroyed()) win.loadFile(path.join(__dirname, '..', 'renderer', 'kichhoat.html'));
    return {ok: true};
  });
  handle('congty:veDs', () => {   // bỏ "Thêm công ty": trả giấy phép của công ty trước, không lưu gì, về màn chọn công ty
    if (!themCongTy) return {ok: false, error: 'Không ở bước thêm công ty.'};
    if (dangTao) return {ok: false, error: 'Đang tạo dữ liệu, vui lòng đợi.'};
    gpCho = null;
    try { fs.rmSync(path.join(app.getPath('userData'), GP_TAM), {force: true}); } catch (err) { log('WARN', 'Không xóa được file giấy phép tạm: ' + (err.code || err.message)); }
    license = themCongTy.license; themCongTy = null;
    moManChon();
    return {ok: true};
  });
  handle('congty:doi', () => doiCongTy());
  /* Đổi thư mục (màn chọn công ty): thư mục dữ liệu của công ty đã dời (ổ khác, đổi tên) → chỉ cập nhật đường dẫn trong danh sách, không sao chép, không tạo gì.
   * Thư mục mới phải có hakqn.sqlite của CHÍNH công ty này (MST) và chưa thuộc công ty khác trong danh sách. */
  handle('congty:doiThuMuc', async (e, mst) => {
    if (!manChon) return {ok: false, error: 'Chỉ đổi thư mục của công ty ở màn chọn công ty.'};
    if (dangDoi || dangTao || installAdmin?.busy) return {ok: false, error: 'Đang xử lý công ty khác, vui lòng đợi.'};
    if (typeof mst !== 'string' || mst.length > 32) return {ok: false, error: 'Mã số thuế không hợp lệ.'};
    const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud);
    { const kd = dsKhongDung(ds, ud); if (kd) return kd; }
    const item = DsCongTy.tim(ds, mst);
    if (!item) return {ok: false, code: 'KHONG_CO', error: 'Không có công ty có mã số thuế ' + mst + ' trong danh sách.'};
    const ten = '“' + item.ten + '” (MST ' + CongTyGp.hienMst(item.mst) + ')';
    dangDoi = true;
    try {
      const chon = await pickFolder('Chọn thư mục dữ liệu mới của công ty ' + item.ten + ' (thư mục có file ' + Settings.DB_NAME + ')');
      if (!chon) return {ok: true, canceled: true};
      const dir = path.resolve(chon), file = path.join(dir, Settings.DB_NAME);
      if (!fs.existsSync(file)) return {ok: false, code: 'THIEU_FILE', error: 'Thư mục “' + dir + '” không có file dữ liệu ' + Settings.DB_NAME + '. Chọn đúng thư mục chứa dữ liệu của công ty ' + ten + '.'};
      let du; try { du = CongTyGp.docDuLieu(file); } catch (err) { return {ok: false, code: 'DOC_LOI', error: 'Không đọc được dữ liệu ở “' + file + '”: ' + err.message}; }
      const cungMst = du.marker ? CongTyGp.chuanMst(du.marker) === item.mst : du.companies.length > 0 && du.companies.every(c => CongTyGp.chuanMst(c && c.mst) === item.mst);
      if (!cungMst) {
        const c = du.marker ? {ten: du.markerTen, mst: du.marker} : (du.companies[0] || {});
        return {ok: false, code: 'KHAC_CONG_TY', error: 'Thư mục “' + dir + '” chứa dữ liệu của công ty ' + (c.ten ? '“' + c.ten + '” ' : '') + '(MST ' + (CongTyGp.hienMst(c.mst) || 'chưa có') + '), không phải công ty ' + ten + '. Danh sách không đổi.'};
      }
      DsCongTy.kiemTraDatabaseId(item, du);
      let ds2;
      try { DsCongTy.kiemTraVungDuLieu(ds,ud,item.mst,dir); ds2 = DsCongTy.capNhat(ds, item.mst, {dataDir: CongTyChuyen.chuanThuMuc(ud, dir), chuaRoThuMuc: false}); }
      catch (err) { return {ok: false, code: err.code || 'LOI', error: err.message + (err.code === 'TRUNG_THU_MUC' ? ' Mỗi công ty cần một thư mục dữ liệu riêng; chọn thư mục khác.' : '')}; }
      DsCongTy.ghiDs(ud, ds2);
      log('INFO', 'Đổi thư mục dữ liệu của một công ty trong danh sách');
      return {ok: true, dataDir: dir};
    } catch (err) { log('ERROR', 'Đổi thư mục công ty: ' + err.message); return {ok: false, error: 'Không đổi được thư mục: ' + err.message}; }
    finally { dangDoi = false; }
  });
  handle('settings:get', () => wrap(() => ({settings: setView()}), true)());
  handle('settings:setRemind', (e, days) => wrap(() => { const ud = app.getPath('userData'); const d = Math.max(0, Math.min(365, parseInt(days, 10) || 0)); Settings.save(ud, {...Settings.load(ud), remindDays: d}); return {settings: setView()}; })());
  handle('settings:setAutoKeep', (e, n) => wrap(() => { const ud = app.getPath('userData'); const k = Math.max(0, Math.min(60, parseInt(n, 10) || 0)); Settings.save(ud, {...Settings.load(ud), autoKeep: k}); if (k) runAutoBackup(); return {settings: setView()}; })());
  /* phiếu #13a: chu kỳ tự sao lưu SQLite và thư mục sao lưu JSON */
  handle('settings:setAutoChuKy', (e, c) => wrap(() => { if (!Settings.CHU_KY.includes(c)) throw new Error('Chu kỳ không hợp lệ: ' + c); const ud = app.getPath('userData'), cur = Settings.load(ud);
    Settings.save(ud, {...cur, autoChuKy: c, autoKeep: c === 'tat' ? 0 : (cur.autoKeep || 7)}); if (c !== 'tat') runAutoBackup(); return {settings: setView()}; })());
  handle('settings:setBackupJson', async (e, reset) => {
    try {
      let dir = ''; if (!reset) { dir = await pickFolder('Chọn thư mục lưu bản sao lưu JSON'); if (!dir) return {ok: true, canceled: true}; dir = Settings.checkFolder(dir); }
      { const lt = loiThuMucSaoLuu(dir); if (lt) return {ok: false, code: 'TRUNG_THU_MUC_SAO_LUU', error: lt}; }
      const ud = app.getPath('userData'); Settings.save(ud, {...Settings.load(ud), backupDirJson: dir}); loc = Settings.resolve(ud, process.env); if (store) store.backupDir = loc.backupDir;
      log('INFO', 'Đổi thư mục sao lưu JSON: ' + (reset ? 'mặc định' : 'thư mục riêng')); return {ok: true, settings: setView()};
    } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  handle('settings:openBackupJson', () => { try { fs.mkdirSync(loc.backupDirJson, {recursive: true}); shell.openPath(loc.backupDirJson); return {ok: true}; } catch (e) { return {ok: false, error: e.message}; } });
  handle('settings:openBackup', () => { try { fs.mkdirSync(loc.backupDir, {recursive: true}); shell.openPath(loc.backupDir); return {ok: true}; } catch (e) { return {ok: false, error: e.message}; } });
  handle('settings:setBackup2', async (e, reset) => {
    try {
      let dir = ''; if (!reset) { dir = await pickFolder('Chọn thư mục sao lưu thứ hai (ổ ngoài, thư mục đồng bộ)'); if (!dir) return {ok: true, canceled: true}; dir = Settings.checkFolder(dir); }
      { const lt = loiThuMucSaoLuu(dir); if (lt) return {ok: false, code: 'TRUNG_THU_MUC_SAO_LUU', error: lt}; }
      const ud = app.getPath('userData'); Settings.save(ud, {...Settings.load(ud), backupDir2: dir}); log('INFO', 'Thư mục sao lưu thứ hai: ' + (dir ? 'đã chọn' : 'tắt')); if (dir) runAutoBackup();
      return {ok: true, settings: setView()};
    } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  handle('settings:setBackup2Dir', async (e, targetDir) => {
    try {
      const dir = Settings.checkFolder(targetDir);
      { const lt = loiThuMucSaoLuu(dir); if (lt) return {ok: false, code: 'TRUNG_THU_MUC_SAO_LUU', error: lt}; }
      const ud = app.getPath('userData');
      Settings.save(ud, {...Settings.load(ud), backupDir2: dir});
      log('INFO', 'Thư mục sao lưu thứ hai: ' + dir);
      runAutoBackup();
      return {ok: true, settings: setView()};
    } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  handle('settings:detectTargets', () => wrap(() => ({targets: Settings.detectBackupTargets()}))());
  handle('settings:setBackup', async (e, reset) => {
    try {
      let dir = '';
      if (!store) throw new Error(NO_STORE());   // chưa mở được dữ liệu: không ghi cấu hình rồi mới báo lỗi
      if (!reset) { dir = await pickFolder('Chọn thư mục lưu bản sao lưu'); if (!dir) return {ok: true, canceled: true}; dir = Settings.checkFolder(dir); }
      { const lt = loiThuMucSaoLuu(dir); if (lt) return {ok: false, code: 'TRUNG_THU_MUC_SAO_LUU', error: lt}; }
      const cur = Settings.load(app.getPath('userData')), jsonChung = !cur.backupDirJson || cur.backupDirJson === cur.backupDirSql;
      Settings.save(app.getPath('userData'), {...cur, backupDir: dir, backupDirSql: dir, ...(jsonChung ? {backupDirJson: dir} : {})});   // thư mục sao lưu SQLite; JSON đi theo khi chưa chọn thư mục JSON riêng (thư mục chung như trước)
      loc = Settings.resolve(app.getPath('userData'), process.env); if (store) store.backupDir = loc.backupDir;
      log('INFO', 'Đổi thư mục sao lưu: ' + (reset ? 'mặc định' : 'thư mục riêng'));
      return {ok: true, settings: setView()};
    } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  /* Đổi thư mục dữ liệu (src/datamove.js): bản sao qua file tạm có kiểm tra toàn vẹn; ghi đè có bản dự phòng nhất quán đã kiểm tra; chỉ lưu đường dẫn mới
   * sau khi mở và dùng được cơ sở dữ liệu mới; lỗi ở bước nào cũng hoàn tác và giữ phiên làm việc cũ. Trong lúc đổi, mọi thao tác lưu chờ rồi chạy trên cơ sở dữ liệu mới. */
  const vi = d => d ? new Date(d).toLocaleString('vi-VN') : 'không rõ';
  const describeDb = i => (i.counts && i.counts.owners != null ? i.counts.owners + ' chủ rừng, ' + (i.counts.forests || 0) + ' lô rừng · ' : '') + 'cấu trúc v' + i.version + ' · sửa lần cuối ' + vi(i.mtime);
  handle('settings:setData', async (e, reset) => {
    if (relocating) return {ok: false, error: 'Đang đổi thư mục dữ liệu, vui lòng đợi xong.'};
    let done; relocating = new Promise(r => { done = r; });
    try {
      if (!store) throw new Error(NO_STORE());
      if (loc.lockedByEnv) throw new Error('Vị trí dữ liệu đang được cố định bởi biến môi trường HAKQN_DB; không đổi được trong ứng dụng.');
      const userDir = app.getPath('userData');
      let dir = loc.defaultDataDir;
      if (!reset) { dir = await pickFolder('Chọn thư mục lưu dữ liệu'); if (!dir) return {ok: true, canceled: true}; }
      dir = Settings.checkFolder(dir);
      const target = path.join(dir, Settings.DB_NAME);
      if (path.resolve(target) === path.resolve(loc.dbFile)) return {ok: true, same: true, settings: setView()};
      /* Chạy thử trước khi chép/ghi đè: thư mục đích đã là của công ty khác trong danh sách thì từ chối ngay (nếu không, "Ghi đè" sẽ thay dữ liệu công ty đó). */
      { const kt = chayThuThuMucDuLieu(userDir, reset ? '' : dir); if (kt) return kt; }
      let choice;
      if (fs.existsSync(target)) {
        if (congTyDangDung && license?.valid && !license.trangThai.bypass) {
          const ds = DsCongTy.docDs(userDir), item = DsCongTy.tim(ds, congTyDangDung);
          if (ds.loi || ds.hong || !item) throw Error('Không xác minh được hồ sơ công ty.');
          DsCongTy.kiemTraDatabaseId(item, CongTyGp.docDuLieu(target));
        }
        const insp = DM.inspect(target, SCHEMA_VERSION);
        choice = process.env.HAKQN_PICK_CHOICE;
        if (!choice) {
          const canUse = insp.ok, canOver = insp.ok || insp.code === 'NEWER_VERSION';
          if (!canUse && !canOver) return {ok: false, code: insp.code, error: 'Thư mục này đã có file ' + Settings.DB_NAME + ' nhưng không dùng được và cũng không thể ghi đè an toàn: ' + insp.error + ' Hãy di chuyển hoặc xóa file đó thủ công, hoặc chọn thư mục khác.'};
          const buttons = [...(canUse ? ['Dùng dữ liệu có sẵn'] : []), 'Ghi đè bằng dữ liệu đang dùng', 'Hủy'];
          const m = await dialog.showMessageBox(win, {type: 'question', title: TITLE, message: 'Thư mục này đã có dữ liệu HAKQN.',
            detail: target + '\nĐích: ' + (insp.ok ? describeDb(insp) : insp.error) + '\nĐang dùng: ' + describeDb(DM.inspect(store.file, SCHEMA_VERSION)) + '\n\n' + (canUse ? 'Dùng dữ liệu có sẵn: chuyển sang bản ở thư mục đó, không sao chép gì.\n' : '') + 'Ghi đè: thay bằng dữ liệu đang dùng; bản có sẵn ở đích được sao lưu nhất quán (kèm giao dịch còn trong WAL) vào thư mục sao lưu và kiểm tra mở được trước khi thay.', buttons, defaultId: buttons.length - 1, cancelId: buttons.length - 1});
          const label = buttons[m.response];
          choice = label === 'Dùng dữ liệu có sẵn' ? 'use' : label.startsWith('Ghi đè') ? 'overwrite' : null;
        }
        if (!choice) return {ok: true, canceled: true};
      }
      const failAt = process.env.HAKQN_TEST_FAIL_STEP, delay = +process.env.HAKQN_RELOC_DELAY_MS || 0;
      const hooks = {step: async n => { if (delay && n === 'after-tmp') await new Promise(r => setTimeout(r, delay)); if (failAt === n) throw new Error('Lỗi giả lập tại bước ' + n); }};
      const prev = Settings.load(userDir), want = reset ? '' : dir;
      const backupDirFor = d => loc.customBackup ? loc.backupDir : path.join(d, 'backups');
      const res = await DM.relocate({srcDb: store.db, srcFile: store.file, destDir: dir, choice, backupDir: loc.customBackup ? loc.backupDir : path.join(loc.dataDir, 'backups'), supportedVersion: SCHEMA_VERSION,
        openNew: f => { const st = new Store(f, {log, backupDir: backupDirFor(dir)}); const lech = lechCongTyCuaStore(st); if (lech) { try { st.db.close(); } catch (e) { /* đã đóng */ } throw new Error(lech); } return st; },
        commitConfig: () => { Settings.save(userDir, {...Settings.load(userDir), dataDir: want}); if ((Settings.load(userDir).dataDir || '') !== want) throw new Error('cấu hình không được ghi'); },
        hooks, log});
      // chuyển phiên làm việc sang cơ sở dữ liệu mới; lỗi ở đây thì trả cấu hình về như cũ
      const old = store, from = loc.dbFile;
      try {
        store = res.newStore; autoBkRev = null; loc = Settings.resolve(userDir, process.env); store.backupDir = loc.backupDir; lookup = new Lookup(store); dataIssue = null;
        try { ganCongTyVaoDuLieu(store); } catch (e) { log('ERROR', 'Không ghi được công ty từ giấy phép: ' + e.message); }
      } catch (er) {
        try { Settings.save(userDir, prev); } catch (e2) { log('ERROR', 'Không trả được cấu hình: ' + e2.message); }
        try { res.newStore.db.close(); } catch (e3) { /* bỏ qua */ }
        store = old; loc = Settings.resolve(userDir, process.env); lookup = new Lookup(store);
        throw new Error('Không chuyển được phiên làm việc sang cơ sở dữ liệu mới: ' + er.message + '. Vẫn dùng vị trí cũ.');
      }
      try { old.db.close(); } catch (er) { /* đã đóng */ }
      log('INFO', 'Đổi thư mục dữ liệu (' + res.choice + ')');
      /* Đã chuyển xong và cấu hình đã ghi: cập nhật thư mục của công ty đang dùng trong companies.json (không có danh sách = máy một công ty cũ: bỏ qua).
       * Lỗi ghi danh sách không hoàn tác việc chuyển; báo người dùng để chọn lại thư mục ở màn chọn công ty. */
      const canhBaoDs = ghiThuMucDuLieuVaoDs(userDir, want);
      notice = 'Đã chuyển dữ liệu sang ' + loc.dbFile + (res.choice === 'use' ? ' (dùng dữ liệu có sẵn ở đó)' : ' (đã sao chép và kiểm tra)') + '. Bản cũ vẫn còn ở ' + from + ', xóa tay khi chắc chắn không cần.' + (res.backupFile ? ' Bản dự phòng của dữ liệu đã có ở đích: ' + res.backupFile + '.' : '') + (canhBaoDs ? ' CHÚ Ý: ' + canhBaoDs : '');
      setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.reload(); }, 150);   // trả kết quả về renderer trước, rồi tải lại từ cơ sở dữ liệu mới
      return {ok: true, choice: res.choice, from, backupFile: res.backupFile || null, settings: setView()};
    } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message, code: err.code, rolledBack: err.rolledBack !== false, settings: (() => { try { return setView(); } catch (e) { return null; } })()}; }
    finally { relocating = null; done(); }
  });
  /* Ổ hoặc thư mục dữ liệu đã cấu hình không truy cập được: thử lại / chọn cơ sở dữ liệu khác / (xác nhận) dùng vị trí mặc định. Cấu hình cũ giữ nguyên cho đến khi người dùng chọn đổi. */
  handle('data:status', () => ({ok: true, unavailable: !store, issue: dataIssue}));
  handle('data:retry', () => { if (store) return {ok: true}; const ok = openStore(); if (ok) setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.reload(); }, 150); return {ok, unavailable: !ok, issue: dataIssue}; });
  handle('data:pickOther', async () => {
    try {
      const userDir = app.getPath('userData'), dir = await pickFolder('Chọn thư mục chứa cơ sở dữ liệu HAKQN (file ' + Settings.DB_NAME + ')');
      if (!dir) return {ok: true, canceled: true};
      const insp = DM.inspect(path.join(dir, Settings.DB_NAME), SCHEMA_VERSION);
      if (!insp.ok) return {ok: false, error: 'Thư mục đó không dùng được: ' + (insp.code === 'MISSING' ? 'không có file ' + Settings.DB_NAME + ' trong thư mục.' : insp.error)};
      { const kt = chayThuThuMucDuLieu(userDir, dir); if (kt) return kt; }   // thư mục của công ty khác trong danh sách: từ chối trước khi đổi gì
      const prev = Settings.load(userDir);
      Settings.save(userDir, {...prev, dataDir: dir});
      if (!openStore()) { const why = dataIssue; Settings.save(userDir, prev); openStore(); return {ok: false, error: 'Không mở được cơ sở dữ liệu đã chọn: ' + (why && why.reason) + '. Cấu hình cũ được giữ nguyên.', issue: dataIssue}; }
      { const cb = ghiThuMucDuLieuVaoDs(userDir, dir); if (cb) notice = 'CHÚ Ý: ' + cb; }   // companies.json theo thư mục mới (không thì lần đổi công ty sau trả về thư mục cũ)
      setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.reload(); }, 150);
      return {ok: true, settings: setView()};
    } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  handle('data:useDefault', async () => {
    try {
      const userDir = app.getPath('userData'), defFile = path.join(userDir, Settings.DB_NAME), exists = fs.existsSync(defFile), insp = exists ? DM.inspect(defFile, SCHEMA_VERSION) : null;
      { const kt = chayThuThuMucDuLieu(userDir, ''); if (kt) return kt; }   // thư mục mặc định đã là của công ty khác trong danh sách: từ chối trước khi đổi gì
      let okc = process.env.HAKQN_CONFIRM_DEFAULT === '1';
      if (!okc) {
        const m = await dialog.showMessageBox(win, {type: 'warning', title: TITLE, message: 'Dùng cơ sở dữ liệu ở vị trí mặc định?',
          detail: 'Vị trí mặc định: ' + defFile + '\n' + (exists ? (insp.ok ? 'Đã có dữ liệu: ' + describeDb(insp) + '. Đây có thể là bản cũ hoặc khác với dữ liệu ở ổ chính.' : 'Đã có file nhưng không dùng được: ' + insp.error) : 'Chưa có file: sẽ tạo cơ sở dữ liệu trống.') +
            '\n\nĐường dẫn đang cấu hình (' + ((dataIssue && dataIssue.dir) || '') + ') sẽ không còn được dùng. Dữ liệu ở đó không bị xóa.', buttons: ['Dùng vị trí mặc định', 'Hủy'], defaultId: 1, cancelId: 1});
        okc = m.response === 0;
      }
      if (!okc) return {ok: true, canceled: true};
      const prev = Settings.load(userDir);
      Settings.save(userDir, {...prev, dataDir: ''});
      if (!openStore()) { const why = dataIssue; Settings.save(userDir, prev); openStore(); return {ok: false, error: 'Không mở được cơ sở dữ liệu mặc định: ' + (why && why.reason) + '. Cấu hình cũ được giữ nguyên.', issue: dataIssue}; }
      { const cb = ghiThuMucDuLieuVaoDs(userDir, ''); if (cb) notice = 'CHÚ Ý: ' + cb; }
      setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.reload(); }, 150);
      return {ok: true};
    } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  /* ===== KHO SAO LƯU (src/khosaoluu.js): liệt kê, kiểm tra, khôi phục từ bản .sqlite, xóa bản cũ, tự sao lưu ngay. Đường dẫn do giao diện gửi lên chỉ được dùng khi
   * file đó ĐANG CÓ trong danh sách của thư mục sao lưu (timTrongKho); không thao tác trên đường dẫn tùy ý. ===== */
  const bkDirs = () => { let st = {}; try { st = Settings.load(app.getPath('userData')); } catch (e) { /* mặc định */ } return [loc.backupDir, loc.backupDirJson, st.backupDir2 || ''].filter(Boolean); };   // phiếu #13a: cả thư mục sao lưu JSON
  const bkFile = f => KhoSaoLuu.timTrongKho(bkDirs(), f);
  handle('bk:list', () => wrap(() => ({...KhoSaoLuu.lietKe(bkDirs()), dirs: bkDirs(), auto: autoBk, chuaVaoBanTuDong: autoBackupStale()}), true)());
  handle('bk:verify', (e, f) => wrap(() => ({kiem: KhoSaoLuu.kiemTra(bkFile(f).file, SCHEMA_VERSION)}), true)());
  const physicalRestoreQa = () => !app.isPackaged && process.env.HAKQN_PHYSICAL_RESTORE_QA === '1';
  function physicalRestoreInfo(item, binding) {
    if (!physicalRestoreQa() || !binding.databaseId || item.dinhDang !== 'sqlite') return null;
    const source=CongTyGp.docDuLieu(item.file), kind=KhoSaoLuu.classifyRecovery(binding,source);
    if (!['same-database','different-uuid-confirmation-required'].includes(kind)) return null;
    const doc=require('./backup-manifest').verify(item.file,source);
    if (doc?.backupFormatVersion!==2 || doc.schemaVersion!==SCHEMA_VERSION) return null;
    return {kind, source, sha256:doc.files[0].sha256};
  }
  handle('bk:preview', afterReloc((e, f) => wrap(() => {
    const item=bkFile(f), xem=KhoSaoLuu.xemTruoc(store,item.file,SCHEMA_VERSION);
    return {xem, physicalQa:!!physicalRestoreInfo(item,CongTyGp.docTuDb(store.db))};
  })()));
  /* phiếu #13a: "Khôi phục toàn bộ…" nhận .json và .sqlite chọn ở BẤT KỲ ĐÂU. Hộp thoại mở ở tiến trình chính (giao diện không gửi đường dẫn tùy ý);
   * kiểm thử dùng HAKQN_RESTORE_FILE. .json: trả nội dung cho màn xem trước khôi phục hiện có. .sqlite: kiểm tra, CHÉP vào thư mục sao lưu SQLite thành
   * nhap-ngoai-<thời điểm>.sqlite (file gốc không bị sửa) rồi trả tên để giao diện dùng đúng luồng xem trước / khôi phục của kho (bk:preview, bk:restore). */
  handle('restore:pick', afterReloc(async () => {
    try {
      let p = process.env.HAKQN_RESTORE_FILE || '';
      if (!p) { const r = await dialog.showOpenDialog(win, {title: 'Chọn file sao lưu để khôi phục toàn bộ', filters: [{name: 'Sao lưu HAKQN (.json, .sqlite)', extensions: ['json', 'sqlite']}], properties: ['openFile']}); if (r.canceled || !r.filePaths[0]) return {ok: true, canceled: true}; p = r.filePaths[0]; }
      if (/\.json$/i.test(p)) { return {ok: true, dinhDang: 'json', name: path.basename(p), ...readVerifiedJson(p)}; }
      if (!/\.sqlite$/i.test(p)) throw new Error('Chỉ khôi phục được file .json hoặc .sqlite.');
      const current=store, scope=accountScope, target=CongTyGp.docTuDb(current.db);
      KhoSaoLuu.assertSnapshot(p);
      const kt = KhoSaoLuu.kiemTra(p, SCHEMA_VERSION); if (!kt.ok) throw new Error('Bản sao lưu SQLite không dùng được: ' + kt.error);
      const kind=KhoSaoLuu.classifyRecovery(target,CongTyGp.docDuLieu(p));
      const exceptional=['legacy-marker-confirmation-required','different-uuid-confirmation-required'].includes(kind);
      const plan=exceptional?KhoSaoLuu.prepareRecovery(current,p,SCHEMA_VERSION):null;
      if(!exceptional)KhoSaoLuu.assertRestoreSource(current,p);
      if (store && path.resolve(p) === path.resolve(store.file)) throw new Error('Đây chính là cơ sở dữ liệu đang dùng, không phải bản sao lưu.');
      const dir = loc.backupDirSql; fs.mkdirSync(dir, {recursive: true});
      const d = new Date(), pad = n => String(n).padStart(2, '0'), stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
      let dest = path.join(dir, 'nhap-ngoai-' + stamp + '.sqlite'); for (let n = 2; fs.existsSync(dest); n++) dest = path.join(dir, 'nhap-ngoai-' + stamp + '_' + n + '.sqlite');
      const tmp = dest + '.tmp-' + process.pid; fs.copyFileSync(p, tmp);
      const manifest=require('./backup-manifest'), sourceHash=manifest.digest(p), destHash=manifest.digest(tmp);
      if(sourceHash.size!==destHash.size||sourceHash.sha256!==destHash.sha256){fs.rmSync(tmp,{force:true});throw Error('Bản sao staging không khớp SHA-256.');}
      const k2 = KhoSaoLuu.kiemTra(tmp, SCHEMA_VERSION); if (!k2.ok) { try { fs.unlinkSync(tmp); } catch (er) { /* bỏ qua */ } throw new Error('Bản chép vào kho không qua kiểm tra: ' + k2.error); }
      try {
        const binding=CongTyGp.docDuLieu(tmp), doc=manifest.verify(p,binding);
        if(doc && doc.files[0].sha256!==destHash.sha256)throw Error('Manifest nguồn không khớp staging.');
        if(store!==current||accountScope!==scope||!sessionUnlocked()||!licenseOk())throw Error('Phiên công ty đã thay đổi.');
        if(plan){
          if(plan.sha256!==destHash.sha256||plan.mst!==binding.marker||plan.sourceId!==(binding.databaseId||null))throw Error('Nguồn phục hồi đặc biệt đã thay đổi.');
          if(plan.kind==='different-uuid-confirmation-required'&&!doc)throw Error('Thiếu manifest nguồn.');
        }else require('./datamove').assertSameBinding(target,binding);
        manifest.publish(tmp,dest,doc);
      } finally {fs.rmSync(tmp,{force:true});}
      log('INFO', 'Chép bản sao lưu ngoài vào kho: ' + path.basename(dest));
      return {ok: true, dinhDang: 'sqlite', name: path.basename(dest), file: dest, nguon: path.basename(p), exceptionalRecovery: exceptional};
    } catch (err) { log('ERROR', err.message); return {ok: false, error: err.message}; }
  }));
  async function restoreSqliteQa(e,item,current,target) {
    if (!physicalRestoreQa()) return forbidden();
    const info=physicalRestoreInfo(item,target);
    if (!info) throw Error('Cần bản SQLite Manifest V2 đúng công ty và schema hiện tại.');
    const ud=app.getPath('userData'), scope=accountScope, account=localAccount, member=memberSession, gp=license;
    const validate=()=>{
      if (!fromMainFrame(e)||store!==current||scope!==accountScope||scope!==congTyDangDung||account!==localAccount||member!==memberSession||
          gp!==license||!licenseOk()||sessionRole()!=='admin'||manChon||dangDoi||relaunchingCompany||relocating||autoBkP||backingUp||googleBusy||businessInFlight!==1)
        throw Error('Hồ sơ đang bận hoặc phiên đã thay đổi. Hãy thử lại.');
      const ds=DsCongTy.docDs(ud,{readOnly:true}), entry=DsCongTy.tim(ds,scope);
      if(ds.loi||ds.hong||!entry?.databaseId||entry.removed||entry.chuaRoThuMuc)throw Error('Chưa xác minh được hồ sơ công ty.');
      DsCongTy.kiemTraDatabaseId(entry,CongTyGp.docTuDb(current.db));
    };
    validate();
    const snapshot=KhoSaoLuu.docBanSqlite(item.file);
    const lifecycle=require('./vongdoi');
    if(snapshot.sha256!==info.sha256||snapshot.goi.some(record=>!lifecycle.kiemGoi({hash:record.hash},record.data,record.forest_id).ok)||
        Object.values(snapshot.data.rs).some(owner=>Object.values(owner.forests||{}).some(LoRung.loiToanVen)))
      throw Error('Bản sao hoặc hồ sơ đã chốt không qua kiểm tra toàn vẹn.');
    const changeId=info.kind==='different-uuid-confirmation-required';
    const response=await dialog.showMessageBox(win,{
      type:'warning',title:TITLE,message:'Thay tệp SQLite của công ty (QA)?',
      detail:['MST: '+scope,'UUID hiện tại: '+target.databaseId,'UUID sau khi thay: '+info.source.databaseId,'SHA-256: '+info.sha256,'Dữ liệu hiện tại sẽ được sao lưu trước khi thay.'].join('\n'),
      buttons:['Hủy','Xác nhận thay SQLite'],defaultId:0,cancelId:0,noLink:true
    });
    if (response.response!==1) return {ok:true,canceled:true};
    validate();
    drainingCompany=true;
    try {
      const result=await DM.replaceDatabase({sourceFile:item.file,targetFile:current.file,targetStore:current,
        expectedSourceSha256:info.sha256,supportedVersion:SCHEMA_VERSION,requireExistingTarget:true,
        userDir:ud,mst:scope,backupDir:loc.backupDir,allowDatabaseIdChange:changeId,authorized:true,validate,log,
        openNew:file=>new Store(file,{backupDir:loc.backupDir,log})});
      store=result.newStore;lookup=new Lookup(store);autoBkRev=null;pendingTabs=null;verifiedJson=null;
      if (gauth) { gauth.abort(); gauth=null; }
      const db=store.load();
      log('INFO','PHYSICAL_RESTORE_QA '+info.kind+' '+info.sha256);
      return {ok:true,physical:true,backup:result.destBackup,name:item.name,db,counts:Store.counts(db)};
    } catch (error) {
      if (!current.db.open) {
        store=null;lookup=null;pendingTabs=null;verifiedJson=null;
        if (gauth) { gauth.abort(); gauth=null; }
        if (error.rolledBack) openStore();
        else dataIssue={state:'unavailable',path:current.file,code:'RESTORE_RECOVERY_REQUIRED',reason:error.message};
      }
      throw error;
    } finally { drainingCompany=false; }
  }
  handle('bk:restore', afterReloc(async (e, f, physical) => {
    try {
      const it=bkFile(f), current=store, target=CongTyGp.docTuDb(current.db);
      if (physical===true) return await restoreSqliteQa(e,it,current,target);
      if(it.dinhDang==='sqlite' && target.databaseId){
        KhoSaoLuu.assertSnapshot(it.file);
        const kind=KhoSaoLuu.classifyRecovery(target,CongTyGp.docDuLieu(it.file));
        if(['legacy-marker-confirmation-required','different-uuid-confirmation-required'].includes(kind)){
          const scope=accountScope, account=localAccount, member=memberSession, parent=win;
          const valid=()=>fromMainFrame(e)&&store===current&&scope===accountScope&&scope===congTyDangDung&&account===localAccount&&member===memberSession&&parent===win&&licenseOk()&&sessionUnlocked()&&sessionRole()==='admin'&&!manChon&&!themCongTy&&!recoveryOnly&&!dangDoi&&!relocating&&!drainingCompany&&!relaunchingCompany;
          if(!valid())return forbidden();
          const ds=DsCongTy.docDs(app.getPath('userData')), item=DsCongTy.tim(ds,scope);
          if(ds.loi||ds.hong||!item)throw Error('Không xác minh được hồ sơ công ty.');
          DsCongTy.kiemTraDatabaseId(item,target);
          const plan=KhoSaoLuu.prepareRecovery(current,it.file,SCHEMA_VERSION);
          const answer=await dialog.showMessageBox(parent,{type:'warning',title:TITLE,message:'Phục hồi đặc biệt: thay toàn bộ hồ sơ nghiệp vụ?',detail:'MST: '+plan.mst+'\\nUUID nguồn: '+(plan.sourceId||'Legacy chưa có UUID')+'\\nUUID đích (giữ nguyên): '+plan.targetId+'\\nSHA-256: '+plan.sha256+'\\nNguồn legacy không có chứng thực mật mã. Chỉ tiếp tục nếu đã đối chiếu nguồn gốc. Dữ liệu hiện tại được sao lưu trước khi ghi.',buttons:['Hủy','Xác nhận nguồn và phục hồi'],defaultId:0,cancelId:0,noLink:true});
          if(answer.response!==1)return {ok:true,canceled:true};
          if(!valid())return forbidden();
          const approved=await authorizeRestore(e,'bk:restore');if(!approved.ok)return approved;
          if(!valid())return forbidden();
          const freshRegistry=DsCongTy.docDs(app.getPath('userData')), freshItem=DsCongTy.tim(freshRegistry,scope);
          if(freshRegistry.loi||freshRegistry.hong||!freshItem)throw Error('Hồ sơ công ty đã thay đổi trong lúc xác nhận.');
          DsCongTy.kiemTraDatabaseId(freshItem,CongTyGp.docTuDb(current.db));
          const result=KhoSaoLuu.commitRecovery(current,plan);log('INFO','RECOVERY_IMPORT '+plan.kind+' '+plan.mst+' '+plan.sha256);checkModel('khoiphuc');
          return {ok:true,...result,name:it.name,db:current.load()};
        }
      }
    }catch(err){return {ok:false,error:err.message,code:err.code};}
    return wrap(() => {
    const it = bkFile(f); if (it.dinhDang !== 'sqlite') throw new Error('Bản .json khôi phục qua màn xem trước của “Khôi phục toàn bộ dữ liệu”.');
    { const l = lechFileNgoaiCongTy(it.file); if (l) throw new Error(l); }
    if (congTyDangDung && license?.valid && !license.trangThai.bypass) {
      const ds = DsCongTy.docDs(app.getPath('userData')), item = DsCongTy.tim(ds, congTyDangDung);
      if (ds.loi || ds.hong || !item) throw Error('Không xác minh được hồ sơ công ty.');
      DsCongTy.kiemTraDatabaseId(item, CongTyGp.docDuLieu(it.file));
    }
    const r = KhoSaoLuu.khoiPhuc(store, it.file, SCHEMA_VERSION); log('INFO', 'Khôi phục toàn bộ từ bản sao lưu ' + it.name); checkModel('khoiphuc');
    return {...r, name: it.name, db: store.load()};
  })(); }));
  handle('bk:readJson', (e, f) => wrap(() => { const it = bkFile(f); if (it.dinhDang !== 'json') throw new Error('Không phải bản sao lưu .json.'); if (it.size > 512 * 1024 * 1024) throw new Error('File quá lớn.'); return {name: it.name, ...readVerifiedJson(it.file)}; }, true)());
  handle('bk:delete', (e, f) => wrap(() => { const r = KhoSaoLuu.xoa(bkDirs(), f, loc.dbFile, CongTyGp.docTuDb(store.db)); log('INFO', 'Xóa bản sao lưu ' + r.name); return r; })());
  handle('bk:inspectDetail', (e, f) => wrap(() => ({detail: KhoSaoLuu.docChiTiet(bkFile(f).file, SCHEMA_VERSION)}), true)());
  handle('bk:restoreOwner', afterReloc((e, f, ownerId, strategy) => wrap(() => {
    const it = bkFile(f);
    { const l = lechFileNgoaiCongTy(it.file); if (l) throw new Error(l); }
    const r = KhoSaoLuu.khoiPhucChuRong(store, it.file, ownerId, strategy || 'overwrite', SCHEMA_VERSION);
    log('INFO', 'Khôi phục chủ rừng ' + r.ten + ' từ bản sao lưu ' + it.name);
    checkModel('khoiphuc-chu');
    return {...r, name: it.name, db: store.load(), rev: store.rev};
  })()));
  handle('bk:restoreForest', afterReloc((e, f, ownerId, forestId, strategy) => wrap(() => {
    const it = bkFile(f);
    { const l = lechFileNgoaiCongTy(it.file); if (l) throw new Error(l); }
    const r = KhoSaoLuu.khoiPhucLoRungTuBanSao(store, it.file, ownerId, forestId, strategy || 'overwrite', SCHEMA_VERSION);
    log('INFO', 'Khôi phục lô rừng ' + r.maRung + ' từ bản sao lưu ' + it.name);
    checkModel('khoiphuc-lo');
    return {...r, name: it.name, db: store.load(), rev: store.rev};
  })()));
  /* Bản dự phòng trước khi ghi lô nhận thay đổi từ Google Sheets. */
  handle('bk:truocSheets', afterReloc(() => wrap(() => { const f = store.snapshotFile('truoc-cap-nhat-sheets', {keep: 10}); return {file: f ? path.basename(f) : ''}; })()));
  handle('bk:autoNow', afterReloc(async () => { if (!store) return {ok: false, error: NO_STORE(), unavailable: true}; await runAutoBackup(true, true); return {ok: !!(autoBk && autoBk.ok), auto: autoBk, error: autoBk && !autoBk.ok ? autoBk.error : undefined}; }));
  handle('phieucan:open', async (e, rows, company) => { try { await openPhieuCan(rows, company); return {ok: true}; } catch (err) { log('ERROR', 'phieucan: ' + err.message); return {ok: false, error: err.message}; } });
  handle('phieucan:nhung', async (e, rows, company, dark) => {
    try {
      const frame = e.sender.mainFrame.frames.find(f => f.name === 'phieuCanNhung' && f.url === PC_FRAME_URL);
      if (!frame) throw new Error('Chưa tải công cụ in phiếu cân');
      const {injectEmbedded} = require('./phieucan');
      const result = await frame.executeJavaScript(injectEmbedded(pcRows(rows), pcCompany(company), dark === true));
      if (result !== true) throw new Error(String(result));
      return {ok: true};
    } catch (err) { return {ok: false, error: err.message}; }
  });
  handle('app:openData', () => { shell.showItemInFolder(loc.dbFile); return {ok: true}; });
}

/* Kiểm tra khói cho bản đã cài (dùng trong CI và khi nghiệm thu): HAKQN_SMOKE=<file kết quả>, HAKQN_SMOKE_PHASE=create|verify|upgrade|upgrade14 (upgrade: mở dữ liệu do bản 1.0.0 tạo; upgrade14: một chủ hai lô của bản 1.4.x).
 * create: ghi 1 chủ rừng có 2 rừng; verify: đọc lại sau khi đóng/mở app. Cả hai kiểm tra giao diện có bộ lọc mới và menu Báo cáo. */
/* Kiểm tra khói đổi thư mục dữ liệu bằng bộ cài thật (CI Windows): sao chép, ghi đè có bản dự phòng, hoàn tác khi lỗi, đích đang được dùng,
 * dùng dữ liệu có sẵn, ổ biến mất. Dùng đúng hàm DM.relocate như thao tác thật; thư mục làm việc: HAKQN_SMOKE_DIR (mặc định thư mục tạm). */
/* Kiểm tra khói LÔ ĐÃ CHỐT bằng bộ cài thật: lần chạy đầu (create, hoặc verify sau cài đè khi chưa có) chốt lô 'fchot' của chủ smoke1 và lưu; các lần sau đọc lại.
 * Kiểm: chỉ đọc, phiên bản chốt, toàn vẹn (gói ở chot_goi, src/vongdoi.js kiemToanVen); sao lưu riêng lô ra file (có gói, niêm phong SHA-256), đọc lại file,
 * khôi phục vào MỘT HỒ SƠ SQLITE MỚI (thư mục tạm, như máy Windows khác), đóng mở lại hồ sơ đó và kiểm lại. Toàn bộ chạy trên máy, không dùng mạng (r.online ghi trạng thái mạng lúc chạy). */
async function smokeChot(r, o) {
  const V = require('./vongdoi'), sha = t => require('crypto').createHash('sha256').update(t).digest('hex');
  if (!o.forests.fchot) {
    const db = store.load(), f = {id: 'fchot', info: {maRung: 'R-CHOT', tenRung: 'Rừng đã chốt', diaDiem: 'Thôn C', dienTich: 1, dinhMucTanHa: 10, donGia: 340000, giayTo: []},
      nc: [{stt: 1, ten: 'NGƯỜI THỬ', cccd: '049000000098', vaiTro: 'Tổ trưởng'}], dx: [], pc: [{stt: 1, ngay: '05/01/2026', bienSo: '92C-00001', soPhieu: 'CHOT-1', kl: 7.5}], exp: {}};
    db.rs.smoke1.forests.fchot = require('./model').ensureForest(f); V.chot(db.rs.smoke1.forests.fchot, 'Kiểm tra khói', new Date().toISOString(), []); store.save(db);
    r.chotTaoLuc = r.phase;
  }
  const f = store.load().rs.smoke1.forests.fchot, kt = V.kiemToanVen(f, null, store.kiemGoi('fchot'));
  r.checks.chotReadOnly = V.chiDoc(f);
  r.checks.chotVersion = !!f.chot && f.chot.phienBan === 1;
  r.checks.chotIntegrity = kt.ma === 'nguyen-ven';
  r.checks.chotUi = await win.webContents.executeJavaScript("(()=>{ const k = window.hak.kiemGoiSync('fchot'); return !!k && k.ok === true && k.ma === 'ok'; })()");
  // sao lưu riêng lô (như lot:save: gắn gói từ chot_goi, niêm phong) → file → đọc lại → khôi phục vào hồ sơ SQLite mới
  const base = fs.mkdtempSync(path.join(process.env.HAKQN_SMOKE_DIR || require('os').tmpdir(), 'hakqn-chot-')), file = path.join(base, 'lo.json');
  const pkg = LoRung.exportLot(store.load({kemGoi: true}), 'smoke1', 'fchot', {version: app.getVersion()});
  fs.writeFileSync(file, JSON.stringify(LoRung.seal(pkg, sha), null, 2));
  const parsed = LoRung.parsePackage(fs.readFileSync(file, 'utf8'), sha);
  r.checks.chotLotFile = parsed.ok && typeof parsed.pkg.lo.chot.goi === 'string' && V.kiemToanVen(parsed.pkg.lo).ok;
  const dbMoi = path.join(base, 'ho-so-moi', Settings.DB_NAME); fs.mkdirSync(path.dirname(dbMoi), {recursive: true});
  let s2 = new Store(dbMoi); const ap = parsed.ok ? s2.applyLot(parsed.pkg, 'giu') : {}; s2.close();
  s2 = new Store(dbMoi); const own = Object.values(s2.load().rs).find(x => x.forests && x.forests[ap.forestId || 'fchot']), f2 = own && own.forests[ap.forestId || 'fchot'];
  r.checks.chotRestored = !!f2 && V.chiDoc(f2) && f2.chot.phienBan === 1 && V.kiemToanVen(f2, null, s2.kiemGoi(f2.id)).ma === 'nguyen-ven';
  // gói bị sửa (dấu vân tay) phải bị chặn ở hồ sơ mới, không ghi gì
  const hong = JSON.parse(JSON.stringify(parsed.pkg)); hong.lo.chot.hash = 'deadbeefdeadbeef'; const truoc = JSON.stringify(s2.load());
  let chan = false; try { s2.applyLot(hong, 'thay'); } catch (e) { chan = e.code === 'GOI_HONG'; }
  r.checks.chotBadRestoreBlocked = chan && JSON.stringify(s2.load()) === truoc;
  s2.close();
}
async function smokeRelocate() {
  const out = process.env.HAKQN_SMOKE, r = {phase: 'relocate', version: app.getVersion(), platform: process.platform, checks: {}};
  try {
    const base = fs.mkdtempSync(path.join(process.env.HAKQN_SMOKE_DIR || require('os').tmpdir(), 'hakqn-reloc-'));
    const mk = (tag, k) => ({v: 2, rs: Object.fromEntries(Array.from({length: k}, (_, i) => [tag + i, {id: tag + i, info: {ma: tag + i, ten: 'CHỦ ' + tag + i, cccd: '04900000000' + i}, forests: {}}]))});
    const dir = n => { const d = path.join(base, n); fs.mkdirSync(d, {recursive: true}); return d; };
    const owners = f => DM.inspect(f).counts.owners;
    const src = new Store(path.join(dir('src'), Settings.DB_NAME)); src.save(mk('S', 3));
    const cfg = {dataDir: ''}, bk = dir('bk');
    const run = (destDir, choice, o = {}) => DM.relocate({srcDb: src.db, srcFile: src.file, destDir, choice, backupDir: bk, supportedVersion: SCHEMA_VERSION, log,
      openNew: f => new Store(f, {backupDir: path.join(destDir, 'backups')}), hooks: o.hooks, commitConfig: () => { if (o.failCommit) throw new Error('giả lập'); cfg.dataDir = destDir; }});
    const fails = async p => { try { await p; return null; } catch (e) { return e; } };
    // 1. sao chép sang thư mục trống
    const d1 = dir('d1'), r1 = await run(d1);
    r.checks.copy = r1.choice === 'copy' && owners(path.join(d1, Settings.DB_NAME)) === 3 && cfg.dataDir === d1 && fs.readdirSync(d1).filter(n => /\.tmp-|\.thay-/.test(n)).length === 0;
    r1.newStore.db.close();
    // 2. ghi đè đích có dữ liệu khác: bản dự phòng nhất quán mở được; đích mang dữ liệu nguồn
    const d2 = dir('d2'), t2 = new Store(path.join(d2, Settings.DB_NAME)); t2.save(mk('D', 5)); t2.db.close();
    cfg.dataDir = '';
    const r2 = await run(d2, 'overwrite');
    r.checks.overwrite = r2.choice === 'overwrite' && !!r2.backupFile && DM.inspect(r2.backupFile).ok && owners(r2.backupFile) === 5 && owners(path.join(d2, Settings.DB_NAME)) === 3 && cfg.dataDir === d2 && fs.readdirSync(d2).filter(n => /\.tmp-|\.thay-/.test(n)).length === 0;
    r2.newStore.db.close();
    // 3. lỗi sau khi đã thay file đích / khi lưu cấu hình: hoàn tác, đích cũ nguyên vẹn, cấu hình không đổi
    for (const [name, o] of [['rollbackReplace', {hooks: {step: n => { if (n === 'after-replace') throw new Error('giả lập'); }}}], ['rollbackCommit', {failCommit: true}]]) {
      const d = dir('d3' + name), t = new Store(path.join(d, Settings.DB_NAME)); t.save(mk('D', 4)); t.db.close(); cfg.dataDir = '';
      const e = await fails(run(d, 'overwrite', o));
      r.checks[name] = !!e && cfg.dataDir === '' && owners(path.join(d, Settings.DB_NAME)) === 4 && DM.inspect(path.join(d, Settings.DB_NAME)).ok && fs.readdirSync(d).filter(n => /\.tmp-|\.thay-/.test(n)).length === 0;
    }
    // 4. đích đang được tiến trình khác mở: ghi đè bị từ chối, đích không đổi (khóa file thật của Windows)
    const d4 = dir('d4'), t4 = new Store(path.join(d4, Settings.DB_NAME)); t4.save(mk('D', 2)); cfg.dataDir = '';
    const e4 = await fails(run(d4, 'overwrite'));
    r.checks.inUse = !!e4 && e4.code === 'IN_USE' && cfg.dataDir === '' && owners(path.join(d4, Settings.DB_NAME)) === 2;
    t4.db.close();
    // 5. dùng dữ liệu có sẵn
    const r5 = await run(d4, 'use');
    r.checks.useExisting = r5.choice === 'use' && cfg.dataDir === d4 && Object.keys(r5.newStore.load().rs).length === 2; r5.newStore.db.close();
    // 6. đích hỏng: từ chối cả hai lựa chọn, giữ nguyên byte
    const d6 = dir('d6'), bad = Buffer.from('SQLite format 3\0' + 'x'.repeat(4000), 'latin1'); fs.writeFileSync(path.join(d6, Settings.DB_NAME), bad);
    const e6a = await fails(run(d6, 'use')), e6b = await fails(run(d6, 'overwrite'));
    r.checks.corruptDest = !!e6a && !!e6b && Buffer.compare(fs.readFileSync(path.join(d6, Settings.DB_NAME)), bad) === 0;
    // 7. ổ biến mất rồi xuất hiện lại
    const ud = dir('ud'), drive = dir('ODIA'), t7 = new Store(path.join(drive, Settings.DB_NAME)); t7.save(mk('M', 2)); t7.db.close();
    Settings.save(ud, {dataDir: drive, backupDir: ''}); fs.renameSync(drive, drive + '.rut');
    const c7a = Settings.checkConfigured(ud); fs.mkdirSync(drive); const c7b = Settings.checkConfigured(ud); fs.rmdirSync(drive); fs.renameSync(drive + '.rut', drive); const c7c = Settings.checkConfigured(ud);
    r.checks.driveGone = c7a.state === 'unavailable' && c7a.code === 'DIR_MISSING' && c7b.code === 'FILE_MISSING' && c7c.state === 'ok' && Settings.load(ud).dataDir === drive && !fs.existsSync(path.join(ud, Settings.DB_NAME));
    // 9. không có quyền truy cập file dữ liệu đã cấu hình: Windows dùng ACL từ chối ghi (icacls), POSIX không root dùng chmod; root thì không tạo được ca này (ghi vào skipped)
    {
      const ud9 = dir('ud9'), d9 = dir('ODIN'), f9 = path.join(d9, Settings.DB_NAME), t9 = new Store(f9); t9.save(mk('N', 1)); t9.db.close(); Settings.save(ud9, {dataDir: d9, backupDir: ''});
      const cp = require('child_process'), who = process.env.USERNAME || 'Everyone'; let undo = null;
      try {
        if (process.platform === 'win32') { cp.execFileSync('icacls', [f9, '/deny', who + ':(W,WD,AD)'], {stdio: 'ignore'}); undo = () => cp.execFileSync('icacls', [f9, '/remove:d', who], {stdio: 'ignore'}); }
        else if (process.getuid && process.getuid() !== 0) { fs.chmodSync(f9, 0o444); undo = () => fs.chmodSync(f9, 0o644); }
      } catch (e) { r.error = 'Không đặt được quyền thử: ' + e.message; }
      if (undo) {
        const c9 = Settings.checkConfigured(ud9); undo(); const c9b = Settings.checkConfigured(ud9);
        r.checks.noPermission = c9.state === 'unavailable' && c9.code === 'NO_PERMISSION' && c9.path === f9 && c9b.state === 'ok' && Settings.load(ud9).dataDir === d9;
      } else { r.skipped = (r.skipped || []).concat('noPermission (chạy bằng root, không đặt được quyền từ chối)'); r.checks.noPermission = true; }
    }
    // 8. sao lưu toàn bộ: hai file riêng, bấm liền không ghi đè, lỗi một file giữ lại file dùng được
    const out8 = dir('bk8'), now = () => new Date(2026, 10, 13, 9, 0, 0, 1);
    const b1 = await Backup.backupAll({db: src.db, data: src.load(), outDir: out8, now}), b2 = await Backup.backupAll({db: src.db, data: src.load(), outDir: out8, now});
    const b3 = await Backup.backupAll({db: src.db, data: src.load(), outDir: out8, now, hooks: {beforeSqlite: () => { throw Object.assign(new Error('giả lập'), {code: 'EIO'}); }}});
    r.checks.backup = b1.ok && b2.ok && b1.json.file !== b2.json.file && !b3.ok && b3.json.ok && !b3.sqlite.ok && fs.readdirSync(out8).filter(n => /\.tmp-/.test(n)).length === 0;
    src.db.close();
  } catch (e) { r.error = e.message; }
  r.ok = !r.error && Object.values(r.checks).every(Boolean);
  fs.writeFileSync(out, JSON.stringify(r, null, 2));
  app.exit(r.ok ? 0 : 3);
}

async function smoke() {
  if (process.env.HAKQN_SMOKE_PHASE === 'relocate') return smokeRelocate();
  const out = process.env.HAKQN_SMOKE, phase = process.env.HAKQN_SMOKE_PHASE || 'create', r = {phase, version: app.getVersion(), online: net.isOnline(), file: store.file, checks: {}};
  try {
    const mkF = (id, ma, dia) => ({id, info: {maRung: ma, tenRung: 'Rừng ' + ma, diaDiem: dia, lat: null, lng: null, dienTich: 2, dinhMucTanHa: 10, cuLy: null, tuNgay: '', denNgay: '', donGia: 340000, giayTo: []}, nc: [], dx: [], pc: [{stt: 1, ngay: '05/01/2026', bienSo: '92C-11111', soPhieu: 'S-' + ma, kl: 10, noiGiao: 'NM'}], exp: {}});
    if (phase === 'create') {
      const db = store.load(); db.rs = db.rs || {};
      db.rs.smoke1 = {id: 'smoke1', info: {ma: 'SMOKE-1', ten: 'CHỦ RỪNG THỬ NGHIỆM', ngaySinh: '01/01/1970', cccd: '049000000099', ngayCap: '01/01/2021', noiCap: 'CA', diaChi: 'Đà Nẵng', danhXung: 'Ông'}, forests: {f1: mkF('f1', 'R1', 'Thôn A'), f2: mkF('f2', 'R2', 'Thôn B')}, nc: [], dx: [], exp: {}};
      store.save(db);
    }
    const db2 = store.load(), o = (db2.rs || {}).smoke1;
    if (phase === 'upgrade') {
      // Nâng cấp từ v1.0.0: dữ liệu do bản 1.0.0 tạo (tests/fixtures/hakqn_v1_0_0.sqlite) phải còn đủ sau khi cài đè bản mới
      const own = (db2.rs || {}).own1, F = (own && own.forests) || {}, bk = fs.existsSync(store.backupDir) ? fs.readdirSync(store.backupDir) : [];
      r.checks.upOwner = !!own && own.info.ten === 'CHỦ RỪNG CŨ';
      r.checks.upThreeForests = Object.keys(F).length === 3;
      r.checks.upRecords = ['f1', 'f2', 'f3'].map(k => F[k] ? F[k].dx.length + '/' + F[k].pc.length : '').join() === '2/2,2/1,2/3';
      r.checks.upTypedDestination = !!F.f1 && F.f1.exp.vcDiemDen === 'Nhà máy dăm Quảng Nam, KCN Điện Nam – Điện Ngọc' && !F.f1.info.muaHang;   // địa chỉ cũ còn nguyên, chưa tự đổi
      r.checks.upBacSauCu = !!F.f2 && F.f2.info.vanChuyen.mode === 'tanKm' && F.f2.info.vanChuyen.bacCu.length === 2 && !('bac' in F.f2.info.vanChuyen);   // v6: cước bậc cự ly chuyển sang tấn/km, giữ dữ liệu bậc ở bacCu
      r.checks.upBackup = bk.some(f => /^truoc-nang-cap-v2-len-v\d+-/.test(f));
      r.checks.upSchema = store.db.pragma('user_version', {simple: true}) === SCHEMA_VERSION;
      const lk = lookup.status(); r.checks.upLookup = !!lk && JSON.stringify(lk).length > 20;
    } else if (phase === 'upgrade14') {
      // Cài đè từ bản 1.4.0: một chủ hai lô A và B (tests/fixtures/hakqn_v1_4.sqlite) còn đủ dữ liệu sau khi cài bản mới
      const own = (db2.rs || {}).own1, F = (own && own.forests) || {}, A = F.fa || {info: {}, exp: {}}, B = F.fb || {info: {}, exp: {}};
      r.checks.u14Owner = !!own && own.info.ten === 'NGUYỄN VĂN MỘT';
      r.checks.u14Phone = !!own && own.info.sdt === '0905 123 456';
      r.checks.u14Contract = !!own && own.info.soHopDong === 'HD-2026/015' && own.info.ngayKyHopDong === '02/10/2026';
      r.checks.u14TwoLots = Object.keys(F).length === 2;
      r.checks.u14Records = ['fa', 'fb'].map(k => F[k] ? F[k].nc.length + '/' + F[k].dx.length + '/' + F[k].pc.length : '').join() === '3/2/2,3/2/1';
      r.checks.u14Delivery = !!A.info.muaHang && A.info.muaHang.diaChi === 'Cảng dăm Kỳ Hà, Núi Thành, Quảng Nam' && !!B.info.muaHang && B.info.muaHang.diaChi.startsWith('KCN Điện Nam');
      r.checks.u14Freight = A.info.vanChuyen.mode === 'tanKm' && A.info.vanChuyen.donGiaKm === 1000 && A.info.cuLy === 45 && B.info.vanChuyen.mode === 'coDinh' && B.info.vanChuyen.coDinh === 52000;
      r.checks.u14Company = Object.keys(db2.congTy || {}).length === 1;
      r.checks.u14Schema = store.db.pragma('user_version', {simple: true}) === SCHEMA_VERSION;
      const lk = lookup.status(); r.checks.u14Lookup = !!lk && JSON.stringify(lk).length > 20;
      r.checks.ownerInUi = await win.webContents.executeJavaScript("document.getElementById('side').innerText.includes('NGUYỄN VĂN MỘT')");
    } else {
      r.checks.owner = !!o && o.info.ten === 'CHỦ RỪNG THỬ NGHIỆM';
      r.checks.twoForests = !!o && Object.keys(o.forests || {}).filter(k => k !== 'fchot').length === 2;   // fchot: lô đã chốt của kiểm tra khói (smokeChot)
      r.checks.forestData = !!o && o.forests.f2.info.diaDiem === 'Thôn B' && o.forests.f1.pc.length === 1;
      if (o) await smokeChot(r, o);
    }
    await new Promise(res => { if (win.webContents.isLoading()) win.webContents.once('did-finish-load', res); else res(); });
    r.dom = await win.webContents.executeJavaScript(`(async()=>({title: document.title, reportMenu: !!document.querySelector('[data-act=rpOpen]'), lookupMenu: !!document.querySelector('[data-act=lkOpen]'), sideFilter: !!document.getElementById('sideQ'), appVer: (document.getElementById('appVer') || {}).textContent || '',
      reports: typeof HAKReports === 'object' && HAKReports.REPORTS.length, ownerShown: document.getElementById('side').innerText.includes('CHỦ RỪNG THỬ NGHIỆM'),
      filter: await window.hak.lookup.search('', '', {onlyIssues: true, from: '2026-01-01', sort: 'tan'}).then(x => x.ok && !!x.facets).catch(() => false)}))()`);
    r.checks.appVerShown = r.dom.appVer === ' · Phiên bản ' + app.getVersion();   // phiên bản hiện ở đầu trang đúng bằng phiên bản bản cài
    if (app.isPackaged) r.checks.testEnvOff = TEST_ONLY_ENV.every(k => !(k in process.env));
    if (app.isPackaged) r.checks.noTestHooks = await win.webContents.executeJavaScript("typeof window.__hak === 'undefined' && !window.hak.testHooks");   // bản cài: không có cổng kiểm thử window.__hak   // bản cài: biến môi trường kiểm thử đã bị xóa
    r.checks.reportMenu = r.dom.reportMenu && r.dom.reports >= 5; r.checks.smartFilter = r.dom.sideFilter && r.dom.filter === true; r.checks.lookupMenu = r.dom.lookupMenu === true;
    if (phase === 'upgrade') r.checks.ownerInUi = await win.webContents.executeJavaScript("document.getElementById('side').innerText.includes('CHỦ RỪNG CŨ')"); // giao diện hiện lại chủ rừng cũ
    if (phase === 'verify' || phase === 'verify230') r.checks.ownerInUi = r.dom.ownerShown;
    if (phase === 'verify230') {
      r.checks.up230Schema = store.db.pragma('user_version', {simple: true}) === SCHEMA_VERSION;
      r.checks.up230Backup = fs.existsSync(store.backupDir) && fs.readdirSync(store.backupDir)
        .some(name => name.startsWith('truoc-nang-cap-v14-len-v' + SCHEMA_VERSION + '-'));
    }
  } catch (e) { r.error = e.message; }
  if (autoBkP) { try { await autoBkP; } catch (e) { /* đã ghi vào autoBk */ } }   // không thoát giữa lúc đang tự sao lưu
  r.autoBackup = autoBk;
  r.ok = !r.error && Object.values(r.checks).every(Boolean);
  fs.writeFileSync(out, JSON.stringify(r, null, 2));
  app.exit(r.ok ? 0 : 3);
}

/* CSP cho cửa sổ in phiếu cân: renderer/PhieuCan.html được giữ NGUYÊN BẢN (kiểm thử mã băm tests/phieucan.sha256) nên không chèn thẻ meta;
 * thay vào đó bộ xử lý giao thức file:// của phiên mặc định thêm header Content-Security-Policy cho ĐÚNG file đó (script chỉ chạy theo mã băm
 * tính từ chính file, không tải tài nguyên ngoài). Mọi file khác đi qua nguyên vẹn. Giữ phiên mặc định để công cụ còn đọc được cài đặt
 * đã lưu trong localStorage. HAKQN_PC_CSP_EXTRA (chỉ khi chạy từ mã nguồn): JSON bổ sung chỉ thị, dùng khi rà vi phạm CSP. */
const PC_FILE = path.join(__dirname, '..', 'renderer', 'PhieuCan.html');
const PC_FRAME_URL = require('url').pathToFileURL(PC_FILE).href + '?nhung=1';
let pcCsp = null, pcEmbedded = null;
function phieuCanCsp() {
  if (pcCsp) return pcCsp;
  const CSP = require('./csp');
  let extra = {}; if (!app.isPackaged && process.env.HAKQN_PC_CSP_EXTRA) { try { extra = JSON.parse(process.env.HAKQN_PC_CSP_EXTRA); } catch (e) { /* bỏ qua */ } }
  pcCsp = CSP.policy(CSP.scriptHashes(fs.readFileSync(PC_FILE, 'utf8')), extra);   // cùng chính sách chặt như giao diện chính (đã chạy đủ in, tải PDF, khổ giấy: không vi phạm)
  return pcCsp;
}
const samePath = (a, b) => process.platform === 'win32' ? path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase() : path.resolve(a) === path.resolve(b);
function installFileCsp() {
  const {fileURLToPath} = require('url');
  session.defaultSession.protocol.handle('file', async req => {
    const res = await net.fetch(req, {bypassCustomProtocolHandlers: true});
    let p = ''; try { p = fileURLToPath(req.url.split(/[?#]/)[0]); } catch (e) { return res; }
    if (!samePath(p, PC_FILE)) return res;
    const h = new Headers(res.headers); h.set('Content-Security-Policy', phieuCanCsp());
    if (new URL(req.url).searchParams.get('nhung') === '1') {
      if (!pcEmbedded) {
        const CSP = require('./csp');
        const html = require('./phieucan').embeddedHtml(fs.readFileSync(PC_FILE, 'utf8'));
        pcEmbedded = {html, csp: CSP.policy(CSP.scriptHashes(html))};
      }
      return new Response(pcEmbedded.html, {headers: {'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': pcEmbedded.csp}});
    }
    return new Response(res.body, {status: res.status, statusText: res.statusText, headers: h});
  });
}

/* In phiếu cân: mở NGUYÊN BẢN công cụ renderer/PhieuCan.html (không sửa file) trong cửa sổ riêng, nạp sẵn phiếu cân của rừng bằng ô chọn file của chính công cụ (src/phieucan.js) */
let pcWin = null;
const pcRows = rows => Array.isArray(rows) ? rows.map(r => Array.isArray(r) ? r.slice(0, 40).map(v => (typeof v === 'number' || typeof v === 'string') ? v : '') : []) : [];
const pcCompany = company => company && typeof company === 'object' ? Object.fromEntries(['coName', 'coAddr', 'coPhone', 'coFax', 'place'].map(k => [k, typeof company[k] === 'string' ? company[k] : ''])) : {};
async function openPhieuCan(rows, company) {
  const list = pcRows(Array.isArray(rows) ? rows.slice(0, 5001) : []);
  if (!pcWin || pcWin.isDestroyed()) {
    pcWin = new BrowserWindow({width: 1280, height: 860, minWidth: 900, minHeight: 600, title: 'In phiếu cân', autoHideMenuBar: true, backgroundColor: '#f5f2ec',
      webPreferences: {contextIsolation: true, nodeIntegration: false, sandbox: true}});
    pcWin.webContents.setWindowOpenHandler(() => ({action: 'deny'})); pcWin.webContents.on('will-navigate', ev => ev.preventDefault());   // như win và pw: không điều hướng khỏi trang in
    pcWin.on('closed', () => { pcWin = null; });
  } else { if (pcWin.isMinimized()) pcWin.restore(); pcWin.focus(); }
  const w = pcWin;
  // gỡ cả hai bộ lắng nghe sau khi có kết quả: cửa sổ dùng lại nhiều lần không tích lũy listener (MaxListenersExceededWarning)
  await new Promise((res, rej) => {
    const wc = w.webContents, done = () => { wc.removeListener('did-finish-load', okL); wc.removeListener('did-fail-load', failL); };
    const okL = () => { done(); res(); }, failL = (e, c, d) => { done(); rej(new Error(d)); };
    wc.on('did-finish-load', okL); wc.on('did-fail-load', failL);
    w.loadFile(path.join(__dirname, '..', 'renderer', 'PhieuCan.html')).catch(() => { /* lỗi đã báo qua did-fail-load */ });
  });
  await w.webContents.insertCSS(require('./phieucan').SIMPLE_CSS);
  const co = pcCompany(company);
  { const r = await w.webContents.executeJavaScript(require('./phieucan').inject(list, co)); if (r !== true) throw new Error('Không nạp được dữ liệu vào công cụ in phiếu cân: ' + r); }
}

function openWorkspace() {
  if (!win || win.isDestroyed()) return;
  manChon = false;
  const daMo = moTuManChon && !!store; moTuManChon = false;   // màn chọn công ty vừa mở và kiểm tra dữ liệu: không mở lại lần nữa
  try { if (!daMo) openStore(); } catch (e) {
    log('ERROR', e.message);
    dialog.showErrorBox(TITLE, 'Không khởi động được: ' + e.message);
    app.quit();
    return;
  }
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  if (process.env.HAKQN_SMOKE) setTimeout(() => smoke().catch(() => app.exit(4)), 1500);
}

/* Giấy phép: khóa công khai Ed25519 của HAK từ src/license-policy.json (bản phát hành = khóa chính thức, qa=false). Khóa thử (HAKQN_LICENSE_ISSUER) và việc
 * chạy không cần giấy phép CHỈ có khi chạy từ mã nguồn (kiểm thử) — bản cài đặt luôn dùng khóa chính thức. Bản QA trên CI (qa=true) bỏ qua kiểm tra và
 * không bao giờ được phát hành (scripts/license-policy.js check chặn ở CI). Lưu trữ được bảo vệ bằng safeStorage (DPAPI trên Windows, gắn với tài khoản Windows). */
function makeLicense(fileName, {readOnly = false} = {}) {
  const dev = !app.isPackaged;
  const protect = s => { if (!safeStorage.isEncryptionAvailable()) throw new Error('Máy này không có vùng lưu trữ được bảo vệ (safeStorage).'); return safeStorage.encryptString(s); };
  const unprotect = b => safeStorage.decryptString(b);
  const baseDir = app.getPath('userData');
  const plain = dev && process.env.HAKQN_LICENSE_PLAIN === '1';
  const bypass = LICENSE_POLICY.qa === true || (dev && process.env.HAKQN_LICENSE_ENFORCE !== '1');
  const newClock = () => new LicenseClock({
    dir: baseDir,
    readOnly,
    now: licenseNow,
    protect: plain ? s => Buffer.from(s,'utf8') : protect,
    unprotect: plain ? b => b.toString('utf8') : unprotect
  });
  if (!bypass && !readOnly && !sharedLicenseClock) sharedLicenseClock = newClock();
  return new GiayPhep({
    clock: !bypass && readOnly ? newClock() : sharedLicenseClock,
    now: licenseNow,
    dir: baseDir, fileName, product: LICENSE_PRODUCT, tenHienThi: require('../package.json').productName || TITLE,
    issuer: (dev && process.env.HAKQN_LICENSE_ISSUER) || LICENSE_POLICY.publicKey,
    protect: (dev && process.env.HAKQN_LICENSE_PLAIN === '1') ? (s => Buffer.from(s, 'utf8')) : protect,
    unprotect: (dev && process.env.HAKQN_LICENSE_PLAIN === '1') ? (b => Buffer.from(b).toString('utf8')) : unprotect,
    layMaMay: (dev && process.env.HAKQN_LICENSE_MACHINE) ? (async () => process.env.HAKQN_LICENSE_MACHINE) : undefined,   // chỉ kiểm thử: giả lập máy khác
    bypass: LICENSE_POLICY.qa === true || (dev && process.env.HAKQN_LICENSE_ENFORCE !== '1')
  });
}

function getRecoveryGate() {
  if (recoveryGate) return recoveryGate;
  const dev = !app.isPackaged;
  const qaEnvKey = dev && process.env.HAKQN_RECOVERY_HAKR1_KEY;
  const qaPolicyKey = LICENSE_POLICY.qa === true && LICENSE_POLICY.hakr1Enabled === true && LICENSE_POLICY.hakr1PublicKey;
  const pubKey = qaEnvKey || qaPolicyKey;
  if (!pubKey) return null; // Production HAKR1 stays OFF until trust, cutover, and release gates are approved.
  const baseDir = app.getPath('userData');
  const plain = dev && process.env.HAKQN_LICENSE_PLAIN === '1';
  const protect = s => { if (!safeStorage.isEncryptionAvailable()) throw new Error('Máy này không có vùng lưu trữ được bảo vệ (safeStorage).'); return safeStorage.encryptString(s); };
  const unprotect = b => safeStorage.decryptString(b);
  const journalDir = path.join(baseDir, 'recovery-journal');
  const protection = {
    protect: plain ? s => Buffer.from(s, 'utf8') : protect,
    unprotect: plain ? b => b.toString('utf8') : unprotect
  };
  // The QA recovery clock is independent of V4 activation and must survive restart.
  recoveryGate = new RecoveryGrant({
    publicKey: pubKey,
    journalDir,
    ...protection,
    clock: new LicenseClock({dir: journalDir, ...protection, tolerance: HAKR1.CLOCK_SKEW_SEC * 1000}),
    requireClockAnchor: true,
    audit: evt => { log('INFO', 'AUTH_RESET_AUDIT ' + JSON.stringify(evt), true); return true; }
  });
  return recoveryGate;
}

// Mã 3 dành cho Setup: dừng trước khi thử kích hoạt hoặc phục hồi dữ liệu.
async function checkInstallerLicense(dir, loc) {
  const preflight = require('./installer-preflight');
  const ds = DsCongTy.docDs(dir, {readOnly: true});
  if (ds.hong || ds.loi) return 3;
  const active = DsCongTy.tim(ds, ds.active);
  if (active?.chuaRoThuMuc) return 3;
  const named = active?.licenseFile;
  const legacy = named && named !== FILE_NAME &&
    !preflight.statIfPresent(path.join(dir, named)) && preflight.statIfPresent(path.join(dir, FILE_NAME));
  const gp = makeLicense(legacy ? undefined : named, {readOnly: true});
  await gp.kiemTra();
  if (!gp.valid) return 1;
  if (gp.trangThai.bypass) return 0;
  const cfg = CongTyGp.docCauHinh(gp.config);
  if (!cfg.ok) return !BAT_BUOC_CONG_TY && cfg.code === 'GP_THIEU_CONG_TY' ? 0 : 2;
  if (active && cfg.mst !== active.mst) return 2;
  if (!preflight.statIfPresent(loc.dbFile)) return active || loc.customData ? 3 : 0;
  return CongTyGp.doiChieuChuSoHuu(cfg, preflight.readBinding(loc.dbFile)).ok ? 0 : 2;
}

/* Khởi động: có danh sách công ty và công ty đang dùng thì dùng file giấy phép của công ty đó; không thì giấy phép tên cũ (license.haklic). */
/* Trả false khi người dùng chọn Thoát vì danh sách công ty không đọc được (app đã được yêu cầu thoát). */
async function napGiayPhep() {
  const ud = app.getPath('userData');
  let ds = DsCongTy.docDs(ud);
  /* Đọc lỗi (file bị khóa tạm bởi phần mềm diệt virus / OneDrive, không có quyền): KHÔNG coi là máy chưa có công ty (sẽ rơi về màn kích hoạt rồi ghi đè danh sách).
   * Thử lại vài lần, rồi hỏi Thử lại / Thoát. HAKQN_DS_LOI=thoat trả lời sẵn (kiểm thử tự động). */
  for (let i = 0; ds.loi && i < 5; i++) { await new Promise(r => setTimeout(r, 300)); ds = DsCongTy.docDs(ud); }
  while (ds.loi) {
    log('ERROR', 'Không đọc được danh sách công ty (companies.json): ' + ds.loi);
    const tl = process.env.HAKQN_DS_LOI === 'thoat' ? 1 : dialog.showMessageBoxSync({type: 'error', title: TITLE, message: 'Không đọc được danh sách công ty trên máy',
      detail: DsCongTy.moTaLoiDoc(ud, ds), buttons: ['Thử lại', 'Thoát'], defaultId: 0, cancelId: 1, noLink: true});
    if (tl !== 0) { app.exit(3); return false; }
    ds = DsCongTy.docDs(ud);
  }
  if (ds.hong) {
    log('WARN', 'Danh sách công ty (companies.json) bị hỏng, đã giữ bản .bad');
    /* Dựng lại từ các file license-<MST>.haklic (không đoán thư mục dữ liệu: chỉ công ty có dữ liệu ở thư mục theo settings.json nhận thư mục đó) */
    try {
      const r = await CongTyChuyen.dungLaiTuGiayPhep(ud, f => makeLicense(f), new Date().toISOString());
      r.boQua.forEach(x => log('WARN', 'Dựng lại danh sách công ty: bỏ qua ' + x));
      if (r.da) { ds = r.ds; log('INFO', 'Đã dựng lại danh sách công ty từ ' + r.ds.items.length + ' file giấy phép' + (r.ds.active ? '' : ' (chưa rõ thư mục dữ liệu, chọn ở màn chọn công ty)')); }
    } catch (e) { log('ERROR', 'Không dựng lại được danh sách công ty: ' + e.message); }
  }
  const act = ds.active ? DsCongTy.tim(ds, ds.active) : null;
  try { fs.rmSync(path.join(app.getPath('userData'), GP_TAM), {force: true}); } catch (e) { /* giấy phép chờ tạo dữ liệu của lần chạy trước (đã đóng app): bỏ */ }
  if (act && act.licenseFile) { license = makeLicense(act.licenseFile); congTyDangDung = act.mst; }
  else { license = makeLicense(); congTyDangDung = ''; }
  await license.kiemTra();
  /* Danh sách đã ghi tên file theo MST nhưng file chưa kịp đổi tên (app tắt giữa lúc ghi danh sách và đổi tên): còn license.haklic đúng công ty thì dùng nó và đổi tên lại,
   * không bắt kích hoạt lại. Đổi tên lỗi: vẫn dùng file tên cũ trong phiên này, lần sau thử lại. */
  const dir = app.getPath('userData');
  if (act && act.licenseFile && act.licenseFile !== FILE_NAME && !fs.existsSync(path.join(dir, act.licenseFile)) && fs.existsSync(path.join(dir, FILE_NAME))) {
    const cu = makeLicense();
    await cu.kiemTra();
    const cfg = CongTyGp.docCauHinh(cu.config);
    if (cu.valid && (cu.trangThai.bypass || (cfg.ok && cfg.mst === act.mst))) {
      license = cu;
      log('WARN', 'Thiếu file giấy phép theo MST, dùng license.haklic và đổi tên lại');
      try { license.doiTenFile(act.licenseFile); } catch (e) { log('ERROR', 'Không đổi được tên file giấy phép (' + (e.code || e.message) + '), dùng tên cũ trong phiên này'); }
    }
  }
  return true;
}
/* Máy đã kích hoạt bản một công ty (license.haklic, chưa có companies.json) với giấy phép có thông tin công ty, đã đối chiếu đạt: tạo danh sách với công ty này
 * (thư mục dữ liệu / sao lưu theo settings.json), rồi đổi tên file giấy phép theo MST, giữ bản gốc license.haklic.bak. Không đổi tên được: ghi nhật ký,
 * danh sách trỏ về tên cũ, app vẫn chạy. Giấy phép không có thông tin công ty: không dùng danh sách (luồng cũ). */
async function chuyenMayCuNeuCan() {
  if (congTyDangDung || !license || !license.valid || license.trangThai.bypass) return;
  const gp = CongTyGp.docCauHinh(license.config);
  if (!gp.ok) return;
  const dir = app.getPath('userData');
  const ds = DsCongTy.docDs(dir);
  if(ds.loi || ds.hong) throw Error('Danh sách công ty không hợp lệ.');
  if(ds.items.length || fs.existsSync(path.join(dir,DsCongTy.FILE))) return;
  const du = CongTyGp.docDuLieu(dbFileHienTai());
  const ownerVerified = du.marker === gp.mst || (!du.marker && du.companies.length === 1 && CongTyGp.chuanMst(du.companies[0].mst) === gp.mst);
  if(!ownerVerified) throw Error('Chưa xác minh được chủ sở hữu dữ liệu cũ. Giữ nguyên hồ sơ nguồn.');
  const lf = DsCongTy.tenFileGiayPhep(gp.mst);
  const dest = path.join(dir,lf), source=license.file;
  if(fs.existsSync(dest)) throw Error('Đã tồn tại giấy phép đích. Không tự ghi đè.');
  CompanyJournal.begin(dir,gp.mst,{includeLicense:true});
  try {
    CompanyAccount.migrateLegacyAccount(dir,gp.mst,gp.mst);
    fs.copyFileSync(source,dest,fs.constants.COPYFILE_EXCL);
    const candidate=makeLicense(lf);
    await candidate.kiemTra();
    const cfg=CongTyGp.docCauHinh(candidate.config);
    if(!candidate.valid||!cfg.ok||cfg.mst!==gp.mst) throw Error('Không xác minh được giấy phép sau khi sao chép.');
    const r=CongTyChuyen.chuyenMayCu(dir,{mst:gp.mst,ten:gp.congTy.ten},new Date().toISOString());
    if(!r.da) throw Error('Không tạo được danh sách công ty.');
    CompanyJournal.commit(dir);
    license=candidate;congTyDangDung=r.item.mst;
    log('INFO','Đã chuyển máy cũ sang danh sách công ty, giữ nguyên giấy phép nguồn.');
  } catch(e) {
    CompanyJournal.rollback(dir);
    throw e;
  }
}

/* Chuyển sang công ty mst của danh sách: giấy phép của công ty đó phải hợp lệ (không thì không đổi gì); lưu thư mục sao lưu của công ty đang dùng,
 * ghi thư mục dữ liệu / sao lưu của công ty đích vào settings.json, dùng giấy phép của nó, đặt hoạt động và ghi companies.json.
 * KHÔNG mở dữ liệu: nơi gọi mở (openStore / tải màn hình) — lechCongTyCuaStore vẫn chặn dữ liệu của công ty khác. */
async function kichHoatCongTy(mst, deferCommit = false, journalStarted = false) {
  const dir = app.getPath('userData');
  try {
    let ds = DsCongTy.docDs(dir);
    { const kd = dsKhongDung(ds, dir); if (kd) return kd; }
    const item = DsCongTy.tim(ds, mst);
    if (!item) return {ok: false, code: 'KHONG_CO', error: 'Không có công ty có mã số thuế ' + mst + ' trong danh sách.'};
    if (item.removed) return {ok:false,code:'CONG_TY_DA_GO',error:'Cần kết nối lại công ty trước khi mở.'};
    if (item.chuaRoThuMuc) return {ok: false, code: 'CHUA_RO_THU_MUC', error: 'Chưa rõ thư mục dữ liệu của công ty “' + item.ten + '” (danh sách công ty được dựng lại từ giấy phép). Ở màn chọn công ty, bấm “Đổi thư mục…” và chọn thư mục chứa file ' + Settings.DB_NAME + ' của công ty này.'};
    const gpMoi = makeLicense(item.licenseFile);
    await gpMoi.kiemTra();
    if (!gpMoi.valid) { const s = gpMoi.status(); return {ok: false, code: s.code, error: 'Giấy phép của công ty “' + item.ten + '” (' + path.join(dir, item.licenseFile) + '): ' + (s.reason || 'không hợp lệ')}; }
    const cfg = CongTyGp.docCauHinh(gpMoi.config);   // file giấy phép phải đúng công ty của mục (không dùng giấy phép công ty khác lưu nhầm tên)
    if (!gpMoi.trangThai.bypass && (!cfg.ok || cfg.mst !== item.mst))
      return {ok: false, code: 'GP_KHAC_MUC', error: 'File giấy phép ' + path.join(dir, item.licenseFile) + ' không phải của công ty “' + item.ten + '” (MST ' + CongTyGp.hienMst(item.mst) + ')' +
        (cfg.ok ? ': giấy phép trong file là của công ty “' + cfg.congTy.ten + '” (MST ' + cfg.congTy.mst + ')' : '') + '. Hãy kích hoạt lại giấy phép của công ty này.'};
    if (congTyDangDung && DsCongTy.tim(ds, congTyDangDung)) ds = CongTyChuyen.luuCaiDatHienTai(ds, dir, congTyDangDung);
    const dsMoi = DsCongTy.datHoatDong(ds, item.mst, new Date().toISOString());
    // ghi danh sách TRƯỚC rồi mới đổi settings.json; đổi settings lỗi thì trả lại cả hai: không để settings trỏ thư mục của công ty khác mà danh sách vẫn ghi công ty cũ
    if (!journalStarted) CompanyJournal.begin(dir,item.mst);
    try {
      DsCongTy.ghiDs(dir, dsMoi);
      const g = CongTyChuyen.ganCaiDat(dir, DsCongTy.tim(dsMoi, item.mst), dsMoi);   // thư mục sao lưu đã lưu mà công ty khác đang dùng: về mặc định (không đổi tên/xóa file nào)
      for (const b of g.boQua) {
        log('WARN', 'Thư mục sao lưu (' + b.loai + ') đã lưu của công ty đang mở trùng thư mục của công ty khác (' + b.congTy.mst + '): dùng thư mục mặc định');
        thongBaoCongTy.push('Thư mục sao lưu “' + b.dir + '” đã lưu cho công ty này đang là thư mục sao lưu của công ty “' + b.congTy.ten + '”, nên HAKQN dùng thư mục sao lưu mặc định của công ty này. Muốn dùng thư mục riêng, chọn thư mục khác ở Cài đặt.');
      }
      if (!deferCommit) CompanyJournal.commit(dir);
    }
    catch (e) {
      try { if (!journalStarted) CompanyJournal.rollback(dir); }
      catch (er) { log('ERROR','COMPANY_JOURNAL_ROLLBACK_FAILED '+er.message); app.exit(3); }
      throw e;
    }
    license = gpMoi; congTyDangDung = item.mst;
    log('INFO', 'Đã chuyển sang công ty trong danh sách');
    return {ok: true};
  } catch (e) {
    log('ERROR', 'Không chuyển được công ty: ' + e.message);
    return {ok: false, code: e.code || 'LOI', error: 'Không chuyển được công ty: ' + e.message};
  }
}

/* Sau khi giấy phép đã nhận và đặt làm `license`: đối chiếu công ty với dữ liệu (như trước), rồi mở app (hoặc thoát 0 cho Setup). */
async function xongKichHoat(r) {
  const ct = kiemTraCongTy();   // giấy phép đúng chữ ký nhưng sai công ty so với dữ liệu: không mở app, nêu lý do
  if (!ct.ok) return {ok: false, code: ct.code, error: ct.error};
  log('INFO', 'Đã kích hoạt giấy phép HAK (hết hạn ' + r.expiresAt + ')');
  moSauKichHoat();
  return r;
}
function moSauKichHoat() {
  themCongTy = null; manChon = false;   // "Thêm công ty" xong: giấy phép mới đã thay giấy phép của công ty trước
  if (ARG_ACTIVATE_INSTALL) setTimeout(() => { if (setupLock) { try { setupLock.release(); } catch (_) {} setupLock = null; } app.exit(0); }, 1500);   // Setup chờ mã thoát 0; chờ chút để người dùng thấy thông báo
  else setImmediate(afterLicense);
}

/* Giấy phép vừa nhận (gpMoi, đang lưu ở file tạm GP_TAM) — quyết định theo danh sách công ty:
 *  - giấy phép chưa có thông tin công ty: luồng một công ty cũ (license.haklic); máy đã có danh sách công ty thì không nhận;
 *  - MST đã có trong danh sách: thay giấy phép của mục đó, kích hoạt công ty đó, mở như cũ;
 *  - danh sách trống và dữ liệu đang cấu hình trên máy cùng công ty: nhận dữ liệu đó làm mục đầu tiên, mở như cũ (Setup "Cài mới" cũng vậy: dữ liệu công ty khác không bị gắn sang);
 *  - còn lại (máy trống, dữ liệu của công ty khác, công ty mới trên máy đã có danh sách, Setup đã chọn thư mục): chờ tạo dữ liệu → trả `moi`. */
async function nhanGiayPhep(gpMoi, r, xoaTam) {
  const dir = app.getPath('userData');
  const cfg = CongTyGp.docCauHinh(gpMoi.config), ds = DsCongTy.docDs(dir);
  if (ds.hong) { xoaTam(); return {ok:false,code:'DS_LOI',error:'Danh sách công ty bị hỏng; cần phục hồi trước khi cấp phép.'}; }
  if (ds.loi) { xoaTam(); return {ok: false, code: 'DS_LOI', error: DsCongTy.moTaLoiDoc(dir, ds)}; }   // không coi danh sách đọc lỗi là danh sách rỗng (sẽ ghi đè danh sách thật)
  if (!cfg.ok) {
    if (cfg.code !== 'GP_THIEU_CONG_TY') { xoaTam(); log('WARN', 'Giấy phép có thông tin công ty sai (' + cfg.code + ')'); return {ok: false, code: cfg.code, error: cfg.error}; }
    if (ds.items.length) {
      xoaTam();
      return {ok: false, code: 'GP_THIEU_CONG_TY', error: 'Giấy phép này chưa có thông tin công ty nên không thêm được vào danh sách công ty trên máy (' + path.join(dir, DsCongTy.FILE) + '). Nhờ HAK cấp lại giấy phép có thông tin công ty mua hàng.'};
    }
    gpMoi.doiTenFile(FILE_NAME); license = gpMoi; congTyDangDung = '';
    return xongKichHoat(r);
  }
  const item = DsCongTy.tim(ds, cfg.mst);
  if (item) {
    if (item.removed) { xoaTam(); return {ok:false,code:'CONG_TY_DA_GO',error:'Công ty đã gỡ. Cần kết nối lại trước khi thay giấy phép.'}; }
    // Existing company licenses are replaced only through scoped renewal.
    // Activation must never overwrite an existing license before database verification.
    xoaTam();
    return {ok:false,code:'USE_RENEWAL',error:'Công ty đã đăng ký. Hãy quay về Launcher, đăng nhập quản trị bản cài và chọn Gia hạn giấy phép.'};
  }
  const loc0 = Settings.resolve(dir, process.env);
  let lyDo = '';
  if (!ds.items.length && !ARG_DATA_DIR && (fs.existsSync(loc0.dbFile) || loc0.customData || loc0.lockedByEnv)) {
    let khop;
    try { khop = CongTyGp.doiChieuChuSoHuu(cfg, CongTyGp.docDuLieu(loc0.dbFile)); } catch (e) { xoaTam(); return {ok:false,code:'DOC_LOI',error:'Không xác minh được dữ liệu hiện có: '+e.message}; }
    if (khop.ok) {
      const lf = DsCongTy.tenFileGiayPhep(cfg.mst);
      let ds2 = DsCongTy.them(ds, {mst: cfg.mst, ten: cfg.congTy.ten, dataDir: CongTyChuyen.chuanThuMuc(dir, Settings.load(dir).dataDir), licenseFile: lf});
      ds2 = DsCongTy.datHoatDong(CongTyChuyen.luuCaiDatHienTai(ds2, dir, cfg.mst), cfg.mst, new Date().toISOString());
      gpMoi.doiTenFile(lf);
      try { DsCongTy.ghiDs(dir, ds2); congTyDangDung = cfg.mst; }
      catch (e) { log('ERROR', 'Không ghi được danh sách công ty: ' + e.message + ' — dùng file giấy phép tên cũ'); gpMoi.doiTenFile(FILE_NAME); congTyDangDung = ''; }
      license = gpMoi;
      return xongKichHoat(r);
    }
    const c = CongTyTao.cungCongTy(loc0.dbFile, cfg);
    lyDo = 'Dữ liệu đang có trên máy (' + loc0.dbFile + ') là của công ty ' + (c.ten ? '“' + c.ten + '” ' : '') + '(MST ' + (c.mst || 'chưa có') + '), không phải công ty của giấy phép này. ' +
      'Tạo dữ liệu mới cho công ty này ở thư mục riêng (dữ liệu cũ giữ nguyên), hoặc Hủy và nhờ HAK cấp giấy phép đúng công ty của dữ liệu cũ.';
  }
  const thuMucMacDinh = ARG_DATA_DIR ? CongTyTao.thuMucDich(ARG_DATA_DIR, cfg.mst, dir, ds) : CongTyTao.macDinh(dir, cfg, ds);
  gpCho = {gp: gpMoi, cfg};
  log('INFO', 'Giấy phép của công ty chưa có trong danh sách: chờ tạo dữ liệu');
  return {ok: true, ...r, moi: {mst: cfg.mst, mstHien: cfg.congTy.mst, ten: cfg.congTy.ten, thuMucMacDinh, coDinh: !!ARG_DATA_DIR, lyDo}};
}

/* Tạo (hoặc dùng dữ liệu có sẵn cùng công ty) thư mục dữ liệu cho công ty của gpCho, thêm vào danh sách, lưu giấy phép license-<MST>.haklic, kích hoạt và mở.
 * chon: thư mục người dùng chọn ('' = thư mục đề xuất). Lỗi ở bước nào cũng trả lại danh sách và giấy phép chờ như trước. */
let dangTao = false;
async function taoDuLieuMoi(chon) {
  const ud = app.getPath('userData'), {gp: gpl, cfg} = gpCho;
  const ds = DsCongTy.docDs(ud);
  if (ds.loi) return {ok: false, code: 'DS_LOI', error: DsCongTy.moTaLoiDoc(ud, ds)};   // không tạo gì khi chưa đọc được danh sách thật
  if (DsCongTy.tim(ds, cfg.mst)) return {ok: false, code: 'TRUNG_MST', error: 'Công ty “' + cfg.congTy.ten + '” (MST ' + cfg.congTy.mst + ') đã có trong danh sách công ty trên máy.'};
  let dich;
  if (ARG_DATA_DIR) dich = CongTyTao.thuMucDich(ARG_DATA_DIR, cfg.mst, ud, ds);
  else if (chon) {
    if (!path.isAbsolute(chon) || chon.length > 1024) return {ok: false, error: 'Thư mục “' + chon + '” không hợp lệ: cần đường dẫn đầy đủ.'};
    dich = CongTyTao.thuMucDich(chon, cfg.mst, ud, ds);
  } else dich = CongTyTao.macDinh(ud, cfg, ds);
  /* Thư mục gốc (chọn / Setup truyền) phải CÒN và ghi được ngay lúc tạo: ổ USB rút ra sau khi chọn thì từ chối, không tự tạo lại đường dẫn
   * (chỉ tạo đúng thư mục con <MST>, không tạo thư mục cha). Thư mục mặc định (userData) do app quản lý. */
  const goc = path.resolve(ARG_DATA_DIR || chon || ud);
  if (!ARG_DATA_DIR && !chon) fs.mkdirSync(ud, {recursive: true});
  try { Settings.checkFolder(goc); }
  catch (e) {
    log('WARN', 'Không tạo dữ liệu cho công ty mới: thư mục gốc không dùng được');
    return {ok: false, code: 'THIEU_THU_MUC', error: 'Không dùng được thư mục “' + goc + '”: ' + e.message + ' Có thể ổ USB/ổ mạng đã rút hoặc thư mục đã bị xóa, đổi tên. Cắm lại ổ hoặc chọn thư mục khác; HAKQN không tự tạo lại thư mục này.'};
  }
  const v = CongTyTao.kiemTraDich({dich, gp: cfg, ds, userDir: ud, supportedVersion: SCHEMA_VERSION});
  if (!v.ok) { log('WARN', 'Không tạo dữ liệu cho công ty mới (' + v.code + ')'); return v; }
  const file = path.join(v.dich, Settings.DB_NAME);
  let daTao;   // thư mục do lần này tạo ra (để dọn nếu lỗi)
  try {
    if (!v.coSan) {
      if (!fs.existsSync(v.dich)) {
        if (path.resolve(path.dirname(v.dich)) !== goc) throw new Error('thư mục cha “' + path.dirname(v.dich) + '” không phải thư mục đã chọn.');
        fs.mkdirSync(v.dich); daTao = v.dich;   // chỉ tạo thư mục con <MST> (không đệ quy): thư mục cha phải còn
      }
      Settings.checkFolder(v.dich); Settings.checkSpace(v.dich, 0);
      if (fs.existsSync(file)) throw new Error('Thư mục “' + v.dich + '” vừa có file ' + Settings.DB_NAME + '; không ghi đè.');
      const st = setupLock?.matchesDb?.(file)
        ? setupLock.handoffDb(() => new Store(file, {log, backupDir: path.join(v.dich, 'backups')}), file)
        : new Store(file, {log, backupDir: path.join(v.dich, 'backups')});
      try { CongTyGp.ganVaoStore(st, cfg); } finally { st.close(); }
    }
  } catch (e) {
    if (daTao) { try { fs.rmSync(daTao, {recursive: true, force: true}); } catch (er) { /* bỏ qua */ } }
    log('ERROR', 'Không tạo được dữ liệu cho công ty mới: ' + e.message);
    return {ok: false, code: 'TAO_LOI', error: 'Không tạo được dữ liệu ở “' + v.dich + '”: ' + e.message};
  }
  const lf = DsCongTy.tenFileGiayPhep(cfg.mst);
  const previous = {license, mst:congTyDangDung};
  let k, began=false;
  try {
    const ds2 = DsCongTy.them(ds, {mst: cfg.mst, ten: cfg.congTy.ten, dataDir: v.dataDir, licenseFile: lf});
    CompanyJournal.begin(ud,cfg.mst,{includeLicense:true}); began=true;
    treoThuDangKy('journal');
    // Retain the pending license until the new registration is committed.
    // Exclusive copy refuses orphaned/existing destination licenses.
    fs.copyFileSync(gpl.file,path.join(ud,lf),fs.constants.COPYFILE_EXCL);
    treoThuDangKy('license');
    DsCongTy.ghiDs(ud, ds2);
    treoThuDangKy('registry');
    k = await kichHoatCongTy(cfg.mst,true,true);
    if (k.ok) {
      treoThuDangKy('settings');
      CompanyJournal.commit(ud); began=false;
      treoThuDangKy('committed');
      try { fs.rmSync(gpl.file,{force:true}); } catch(e) { log('WARN','Không xóa được giấy phép chờ: '+e.message); }
    }
  } catch (e) { k = {ok: false, code: e.code || 'LOI', error: 'Không thêm được công ty vào danh sách: ' + e.message}; }
  if (!k.ok) {
    if(began) {
      try { CompanyJournal.rollback(ud); }
      catch(er) {log('ERROR','COMPANY_JOURNAL_ROLLBACK_FAILED '+er.message);app.exit(3);return {ok:false,error:'Không phục hồi được cấu hình công ty.'};}
    }
    license=previous.license;congTyDangDung=previous.mst;
    // Preserve any new SQLite file for inspection or retry; never recursively delete user data.
    return k;
  }
  gpCho = null;
  log('INFO', 'Đã tạo dữ liệu cho công ty mới và thêm vào danh sách' + (v.coSan ? ' (dùng dữ liệu có sẵn cùng công ty)' : ''));
  moSauKichHoat();
  return {ok: true, dich: v.dich, coSan: v.coSan};
}

/* ===== Màn chọn công ty và Đổi công ty ===== */
function moManChon() {
  manChon = true;
  if (win && !win.isDestroyed()) win.loadFile(path.join(__dirname, '..', 'renderer', 'congty.html'));
}
/* Danh sách cho màn chọn: mỗi công ty kèm tình trạng thư mục dữ liệu (congty-ds trangThai) và giấy phép (kiểm tra thật: chữ ký, máy, hạn dùng). Không có dữ liệu hồ sơ. */
async function dsChoManChon() {
  const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud), items = [];
  for (const it of ds.items) {
    if (it.removed && !installAuthorized()) continue;
    const tt = DsCongTy.trangThai(it, ud);
    let giayPhep = tt.giayPhep, lyDoGp = '', expiresAt = null, daysRemaining = null, warningDays = null;
    if (giayPhep === 'ok') {
      try { const g = makeLicense(it.licenseFile); await g.kiemTra(); const s = g.status(); if (!g.valid) { giayPhep = s.code === 'EXPIRED' ? 'HET_HAN' : 'KHONG_HOP_LE'; lyDoGp = s.reason || ''; } else if (!s.bypass) { const cfg = CongTyGp.docCauHinh(g.config); if (!cfg.ok || cfg.mst !== it.mst) { giayPhep = 'KHONG_HOP_LE'; lyDoGp = 'Giấy phép không đúng MST của công ty.'; } else { expiresAt = s.expiresAt; daysRemaining = s.daysRemaining; warningDays = s.warningDays; } } }
      catch (e) { giayPhep = 'KHONG_HOP_LE'; lyDoGp = e.message; }
    }
    let mode = 'setup', protectedSingle = false;
    try {
      const hasScoped = fs.existsSync(path.join(CompanyAccount.accountDir(ud, it.mst), 'local-account.json'));
      const acc = hasScoped
        ? CompanyAccount.openCompanyAccount(ud, it.mst).status()
        : (ds.items.length === 1 && fs.existsSync(path.join(ud, 'local-account.json'))
          ? new LocalAccount(ud).status()
          : CompanyAccount.openCompanyAccount(ud, it.mst).status());
      mode = acc.mode || 'setup';
      protectedSingle = !!acc.protectedSingle;
    } catch (_) { mode = 'unavailable'; }
    items.push({mst: it.mst, mstHien: CongTyGp.hienMst(it.mst), ten: it.ten, dataDir: it.chuaRoThuMuc ? '' : it.dataDir || ud, macDinh: !it.dataDir && !it.chuaRoThuMuc, chuaRo: !!it.chuaRoThuMuc, lastUsed: it.lastUsed, thuMuc: tt.thuMuc, giayPhep, lyDoGp, expiresAt, daysRemaining, warningDays, removed: !!it.removed, mode, protectedSingle});
  }
  return {active: ds.active, items, hong: ds.hong, loi: ds.loi ? DsCongTy.moTaLoiDoc(ud, ds) : '', dsFile: path.join(ud, DsCongTy.FILE)};
}
/* Chọn công ty ở màn chọn: thư mục dữ liệu phải còn và có hakqn.sqlite, giấy phép phải có và hợp lệ — không thì KHÔNG đổi gì (active, settings.json),
 * không tạo dữ liệu trống, không chuyển sang thư mục mặc định. Đạt thì kích hoạt (kichHoatCongTy), mở dữ liệu; mở không được thì trả lại danh sách, cài đặt và giấy phép như trước. */
async function chonCongTy(mst) {
  const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud);
  { const kd = dsKhongDung(ds, ud); if (kd) return kd; }
  const item = DsCongTy.tim(ds, mst);
  if (!item) return {ok: false, code: 'KHONG_CO', error: 'Không có công ty có mã số thuế ' + mst + ' trong danh sách.'};
  if (item.removed) return {ok:false,code:'CONG_TY_DA_GO',error:'Cần kết nối lại công ty trước khi mở.'};
  const thuMuc = item.dataDir || ud, tt = DsCongTy.trangThai(item, ud), ten = '“' + item.ten + '” (MST ' + CongTyGp.hienMst(item.mst) + ')';
  if (tt.thuMuc === 'CHUA_RO') return {ok: false, code: 'CHUA_RO_THU_MUC', error: 'Chưa rõ thư mục dữ liệu của công ty ' + ten + ' (danh sách công ty được dựng lại từ giấy phép sau khi file danh sách bị hỏng). Bấm “Đổi thư mục…” ở dòng của công ty này và chọn thư mục chứa file ' + Settings.DB_NAME + ' của công ty, rồi bấm Mở.'};
  if (tt.thuMuc === 'THIEU_THU_MUC') { log('WARN', 'Chọn công ty: không thấy thư mục dữ liệu'); return {ok: false, code: 'THIEU_THU_MUC', error: 'Không thấy thư mục dữ liệu “' + thuMuc + '” của công ty ' + ten + '. Có thể ổ USB/ổ mạng đã rút, hoặc thư mục đã bị đổi tên, xóa. Cắm lại ổ hoặc trả thư mục về chỗ cũ rồi bấm Mở lại. HAKQN không tự tạo dữ liệu trống.'}; }
  if (tt.thuMuc === 'THIEU_FILE') { log('WARN', 'Chọn công ty: thư mục dữ liệu thiếu file'); return {ok: false, code: 'THIEU_FILE', error: 'Thư mục “' + thuMuc + '” của công ty ' + ten + ' không có file dữ liệu ' + Settings.DB_NAME + '. HAKQN không tự tạo dữ liệu trống; hãy chép lại file dữ liệu vào thư mục này (hoặc khôi phục từ bản sao lưu) rồi bấm Mở lại.'}; }
  if (tt.giayPhep !== 'ok') return {ok: false, code: 'THIEU_GIAY_PHEP', error: 'Chưa có giấy phép của công ty ' + ten + ' trên máy (' + path.join(ud, item.licenseFile || DsCongTy.tenFileGiayPhep(item.mst)) + '). Bấm Thêm công ty để nhập giấy phép của công ty này.'};
  const truoc = {license, congTyDangDung};
  const k = await kichHoatCongTy(item.mst,true);
  if (!k.ok) return k;
  if (!openStore()) {
    const lyDo = dataIssue ? dataIssue.reason + ' (' + dataIssue.path + ')' : 'không rõ nguyên nhân';
    /* trả lại: danh sách ghi lại từ bản đã đọc (KHÔNG bao giờ xóa companies.json); settings.json ghi lại nội dung cũ nếu có */
    try { CompanyJournal.rollback(ud); } catch(er) { log('ERROR','COMPANY_JOURNAL_ROLLBACK_FAILED '+er.message); app.exit(3); return {ok:false,error:'Không phục hồi được cấu hình. Cần kiểm tra nhật ký.'}; }
    license = truoc.license; congTyDangDung = truoc.congTyDangDung; dataIssue = null; loc = Settings.resolve(ud, process.env);
    log('WARN', 'Chọn công ty: không mở được dữ liệu, giữ công ty trước');
    return {ok: false, code: 'MO_LOI', error: 'Không mở được dữ liệu của công ty ' + ten + ': ' + lyDo + '. Công ty đang dùng không đổi.'};
  }
  try { CompanyJournal.commit(ud); }
  catch(e) {
    if(store) { try {store.close();} catch(_) {} }
    store=null;lookup=null;gauth=null;
    log('ERROR','COMPANY_JOURNAL_COMMIT_FAILED '+e.message);
    app.exit(3);return {ok:false,error:'Không xác nhận được giao dịch công ty. Khởi động lại để phục hồi.'};
  }
  manChon = false; moTuManChon = true;
  setImmediate(afterLicense);
  return {ok: true};
}
/* Hỏi lưu các lô còn thay đổi chưa lưu trước khi đóng cửa sổ hoặc đổi công ty: Lưu / Bỏ thay đổi / Quay lại chỉnh sửa. HAKQN_CLOSE=save|discard|back trả lời sẵn (kiểm thử tự động).
 * Trả true = tiếp tục (đã lưu xong hoặc bỏ), false = người dùng chọn Quay lại (hoặc lưu lỗi): giữ nguyên cửa sổ và dữ liệu đang mở. */
const HOI_DONG = {nutLuu: 'Lưu và đóng', nutBo: 'Bỏ thay đổi và đóng', giaiThich: 'Có lô còn thay đổi chưa lưu. Chọn “Lưu và đóng” để lưu các lô. Nếu có lỗi, cửa sổ sẽ giữ mở để xử lý.'};
const HOI_DOI = {nutLuu: 'Lưu và đổi công ty', nutBo: 'Bỏ thay đổi và đổi công ty', giaiThich: 'Có lô còn thay đổi chưa lưu. Chọn “Lưu và đổi công ty” để lưu các lô trước khi đổi. Nếu có lỗi, HAKQN giữ công ty đang dùng để xử lý.'};
async function xuLyLoChuaLuu(hoi = HOI_DONG) {
  // Đổi công ty phải thất bại an toàn nếu renderer không xác nhận trạng thái bản nháp.
  const ask = (js, fallback) => Promise.race([win.webContents.executeJavaScript(js), new Promise(r => setTimeout(() => r(fallback), 3000))]).catch(() => fallback);
  const n = await ask('window.__stDirty ? window.__stDirty().length : null', null);
  if (!Number.isSafeInteger(n) || n < 0) {
    if (hoi === HOI_DOI || (store && win.webContents.getURL().endsWith('/renderer/index.html'))) { log('WARN', 'Không xác nhận được trạng thái bản nháp; giữ cửa sổ hiện tại'); return false; }
  }
  let tomTat = null; if (n > 0) { try { tomTat = await ask('window.__stTomTat ? window.__stTomTat() : null', null); } catch (err) { tomTat = null; } }   // PR D bước 2: nêu CỤ THỂ phần sẽ lưu / mất
  const chiTiet = tomTat && Array.isArray(tomTat.chiTiet) && tomTat.chiTiet.length ? '\n\n' + (tomTat.dong || 'Chưa lưu:') + '\n' + tomTat.chiTiet.slice(0, 12).map(x => '• ' + String(x).slice(0, 160)).join('\n') + (tomTat.chiTiet.length > 12 ? '\n• … và ' + (tomTat.chiTiet.length - 12) + ' mục nữa' : '') : '';
  let pick = 1;   // 0 = lưu rồi tiếp tục, 1 = bỏ thay đổi và tiếp tục (không có gì để hỏi), 2 = quay lại
  if (n > 0) {
    const auto = {save: 0, discard: 1, back: 2}[process.env.HAKQN_CLOSE];
    pick = auto !== undefined ? auto : (await dialog.showMessageBox(win, {type: 'warning', title: TITLE, message: 'Còn thay đổi chưa lưu', detail: hoi.giaiThich + chiTiet, buttons: [hoi.nutLuu, hoi.nutBo, 'Quay lại chỉnh sửa'], defaultId: 0, cancelId: 2, noLink: true})).response;
    if (pick === 0) { let r = null; try { r = await Promise.race([win.webContents.executeJavaScript('window.__stSaveAll ? window.__stSaveAll() : (window.__stSaveCurrent ? window.__stSaveCurrent() : {ok: true})'), new Promise(res => setTimeout(() => res(null), Math.min(120000, 15000 + 10000 * n)))]); } catch (err) { r = null; } if (!r || !r.ok) pick = 2; }
  }
  if (pick === 2) return false;
  const flushed = await ask('window.__persistFlush ? Promise.resolve(window.__persistFlush()).then(() => true) : false', false);
  if (hoi === HOI_DOI && flushed !== true) return false;
  if (n > 0 && await ask('window.__nhapTamXoa ? window.__nhapTamXoa() : 0', 0) !== 1) {
    log('WARN', 'Không xóa được bản nháp tạm; giữ phiên hiện tại.');
    return false;
  }
  // bộ nhớ trình duyệt (localStorage) ghi đĩa trễ: ép ghi rồi mới đóng, để lần xóa bản tạm không bị mất khi tiến trình thoát ngay
  if (n > 0) { try { win.webContents.session.flushStorageData(); await new Promise(r => setTimeout(r, 400)); } catch (err) { /* bỏ qua */ } }   // đóng có chủ ý (lưu hoặc bỏ): không giữ bản nháp tạm
  // dữ liệu đã đổi sau bản tự sao lưu của hôm nay: làm mới bản đó trước khi đóng dữ liệu (tối đa 30 giây; quá thời gian thì vẫn tiếp tục, bản cũ của hôm nay còn nguyên)
  if (autoBackupStale()) { try { await Promise.race([runAutoBackup(true), new Promise(r => setTimeout(r, 30000))]); } catch (err) { /* lỗi đã ghi nhật ký */ } }
  return true;
}
/* Tệp → Đổi công ty… (kênh congty:doi): hỏi lưu lô chưa lưu, lưu thư mục sao lưu của công ty đang dùng vào danh sách, đóng dữ liệu, mở màn chọn công ty.
 * Đang đổi thư mục dữ liệu / đang sao lưu: chặn (không đóng dữ liệu giữa chừng). Lỗi ở bước nào cũng giữ công ty đang dùng. */
const CHAN_DOI = () => adminPromptBusy ? 'Đang xác thực quản trị, chưa thể đổi công ty.' : businessInFlight ? 'Đang xử lý nghiệp vụ, chưa thể đổi công ty.' : (installAdmin && installAdmin.busy) || (localAccount && localAccount.busy) || (companyUsers && companyUsers.busy) ? 'Đang xử lý tài khoản, chưa thể đổi công ty.' : googleBusy ? 'Đang xử lý Google Sheets, vui lòng đợi xong rồi mới đổi công ty.' : relocating ? 'Đang đổi thư mục dữ liệu, vui lòng đợi xong rồi mới đổi công ty.' : backingUp ? 'Đang sao lưu, vui lòng đợi xong rồi mới đổi công ty.' : '';
async function doiCongTy() {
  if (!win || win.isDestroyed()) return {ok: false, error: 'Không có cửa sổ ứng dụng.'};
  if (manChon) return {ok: true, daO: true};
  if (CHAN_DOI()) return {ok: false, code: 'DANG_BAN', error: CHAN_DOI()};
  if (dangDoi) return {ok: false, code: 'DANG_BAN', error: 'Đang đổi công ty, vui lòng đợi.'};
  if (!congTyDangDung) return {ok: false, code: 'KHONG_DS', error: 'Giấy phép đang dùng chưa có thông tin công ty nên chưa dùng được danh sách công ty. Nhờ HAK cấp lại giấy phép có thông tin công ty mua hàng.'};
  dangDoi = true;
  let daTatNhapTam = false, xong = false;
  try {
    if (!(await xuLyLoChuaLuu(HOI_DOI))) return {ok: false, canceled: true, error: 'Chưa đổi công ty: còn lô chưa lưu (đã chọn Quay lại chỉnh sửa hoặc lưu chưa được).'};
    daTatNhapTam = true;
    drainingCompany = true;   // xuLyLoChuaLuu đã tắt tự lưu bản nháp tạm (__nhapTamXoa): đổi không thành thì bật lại (finally)
    if (CHAN_DOI()) return {ok: false, code: 'DANG_BAN', error: CHAN_DOI()};   // bắt đầu trong lúc hỏi
    const ud = app.getPath('userData');
    try {
      const ds = DsCongTy.docDs(ud);
      if (ds.loi) throw new Error(DsCongTy.moTaLoiDoc(ud, ds));
      if (!ds.hong && DsCongTy.tim(ds, congTyDangDung)) DsCongTy.ghiDs(ud, CongTyChuyen.luuCaiDatHienTai(ds, ud, congTyDangDung));
    } catch (e) { log('ERROR', 'Đổi công ty: không lưu được cài đặt công ty đang dùng: ' + e.message); return {ok: false, error: 'Không lưu được cài đặt của công ty đang dùng vào danh sách công ty (' + path.join(ud, DsCongTy.FILE) + '): ' + e.message + '. Vẫn dùng công ty hiện tại.'}; }
    /* TC-43 (chỉ chạy từ mã nguồn, biến bị xóa trong bản cài): giả lập bản tự sao lưu treo lâu hơn thời gian chờ, và rút ngắn thời gian chờ 30 giây */
    if (!app.isPackaged && +process.env.HAKQN_TEST_AUTOBK_HANG_MS > 0 && !autoBkP) { const treo = new Promise(r => setTimeout(r, +process.env.HAKQN_TEST_AUTOBK_HANG_MS)); autoBkP = treo; treo.then(() => { if (autoBkP === treo) autoBkP = null; }); }
    const choSaoLuuMs = (!app.isPackaged && +process.env.HAKQN_TEST_DOI_CHO_MS > 0) ? +process.env.HAKQN_TEST_DOI_CHO_MS : 30000;
    if (autoBkP) { try { await Promise.race([autoBkP, new Promise(r => setTimeout(r, choSaoLuuMs))]); } catch (e) { /* lỗi đã ghi nhật ký */ } }   // không đóng dữ liệu khi bản tự sao lưu đang chạy
    if (CHAN_DOI()) return {ok: false, code: 'DANG_BAN', error: CHAN_DOI()};
    if (autoBkP || CHAN_DOI()) return {ok:false,code:'DANG_BAN',error:'Tác vụ chưa hoàn thành. Chưa đóng dữ liệu.'};
    if (pcWin && !pcWin.isDestroyed()) pcWin.destroy();
    if (store) {
      try { store.close(); } catch(e) { log('ERROR','Đổi công ty: '+e.message); return {ok:false,error:'Không đóng được SQLite, chưa đổi công ty.'}; }
    }
    if (gauth) { try { gauth.abort(); } catch (_) {} gauth = null; }
    clearAccountSession();
    store = null; lookup = null; gauth = null; dataIssue = null; thongBaoCongTy = []; notice = null; moTuManChon = false; pendingTabs = null; autoBk = null; autoBkRev = null;
    log('INFO', 'Đổi công ty: đã đóng dữ liệu, khởi động lại tiến trình');
    relaunchingCompany = true;
    xong = true;
    // Playwright must own the replacement process in source-only E2E.
    // All production shutdown, database close and session clearing above still run.
    if (!app.isPackaged && process.env.HAKQN_TEST_RELAUNCH === 'manual') {
      setImmediate(()=>app.quit());
    } else {
      app.relaunch();
      setImmediate(()=>app.quit());
    }
    return {ok: true};
  } finally {
    dangDoi = false;
    if (!xong) drainingCompany = false;
    /* bị từ chối sau khi đã hỏi lưu (đang đổi thư mục / sao lưu, ghi danh sách lỗi...): vẫn ở công ty hiện tại, lô chưa lưu còn trong bản nháp → bật lại tự lưu tạm */
    if (daTatNhapTam && !xong && win && !win.isDestroyed()) win.webContents.executeJavaScript('window.__nhapTamBat ? window.__nhapTamBat() : 0').catch(() => { /* giao diện không trả lời: bỏ qua */ });
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1366, height: 820, minWidth: 1024, minHeight: 640, title: TITLE, backgroundColor: '#f4f6f8',
    webPreferences: {preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
      additionalArguments: app.isPackaged ? [] : ['--hakqn-test-hooks', ...(process.env.HAKQN_TEST_LEGACY_IMPORT === '1' ? ['--hakqn-test-legacy-import'] : [])]}
  });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('will-frame-navigate', e => {
    if (!e.isMainFrame && e.url !== PC_FRAME_URL && e.url !== 'about:blank') e.preventDefault();
  });
  // Tải biểu mẫu/ZIP: hỏi nơi lưu (mặc định thư mục Tải về). Khi kiểm thử tự động: lưu thẳng vào HAKQN_DOWNLOAD_DIR.
  win.webContents.session.on('will-download', (e, item) => {
    const dir = process.env.HAKQN_DOWNLOAD_DIR;
    if (dir) {   // kiểm thử: ghi ở thư mục tạm bên cạnh rồi đổi tên vào thư mục đích khi tải xong, để bộ kiểm thử không bao giờ đọc phải file đang ghi dở (CI Windows lượt 142: ZIP 0 byte)
      const tam = dir.replace(/[\\/]+$/, '') + '.dang-tai', f1 = path.join(tam, item.getFilename()), f2 = path.join(dir, item.getFilename());
      fs.mkdirSync(dir, {recursive: true}); fs.mkdirSync(tam, {recursive: true}); item.setSavePath(f1);
      item.once('done', (ev, state) => { try { if (state === 'completed') fs.renameSync(f1, f2); else fs.rmSync(f1, {force: true}); } catch (err) { log('ERROR', 'tải file (kiểm thử): ' + err.message); } });
    }
    else item.setSaveDialogOptions({title: 'Lưu file', defaultPath: path.join(app.getPath('downloads'), item.getFilename())});
  });
  win.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
  win.on('page-title-updated', e => e.preventDefault());
  /* Đóng ứng dụng khi lô còn thay đổi chưa lưu: Lưu và đóng / Bỏ thay đổi và đóng / Quay lại chỉnh sửa (xuLyLoChuaLuu, dùng chung với Đổi công ty). HAKQN_CLOSE=save|discard|back trả lời sẵn (kiểm thử tự động). */
  let closing = false;
  win.on('close', async e => {
    if (closing || relaunchingCompany) return; e.preventDefault();
    if (drainingCompany) return;
    if (!(await xuLyLoChuaLuu(HOI_DONG))) return;
    closing = true; win.close();
  });
  win.on('closed', () => { if (ARG_ACTIVATE_INSTALL && !licenseOk()) app.exit(1); });   // Setup: đóng cửa sổ khi chưa kích hoạt = hủy (mã thoát 1)
  // từ 2 công ty trở lên trong danh sách: mở màn chọn công ty (công ty dùng lần trước chọn sẵn); một công ty: vào thẳng như cũ
  // danh sách dựng lại có công ty chưa rõ thư mục dữ liệu: cũng mở màn chọn để người dùng bấm "Đổi thư mục…"
  let soCongTy = 0, chuaRo = false; try { const d = DsCongTy.docDs(app.getPath('userData')); soCongTy = d.items.length; chuaRo = d.items.some(x => x.chuaRoThuMuc); } catch (e) { soCongTy = 0; }
  if (!ARG_ACTIVATE_INSTALL && (soCongTy >= 1 || chuaRo)) moManChon();
  else if (!licenseOk()) win.loadFile(path.join(__dirname, '..', 'renderer', 'kichhoat.html'));
  else afterLicense();
}
/* Sau khi giấy phép hợp lệ: tiếp tục luồng cũ (mở hồ sơ, hoặc màn đăng nhập tài khoản nếu có). */
function afterLicense() {
  if (!win || win.isDestroyed()) return;
  quyenDatLaiHoSo = installAuthorized() && congTyDangDung ? congTyDangDung : null;   // TC-67: quyền thiết lập lại quản trị hồ sơ chỉ cho lần mở này
  if (installAdmin) installAdmin.unlocked = false;
  try { selectAccountScope(); } catch (e) { log('ERROR', e.message); dialog.showErrorBox(TITLE, e.message); app.quit(); return; }
  if (localAccount.unlocked) openWorkspace();
  else win.loadFile(path.join(__dirname, '..', 'renderer', 'account.html'));
}

let setupLock = null;
/* Setup và app cùng giữ khóa tiến trình theo hồ sơ người dùng. */
if (!app.requestSingleInstanceLock()) {
  if (ARG_ACTIVATE_INSTALL || ARG_LICENSE_CHECK) app.exit(3);
  else app.quit();
}
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('will-quit', () => { if (setupLock) { try { setupLock.release(); } catch (_) {} setupLock = null; } });
  app.whenReady().then(async () => {
    const preflight = require('./installer-preflight');
    if (ARG_LICENSE_CHECK || ARG_ACTIVATE_INSTALL) {
      const dir = app.getPath('userData');
      try {
        const settingsFile = path.join(dir, 'settings.json');
        if (preflight.statIfPresent(settingsFile)) JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
        const installed = Settings.resolve(dir, process.env);
        if (ARG_LICENSE_CHECK) {
          preflight.assertIdle(dir, installed.dbFile);
          app.exit(await checkInstallerLicense(dir, installed));
          return;
        }
        setupLock = preflight.acquireSetupLock(dir, installed.dbFile);
      } catch (e) {
        if (ARG_ACTIVATE_INSTALL) dialog.showErrorBox(TITLE, 'Chưa thể kích hoạt: ' + e.message);
        app.exit(3); return;
      }
    } else {
      try {
        preflight.assertNoSetupRunning(app.getPath('userData'));
      } catch (e) {
        dialog.showErrorBox(TITLE, 'Đang có trình cài đặt HAKQN chạy. Đóng trình cài đặt rồi mở lại ứng dụng.');
        app.exit(3); return;
      }
    }
    try {
      const ud=app.getPath('userData'), registry=DsCongTy.docDs(ud,{readOnly:true});
      if(!registry.loi&&!registry.hong) {
        for(const entry of registry.items) {
          if(entry.removed||entry.chuaRoThuMuc) continue;
          const dir=entry.dataDir||ud, journal=path.join(dir,Settings.DB_NAME+'.hakreplace-journal');
          try { fs.lstatSync(journal); }
          catch(error) { if(error.code==='ENOENT') continue; throw error; }
          DsCongTy.kiemTraVungDuLieu(registry,ud,entry.mst,dir);
          DM.recoverInterrupted(dir,log,{userDir:ud});
        }
      }
      if(CompanyJournal.rollback(ud)) log('WARN','COMPANY_JOURNAL_RECOVERED');
    } catch(e) {
      log('ERROR','COMPANY_JOURNAL_UNAVAILABLE '+e.message);
      dialog.showErrorBox(TITLE,'Không phục hồi được giao dịch công ty. Giữ nguyên dữ liệu và nhật ký: '+e.message);
      app.exit(3);return;
    }
    try {
      const gate = getRecoveryGate();
      if (gate) {
        const rec = gate.recover({
          revokeSession: () => { clearAccountSession(); if (installAdmin) installAdmin.unlocked = false; },
          reloadAccount: () => { if (localAccount) localAccount.reload(); if (installAdmin) installAdmin.reload(); }
        });
        if (rec.recovered) log('WARN', 'RECOVERY_JOURNAL_RECOVERED ' + JSON.stringify(rec));
      }
    } catch (e) {
      log('ERROR', 'RECOVERY_JOURNAL_UNAVAILABLE ' + e.message);
      dialog.showErrorBox(TITLE, 'Nhật ký khôi phục mật khẩu bị hỏng. Đã khóa để bảo vệ tài khoản: ' + e.message);
      app.exit(3); return;
    }
    requireAccountSetup = app.isPackaged
      ? fs.existsSync(path.join(process.resourcesPath, 'hakqn-account-setup'))
      : process.argv.includes('--hakqn-account-setup-test');
    installAdmin = new LocalAccount(path.join(app.getPath('userData'), 'install-admin'), {requireSetup:true});
    if (!(await napGiayPhep())) return;   // kiểm tra lại giấy phép đã lưu (chữ ký, mã app, mã máy hiện tại, hạn dùng) trước MỖI lần chạy
    const congTy = kiemTraCongTy();   // và công ty trong giấy phép phải khớp dữ liệu trên máy (mã số thuế), cả khi Setup chọn "Cài mới"
    if (congTy && congTy.ok !== false) {
      try { await chuyenMayCuNeuCan(); } catch (e) { dialog.showErrorBox(TITLE, 'Không chuyển được tài khoản cũ: ' + e.message); app.exit(3); return; }
    }   // chỉ sau khi giấy phép và công ty đã đối chiếu đạt
    if (ARG_ACTIVATE_INSTALL && license.valid) { app.exit(0); return; }   // Setup chạy lại trên máy đã kích hoạt: không hỏi nữa
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {label: 'Tệp', submenu: [{id: 'doiCongTy', label: 'Đổi công ty…', click: () => {
        /* TC-04: giấy phép công ty đang mở hết hạn / đồng hồ lỗi GIỮA PHIÊN vẫn cho đổi sang công ty khác (chỉ đóng dữ liệu, về màn chọn;
         * mọi kênh đọc/ghi vẫn bị chặn). Chưa có phiên công ty (chưa kích hoạt / chưa đăng nhập) thì không làm gì. */
        if (!license || !congTyDangDung || !sessionUnlocked() || manChon || themCongTy) return;
        doiCongTy().then(r => { if (r && !r.ok && !r.canceled && win && !win.isDestroyed()) dialog.showMessageBox(win, {type: 'warning', title: TITLE, message: 'Chưa đổi được công ty', detail: r.error || '', noLink: true}); })
          .catch(e => log('ERROR', 'Đổi công ty: ' + e.message));
      }}, {label: 'Mở thư mục dữ liệu', click: () => { if (licenseOk() && sessionRole() === 'admin' && !manChon && loc) shell.showItemInFolder(loc.dbFile); }}, {type: 'separator'}, {role: 'quit', label: 'Thoát'}]},
      {label: 'Xem', submenu: [{role: 'zoomIn', label: 'Phóng to'}, {role: 'zoomOut', label: 'Thu nhỏ'}, {role: 'resetZoom', label: 'Cỡ chữ mặc định'}, {role: 'togglefullscreen', label: 'Toàn màn hình'}]}
    ]));
    try { installFileCsp(); } catch (e) { log('ERROR', 'Không đặt được CSP cho cửa sổ in phiếu cân: ' + e.message); }
    registerIpc(); createWindow();
    setInterval(() => { if (license && !license.bypass) void license.valid; }, 60000).unref();
    setInterval(() => { if (store && !dangDoi && !drainingCompany && !relaunchingCompany && licenseOk()) runAutoBackup(true); }, 2 * 3600 * 1000).unref();   // phiên làm việc dài (để máy qua ngày): mỗi 2 giờ tạo bản của ngày mới / làm mới bản hôm nay nếu dữ liệu đã đổi
  });
  app.on('window-all-closed', () => { if (gauth) { try { gauth.abort(); } catch (_) {} gauth = null; } if (store) { try { store.close(); } catch (e) {} } app.quit(); });
}
