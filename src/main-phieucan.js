'use strict';
/* CỬA SỔ CÔNG CỤ IN PHIẾU CÂN — CSP file://, mở cửa sổ (chặn mở cửa sổ mới và điều hướng), nạp dữ liệu. Tách từ src/main.js, hành vi không đổi. */
const path = require('path');
const {app, session, net, BrowserWindow} = require('electron');
const fs = require('fs');
module.exports = function taoPhieuCan(chinh) {
/* CSP cho cửa sổ in phiếu cân: renderer/PhieuCan.html được giữ NGUYÊN BẢN, chỉ thay khối thư viện SheetJS (kiểm thử mã băm tests/phieucan.sha256 và tests/phieucan-sheetjs.test.js) nên không chèn thẻ meta;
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

const pcRows = rows => Array.isArray(rows) ? rows.map(r => Array.isArray(r) ? r.slice(0, 40).map(v => (typeof v === 'number' || typeof v === 'string') ? v : '') : []) : [];
const pcCompany = company => company && typeof company === 'object' ? Object.fromEntries(['coName', 'coAddr', 'coPhone', 'coFax', 'place'].map(k => [k, typeof company[k] === 'string' ? company[k] : ''])) : {};
async function openPhieuCan(rows, company) {
  const list = pcRows(Array.isArray(rows) ? rows.slice(0, 5001) : []);
  if (!chinh.pcWin || chinh.pcWin.isDestroyed()) {
    chinh.pcWin = new BrowserWindow({width: 1280, height: 860, minWidth: 900, minHeight: 600, title: 'In phiếu cân', autoHideMenuBar: true, backgroundColor: '#f5f2ec',
      webPreferences: {contextIsolation: true, nodeIntegration: false, sandbox: true}});
    chinh.pcWin.webContents.setWindowOpenHandler(() => ({action: 'deny'})); chinh.pcWin.webContents.on('will-navigate', ev => ev.preventDefault());   // như win và pw: không điều hướng khỏi trang in
    chinh.pcWin.on('closed', () => { chinh.pcWin = null; });
  } else { if (chinh.pcWin.isMinimized()) chinh.pcWin.restore(); chinh.pcWin.focus(); }
  const w = chinh.pcWin;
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
  return {PC_FRAME_URL, installFileCsp, openPhieuCan, pcCompany, pcRows};
};
