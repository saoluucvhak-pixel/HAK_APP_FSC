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
/* Ngữ cảnh cho các module tách từ main.js (src/ipc/*-ipc.js, src/main-*.js): mỗi tên là accessor tới đúng biến/hàm của main.js,
 * đọc giá trị hiện tại và ghi ngược vào biến của main.js — hành vi như khi mã còn nằm trong file này. */
const chinh = require('./ngu-canh').taoNguCanh({
  ARG_ACTIVATE_INSTALL: () => ARG_ACTIVATE_INSTALL, ARG_DATA_DIR: () => ARG_DATA_DIR, BAT_BUOC_CONG_TY: () => BAT_BUOC_CONG_TY, DEFAULT_SHEET: () => DEFAULT_SHEET,
  GP_TAM: () => GP_TAM, LICENSE_PRODUCT: () => LICENSE_PRODUCT, NO_STORE: () => NO_STORE, PC_FRAME_URL: () => PC_FRAME_URL,
  TEST_ONLY_ENV: () => TEST_ONLY_ENV, THIEU_CONG_TY_MSG: () => THIEU_CONG_TY_MSG, TITLE: () => TITLE, accountScope: () => accountScope,
  adminPromptBusy: () => adminPromptBusy, afterLicense: () => afterLicense, afterReloc: () => afterReloc, auditKhoa: () => auditKhoa,
  autoBackupStale: () => autoBackupStale, autoBk: () => autoBk, autoBkP: () => autoBkP, autoBkCopyP: () => autoBkCopyP, autoBkRev: () => autoBkRev,
  backingUp: () => backingUp, businessInFlight: () => businessInFlight, chanDatLaiQuanTri: () => chanDatLaiQuanTri, chayThuThuMucDuLieu: () => chayThuThuMucDuLieu,
  checkModel: () => checkModel, chonCongTy: () => chonCongTy, clearAccountSession: () => clearAccountSession, companyUsers: () => companyUsers,
  congTyDangDung: () => congTyDangDung, dangDoi: () => dangDoi, dangTao: () => dangTao, dataIssue: () => dataIssue,
  dbFileHienTai: () => dbFileHienTai, doiCongTy: () => doiCongTy, drainingCompany: () => drainingCompany, dsChoManChon: () => dsChoManChon,
  dsKhongDung: () => dsKhongDung, exportUrl: () => exportUrl, ganCongTyVaoDuLieu: () => ganCongTyVaoDuLieu, gauth: () => gauth,
  getRecoveryGate: () => getRecoveryGate, ghiDauQuanTri: () => ghiDauQuanTri, ghiThuMucDuLieuVaoDs: () => ghiThuMucDuLieuVaoDs, googleBusy: () => googleBusy,
  googleForWorkspace: () => googleForWorkspace, googleLogoutEpoch: () => googleLogoutEpoch, googleTask: () => googleTask, gpCho: () => gpCho,
  installAdmin: () => installAdmin, installAuthorized: () => installAuthorized, installStatus: () => installStatus, kichHoatCongTy: () => kichHoatCongTy,
  kiemTraCongTy: () => kiemTraCongTy, lechCongTyCuaStore: () => lechCongTyCuaStore, lechDuLieuNgoaiCongTy: () => lechDuLieuNgoaiCongTy, lechFileNgoaiCongTy: () => lechFileNgoaiCongTy,
  license: () => license, licenseDenied: () => licenseDenied, licenseNow: () => licenseNow, licenseOk: () => licenseOk,
  loadLookup: () => loadLookup, loc: () => loc, localAccount: () => localAccount, log: () => log,
  loiThuMucSaoLuu: () => loiThuMucSaoLuu, lookup: () => lookup, lookupSessionChanged: () => lookupSessionChanged, makeLicense: () => makeLicense,
  manChon: () => manChon, memberSession: () => memberSession, moManChon: () => moManChon, moTuManChon: () => moTuManChon,
  nhanGiayPhep: () => nhanGiayPhep, notice: () => notice, openPhieuCan: () => openPhieuCan, openStore: () => openStore,
  openWorkspace: () => openWorkspace, pcCompany: () => pcCompany, pcRows: () => pcRows, pcWin: () => pcWin,
  pendingTabs: () => pendingTabs, quyenDatLaiHoSo: () => quyenDatLaiHoSo, recoveryGate: () => recoveryGate, recoveryOnly: () => recoveryOnly,
  relaunchingCompany: () => relaunchingCompany, relocating: () => relocating, rendererPath: () => rendererPath, renewal: () => renewal,
  resetAuthAt: () => resetAuthAt, runAutoBackup: () => runAutoBackup, sessionRole: () => sessionRole, sessionUnlocked: () => sessionUnlocked,
  setupLock: () => setupLock, sharedLicenseClock: () => sharedLicenseClock, store: () => store, syncSheets: () => syncSheets,
  taoDuLieuMoi: () => taoDuLieuMoi, themCongTy: () => themCongTy, thongBaoCongTy: () => thongBaoCongTy, treoThuDangKy: () => treoThuDangKy,
  win: () => win, workspaceSession: () => workspaceSession, wrap: () => wrap
}, {
  accountScope: v => { accountScope = v; }, adminPromptBusy: v => { adminPromptBusy = v; }, autoBk: v => { autoBk = v; },
  autoBkP: v => { autoBkP = v; }, autoBkRev: v => { autoBkRev = v; }, backingUp: v => { backingUp = v; },
  businessInFlight: v => { businessInFlight = v; }, companyUsers: v => { companyUsers = v; }, congTyDangDung: v => { congTyDangDung = v; },
  dangDoi: v => { dangDoi = v; }, dangTao: v => { dangTao = v; }, dataIssue: v => { dataIssue = v; },
  drainingCompany: v => { drainingCompany = v; }, gauth: v => { gauth = v; }, googleBusy: v => { googleBusy = v; },
  googleLogoutEpoch: v => { googleLogoutEpoch = v; }, gpCho: v => { gpCho = v; }, installAdmin: v => { installAdmin = v; },
  license: v => { license = v; }, loc: v => { loc = v; }, localAccount: v => { localAccount = v; },
  lookup: v => { lookup = v; }, manChon: v => { manChon = v; }, memberSession: v => { memberSession = v; },
  moTuManChon: v => { moTuManChon = v; }, notice: v => { notice = v; }, pcWin: v => { pcWin = v; },
  pendingTabs: v => { pendingTabs = v; }, quyenDatLaiHoSo: v => { quyenDatLaiHoSo = v; }, recoveryGate: v => { recoveryGate = v; },
  recoveryOnly: v => { recoveryOnly = v; }, relaunchingCompany: v => { relaunchingCompany = v; }, relocating: v => { relocating = v; },
  renewal: v => { renewal = v; }, resetAuthAt: v => { resetAuthAt = v; }, setupLock: v => { setupLock = v; },
  sharedLicenseClock: v => { sharedLicenseClock = v; }, store: v => { store = v; }, themCongTy: v => { themCongTy = v; },
  thongBaoCongTy: v => { thongBaoCongTy = v; }, win: v => { win = v; }
});
const {smoke} = require('./main-smoke')(chinh);
const {PC_FRAME_URL, installFileCsp, openPhieuCan, pcCompany, pcRows} = require('./main-phieucan')(chinh);
const {checkInstallerLicense, chuyenMayCuNeuCan, getRecoveryGate, kichHoatCongTy, makeLicense, napGiayPhep, nhanGiayPhep, taoDuLieuMoi} = require('./main-giayphep')(chinh);
const {HOI_DONG, chonCongTy, doiCongTy, dsChoManChon, moManChon, xuLyLoChuaLuu} = require('./main-congty')(chinh);


/* Biến môi trường CHỈ dành cho kiểm thử tự động (giả lập lỗi, thay hộp thoại, đổi nguồn tải bảng tính...): bị xóa trong bản đã đóng gói (bộ cài),
 * để không tiến trình nào trên máy đặt được chúng nhằm bỏ qua hộp thoại xác nhận hay đổi nguồn dữ liệu. HAKQN_USERDATA/HAKQN_DB/HAKQN_SMOKE* vẫn dùng cho kiểm tra khói bản cài. */
const TEST_ONLY_ENV = ['HAKQN_TEST_GOOGLE_BASE', 'HAKQN_CHECK_MODEL', 'HAKQN_FAIL_SAVE', 'HAKQN_SHEET_URL', 'HAKQN_TEST_BACKUP_FAIL', 'HAKQN_LOT_DIR', 'HAKQN_LOT_FILE', 'HAKQN_PICK_DIR', 'HAKQN_PICK_CHOICE',
  'HAKQN_RELOC_DELAY_MS', 'HAKQN_TEST_FAIL_STEP', 'HAKQN_PICK_DELAY_MS', 'HAKQN_CONFIRM_DEFAULT', 'HAKQN_DOWNLOAD_DIR', 'HAKQN_CLOSE', 'HAKQN_PRINT_DIR', 'HAKQN_TEST_LEGACY_IMPORT', 'HAKQN_RESTORE_FILE', 'HAKQN_SAVEAS_FILE', 'HAKQN_LICENSE_ISSUER', 'HAKQN_LICENSE_ENFORCE', 'HAKQN_LICENSE_PLAIN', 'HAKQN_LICENSE_MACHINE', 'HAKQN_RECOVERY_HAKR1_KEY', 'HAKQN_PHYSICAL_RESTORE_QA', 'HAKQN_TEST_DOI_CHO_MS', 'HAKQN_TEST_AUTOBK_HANG_MS', 'HAKQN_TEST_TREO_DANG_KY', 'HAKQN_TEST_CLOCK_OFFSET_FILE', 'HAKQN_DS_LOI', 'HAKQN_TEST_NO_EXTERNAL_OWNER'];
if (app.isPackaged) TEST_ONLY_ENV.forEach(k => { delete process.env[k]; });
if (app.isPackaged && LICENSE_POLICY.qa !== true) for (const k of ['HAKQN_SMOKE', 'HAKQN_SMOKE_PHASE', 'HAKQN_SMOKE_DIR']) delete process.env[k];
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
require('./canh-bao').datNoiGhi(m => log('WARN', String(m).replace(/^WARN /, '')));   // lỗi phụ bị bỏ qua ở module (thay catch rỗng) vào nhật ký app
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
let autoBkCopyP = null;  // Promise chép bản tự sao lưu sang thư mục thứ hai (tách khỏi autoBkP)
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
      /* Chép sang thư mục thứ hai (USB / ổ ngoài) CHẠY RIÊNG, không nằm trong autoBkP: ổ chậm hoặc đang rút ra không được giữ cổng afterAutoBackup (lưu, nhập, khôi phục, sao lưu trước Google Sheets).
       * Bản chính đã xong và ghi nhận ở autoBk; kết quả chép ghi vào autoBk.copy2 khi xong (lỗi: lần sau chép lại đè). */
      if (r.ok && r.file && st.backupDir2) {
        const file = r.file, dir2 = st.backupDir2, keep = st.autoKeep, overwrite = !!r.refreshed || thuChepLai, chuKy = st.autoChuKy, ban = autoBk;
        autoBkCopyP = new Promise(xong => setImmediate(xong)).then(() => {
          const c = AutoBackup.copyTo(file, dir2, keep, {overwrite, chuKy}); ban.copy2 = c;
          if (!c.ok) log('ERROR', 'Chép bản tự sao lưu sang thư mục thứ hai không được: ' + c.error);   // ổ ngoài rút ra: bản chính vẫn còn
        }).catch(e => { ban.copy2 = {ok: false, error: e.message}; log('ERROR', 'Chép bản tự sao lưu sang thư mục thứ hai không được: ' + e.message); });
      }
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
  const ipcChung = {};   // biến cục bộ dùng chung giữa các nhóm kênh (trước đây cùng phạm vi registerIpc), truy cập qua accessor
  require('./ipc/khung-ipc')(chinh, ipcChung);
  require('./ipc/license-ipc')(chinh, ipcChung);
  require('./ipc/data-ipc')(chinh, ipcChung);
  require('./ipc/print-ipc')(chinh, ipcChung);
  require('./ipc/google-ipc')(chinh, ipcChung);
  require('./ipc/company-ipc')(chinh, ipcChung);
  require('./ipc/settings-ipc')(chinh, ipcChung);
  require('./ipc/backup-ipc')(chinh, ipcChung);
}

/* In phiếu cân: mở NGUYÊN BẢN công cụ renderer/PhieuCan.html (không sửa file) trong cửa sổ riêng, nạp sẵn phiếu cân của rừng bằng ô chọn file của chính công cụ (src/phieucan.js) */
let pcWin = null;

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
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html')).catch(err => log('ERROR', 'Không mở được index.html: ' + err.message));
  if ((!app.isPackaged || LICENSE_POLICY.qa === true) && process.env.HAKQN_SMOKE) setTimeout(() => smoke().catch(() => app.exit(4)), 1500);
}

/* Tạo (hoặc dùng dữ liệu có sẵn cùng công ty) thư mục dữ liệu cho công ty của gpCho, thêm vào danh sách, lưu giấy phép license-<MST>.haklic, kích hoạt và mở.
 * chon: thư mục người dùng chọn ('' = thư mục đề xuất). Lỗi ở bước nào cũng trả lại danh sách và giấy phép chờ như trước. */
let dangTao = false;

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
  const contents = win.webContents;
  const onDownload = (e, item, source) => {
    const url = item.getURL();
    const send = state => {
      if (source === contents && url.startsWith('blob:') && !contents.isDestroyed()) contents.send('download:state', {url, state});
    };
    send('started');
    const dir = process.env.HAKQN_DOWNLOAD_DIR;
    if (!dir) {
      const filename = item.getFilename();
      const title = filename.endsWith('.zip') ? 'Lưu file ' + filename : 'Lưu file';
      item.setSaveDialogOptions({title, defaultPath: path.join(app.getPath('downloads'), filename)});
      item.once('done', (_event, state) => send(state));
      return;
    }
    // Kiểm thử: chỉ công bố file và báo hoàn tất sau khi chuyển từ thư mục tạm.
    const tam = dir.replace(/[\\/]+$/, '') + '.dang-tai', f1 = path.join(tam, item.getFilename()), f2 = path.join(dir, item.getFilename());
    fs.mkdirSync(dir, {recursive: true}); fs.mkdirSync(tam, {recursive: true}); item.setSavePath(f1);
    item.once('done', (_event, state) => {
      try {
        if (state === 'completed') fs.renameSync(f1, f2);
        else fs.rmSync(f1, {force: true});
        send(state);
      } catch (err) {
        log('ERROR', 'tải file (kiểm thử): ' + err.message);
        send('interrupted');
      }
    });
  };
  const downloadSession = contents.session;
  downloadSession.on('will-download', onDownload);
  contents.once('destroyed', () => downloadSession.removeListener('will-download', onDownload));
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
  else if (!licenseOk()) win.loadFile(path.join(__dirname, '..', 'renderer', 'kichhoat.html')).catch(err => log('ERROR', 'Không mở được kichhoat.html: ' + err.message));
  else afterLicense();
}
/* Sau khi giấy phép hợp lệ: tiếp tục luồng cũ (mở hồ sơ, hoặc màn đăng nhập tài khoản nếu có). */
function afterLicense() {
  if (!win || win.isDestroyed()) return;
  quyenDatLaiHoSo = installAuthorized() && congTyDangDung ? congTyDangDung : null;   // TC-67: quyền thiết lập lại quản trị hồ sơ chỉ cho lần mở này
  if (installAdmin) installAdmin.unlocked = false;
  try { selectAccountScope(); } catch (e) { log('ERROR', e.message); dialog.showErrorBox(TITLE, e.message); app.quit(); return; }
  if (localAccount.unlocked) openWorkspace();
  else win.loadFile(path.join(__dirname, '..', 'renderer', 'account.html')).catch(err => log('ERROR', 'Không mở được account.html: ' + err.message));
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
          // có journal thay thế, hoặc phiếu dọn tệp đích cũ của lần đổi thư mục đã commit (máy tắt trước khi xóa xong)
          const coTep=f=>{ try { fs.lstatSync(f); return true; } catch(error) { if(error.code==='ENOENT') return false; throw error; } };
          if(!coTep(journal)&&!coTep(path.join(dir,DM.DON_THAY))) continue;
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
