'use strict';
/* KIỂM TRA KHÓI BẢN ĐÃ CÀI (HAKQN_SMOKE) — tách từ src/main.js, hành vi không đổi. chinh: ngữ cảnh main.js (src/ngu-canh.js). */
const fs = require('fs');
const path = require('path');
const LoRung = require('./lorung');
const {app, net} = require('electron');
const Settings = require('./settings');
const {Store, SCHEMA_VERSION} = require('./store');
const DM = require('./datamove');
const Backup = require('./backup');
module.exports = function taoSmoke(chinh) {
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
    const db = chinh.store.load(), f = {id: 'fchot', info: {maRung: 'R-CHOT', tenRung: 'Rừng đã chốt', diaDiem: 'Thôn C', dienTich: 1, dinhMucTanHa: 10, donGia: 340000, giayTo: []},
      nc: [{stt: 1, ten: 'NGƯỜI THỬ', cccd: '049000000098', vaiTro: 'Tổ trưởng'}], dx: [], pc: [{stt: 1, ngay: '05/01/2026', bienSo: '92C-00001', soPhieu: 'CHOT-1', kl: 7.5}], exp: {}};
    db.rs.smoke1.forests.fchot = require('./model').ensureForest(f); V.chot(db.rs.smoke1.forests.fchot, 'Kiểm tra khói', new Date().toISOString(), []); chinh.store.save(db);
    r.chotTaoLuc = r.phase;
  }
  const f = chinh.store.load().rs.smoke1.forests.fchot, kt = V.kiemToanVen(f, null, chinh.store.kiemGoi('fchot'));
  r.checks.chotReadOnly = V.chiDoc(f);
  r.checks.chotVersion = !!f.chot && f.chot.phienBan === 1;
  r.checks.chotIntegrity = kt.ma === 'nguyen-ven';
  r.checks.chotUi = await chinh.win.webContents.executeJavaScript("(()=>{ const k = window.hak.kiemGoiSync('fchot'); return !!k && k.ok === true && k.ma === 'ok'; })()");
  // sao lưu riêng lô (như lot:save: gắn gói từ chot_goi, niêm phong) → file → đọc lại → khôi phục vào hồ sơ SQLite mới
  const base = fs.mkdtempSync(path.join(process.env.HAKQN_SMOKE_DIR || require('os').tmpdir(), 'hakqn-chot-')), file = path.join(base, 'lo.json');
  const pkg = LoRung.exportLot(chinh.store.load({kemGoi: true}), 'smoke1', 'fchot', {version: app.getVersion()});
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
    const run = (destDir, choice, o = {}) => DM.relocate({srcDb: src.db, srcFile: src.file, destDir, choice, backupDir: bk, supportedVersion: SCHEMA_VERSION, log: chinh.log,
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
  const out = process.env.HAKQN_SMOKE, phase = process.env.HAKQN_SMOKE_PHASE || 'create', r = {phase, version: app.getVersion(), online: net.isOnline(), file: chinh.store.file, checks: {}};
  try {
    const mkF = (id, ma, dia) => ({id, info: {maRung: ma, tenRung: 'Rừng ' + ma, diaDiem: dia, lat: null, lng: null, dienTich: 2, dinhMucTanHa: 10, cuLy: null, tuNgay: '', denNgay: '', donGia: 340000, giayTo: []}, nc: [], dx: [], pc: [{stt: 1, ngay: '05/01/2026', bienSo: '92C-11111', soPhieu: 'S-' + ma, kl: 10, noiGiao: 'NM'}], exp: {}});
    if (phase === 'create') {
      const db = chinh.store.load(); db.rs = db.rs || {};
      db.rs.smoke1 = {id: 'smoke1', info: {ma: 'SMOKE-1', ten: 'CHỦ RỪNG THỬ NGHIỆM', ngaySinh: '01/01/1970', cccd: '049000000099', ngayCap: '01/01/2021', noiCap: 'CA', diaChi: 'Đà Nẵng', danhXung: 'Ông'}, forests: {f1: mkF('f1', 'R1', 'Thôn A'), f2: mkF('f2', 'R2', 'Thôn B')}, nc: [], dx: [], exp: {}};
      chinh.store.save(db);
    }
    const db2 = chinh.store.load(), o = (db2.rs || {}).smoke1;
    if (phase === 'upgrade') {
      // Nâng cấp từ v1.0.0: dữ liệu do bản 1.0.0 tạo (tests/fixtures/hakqn_v1_0_0.sqlite) phải còn đủ sau khi cài đè bản mới
      const own = (db2.rs || {}).own1, F = (own && own.forests) || {}, bk = fs.existsSync(chinh.store.backupDir) ? fs.readdirSync(chinh.store.backupDir) : [];
      r.checks.upOwner = !!own && own.info.ten === 'CHỦ RỪNG CŨ';
      r.checks.upThreeForests = Object.keys(F).length === 3;
      r.checks.upRecords = ['f1', 'f2', 'f3'].map(k => F[k] ? F[k].dx.length + '/' + F[k].pc.length : '').join() === '2/2,2/1,2/3';
      r.checks.upTypedDestination = !!F.f1 && F.f1.exp.vcDiemDen === 'Nhà máy dăm Quảng Nam, KCN Điện Nam – Điện Ngọc' && !F.f1.info.muaHang;   // địa chỉ cũ còn nguyên, chưa tự đổi
      r.checks.upBacSauCu = !!F.f2 && F.f2.info.vanChuyen.mode === 'tanKm' && F.f2.info.vanChuyen.bacCu.length === 2 && !('bac' in F.f2.info.vanChuyen);   // v6: cước bậc cự ly chuyển sang tấn/km, giữ dữ liệu bậc ở bacCu
      r.checks.upBackup = bk.some(f => /^truoc-nang-cap-v2-len-v\d+-/.test(f));
      r.checks.upSchema = chinh.store.db.pragma('user_version', {simple: true}) === SCHEMA_VERSION;
      const lk = chinh.lookup.status(); r.checks.upLookup = !!lk && JSON.stringify(lk).length > 20;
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
      r.checks.u14Schema = chinh.store.db.pragma('user_version', {simple: true}) === SCHEMA_VERSION;
      const lk = chinh.lookup.status(); r.checks.u14Lookup = !!lk && JSON.stringify(lk).length > 20;
      r.checks.ownerInUi = await chinh.win.webContents.executeJavaScript("document.getElementById('side').innerText.includes('NGUYỄN VĂN MỘT')");
    } else {
      r.checks.owner = !!o && o.info.ten === 'CHỦ RỪNG THỬ NGHIỆM';
      r.checks.twoForests = !!o && Object.keys(o.forests || {}).filter(k => k !== 'fchot').length === 2;   // fchot: lô đã chốt của kiểm tra khói (smokeChot)
      r.checks.forestData = !!o && o.forests.f2.info.diaDiem === 'Thôn B' && o.forests.f1.pc.length === 1;
      if (o) await smokeChot(r, o);
    }
    await new Promise(res => { if (chinh.win.webContents.isLoading()) chinh.win.webContents.once('did-finish-load', res); else res(); });
    r.dom = await chinh.win.webContents.executeJavaScript(`(async()=>({title: document.title, reportMenu: !!document.querySelector('[data-act=rpOpen]'), lookupMenu: !!document.querySelector('[data-act=lkOpen]'), sideFilter: !!document.getElementById('sideQ'), appVer: (document.getElementById('appVer') || {}).textContent || '',
      reports: typeof HAKReports === 'object' && HAKReports.REPORTS.length, ownerShown: document.getElementById('side').innerText.includes('CHỦ RỪNG THỬ NGHIỆM'),
      filter: await window.hak.lookup.search('', '', {onlyIssues: true, from: '2026-01-01', sort: 'tan'}).then(x => x.ok && !!x.facets).catch(() => false)}))()`);
    r.checks.appVerShown = r.dom.appVer === ' · Phiên bản ' + app.getVersion();   // phiên bản hiện ở đầu trang đúng bằng phiên bản bản cài
    if (app.isPackaged) r.checks.testEnvOff = chinh.TEST_ONLY_ENV.every(k => !(k in process.env));
    if (app.isPackaged) r.checks.noTestHooks = await chinh.win.webContents.executeJavaScript("typeof window.__hak === 'undefined' && !window.hak.testHooks");   // bản cài: không có cổng kiểm thử window.__hak   // bản cài: biến môi trường kiểm thử đã bị xóa
    r.checks.reportMenu = r.dom.reportMenu && r.dom.reports >= 5; r.checks.smartFilter = r.dom.sideFilter && r.dom.filter === true; r.checks.lookupMenu = r.dom.lookupMenu === true;
    if (phase === 'upgrade') r.checks.ownerInUi = await chinh.win.webContents.executeJavaScript("document.getElementById('side').innerText.includes('CHỦ RỪNG CŨ')"); // giao diện hiện lại chủ rừng cũ
    if (phase === 'verify' || phase === 'verify230') r.checks.ownerInUi = r.dom.ownerShown;
    if (phase === 'verify230') {
      r.checks.up230Schema = chinh.store.db.pragma('user_version', {simple: true}) === SCHEMA_VERSION;
      r.checks.up230Backup = fs.existsSync(chinh.store.backupDir) && fs.readdirSync(chinh.store.backupDir)
        .some(name => name.startsWith('truoc-nang-cap-v14-len-v' + SCHEMA_VERSION + '-'));
    }
  } catch (e) { r.error = e.message; }
  if (chinh.autoBkP) { try { await chinh.autoBkP; } catch (e) { /* đã ghi vào autoBk */ } }
  if (chinh.autoBkCopyP) { try { await chinh.autoBkCopyP; } catch (e) { /* đã ghi vào autoBk */ } }   // chép sang thư mục thứ hai chạy riêng: vẫn chờ xong trước khi thoát   // không thoát giữa lúc đang tự sao lưu
  r.autoBackup = chinh.autoBk;
  r.ok = !r.error && Object.values(r.checks).every(Boolean);
  fs.writeFileSync(out, JSON.stringify(r, null, 2));
  app.exit(r.ok ? 0 : 3);
}
  return {smoke};
};
