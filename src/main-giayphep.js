'use strict';
/* GIẤY PHÉP, KÍCH HOẠT CÔNG TY, TẠO DỮ LIỆU MỚI — tách từ src/main.js, hành vi không đổi. chinh: ngữ cảnh main.js (src/ngu-canh.js). */
const {app, safeStorage, dialog} = require('electron');
const LICENSE_POLICY = require('./license-policy.json');
const {LicenseClock} = require('./license-clock');
const {GiayPhep, FILE_NAME} = require('./giayphep');
const path = require('path');
const {RecoveryGrant} = require('./recovery-grant');
const HAKR1 = require('./hakr1');
const DsCongTy = require('./congty-ds');
const CongTyGp = require('./congtygp');
const CongTyChuyen = require('./congty-chuyen');
const fs = require('fs');
const CompanyJournal = require('./company-journal');
const CompanyAccount = require('./company-account');
const Settings = require('./settings');
const CongTyTao = require('./congty-tao');
const {SCHEMA_VERSION, Store} = require('./store');
module.exports = function taoGiayPhep(chinh) {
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
    now: chinh.licenseNow,
    protect: plain ? s => Buffer.from(s,'utf8') : protect,
    unprotect: plain ? b => b.toString('utf8') : unprotect
  });
  if (!bypass && !readOnly && !chinh.sharedLicenseClock) chinh.sharedLicenseClock = newClock();
  return new GiayPhep({
    clock: !bypass && readOnly ? newClock() : chinh.sharedLicenseClock,
    now: chinh.licenseNow,
    dir: baseDir, fileName, product: chinh.LICENSE_PRODUCT, tenHienThi: require('../package.json').productName || chinh.TITLE,
    issuer: (dev && process.env.HAKQN_LICENSE_ISSUER) || LICENSE_POLICY.publicKey,
    protect: (dev && process.env.HAKQN_LICENSE_PLAIN === '1') ? (s => Buffer.from(s, 'utf8')) : protect,
    unprotect: (dev && process.env.HAKQN_LICENSE_PLAIN === '1') ? (b => Buffer.from(b).toString('utf8')) : unprotect,
    layMaMay: (dev && process.env.HAKQN_LICENSE_MACHINE) ? (async () => process.env.HAKQN_LICENSE_MACHINE) : undefined,   // chỉ kiểm thử: giả lập máy khác
    bypass: LICENSE_POLICY.qa === true || (dev && process.env.HAKQN_LICENSE_ENFORCE !== '1')
  });
}

function getRecoveryGate() {
  if (chinh.recoveryGate) return chinh.recoveryGate;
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
  chinh.recoveryGate = new RecoveryGrant({
    publicKey: pubKey,
    journalDir,
    ...protection,
    clock: new LicenseClock({dir: journalDir, ...protection, tolerance: HAKR1.CLOCK_SKEW_SEC * 1000}),
    requireClockAnchor: true,
    audit: evt => { chinh.log('INFO', 'AUTH_RESET_AUDIT ' + JSON.stringify(evt), true); return true; }
  });
  return chinh.recoveryGate;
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
  if (!cfg.ok) return !chinh.BAT_BUOC_CONG_TY && cfg.code === 'GP_THIEU_CONG_TY' ? 0 : 2;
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
    chinh.log('ERROR', 'Không đọc được danh sách công ty (companies.json): ' + ds.loi);
    const tl = process.env.HAKQN_DS_LOI === 'thoat' ? 1 : dialog.showMessageBoxSync({type: 'error', title: chinh.TITLE, message: 'Không đọc được danh sách công ty trên máy',
      detail: DsCongTy.moTaLoiDoc(ud, ds), buttons: ['Thử lại', 'Thoát'], defaultId: 0, cancelId: 1, noLink: true});
    if (tl !== 0) { app.exit(3); return false; }
    ds = DsCongTy.docDs(ud);
  }
  if (ds.hong) {
    chinh.log('WARN', 'Danh sách công ty (companies.json) bị hỏng, đã giữ bản .bad');
    /* Dựng lại từ các file license-<MST>.haklic (không đoán thư mục dữ liệu: chỉ công ty có dữ liệu ở thư mục theo settings.json nhận thư mục đó) */
    try {
      const r = await CongTyChuyen.dungLaiTuGiayPhep(ud, f => makeLicense(f), new Date().toISOString());
      r.boQua.forEach(x => chinh.log('WARN', 'Dựng lại danh sách công ty: bỏ qua ' + x));
      if (r.da) { ds = r.ds; chinh.log('INFO', 'Đã dựng lại danh sách công ty từ ' + r.ds.items.length + ' file giấy phép' + (r.ds.active ? '' : ' (chưa rõ thư mục dữ liệu, chọn ở màn chọn công ty)')); }
    } catch (e) { chinh.log('ERROR', 'Không dựng lại được danh sách công ty: ' + e.message); }
  }
  const act = ds.active ? DsCongTy.tim(ds, ds.active) : null;
  try { fs.rmSync(path.join(app.getPath('userData'), chinh.GP_TAM), {force: true}); } catch (e) { /* giấy phép chờ tạo dữ liệu của lần chạy trước (đã đóng app): bỏ */ }
  if (act && act.licenseFile) { chinh.license = makeLicense(act.licenseFile); chinh.congTyDangDung = act.mst; }
  else { chinh.license = makeLicense(); chinh.congTyDangDung = ''; }
  await chinh.license.kiemTra();
  /* Danh sách đã ghi tên file theo MST nhưng file chưa kịp đổi tên (app tắt giữa lúc ghi danh sách và đổi tên): còn license.haklic đúng công ty thì dùng nó và đổi tên lại,
   * không bắt kích hoạt lại. Đổi tên lỗi: vẫn dùng file tên cũ trong phiên này, lần sau thử lại. */
  const dir = app.getPath('userData');
  if (act && act.licenseFile && act.licenseFile !== FILE_NAME && !fs.existsSync(path.join(dir, act.licenseFile)) && fs.existsSync(path.join(dir, FILE_NAME))) {
    const cu = makeLicense();
    await cu.kiemTra();
    const cfg = CongTyGp.docCauHinh(cu.config);
    if (cu.valid && (cu.trangThai.bypass || (cfg.ok && cfg.mst === act.mst))) {
      chinh.license = cu;
      chinh.log('WARN', 'Thiếu file giấy phép theo MST, dùng license.haklic và đổi tên lại');
      try { chinh.license.doiTenFile(act.licenseFile); } catch (e) { chinh.log('ERROR', 'Không đổi được tên file giấy phép (' + (e.code || e.message) + '), dùng tên cũ trong phiên này'); }
    }
  }
  return true;
}
/* Máy đã kích hoạt bản một công ty (license.haklic, chưa có companies.json) với giấy phép có thông tin công ty, đã đối chiếu đạt: tạo danh sách với công ty này
 * (thư mục dữ liệu / sao lưu theo settings.json), rồi đổi tên file giấy phép theo MST, giữ bản gốc license.haklic.bak. Không đổi tên được: ghi nhật ký,
 * danh sách trỏ về tên cũ, app vẫn chạy. Giấy phép không có thông tin công ty: không dùng danh sách (luồng cũ). */
async function chuyenMayCuNeuCan() {
  if (chinh.congTyDangDung || !chinh.license || !chinh.license.valid || chinh.license.trangThai.bypass) return;
  const gp = CongTyGp.docCauHinh(chinh.license.config);
  if (!gp.ok) return;
  const dir = app.getPath('userData');
  const ds = DsCongTy.docDs(dir);
  if(ds.loi || ds.hong) throw Error('Danh sách công ty không hợp lệ.');
  if(ds.items.length || fs.existsSync(path.join(dir,DsCongTy.FILE))) return;
  const du = CongTyGp.docDuLieu(chinh.dbFileHienTai());
  const ownerVerified = du.marker === gp.mst || (!du.marker && du.companies.length === 1 && CongTyGp.chuanMst(du.companies[0].mst) === gp.mst);
  if(!ownerVerified) throw Error('Chưa xác minh được chủ sở hữu dữ liệu cũ. Giữ nguyên hồ sơ nguồn.');
  const lf = DsCongTy.tenFileGiayPhep(gp.mst);
  const dest = path.join(dir,lf), source=chinh.license.file;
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
    chinh.license=candidate;chinh.congTyDangDung=r.item.mst;
    chinh.log('INFO','Đã chuyển máy cũ sang danh sách công ty, giữ nguyên giấy phép nguồn.');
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
    { const kd = chinh.dsKhongDung(ds, dir); if (kd) return kd; }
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
    if (chinh.congTyDangDung && DsCongTy.tim(ds, chinh.congTyDangDung)) ds = CongTyChuyen.luuCaiDatHienTai(ds, dir, chinh.congTyDangDung);
    const dsMoi = DsCongTy.datHoatDong(ds, item.mst, new Date().toISOString());
    // ghi danh sách TRƯỚC rồi mới đổi settings.json; đổi settings lỗi thì trả lại cả hai: không để settings trỏ thư mục của công ty khác mà danh sách vẫn ghi công ty cũ
    if (!journalStarted) CompanyJournal.begin(dir,item.mst);
    try {
      DsCongTy.ghiDs(dir, dsMoi);
      const g = CongTyChuyen.ganCaiDat(dir, DsCongTy.tim(dsMoi, item.mst), dsMoi);   // thư mục sao lưu đã lưu mà công ty khác đang dùng: về mặc định (không đổi tên/xóa file nào)
      for (const b of g.boQua) {
        chinh.log('WARN', 'Thư mục sao lưu (' + b.loai + ') đã lưu của công ty đang mở trùng thư mục của công ty khác (' + b.congTy.mst + '): dùng thư mục mặc định');
        chinh.thongBaoCongTy.push('Thư mục sao lưu “' + b.dir + '” đã lưu cho công ty này đang là thư mục sao lưu của công ty “' + b.congTy.ten + '”, nên HAKQN dùng thư mục sao lưu mặc định của công ty này. Muốn dùng thư mục riêng, chọn thư mục khác ở Cài đặt.');
      }
      if (!deferCommit) CompanyJournal.commit(dir);
    }
    catch (e) {
      try { if (!journalStarted) CompanyJournal.rollback(dir); }
      catch (er) { chinh.log('ERROR','COMPANY_JOURNAL_ROLLBACK_FAILED '+er.message); app.exit(3); }
      throw e;
    }
    chinh.license = gpMoi; chinh.congTyDangDung = item.mst;
    chinh.log('INFO', 'Đã chuyển sang công ty trong danh sách');
    return {ok: true};
  } catch (e) {
    chinh.log('ERROR', 'Không chuyển được công ty: ' + e.message);
    return {ok: false, code: e.code || 'LOI', error: 'Không chuyển được công ty: ' + e.message};
  }
}

/* Sau khi giấy phép đã nhận và đặt làm `license`: đối chiếu công ty với dữ liệu (như trước), rồi mở app (hoặc thoát 0 cho Setup). */
async function xongKichHoat(r) {
  const ct = chinh.kiemTraCongTy();   // giấy phép đúng chữ ký nhưng sai công ty so với dữ liệu: không mở app, nêu lý do
  if (!ct.ok) return {ok: false, code: ct.code, error: ct.error};
  chinh.log('INFO', 'Đã kích hoạt giấy phép HAK (hết hạn ' + r.expiresAt + ')');
  moSauKichHoat();
  return r;
}
function moSauKichHoat() {
  chinh.themCongTy = null; chinh.manChon = false;   // "Thêm công ty" xong: giấy phép mới đã thay giấy phép của công ty trước
  if (chinh.ARG_ACTIVATE_INSTALL) setTimeout(() => { if (chinh.setupLock) { try { chinh.setupLock.release(); } catch (_) {} chinh.setupLock = null; } app.exit(0); }, 1500);   // Setup chờ mã thoát 0; chờ chút để người dùng thấy thông báo
  else setImmediate(chinh.afterLicense);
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
    if (cfg.code !== 'GP_THIEU_CONG_TY') { xoaTam(); chinh.log('WARN', 'Giấy phép có thông tin công ty sai (' + cfg.code + ')'); return {ok: false, code: cfg.code, error: cfg.error}; }
    if (ds.items.length) {
      xoaTam();
      return {ok: false, code: 'GP_THIEU_CONG_TY', error: 'Giấy phép này chưa có thông tin công ty nên không thêm được vào danh sách công ty trên máy (' + path.join(dir, DsCongTy.FILE) + '). Nhờ HAK cấp lại giấy phép có thông tin công ty mua hàng.'};
    }
    gpMoi.doiTenFile(FILE_NAME); chinh.license = gpMoi; chinh.congTyDangDung = '';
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
  if (!ds.items.length && !chinh.ARG_DATA_DIR && (fs.existsSync(loc0.dbFile) || loc0.customData || loc0.lockedByEnv)) {
    let khop;
    try { khop = CongTyGp.doiChieuChuSoHuu(cfg, CongTyGp.docDuLieu(loc0.dbFile)); } catch (e) { xoaTam(); return {ok:false,code:'DOC_LOI',error:'Không xác minh được dữ liệu hiện có: '+e.message}; }
    if (khop.ok) {
      const lf = DsCongTy.tenFileGiayPhep(cfg.mst);
      let ds2 = DsCongTy.them(ds, {mst: cfg.mst, ten: cfg.congTy.ten, dataDir: CongTyChuyen.chuanThuMuc(dir, Settings.load(dir).dataDir), licenseFile: lf});
      ds2 = DsCongTy.datHoatDong(CongTyChuyen.luuCaiDatHienTai(ds2, dir, cfg.mst), cfg.mst, new Date().toISOString());
      gpMoi.doiTenFile(lf);
      try { DsCongTy.ghiDs(dir, ds2); chinh.congTyDangDung = cfg.mst; }
      catch (e) { chinh.log('ERROR', 'Không ghi được danh sách công ty: ' + e.message + ' — dùng file giấy phép tên cũ'); gpMoi.doiTenFile(FILE_NAME); chinh.congTyDangDung = ''; }
      chinh.license = gpMoi;
      return xongKichHoat(r);
    }
    const c = CongTyTao.cungCongTy(loc0.dbFile, cfg);
    lyDo = 'Dữ liệu đang có trên máy (' + loc0.dbFile + ') là của công ty ' + (c.ten ? '“' + c.ten + '” ' : '') + '(MST ' + (c.mst || 'chưa có') + '), không phải công ty của giấy phép này. ' +
      'Tạo dữ liệu mới cho công ty này ở thư mục riêng (dữ liệu cũ giữ nguyên), hoặc Hủy và nhờ HAK cấp giấy phép đúng công ty của dữ liệu cũ.';
  }
  const thuMucMacDinh = chinh.ARG_DATA_DIR ? CongTyTao.thuMucDich(chinh.ARG_DATA_DIR, cfg.mst, dir, ds) : CongTyTao.macDinh(dir, cfg, ds);
  chinh.gpCho = {gp: gpMoi, cfg};
  chinh.log('INFO', 'Giấy phép của công ty chưa có trong danh sách: chờ tạo dữ liệu');
  return {ok: true, ...r, moi: {mst: cfg.mst, mstHien: cfg.congTy.mst, ten: cfg.congTy.ten, thuMucMacDinh, coDinh: !!chinh.ARG_DATA_DIR, lyDo}};
}

async function taoDuLieuMoi(chon) {
  const ud = app.getPath('userData'), {gp: gpl, cfg} = chinh.gpCho;
  const ds = DsCongTy.docDs(ud);
  if (ds.loi) return {ok: false, code: 'DS_LOI', error: DsCongTy.moTaLoiDoc(ud, ds)};   // không tạo gì khi chưa đọc được danh sách thật
  if (DsCongTy.tim(ds, cfg.mst)) return {ok: false, code: 'TRUNG_MST', error: 'Công ty “' + cfg.congTy.ten + '” (MST ' + cfg.congTy.mst + ') đã có trong danh sách công ty trên máy.'};
  let dich;
  if (chinh.ARG_DATA_DIR) dich = CongTyTao.thuMucDich(chinh.ARG_DATA_DIR, cfg.mst, ud, ds);
  else if (chon) {
    if (!path.isAbsolute(chon) || chon.length > 1024) return {ok: false, error: 'Thư mục “' + chon + '” không hợp lệ: cần đường dẫn đầy đủ.'};
    dich = CongTyTao.thuMucDich(chon, cfg.mst, ud, ds);
  } else dich = CongTyTao.macDinh(ud, cfg, ds);
  /* Thư mục gốc (chọn / Setup truyền) phải CÒN và ghi được ngay lúc tạo: ổ USB rút ra sau khi chọn thì từ chối, không tự tạo lại đường dẫn
   * (chỉ tạo đúng thư mục con <MST>, không tạo thư mục cha). Thư mục mặc định (userData) do app quản lý. */
  const goc = path.resolve(chinh.ARG_DATA_DIR || chon || ud);
  if (!chinh.ARG_DATA_DIR && !chon) fs.mkdirSync(ud, {recursive: true});
  try { Settings.checkFolder(goc); }
  catch (e) {
    chinh.log('WARN', 'Không tạo dữ liệu cho công ty mới: thư mục gốc không dùng được');
    return {ok: false, code: 'THIEU_THU_MUC', error: 'Không dùng được thư mục “' + goc + '”: ' + e.message + ' Có thể ổ USB/ổ mạng đã rút hoặc thư mục đã bị xóa, đổi tên. Cắm lại ổ hoặc chọn thư mục khác; HAKQN không tự tạo lại thư mục này.'};
  }
  const v = CongTyTao.kiemTraDich({dich, gp: cfg, ds, userDir: ud, supportedVersion: SCHEMA_VERSION});
  if (!v.ok) { chinh.log('WARN', 'Không tạo dữ liệu cho công ty mới (' + v.code + ')'); return v; }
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
      const st = chinh.setupLock?.matchesDb?.(file)
        ? chinh.setupLock.handoffDb(() => new Store(file, {log: chinh.log, backupDir: path.join(v.dich, 'backups')}), file)
        : new Store(file, {log: chinh.log, backupDir: path.join(v.dich, 'backups')});
      try { CongTyGp.ganVaoStore(st, cfg); } finally { st.close(); }
    }
  } catch (e) {
    if (daTao) { try { fs.rmSync(daTao, {recursive: true, force: true}); } catch (er) { /* bỏ qua */ } }
    chinh.log('ERROR', 'Không tạo được dữ liệu cho công ty mới: ' + e.message);
    return {ok: false, code: 'TAO_LOI', error: 'Không tạo được dữ liệu ở “' + v.dich + '”: ' + e.message};
  }
  const lf = DsCongTy.tenFileGiayPhep(cfg.mst);
  const previous = {license: chinh.license, mst:chinh.congTyDangDung};
  let k, began=false;
  try {
    const ds2 = DsCongTy.them(ds, {mst: cfg.mst, ten: cfg.congTy.ten, dataDir: v.dataDir, licenseFile: lf});
    CompanyJournal.begin(ud,cfg.mst,{includeLicense:true}); began=true;
    chinh.treoThuDangKy('journal');
    // Retain the pending license until the new registration is committed.
    // Exclusive copy refuses orphaned/existing destination licenses.
    fs.copyFileSync(gpl.file,path.join(ud,lf),fs.constants.COPYFILE_EXCL);
    chinh.treoThuDangKy('license');
    DsCongTy.ghiDs(ud, ds2);
    chinh.treoThuDangKy('registry');
    k = await kichHoatCongTy(cfg.mst,true,true);
    if (k.ok) {
      chinh.treoThuDangKy('settings');
      CompanyJournal.commit(ud); began=false;
      chinh.treoThuDangKy('committed');
      try { fs.rmSync(gpl.file,{force:true}); } catch(e) { chinh.log('WARN','Không xóa được giấy phép chờ: '+e.message); }
    }
  } catch (e) { k = {ok: false, code: e.code || 'LOI', error: 'Không thêm được công ty vào danh sách: ' + e.message}; }
  if (!k.ok) {
    if(began) {
      try { CompanyJournal.rollback(ud); }
      catch(er) {chinh.log('ERROR','COMPANY_JOURNAL_ROLLBACK_FAILED '+er.message);app.exit(3);return {ok:false,error:'Không phục hồi được cấu hình công ty.'};}
    }
    chinh.license=previous.license;chinh.congTyDangDung=previous.mst;
    // Preserve any new SQLite file for inspection or retry; never recursively delete user data.
    return k;
  }
  chinh.gpCho = null;
  chinh.log('INFO', 'Đã tạo dữ liệu cho công ty mới và thêm vào danh sách' + (v.coSan ? ' (dùng dữ liệu có sẵn cùng công ty)' : ''));
  moSauKichHoat();
  return {ok: true, dich: v.dich, coSan: v.coSan};
}
  return {checkInstallerLicense, chuyenMayCuNeuCan, getRecoveryGate, kichHoatCongTy, makeLicense, napGiayPhep, nhanGiayPhep, taoDuLieuMoi};
};
