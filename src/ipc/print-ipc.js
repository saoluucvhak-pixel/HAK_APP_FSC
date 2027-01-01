'use strict';
/* KÊNH IN — print:html (cửa sổ in, CSP), phieucan:open/nhung (công cụ in phiếu cân), app:openData. */
/* Tách từ registerIpc() của src/main.js; tên kênh, fromMainFrame và kiểm quyền giữ nguyên. */
const CongTyGp = require('../congtygp');
const path = require('path');
const {app, BrowserWindow, shell} = require('electron');
const fs = require('fs');
module.exports = function dangKyPrintIpc(chinh, ipcChung) {
  /* Mỗi tài liệu in có thư mục tạm riêng trong phạm vi công ty, SQLite và tài khoản.
   * Chromium chỉ cần CSS nội tuyến và ảnh tự chứa trong các biểu mẫu in. */
  const openedPrintScopes = new Set();
  const printCsp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">`;
  ipcChung.handle('print:html', async (e, html, ten) => {
    let pw = null, jobDir = '';
    const current = chinh.workspaceSession();
    if (!current()) return {ok: false, code: 'SESSION_CHANGED', error: 'Chưa mở phiên in báo cáo.'};
    try {
      if (typeof html !== 'string' || !html || html.length > 50 * 1024 * 1024) throw new Error('Nội dung in không hợp lệ.');
      const safe = String(ten || 'ban-in').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 80) || 'ban-in';
      const binding = CongTyGp.docTuDb(chinh.store.db);
      const principal = chinh.memberSession ? ['member', chinh.memberSession.user] :
        chinh.localAccount.mode === 'account' ? ['owner', chinh.localAccount.record.user] : ['single'];
      const identity = [chinh.LICENSE_PRODUCT, chinh.accountScope, binding.databaseId || chinh.store.writerLease?.target || chinh.store.file, principal];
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
      if (!current()) return chinh.lookupSessionChanged();
      const pdfDir = process.env.HAKQN_PRINT_DIR;
      if (pdfDir) {
        const pdf = await pw.webContents.printToPDF({printBackground: true, pageSize: 'A4'});
        if (!current()) return chinh.lookupSessionChanged();
        fs.mkdirSync(pdfDir, {recursive: true});
        const dest = path.join(pdfDir, safe + '.pdf');
        fs.writeFileSync(dest, pdf);
        return {ok: true, file: dest};
      }
      const r = await new Promise(res => pw.webContents.print({silent: false, printBackground: true}, (success, reason) => res({success, reason})));
      if (!r.success && /cancel/i.test(r.reason || '')) return {ok: false, canceled: true};
      return r.success ? {ok: true} : {ok: false, error: r.reason || 'máy in không nhận lệnh'};
    } catch (err) { chinh.log('ERROR', 'in: ' + err.message); return {ok: false, error: err.message}; }
    finally {
      // Trên Windows phải đóng cửa sổ trước khi xóa tài liệu tạm.
      try { if (pw && !pw.isDestroyed()) { const dong = new Promise(res => { pw.once('closed', res); setTimeout(res, 3000); }); pw.destroy(); await dong; } } catch (_) { /* đã đóng */ }
      try { if (jobDir) fs.rmSync(jobDir, {recursive: true, force: true, maxRetries: 20, retryDelay: 100}); }
      catch (err) { chinh.log('WARN', 'in: chưa xóa được thư mục tạm của tác vụ in: ' + err.message); }
    }
  });

  ipcChung.handle('phieucan:open', async (e, rows, company) => { try { await chinh.openPhieuCan(rows, company); return {ok: true}; } catch (err) { chinh.log('ERROR', 'phieucan: ' + err.message); return {ok: false, error: err.message}; } });
  ipcChung.handle('phieucan:nhung', async (e, rows, company, dark, opts) => {
    try {
      const frame = e.sender.mainFrame.frames.find(f => f.name === 'phieuCanNhung' && f.url === chinh.PC_FRAME_URL);
      if (!frame) throw new Error('Chưa tải công cụ in phiếu cân');
      const {injectEmbedded} = require('../phieucan');
      const result = await frame.executeJavaScript(injectEmbedded(chinh.pcRows(rows), chinh.pcCompany(company), dark === true, {ghiChu: !!(opts && opts.ghiChu === true)}));
      if (result !== true) throw new Error(String(result));
      return {ok: true};
    } catch (err) { return {ok: false, error: err.message}; }
  });
  ipcChung.handle('app:openData', () => { shell.showItemInFolder(chinh.loc.dbFile); return {ok: true}; });
};
