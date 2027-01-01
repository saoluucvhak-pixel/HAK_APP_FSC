'use strict';
/* KÊNH DỮ LIỆU HỒ SƠ — db:*, owners:*, lot:*, import:*, backup:to/saveAs. */
/* Tách từ registerIpc() của src/main.js; tên kênh, fromMainFrame và kiểm quyền giữ nguyên. */
const {SCHEMA_VERSION} = require('../store');
const {app, dialog} = require('electron');
const {allows} = require('../account-permissions');
const CongTyGp = require('../congtygp');
const fs = require('fs');
const LoRung = require('../lorung');
const KhoSaoLuu = require('../khosaoluu');
const Settings = require('../settings');
const Backup = require('../backup');
const path = require('path');
const DM = require('../datamove');
const {ganTruyCap} = require('../ngu-canh');
const {afterAutoBackup} = require('./after-auto-backup');
module.exports = function dangKyDataIpc(chinh, ipcChung) {
  const afterBackup = fn => chinh.afterReloc(afterAutoBackup(chinh, fn));
  for (const action of ['login', 'create', 'disable']) {
    ipcChung.handle('account:' + action, async (e, credentials) => {
      const account = chinh.localAccount, scope = chinh.accountScope, wasUnlocked = account.unlocked;
      if (chinh.memberSession || account.busy || (chinh.companyUsers && chinh.companyUsers.busy)) return ipcChung.forbidden();
      if (action === 'disable' && chinh.companyUsers && (!chinh.companyUsers.available || chinh.companyUsers.users.length)) return ipcChung.forbidden();
      if (action === 'create') { const chan = chinh.chanDatLaiQuanTri(account, scope); if (chan) return chan; }
      let result;
      const users = chinh.companyUsers;
      const isMember = action === 'login' && !wasUnlocked && account.mode === 'account' && users && typeof credentials?.user === 'string' && credentials.user.normalize('NFKC').trim().toLowerCase() !== account.record.user.toLowerCase();
      if (isMember) {
        result = await users.authenticate(credentials);
        if (chinh.localAccount !== account || chinh.companyUsers !== users || chinh.accountScope !== scope || chinh.manChon || chinh.themCongTy) return ipcChung.locked();
        if (result.ok) { chinh.memberSession = {user: result.user, role: result.role}; chinh.resetAuthAt = 0; chinh.license.pendingReset = null; result = {ok:true, mode:'account', unlocked:true, ...chinh.memberSession}; }
      } else result = await account.request(action, credentials);
      if (chinh.localAccount !== account || chinh.accountScope !== scope || chinh.congTyDangDung !== scope) return ipcChung.locked();
      if (result.ok && !wasUnlocked) {
        if (scope && (action === 'create' || action === 'login')) { chinh.ghiDauQuanTri(); if (action === 'create') chinh.quyenDatLaiHoSo = null; }
        chinh.resetAuthAt = 0; if (chinh.license) chinh.license.pendingReset = null;
        setImmediate(() => { if (chinh.localAccount === account && chinh.accountScope === scope && chinh.sessionUnlocked() && !chinh.manChon && !chinh.themCongTy) chinh.openWorkspace(); });
      }
      return result;
    });
  }
  ipcChung.on('db:load', e => {
    if (!chinh.store) { e.returnValue = {ok: false, unavailable: true, issue: chinh.dataIssue, error: chinh.NO_STORE()}; return; }
    try { e.returnValue = {ok: true, db: chinh.store.load(), rev: chinh.store.rev, file: chinh.store.file, schema: SCHEMA_VERSION, version: app.getVersion(), notice: chinh.notice, congTy: chinh.congTyDangDung}; chinh.notice = null; }
    catch (err) { chinh.log('ERROR', err.message); e.returnValue = {ok: false, error: err.message}; }
  });
  ipcChung.on('draft:bases', (e, lots, rev) => {
    if (!chinh.store || !allows(chinh.sessionRole(), 'draft:bases')) { e.returnValue = ipcChung.forbidden(); return; }
    try {
      if (!Array.isArray(lots) || lots.length > 50000 || !lots.every(row =>
        Array.isArray(row) && typeof row[0] === 'string' && row[0].length <= 512 && typeof row[1] === 'boolean')) {
        throw Error('Danh sách lô cần đối chiếu không hợp lệ.');
      }
      e.returnValue = {ok: true, data: chinh.store.draftBases(lots, rev)};
    } catch (e2) { e.returnValue = {ok: false, error: e2.message}; }
  });
  for (const operation of ['read', 'write', 'remove', 'archive']) {
    ipcChung.on('draft:' + operation, (e, payload) => {
      if (!chinh.store || !chinh.accountScope || !allows(chinh.sessionRole(), 'draft:' + operation)) { e.returnValue = ipcChung.forbidden(); return; }
      try {
        const binding = CongTyGp.docTuDb(chinh.store.db);
        if (binding.marker !== chinh.accountScope || binding.productId !== chinh.LICENSE_PRODUCT || !binding.databaseId) {
          e.returnValue = ipcChung.forbidden(); return;
        }
        const principal = chinh.memberSession ? ['member', chinh.memberSession.user] :
          chinh.localAccount.mode === 'account' ? ['owner', chinh.localAccount.record.user] : ['single'];
        const data = require('../scoped-draft').access(app.getPath('userData'), binding, principal, operation, payload);
        e.returnValue = {ok: true, data};
      } catch (err) { e.returnValue = {ok: false, error: err.message}; }
    });
  }
  /* HAKQN_FAIL_SAVE=<đường dẫn file>: khi file đó tồn tại thì lần lưu giả lập thất bại (chỉ dùng để kiểm thử “lưu lỗi”) */
  const fakeSaveFailure = () => process.env.HAKQN_FAIL_SAVE && fs.existsSync(process.env.HAKQN_FAIL_SAVE);
  const saveFailure = () => ({ok: false, error: 'giả lập lỗi ghi (kiểm thử)'});
  ipcChung.handle('db:save', afterBackup((e, db, opts) => {
    if (fakeSaveFailure()) return saveFailure();
    const r = chinh.wrap(() => chinh.store.save(db, {
      allowBulkDelete: !!(opts && opts.allowBulkDelete),
      preserveMissingOwners: opts && opts.preserveMissingOwners != null ? !!opts.preserveMissingOwners : true,
      delO: opts && Array.isArray(opts.delO) ? opts.delO : undefined,
      expectRev: opts && typeof opts.expectRev === 'string' ? opts.expectRev : undefined   // 3.9.27: lưu toàn bộ cũng kiểm phiên bản (STALE nếu lệch)
    }))();
    if (r.ok) chinh.checkModel('save');
    return chinh.auditKhoa(r, 'db:save');
  }));
  /* Quản lý và dọn dẹp hồ sơ chủ rừng trên SQLite */
  ipcChung.handle('owners:list', () => chinh.wrap(() => ({ok: true, owners: chinh.store.danhSachChuRong()}))());
  ipcChung.handle('owners:get', (e, id) => chinh.wrap(() => ({ok: true, owner: chinh.store.docChuRong(id)}))());
  ipcChung.handle('owners:remove', afterBackup((e, id) => chinh.wrap(() => chinh.store.xoaChuRong(id))()));
  ipcChung.handle('lot:remove', afterBackup((e, oid, fid) => chinh.wrap(() => chinh.store.xoaLoRung(String(oid), String(fid)))()));
  ipcChung.handle('owners:purgeUnlisted', afterBackup((e, ids) => chinh.wrap(() => ({ok: true, ...chinh.store.donDepChuRong(ids)}))()));
  /* Lưu theo phần thay đổi (src/delta.js, Store.saveDelta): chỉ các chủ rừng / lô đã đổi; lệch phiên bản thì giao diện lưu toàn bộ có kiểm phiên bản, lệch nữa thì đọc lại và đối chiếu */
  const saveDelta = (e, d) => {
    if (fakeSaveFailure()) return saveFailure();
    const r = chinh.wrap(() => chinh.store.saveDelta(d))();
    if (r.ok) chinh.checkModel('delta');
    return chinh.auditKhoa(r, 'db:saveDelta');
  };
  const saveDeltaAfterBackup = afterAutoBackup(chinh, saveDelta);
  ipcChung.handle('db:saveDelta', chinh.afterReloc((e, d) => {
    if ([d?.delO, d?.delF].some(ids => Array.isArray(ids) && ids.length)) return saveDeltaAfterBackup(e, d);
    return saveDelta(e, d);
  }));
  /* B5: đọc gói đóng băng của lô đã chốt (bảng chot_goi); phienBan bỏ trống = bản mới nhất. Gói không nạp sẵn khi mở app. */
  ipcChung.handle('db:goiChot', (e, forestId, phienBan) => chinh.wrap(() => ({goi: chinh.store.docGoi(forestId, phienBan), ds: chinh.store.dsGoi(forestId)}))());
  /* kiểm gói đã chốt của một lô (cấu trúc, JSON, dấu vân tay) trên SQLite; giao diện so tiếp dữ liệu hiện tại (src/vongdoi.js kiemToanVen). Đồng bộ, không kèm dữ liệu gói. */
  ipcChung.on('db:kiemGoi', (e, forestId) => { try { e.returnValue = chinh.store ? chinh.store.kiemGoi(forestId) : {ok: false, ma: 'thieu-goi', lyDo: chinh.NO_STORE()}; } catch (err) { chinh.log('ERROR', err.message); e.returnValue = {ok: false, ma: 'thieu-goi', lyDo: err.message}; } });
  ipcChung.on('db:lichSuGoi', (e, forestId) => { try { e.returnValue = chinh.store ? chinh.store.lichSuGoi(forestId) : []; } catch (err) { chinh.log('ERROR', err.message); e.returnValue = []; } });   // lịch sử bản chụp của lô (mọi phiên bản chốt còn lưu), mỗi bản đã kiểm
  /* tùy chọn khôi phục từ giao diện chỉ qua LoRung.optsKhoiPhuc (cách xử lý, mã lô mới): tùy chọn nội bộ của tiến trình chính không lấy từ giao diện */
  const optsKhoiPhuc = o => LoRung.optsKhoiPhuc(o);
  let verifiedJson=null;
  const jsonHash=db=>require('node:crypto').createHash('sha256').update(JSON.stringify(db)).digest('hex');
  function readVerifiedJson(file){
    verifiedJson=null;
    if(!chinh.store)throw Error('Chưa mở cơ sở dữ liệu.');
    KhoSaoLuu.assertSnapshot(file);
    const kt=KhoSaoLuu.kiemTra(file,SCHEMA_VERSION);if(!kt.ok)throw Error(kt.error);
    const st=fs.statSync(file);if(st.size>512*1024*1024)throw Error('File quá lớn.');
    const text=fs.readFileSync(file,'utf8'), data=JSON.parse(text), manifest=require('../backup-manifest').verify(file);
    if(manifest && require('node:crypto').createHash('sha256').update(text,'utf8').digest('hex')!==manifest.files[0].sha256)throw Error('JSON đã thay đổi khi đọc.');
    const target=CongTyGp.docTuDb(chinh.store.db);
    if(target.databaseId&&!manifest)KhoSaoLuu.verifyLegacyJson(chinh.store,file,data,SCHEMA_VERSION);
    if(target.databaseId&&manifest&&(manifest.mst!==target.marker||manifest.productId!==target.productId||manifest.databaseId!==target.databaseId))throw Error('Định danh JSON đã thay đổi trong lúc đọc.');
    if(!target.databaseId&&manifest)throw Error('Database đích chưa xác minh.');
    verifiedJson={store: chinh.store,scope:chinh.accountScope,session:chinh.memberSession,account:chinh.localAccount,
      mode:chinh.localAccount?.mode,license: chinh.license,hash:jsonHash(data),databaseId:target.databaseId,expires:Date.now()+120000};
    return {text,verified:!!target.databaseId};
  }
  ipcChung.handle('import:preview', chinh.afterReloc((e, db, opts) => chinh.wrap(() => chinh.store.previewImport(db, optsKhoiPhuc(opts)))()));
  ipcChung.handle('import:apply', afterBackup((e, db, strategy, opts) => chinh.wrap(() => { const l = chinh.lechDuLieuNgoaiCongTy(db && db.congTy, null); if (l) throw new Error(l); if(CongTyGp.docTuDb(chinh.store.db).databaseId){const v=verifiedJson;verifiedJson=null;if(!v||v.store!==chinh.store||v.scope!==chinh.accountScope||v.session!==chinh.memberSession||v.account!==chinh.localAccount||v.mode!==chinh.localAccount?.mode||v.license!==chinh.license||v.databaseId!==CongTyGp.docTuDb(chinh.store.db).databaseId||Date.now()>v.expires||v.hash!==jsonHash(db))throw Error('JSON chưa được xác minh trong phiên hiện tại hoặc nội dung đã thay đổi. Chọn lại bản sao lưu.');} return {...chinh.store.applyImport(db, strategy, optsKhoiPhuc(opts)), db: chinh.store.load(), rev: chinh.store.rev}; })()));
  ipcChung.handle('backup:to', chinh.afterReloc(async () => {
    if (!chinh.store) return {ok: false, error: chinh.NO_STORE(), unavailable: true};
    if (chinh.backingUp) return {ok: false, error: 'Đang sao lưu, vui lòng đợi xong rồi bấm lại.'};
    chinh.backingUp = true;
    try {
      /* phiếu #13a: .sqlite vào thư mục sao lưu SQLite, .json vào thư mục sao lưu JSON (Cài đặt → Sao lưu và khôi phục), không hỏi hộp thoại */
      const outDir = chinh.loc.backupDirSql, outDirJson = chinh.loc.backupDirJson;
      const t = process.env.HAKQN_TEST_BACKUP_FAIL;   // chỉ dùng khi kiểm thử: json | sqlite | enospc | space
      const hooks = {};
      if (t === 'json' || t === 'enospc') hooks.beforeJson = () => { throw Object.assign(new Error('giả lập'), {code: t === 'enospc' ? 'ENOSPC' : 'EIO'}); };
      if (t === 'sqlite') hooks.beforeSqlite = () => { throw Object.assign(new Error('giả lập'), {code: 'EIO'}); };
      if (t === 'space') hooks.freeBytes = 1024;
      const data = () => ({...chinh.store.load({kemGoi: true}), goiLichSu: chinh.store.goiTatCa()});
      let outDir2 = ''; try { outDir2 = Settings.load(app.getPath('userData')).backupDir2 || ''; } catch (er) { /* không có cài đặt */ }   // BK-01: thư mục sao lưu thứ hai (USB/ổ ngoài)
      const res = await Backup.backupAll({db: chinh.store.db, data, outDir, outDirJson, outDir2, createDirs: true, dbBytes: () => sizeWithWal(chinh.store.file), hooks});
      if (res.ok) { try { const ud = app.getPath('userData'); Settings.save(ud, {...Settings.load(ud), lastBackup: new Date().toISOString()}); } catch (er) { chinh.log('WARN', 'Không ghi được ngày sao lưu: ' + er.message); } }   // chỉ khi cả hai file đã ghi và qua kiểm tra
      else chinh.log('ERROR', 'Sao lưu không đầy đủ: ' + res.message);
      if (res.copy2 && !res.copy2.skipped && !res.copy2.ok) chinh.log('WARN', 'Chưa chép được bản sao lưu sang thư mục thứ hai: ' + res.copy2.error);
      return {ok: res.ok, error: res.ok ? undefined : res.message, message: res.message, jsonFile: res.json.file, sqlFile: res.sqlite.file, json: res.json, sqlite: res.sqlite, copy2: res.copy2};
    } catch (e) { chinh.log('ERROR', e.message); return {ok: false, error: e.message}; }
    finally { chinh.backingUp = false; }
  }));
  /* Xuất bản sao lưu toàn bộ ra tệp do người dùng chọn trực tiếp (Desktop, ổ D, USB…) qua hộp thoại Lưu của Windows (.sqlite hoặc .json). */
  ipcChung.handle('backup:saveAs', chinh.afterReloc(async () => {
    if (!chinh.store) return {ok: false, error: chinh.NO_STORE(), unavailable: true};
    if (chinh.backingUp) return {ok: false, error: 'Đang sao lưu, vui lòng đợi xong rồi bấm lại.'};
    chinh.backingUp = true;
    try {
      const defName = 'HoSoKhaiThac_SaoLuu_' + Backup.stampOf(new Date()).slice(0, 15) + '.sqlite';
      let file = process.env.HAKQN_SAVEAS_FILE || '';
      if (!file) {
        const r = await dialog.showSaveDialog(chinh.win, {title: 'Lưu bản sao lưu toàn bộ dữ liệu ra máy / USB', defaultPath: path.join(app.getPath('documents'), defName),
          filters: [{name: 'Cơ sở dữ liệu sao lưu HAKQN (.sqlite)', extensions: ['sqlite']}, {name: 'Bản sao lưu JSON (.json)', extensions: ['json']}]});
        if (r.canceled || !r.filePath) return {ok: true, canceled: true};
        file = r.filePath;
      }
      file = Backup.backupDestination(file, chinh.store.file);
      fs.mkdirSync(path.dirname(file), {recursive: true});
      const binding = CongTyGp.docTuDb(chinh.store.db), backupTime = new Date();
      if (/\.json$/i.test(file)) {
        const data = chinh.store.load({kemGoi: true}); data.goiLichSu = chinh.store.goiTatCa();
        const tmp = file + '.tmp-' + process.pid;
        try {
          fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
          const back = JSON.parse(fs.readFileSync(tmp, 'utf8'));
          if (!back || typeof back !== 'object' || !back.rs) throw new Error('JSON sao lưu thiếu dữ liệu hồ sơ');
          Backup.backupDestination(file, chinh.store.file);
          Backup.publishFile(tmp,file,binding,chinh.store.db.pragma('user_version',{simple:true}),backupTime,true);
        } catch (er) { try { fs.unlinkSync(tmp); } catch (_) {} throw new Error(Settings.describeError(er, file)); }
      } else {
        const tmp = file + '.tmp-' + process.pid;
        try {
          await chinh.store.db.backup(tmp);
          const bi = DM.inspect(tmp, undefined, {cleanSidecars: true});
          if (!bi.ok) throw new Error('Bản sao lưu SQLite không qua kiểm tra (' + bi.error + ')');
          Backup.backupDestination(file, chinh.store.file);
          const snapshot = CongTyGp.docDuLieu(tmp);
          DM.cleanSidecars(tmp);
          DM.assertSameBinding(binding,snapshot);
          Backup.publishFile(tmp,file,snapshot,bi.version,backupTime,true);
        } catch (er) { for (const x of ['', '-wal', '-shm', '-journal']) { try { fs.unlinkSync(tmp + x); } catch (_) {} } throw new Error(Settings.describeError(er, file)); }
      }
      try { const ud = app.getPath('userData'); Settings.save(ud, {...Settings.load(ud), lastBackup: new Date().toISOString()}); } catch (_) {}
      chinh.log('INFO', 'Xuất bản sao lưu ra tệp: ' + path.basename(file));
      return {ok: true, file};
    } catch (e) { chinh.log('ERROR', e.message); return {ok: false, error: e.message}; }
    finally { chinh.backingUp = false; }
  }));
  /* Sao lưu / khôi phục MỘT lô rừng: chạy hoàn toàn trên máy, không cần mạng. Khi kiểm thử tự động: HAKQN_LOT_DIR (thư mục lưu) và HAKQN_LOT_FILE (file mở) thay cho hộp thoại. */
  const sha = txt => require('crypto').createHash('sha256').update(txt).digest('hex');
  const sizeWithWal = f => { let n = 0; for (const x of ['', '-wal']) try { n += fs.statSync(f + x).size; } catch (e) { /* không có */ } return n; };
  ipcChung.handle('lot:save', chinh.afterReloc(async (e, oid, fid) => {
    try {
      if (!chinh.store) throw new Error(chinh.NO_STORE());
      if (typeof oid !== 'string' || typeof fid !== 'string') throw new Error('Chưa chọn lô rừng để sao lưu.');
      const p0 = LoRung.exportLot(chinh.store.load(), oid, fid, {version: app.getVersion()});
      if (chinh.store && p0.lo && p0.lo.chot && p0.lo.chot.goi == null) { const g = chinh.store.docGoi(p0.lo.id, p0.lo.chot.phienBan); if (g) p0.lo.chot.goi = g.data; }   // B5: gói đóng băng ở bảng chot_goi, file sao lưu lô vẫn mang gói
      const sealed = LoRung.seal(p0, sha), name = LoRung.fileName(sealed);
      let file = process.env.HAKQN_LOT_DIR ? path.join(process.env.HAKQN_LOT_DIR, name) : null;
      if (!file) {
        const r = await dialog.showSaveDialog(chinh.win, {title: 'Lưu sao lưu lô rừng', defaultPath: path.join(chinh.loc.customBackupJson ? chinh.loc.backupDirJson : app.getPath('documents'), name.replace(/\.json$/i, '.fscpkg')), filters: [{name: 'Gói hồ sơ lô rừng HAKQN (.fscpkg)', extensions: ['fscpkg']}, {name: 'Sao lưu lô rừng HAKQN (.json)', extensions: ['json']}]});   // 3.5.1: gói lô di động .fscpkg (cùng nội dung niêm phong như .json; tên mặc định của kiểm thử HAKQN_LOT_DIR giữ .json)
        if (r.canceled || !r.filePath) return {ok: true, canceled: true};
        file = r.filePath;
      }
      // ghi qua file tạm, đọc lại kiểm tra gói lô; tên tự đặt (kiểm thử) không ghi đè bản có sẵn; chọn qua hộp thoại thì hệ điều hành đã hỏi ghi đè
      const out = Backup.saveLotFile({file, text: JSON.stringify(sealed, null, 2), unique: !!process.env.HAKQN_LOT_DIR, verify: t => { const pp = LoRung.parsePackage(t, sha); if (!pp.ok) throw new Error('gói lô ghi ra không hợp lệ: ' + pp.error); }});
      const tv = LoRung.loiToanVen(p0.lo);   // lô chốt có gói hỏng vẫn sao lưu được (để đối chiếu) nhưng báo rõ: file này sẽ không khôi phục được
      return {ok: true, file: out, maLo: sealed.maLo, kiemTra: sealed.kiemTra, canhBao: tv ? tv.moTa : ''};
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message}; }
  }));
  ipcChung.handle('lot:open', async (e, filePath) => {
    try {
      if (!chinh.store) throw new Error(chinh.NO_STORE());
      if (chinh.relocating) await chinh.relocating.catch(() => {});
      let p = chinh.rendererPath(filePath) || process.env.HAKQN_LOT_FILE;
      if (!p) {
        const r = await dialog.showOpenDialog(chinh.win, {title: 'Chọn file sao lưu lô rừng', filters: [{name: 'Gói / sao lưu lô rừng HAKQN (.fscpkg, .json)', extensions: ['fscpkg', 'json']}], properties: ['openFile']});
        if (r.canceled || !r.filePaths[0]) return {ok: true, canceled: true};
        p = r.filePaths[0];
      }
      const parsed = LoRung.parsePackage(fs.readFileSync(p, 'utf8'), sha);
      if (!parsed.ok) return {ok: false, error: parsed.error, file: p};
      return {ok: true, file: p, pkg: parsed.pkg, plan: chinh.store.previewLot(parsed.pkg)};
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  ipcChung.handle('lot:apply', afterBackup((e, pkg, action) => chinh.wrap(() => {
    const parsed = LoRung.parsePackage(pkg, sha); if (!parsed.ok) throw new Error(parsed.error);
    return {...chinh.store.applyLot(parsed.pkg, action), db: chinh.store.load(), rev: chinh.store.rev};
  })()));
  /* tên dùng ở nhóm kênh khác (trước đây cùng phạm vi registerIpc) */
  ganTruyCap(ipcChung, {readVerifiedJson: () => readVerifiedJson, verifiedJson: () => verifiedJson}, {verifiedJson: v => { verifiedJson = v; }});
};
