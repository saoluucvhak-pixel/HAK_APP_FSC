'use strict';
/* KÊNH CÀI ĐẶT VÀ VỊ TRÍ DỮ LIỆU — settings:*, data:*. */
/* Tách từ registerIpc() của src/main.js; tên kênh, fromMainFrame và kiểm quyền giữ nguyên. */
const {app, shell, dialog} = require('electron');
const Settings = require('../settings');
const fs = require('fs');
const path = require('path');
const DsCongTy = require('../congty-ds');
const CongTyGp = require('../congtygp');
const DM = require('../datamove');
const {SCHEMA_VERSION, Store} = require('../store');
const {Lookup} = require('../lookup');
module.exports = function dangKySettingsIpc(chinh, ipcChung) {
  ipcChung.handle('settings:get', () => chinh.wrap(() => ({settings: ipcChung.setView()}), true)());
  ipcChung.handle('settings:setRemind', (e, days) => chinh.wrap(() => { const ud = app.getPath('userData'); const d = Math.max(0, Math.min(365, parseInt(days, 10) || 0)); Settings.save(ud, {...Settings.load(ud), remindDays: d}); return {settings: ipcChung.setView()}; })());
  ipcChung.handle('settings:setAutoKeep', (e, n) => chinh.wrap(() => { const ud = app.getPath('userData'); const k = Math.max(0, Math.min(60, parseInt(n, 10) || 0)); Settings.save(ud, {...Settings.load(ud), autoKeep: k}); if (k) chinh.runAutoBackup(); return {settings: ipcChung.setView()}; })());
  /* phiếu #13a: chu kỳ tự sao lưu SQLite và thư mục sao lưu JSON */
  ipcChung.handle('settings:setAutoChuKy', (e, c) => chinh.wrap(() => { if (!Settings.CHU_KY.includes(c)) throw new Error('Chu kỳ không hợp lệ: ' + c); const ud = app.getPath('userData'), cur = Settings.load(ud);
    Settings.save(ud, {...cur, autoChuKy: c, autoKeep: c === 'tat' ? 0 : (cur.autoKeep || 7)}); if (c !== 'tat') chinh.runAutoBackup(); return {settings: ipcChung.setView()}; })());
  ipcChung.handle('settings:setBackupJson', async (e, reset) => {
    try {
      let dir = ''; if (!reset) { dir = await ipcChung.pickFolder('Chọn thư mục lưu bản sao lưu JSON'); if (!dir) return {ok: true, canceled: true}; dir = Settings.checkFolder(dir); }
      { const lt = chinh.loiThuMucSaoLuu(dir); if (lt) return {ok: false, code: 'TRUNG_THU_MUC_SAO_LUU', error: lt}; }
      const ud = app.getPath('userData'); Settings.save(ud, {...Settings.load(ud), backupDirJson: dir}); chinh.loc = Settings.resolve(ud, process.env); if (chinh.store) chinh.store.backupDir = chinh.loc.backupDir;
      chinh.log('INFO', 'Đổi thư mục sao lưu JSON: ' + (reset ? 'mặc định' : 'thư mục riêng')); return {ok: true, settings: ipcChung.setView()};
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  ipcChung.handle('settings:openBackupJson', () => { try { fs.mkdirSync(chinh.loc.backupDirJson, {recursive: true}); shell.openPath(chinh.loc.backupDirJson); return {ok: true}; } catch (e) { return {ok: false, error: e.message}; } });
  ipcChung.handle('settings:openBackup', () => { try { fs.mkdirSync(chinh.loc.backupDir, {recursive: true}); shell.openPath(chinh.loc.backupDir); return {ok: true}; } catch (e) { return {ok: false, error: e.message}; } });
  ipcChung.handle('settings:setBackup2', async (e, reset) => {
    try {
      let dir = ''; if (!reset) { dir = await ipcChung.pickFolder('Chọn thư mục sao lưu thứ hai (ổ ngoài, thư mục đồng bộ)'); if (!dir) return {ok: true, canceled: true}; dir = Settings.checkFolder(dir); }
      { const lt = chinh.loiThuMucSaoLuu(dir); if (lt) return {ok: false, code: 'TRUNG_THU_MUC_SAO_LUU', error: lt}; }
      const ud = app.getPath('userData'); Settings.save(ud, {...Settings.load(ud), backupDir2: dir}); chinh.log('INFO', 'Thư mục sao lưu thứ hai: ' + (dir ? 'đã chọn' : 'tắt')); if (dir) chinh.runAutoBackup();
      return {ok: true, settings: ipcChung.setView()};
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  ipcChung.handle('settings:setBackup2Dir', async (e, targetDir) => {
    try {
      const dir = Settings.checkFolder(targetDir);
      { const lt = chinh.loiThuMucSaoLuu(dir); if (lt) return {ok: false, code: 'TRUNG_THU_MUC_SAO_LUU', error: lt}; }
      const ud = app.getPath('userData');
      Settings.save(ud, {...Settings.load(ud), backupDir2: dir});
      chinh.log('INFO', 'Thư mục sao lưu thứ hai: đã chọn');
      chinh.runAutoBackup();
      return {ok: true, settings: ipcChung.setView()};
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  ipcChung.handle('settings:detectTargets', () => chinh.wrap(() => ({targets: Settings.detectBackupTargets()}))());
  ipcChung.handle('settings:setBackup', async (e, reset) => {
    try {
      let dir = '';
      if (!chinh.store) throw new Error(chinh.NO_STORE());   // chưa mở được dữ liệu: không ghi cấu hình rồi mới báo lỗi
      if (!reset) { dir = await ipcChung.pickFolder('Chọn thư mục lưu bản sao lưu'); if (!dir) return {ok: true, canceled: true}; dir = Settings.checkFolder(dir); }
      { const lt = chinh.loiThuMucSaoLuu(dir); if (lt) return {ok: false, code: 'TRUNG_THU_MUC_SAO_LUU', error: lt}; }
      const cur = Settings.load(app.getPath('userData')), jsonChung = !cur.backupDirJson || cur.backupDirJson === cur.backupDirSql;
      Settings.save(app.getPath('userData'), {...cur, backupDir: dir, backupDirSql: dir, ...(jsonChung ? {backupDirJson: dir} : {})});   // thư mục sao lưu SQLite; JSON đi theo khi chưa chọn thư mục JSON riêng (thư mục chung như trước)
      chinh.loc = Settings.resolve(app.getPath('userData'), process.env); if (chinh.store) chinh.store.backupDir = chinh.loc.backupDir;
      chinh.log('INFO', 'Đổi thư mục sao lưu: ' + (reset ? 'mặc định' : 'thư mục riêng'));
      return {ok: true, settings: ipcChung.setView()};
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  /* Đổi thư mục dữ liệu (src/datamove.js): bản sao qua file tạm có kiểm tra toàn vẹn; ghi đè có bản dự phòng nhất quán đã kiểm tra; chỉ lưu đường dẫn mới
   * sau khi mở và dùng được cơ sở dữ liệu mới; lỗi ở bước nào cũng hoàn tác và giữ phiên làm việc cũ. Trong lúc đổi, mọi thao tác lưu chờ rồi chạy trên cơ sở dữ liệu mới. */
  const vi = d => d ? new Date(d).toLocaleString('vi-VN') : 'không rõ';
  const describeDb = i => (i.counts && i.counts.owners != null ? i.counts.owners + ' chủ rừng, ' + (i.counts.forests || 0) + ' lô rừng · ' : '') + 'cấu trúc v' + i.version + ' · sửa lần cuối ' + vi(i.mtime);
  ipcChung.handle('settings:setData', async (e, reset) => {
    if (chinh.relocating) return {ok: false, error: 'Đang đổi thư mục dữ liệu, vui lòng đợi xong.'};
    let done; chinh.relocating = new Promise(r => { done = r; });
    try {
      if (!chinh.store) throw new Error(chinh.NO_STORE());
      if (chinh.loc.lockedByEnv) throw new Error('Vị trí dữ liệu đang được cố định bởi biến môi trường HAKQN_DB; không đổi được trong ứng dụng.');
      const userDir = app.getPath('userData');
      let dir = chinh.loc.defaultDataDir;
      if (!reset) { dir = await ipcChung.pickFolder('Chọn thư mục lưu dữ liệu'); if (!dir) return {ok: true, canceled: true}; }
      dir = Settings.checkFolder(dir);
      const target = path.join(dir, Settings.DB_NAME);
      if (path.resolve(target) === path.resolve(chinh.loc.dbFile)) return {ok: true, same: true, settings: ipcChung.setView()};
      /* Chạy thử trước khi chép/ghi đè: thư mục đích đã là của công ty khác trong danh sách thì từ chối ngay (nếu không, "Ghi đè" sẽ thay dữ liệu công ty đó). */
      { const kt = chinh.chayThuThuMucDuLieu(userDir, reset ? '' : dir); if (kt) return kt; }
      let choice;
      if (fs.existsSync(target)) {
        if (chinh.congTyDangDung && chinh.license?.valid && !chinh.license.trangThai.bypass) {
          const ds = DsCongTy.docDs(userDir), item = DsCongTy.tim(ds, chinh.congTyDangDung);
          if (ds.loi || ds.hong || !item) throw Error('Không xác minh được hồ sơ công ty.');
          DsCongTy.kiemTraDatabaseId(item, CongTyGp.docDuLieu(target));
        }
        const insp = DM.inspect(target, SCHEMA_VERSION);
        choice = process.env.HAKQN_PICK_CHOICE;
        if (!choice) {
          const canUse = insp.ok, canOver = insp.ok || insp.code === 'NEWER_VERSION';
          if (!canUse && !canOver) return {ok: false, code: insp.code, error: 'Thư mục này đã có file ' + Settings.DB_NAME + ' nhưng không dùng được và cũng không thể ghi đè an toàn: ' + insp.error + ' Hãy di chuyển hoặc xóa file đó thủ công, hoặc chọn thư mục khác.'};
          const buttons = [...(canUse ? ['Dùng dữ liệu có sẵn'] : []), 'Ghi đè bằng dữ liệu đang dùng', 'Hủy'];
          const m = await dialog.showMessageBox(chinh.win, {type: 'question', title: chinh.TITLE, message: 'Thư mục này đã có dữ liệu HAKQN.',
            detail: target + '\nĐích: ' + (insp.ok ? describeDb(insp) : insp.error) + '\nĐang dùng: ' + describeDb(DM.inspect(chinh.store.file, SCHEMA_VERSION)) + '\n\n' + (canUse ? 'Dùng dữ liệu có sẵn: chuyển sang bản ở thư mục đó, không sao chép gì.\n' : '') + 'Ghi đè: thay bằng dữ liệu đang dùng; bản có sẵn ở đích được sao lưu nhất quán (kèm giao dịch còn trong WAL) vào thư mục sao lưu và kiểm tra mở được trước khi thay.', buttons, defaultId: buttons.length - 1, cancelId: buttons.length - 1});
          const label = buttons[m.response];
          choice = label === 'Dùng dữ liệu có sẵn' ? 'use' : label.startsWith('Ghi đè') ? 'overwrite' : null;
        }
        if (!choice) return {ok: true, canceled: true};
      }
      const failAt = process.env.HAKQN_TEST_FAIL_STEP, delay = +process.env.HAKQN_RELOC_DELAY_MS || 0;
      const hooks = {step: async n => { if (delay && n === 'after-tmp') await new Promise(r => setTimeout(r, delay)); if (failAt === n) throw new Error('Lỗi giả lập tại bước ' + n); }};
      const prev = Settings.load(userDir), want = reset ? '' : dir;
      const backupDirFor = d => chinh.loc.customBackup ? chinh.loc.backupDir : path.join(d, 'backups');
      const res = await DM.relocate({srcDb: chinh.store.db, srcFile: chinh.store.file, destDir: dir, choice, backupDir: chinh.loc.customBackup ? chinh.loc.backupDir : path.join(chinh.loc.dataDir, 'backups'), supportedVersion: SCHEMA_VERSION,
        openNew: f => { const st = new Store(f, {log: chinh.log, backupDir: backupDirFor(dir)}); const lech = chinh.lechCongTyCuaStore(st); if (lech) { try { st.db.close(); } catch (e) { /* đã đóng */ } throw new Error(lech); } return st; },
        commitConfig: () => { Settings.save(userDir, {...Settings.load(userDir), dataDir: want}); if ((Settings.load(userDir).dataDir || '') !== want) throw new Error('cấu hình không được ghi'); },
        hooks, log: chinh.log});
      // chuyển phiên làm việc sang cơ sở dữ liệu mới; lỗi ở đây thì trả cấu hình về như cũ
      const old = chinh.store, from = chinh.loc.dbFile;
      try {
        chinh.store = res.newStore; chinh.autoBkRev = null; chinh.loc = Settings.resolve(userDir, process.env); chinh.store.backupDir = chinh.loc.backupDir; chinh.lookup = new Lookup(chinh.store); chinh.dataIssue = null;
        try { chinh.ganCongTyVaoDuLieu(chinh.store); } catch (e) { chinh.log('ERROR', 'Không ghi được công ty từ giấy phép: ' + e.message); }
      } catch (er) {
        try { Settings.save(userDir, prev); } catch (e2) { chinh.log('ERROR', 'Không trả được cấu hình: ' + e2.message); }
        try { res.newStore.db.close(); } catch (e3) { /* bỏ qua */ }
        chinh.store = old; chinh.loc = Settings.resolve(userDir, process.env); chinh.lookup = new Lookup(chinh.store);
        throw new Error('Không chuyển được phiên làm việc sang cơ sở dữ liệu mới: ' + er.message + '. Vẫn dùng vị trí cũ.');
      }
      try { old.db.close(); } catch (er) { /* đã đóng */ }
      chinh.log('INFO', 'Đổi thư mục dữ liệu (' + res.choice + ')');
      /* Đã chuyển xong và cấu hình đã ghi: cập nhật thư mục của công ty đang dùng trong companies.json (không có danh sách = máy một công ty cũ: bỏ qua).
       * Lỗi ghi danh sách không hoàn tác việc chuyển; báo người dùng để chọn lại thư mục ở màn chọn công ty. */
      const canhBaoDs = chinh.ghiThuMucDuLieuVaoDs(userDir, want);
      chinh.notice = 'Đã chuyển dữ liệu sang ' + chinh.loc.dbFile + (res.choice === 'use' ? ' (dùng dữ liệu có sẵn ở đó)' : ' (đã sao chép và kiểm tra)') + '. Bản cũ vẫn còn ở ' + from + ', xóa tay khi chắc chắn không cần.' + (res.backupFile ? ' Bản dự phòng của dữ liệu đã có ở đích: ' + res.backupFile + '.' : '') + (canhBaoDs ? ' CHÚ Ý: ' + canhBaoDs : '');
      setTimeout(() => { if (chinh.win && !chinh.win.isDestroyed()) chinh.win.webContents.reload(); }, 150);   // trả kết quả về renderer trước, rồi tải lại từ cơ sở dữ liệu mới
      return {ok: true, choice: res.choice, from, backupFile: res.backupFile || null, settings: ipcChung.setView()};
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message, code: err.code, rolledBack: err.rolledBack !== false, settings: (() => { try { return ipcChung.setView(); } catch (e) { return null; } })()}; }
    finally { chinh.relocating = null; done(); }
  });
  /* Ổ hoặc thư mục dữ liệu đã cấu hình không truy cập được: thử lại / chọn cơ sở dữ liệu khác / (xác nhận) dùng vị trí mặc định. Cấu hình cũ giữ nguyên cho đến khi người dùng chọn đổi. */
  ipcChung.handle('data:status', () => ({ok: true, unavailable: !chinh.store, issue: chinh.dataIssue}));
  ipcChung.handle('data:retry', () => { if (chinh.store) return {ok: true}; const ok = chinh.openStore(); if (ok) setTimeout(() => { if (chinh.win && !chinh.win.isDestroyed()) chinh.win.webContents.reload(); }, 150); return {ok, unavailable: !ok, issue: chinh.dataIssue}; });
  ipcChung.handle('data:pickOther', async () => {
    try {
      const userDir = app.getPath('userData'), dir = await ipcChung.pickFolder('Chọn thư mục chứa cơ sở dữ liệu HAKQN (file ' + Settings.DB_NAME + ')');
      if (!dir) return {ok: true, canceled: true};
      const insp = DM.inspect(path.join(dir, Settings.DB_NAME), SCHEMA_VERSION);
      if (!insp.ok) return {ok: false, error: 'Thư mục đó không dùng được: ' + (insp.code === 'MISSING' ? 'không có file ' + Settings.DB_NAME + ' trong thư mục.' : insp.error)};
      { const kt = chinh.chayThuThuMucDuLieu(userDir, dir); if (kt) return kt; }   // thư mục của công ty khác trong danh sách: từ chối trước khi đổi gì
      const prev = Settings.load(userDir);
      Settings.save(userDir, {...prev, dataDir: dir});
      if (!chinh.openStore()) { const why = chinh.dataIssue; Settings.save(userDir, prev); chinh.openStore(); return {ok: false, error: 'Không mở được cơ sở dữ liệu đã chọn: ' + (why && why.reason) + '. Cấu hình cũ được giữ nguyên.', issue: chinh.dataIssue}; }
      { const cb = chinh.ghiThuMucDuLieuVaoDs(userDir, dir); if (cb) chinh.notice = 'CHÚ Ý: ' + cb; }   // companies.json theo thư mục mới (không thì lần đổi công ty sau trả về thư mục cũ)
      setTimeout(() => { if (chinh.win && !chinh.win.isDestroyed()) chinh.win.webContents.reload(); }, 150);
      return {ok: true, settings: ipcChung.setView()};
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
  ipcChung.handle('data:useDefault', async () => {
    try {
      const userDir = app.getPath('userData'), defFile = path.join(userDir, Settings.DB_NAME), exists = fs.existsSync(defFile), insp = exists ? DM.inspect(defFile, SCHEMA_VERSION) : null;
      { const kt = chinh.chayThuThuMucDuLieu(userDir, ''); if (kt) return kt; }   // thư mục mặc định đã là của công ty khác trong danh sách: từ chối trước khi đổi gì
      let okc = process.env.HAKQN_CONFIRM_DEFAULT === '1';
      if (!okc) {
        const m = await dialog.showMessageBox(chinh.win, {type: 'warning', title: chinh.TITLE, message: 'Dùng cơ sở dữ liệu ở vị trí mặc định?',
          detail: 'Vị trí mặc định: ' + defFile + '\n' + (exists ? (insp.ok ? 'Đã có dữ liệu: ' + describeDb(insp) + '. Đây có thể là bản cũ hoặc khác với dữ liệu ở ổ chính.' : 'Đã có file nhưng không dùng được: ' + insp.error) : 'Chưa có file: sẽ tạo cơ sở dữ liệu trống.') +
            '\n\nĐường dẫn đang cấu hình (' + ((chinh.dataIssue && chinh.dataIssue.dir) || '') + ') sẽ không còn được dùng. Dữ liệu ở đó không bị xóa.', buttons: ['Dùng vị trí mặc định', 'Hủy'], defaultId: 1, cancelId: 1});
        okc = m.response === 0;
      }
      if (!okc) return {ok: true, canceled: true};
      const prev = Settings.load(userDir);
      Settings.save(userDir, {...prev, dataDir: ''});
      if (!chinh.openStore()) { const why = chinh.dataIssue; Settings.save(userDir, prev); chinh.openStore(); return {ok: false, error: 'Không mở được cơ sở dữ liệu mặc định: ' + (why && why.reason) + '. Cấu hình cũ được giữ nguyên.', issue: chinh.dataIssue}; }
      { const cb = chinh.ghiThuMucDuLieuVaoDs(userDir, ''); if (cb) chinh.notice = 'CHÚ Ý: ' + cb; }
      setTimeout(() => { if (chinh.win && !chinh.win.isDestroyed()) chinh.win.webContents.reload(); }, 150);
      return {ok: true};
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message}; }
  });
};
