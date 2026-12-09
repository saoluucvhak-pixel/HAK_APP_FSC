'use strict';
/* KÊNH GOOGLE SHEETS VÀ TRA CỨU — lookup:*, google:*. */
/* Tách từ registerIpc() của src/main.js; tên kênh, fromMainFrame và kiểm quyền giữ nguyên. */
const {dialog, app} = require('electron');
const fs = require('fs');
const path = require('path');
const {checkQuery, cleanSearchOpts} = require('../lookup');
module.exports = function dangKyGoogleIpc(chinh, ipcChung) {
  ipcChung.handle('lookup:audit', () => chinh.wrap(() => ({audit: chinh.lookup.audit()}))());
  ipcChung.handle('lookup:status', () => chinh.wrap(() => ({...chinh.lookup.status(), sheetUrl: chinh.lookup.getMeta('sheetUrl') || chinh.DEFAULT_SHEET}))());
  ipcChung.handle('lookup:setSheet', chinh.afterReloc((e, link) => chinh.wrap(() => { if (!chinh.exportUrl(link)) throw new Error('Liên kết không phải Google Sheets'); chinh.lookup.setMeta('sheetUrl', link); return {}; })()));
  ipcChung.handle('lookup:sync', async () => { try { return await chinh.googleTask(chinh.syncSheets); } catch (e) { chinh.log('ERROR', e.message); return {ok: false, errors: [e.message]}; } });
  ipcChung.handle('lookup:importExcel', async (e, filePath) => {
    const current = chinh.workspaceSession();
    if (!current()) return chinh.lookupSessionChanged();
    try {
      let p = chinh.rendererPath(filePath);
      if (!p) {
        const r = await dialog.showOpenDialog(chinh.win, {title: 'Chọn file Excel tra cứu (HoSoKeo_QC.xlsx)', filters: [{name: 'Excel', extensions: ['xlsx', 'xlsm', 'xls']}], properties: ['openFile']});
        if (r.canceled || !r.filePaths[0]) return {ok: true, canceled: true};
        p = r.filePaths[0];
      }
      if (!current()) return chinh.lookupSessionChanged();
      return chinh.loadLookup(fs.readFileSync(p), 'excel', path.basename(p), 'excel:' + path.basename(p), current);
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, errors: [err.message]}; }
  });
  ipcChung.handle('lookup:confirmTabs', (e, choices) => {
    try {
      if (!chinh.lookup) throw new Error(chinh.NO_STORE());
      if (!chinh.pendingTabs) return {ok: false, errors: ['Không còn bản tải về đang chờ xác nhận tab. Hãy đồng bộ hoặc nhập file lại.']};
      const p = chinh.pendingTabs;
      if (!p.current()) { chinh.pendingTabs = null; return chinh.lookupSessionChanged(); }
      const r = chinh.lookup.load(p.buf, p.source, p.detail, {sheetKey: p.sheetKey, choices: choices || {}});
      if (r.ok) chinh.pendingTabs = null;           // thành công: đã kiểm tra cấu trúc và ghi nhớ ánh xạ
      return r;                                // lỗi (ví dụ chọn tab thiếu cột): giữ bản chờ để người dùng chọn lại
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, errors: [err.message]}; }
  });
  ipcChung.handle('lookup:template', () => { try { return {ok: true, file: 'HAK_Mau_TraCuu.xlsx', bytes: require('../lookup').buildTemplate(app.getVersion())}; } catch (err) { return {ok: false, error: err.message}; } });
  ipcChung.handle('lookup:cancelTabs', () => { chinh.pendingTabs = null; return {ok: true}; });
  ipcChung.handle('google:status', () => chinh.googleForWorkspace(chinh.workspaceSession())?.status() || {configured: false, signedIn: false});
  ipcChung.handle('google:login', () => chinh.googleTask(async auth => { try { return {ok: true, status: await auth.login()}; } catch (e) { chinh.log('ERROR', 'google login: ' + e.code); return {ok: false, code: e.code, error: e.message, status: auth.status()}; } }));
  ipcChung.handle('google:logout', () => {
    const auth = chinh.googleForWorkspace(chinh.workspaceSession());
    if (!auth) return chinh.lookupSessionChanged();
    chinh.googleLogoutEpoch++;
    if (chinh.pendingTabs?.source === 'google') chinh.pendingTabs = null;
    try {
      const status = auth.logout();
      auth.abort();
      chinh.gauth = null;
      return {ok: true, status};
    } catch (e) {
      // Do not rebuild the blocked instance and silently reload a retained token.
      chinh.log('WARN', 'google logout: ' + (e.code || 'unknown'));
      return {ok:false, code:e.code || 'token_storage', error:e.message, status:auth.status()};
    }
  });
  ipcChung.handle('lookup:search', (e, q, tab, opts) => checkQuery(q) || chinh.wrap(() => chinh.lookup.search(q || '', tab || '', cleanSearchOpts(opts)))());
  ipcChung.handle('lookup:candidates', (e, tab, row) => { try { return chinh.lookup.candidates(tab, row); } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message}; } });
  ipcChung.handle('lookup:build', (e, cccd, hd) => chinh.wrap(() => chinh.lookup.build(cccd, hd, ''))());
  /* PR D bước 3: chỉ đọc, KHÔNG nhận tham số từ giao diện (bỏ qua mọi đối số), chỉ trả số đếm theo danh sách trắng (src/chatluong.js) */
  ipcChung.handle('lookup:chatLuong', () => chinh.wrap(() => chinh.lookup.chatLuong())());
  ipcChung.handle('lookup:summaryHd', (e, list) => chinh.wrap(() => chinh.lookup.summaryHd(list))());
  ipcChung.handle('lookup:buildHd', (e, hd) => chinh.wrap(() => { if (typeof hd !== 'string' || !hd.trim() || hd.length > 64) return {ok: false, error: 'Mã hợp đồng không hợp lệ.'}; return chinh.lookup.build(hd); })());
};
