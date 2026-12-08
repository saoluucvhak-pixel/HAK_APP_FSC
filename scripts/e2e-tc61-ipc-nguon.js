'use strict';
/* TC-61 / TC-09 — IPC gọi từ nguồn sai, iframe, phiên cũ hoặc đang drain, trên APP THẬT (Electron, mã nguồn).
 *  • iframe thật trong cửa sổ chính: không có window.hak / require / process; iframe trỏ ra ngoài bị chặn điều hướng.
 *  • Gọi đúng handler ipcMain thật của app với sự kiện mang nguồn sai (khung con, khung giả cùng routingId, không có khung,
 *    webContents khác): bị từ chối "Nguồn IPC không hợp lệ" trước mọi kiểm tra quyền, kể cả khi phiên đang mở; kênh đồng bộ cũng vậy.
 *    Đối chứng: cùng đường gọi với khung chính thật được phục vụ.
 *  • Đang drain (đổi công ty chờ tác vụ treo — biến thử TC-43): kênh nghiệp vụ trả DANG_BAN, không ghi.
 *  • Phiên cũ: sau khi đóng hồ sơ, ở màn chọn công ty mọi kênh nghiệp vụ bị khóa.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc61-ipc-nguon.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc61-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
const CT2 = {TenCty: 'CÔNG TY TNHH LÂM SẢN ĐÀ NẴNG', DiaChi: 'Đà Nẵng', MST: '0309999999', SDT: ''};
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const launch = (ud, e = {}) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_RELAUNCH: 'manual', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, ...e}});
const layMa = async w => { await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000}); return w.inputValue('#requestCode'); };
const guiGiayPhep = async (w, cfg) => {
  const wire = await layMa(w);
  await w.fill('#replyCode', maPhanHoi(wire, KHOA));
  await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFileGoc(wire, KHOA, {config: cfg})});
  await w.click('#activateBtn');
};
const khung = async w => { await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000}); return w.innerText('#taoPanel'); };
const admin = {user: 'company-test-admin', password: 'Company-Test-2026!', confirm: 'Company-Test-2026!'};
const install = {user: 'install-test-admin', password: 'Install-Test-2026!', confirm: 'Install-Test-2026!'};
const loginCompany = async (w, setup) => {
  await w.waitForSelector('#accountForm:visible', {timeout: 30000});
  await w.fill('#accountUser', admin.user);
  await w.fill('#accountPassword', admin.password);
  if (setup) await w.fill('#accountConfirm', admin.confirm);
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side', {timeout: 30000});
};
const manChon = async w => { await w.waitForSelector('#dsCongTy .muc', {timeout: 30000}); await w.waitForFunction(() => !document.querySelector('#dsCongTy').dataset.dangTai, null, {timeout: 30000}); };
const loginInstall = async w => {
  const r = await w.evaluate(x => window.hak.installAdmin.login(x), install);
  if (!r.ok) throw Error('Install Admin: ' + JSON.stringify(r));
  await w.reload(); await manChon(w);
  await w.waitForSelector('#themBtn:not([disabled])', {timeout: 30000});
};
const themB = async (w, treo) => {
  await loginInstall(w);
  await w.click('#themBtn'); await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2);
  const k = await khung(w);
  if (!k.includes('0309999999')) throw Error('Không hiện khung tạo dữ liệu B: ' + k.slice(0, 200));
  await w.click('#chonThuMucBtn'); await sleep(500);
  // Tiến trình chính treo giữa lúc xử lý: không chờ cú bấm hoàn tất (Playwright chờ trình duyệt xác nhận input).
  if (treo) { w.click('#taoBtn').catch(() => {}); } else await w.click('#taoBtn');
};
const doc = f => { try { return fs.readFileSync(f); } catch (e) { return null; } };
const bang = (a, b) => (a === null && b === null) || (!!a && !!b && a.equals(b));


const IPC = (app, channel, kind, args = []) => app.evaluate(async ({ipcMain, BrowserWindow, webContents}, {channel, kind, args}) => {
  const win = BrowserWindow.getAllWindows().find(b => !b.isDestroyed() && b.webContents.getURL().includes('renderer/'));
  if (!win) return {err: 'no-window'};
  let ev;
  if (kind === 'main') ev = {sender: win.webContents, senderFrame: win.webContents.mainFrame};
  else if (kind === 'subframe') ev = {sender: win.webContents, senderFrame: win.webContents.mainFrame.frames[0] || {routingId: -1, url: 'about:srcdoc'}};
  else if (kind === 'fakeframe') ev = {sender: win.webContents, senderFrame: {routingId: win.webContents.mainFrame.routingId, url: win.webContents.mainFrame.url}};
  else if (kind === 'noframe') ev = {sender: win.webContents, senderFrame: null};
  else if (kind === 'otherwc') {
    const other = webContents.getAllWebContents().find(w => w !== win.webContents && !w.isDestroyed());
    ev = {sender: other || {id: -1}, senderFrame: other ? other.mainFrame : null};
  }
  const h = ipcMain._invokeHandlers && ipcMain._invokeHandlers.get(channel);
  if (h) return {kind: 'invoke', r: await h(ev, ...args)};
  const ls = ipcMain.listeners(channel);
  if (!ls.length) return {err: 'no-handler ' + channel};
  ev.returnValue = undefined; ls[0](ev, ...args); return {kind: 'sync', r: ev.returnValue};
}, {channel, kind, args});
const KHONG_HOP_LE = x => x && x.r && x.r.ok === false && /Nguồn IPC không hợp lệ/.test(x.r.error || '');

(async () => {
  const errs = [];
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1');
  fs.mkdirSync(D1, {recursive: true});
  let app = await launch(ud, {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1); await khung(w);
  await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn');
  await loginCompany(w, true);
  ok('chuẩn bị: vào hồ sơ công ty A', (await w.evaluate(() => window.hak.owners.list())).ok === true);

  // ---- Đối chứng: gọi đúng handler thật với khung chính → được phục vụ (chứng minh đường thử chạm handler thật) ----
  const goc = await IPC(app, 'owners:list', 'main');
  ok('đối chứng: handler owners:list với khung chính trả ok', goc.kind === 'invoke' && goc.r && goc.r.ok === true, JSON.stringify(goc).slice(0, 200));
  const gocSync = await IPC(app, 'db:load', 'main');
  ok('đối chứng: kênh đồng bộ db:load với khung chính trả ok', gocSync.kind === 'sync' && gocSync.r && gocSync.r.ok === true, JSON.stringify(gocSync).slice(0, 120));

  // ---- TC-61: iframe thật trong cửa sổ chính không có cầu nối hak / require ----
  const ifr = await w.evaluate(async () => {
    const f = document.createElement('iframe'); f.srcdoc = '<p>x</p>'; document.body.appendChild(f);
    await new Promise(r => f.onload = r);
    const cw = f.contentWindow;
    const res = {hak: typeof cw.hak, require: typeof cw.require, process: typeof cw.process, ipc: typeof cw.ipcRenderer};
    f.remove(); return res;
  });
  ok('TC-61: iframe trong cửa sổ chính không có window.hak/require/process/ipcRenderer', ifr.hak === 'undefined' && ifr.require === 'undefined' && ifr.process === 'undefined' && ifr.ipc === 'undefined', JSON.stringify(ifr));
  const nav = await w.evaluate(async () => {
    const f = document.createElement('iframe'); f.src = 'https://example.invalid/'; document.body.appendChild(f);
    await new Promise(r => setTimeout(r, 1500)); let u = ''; try { u = f.contentWindow.location.href; } catch (e) { u = 'cross-origin'; }
    f.remove(); return u;
  });
  ok('TC-61: iframe trỏ ra ngoài bị chặn điều hướng (will-frame-navigate)', nav !== 'cross-origin' && !/example\.invalid/.test(nav), nav);

  // ---- TC-61/TC-09: nguồn IPC sai bị từ chối trước mọi kiểm tra khác, kể cả khi phiên đang mở ----
  for (const kind of ['subframe', 'fakeframe', 'noframe', 'otherwc']) {
    for (const ch of ['owners:list', 'db:save', 'bk:restore', 'congty:doi', 'install:status', 'account:resetRequest']) {
      const r = await IPC(app, ch, kind, ch === 'db:save' ? [{v: 2, rs: {}}] : []);
      ok('TC-61: ' + ch + ' từ nguồn ' + kind + ' → "Nguồn IPC không hợp lệ"', KHONG_HOP_LE(r), JSON.stringify(r).slice(0, 200));
    }
    const s = await IPC(app, 'db:load', kind);
    ok('TC-61: kênh đồng bộ db:load từ nguồn ' + kind + ' → từ chối, không trả dữ liệu', KHONG_HOP_LE(s) && !s.r.db, JSON.stringify(s).slice(0, 160));
  }
  ok('TC-61: sau các lần gọi sai nguồn, dữ liệu A không đổi (db:save giả không ghi)', JSON.stringify((await w.evaluate(() => window.hak.loadSync())).db.rs) === JSON.stringify(gocSync.r.db.rs));

  // ---- TC-61: đang drain (đổi công ty, chờ tác vụ treo) → kênh nghiệp vụ trả DANG_BAN ----
  await app.evaluate(() => { process.env.HAKQN_TEST_AUTOBK_HANG_MS = '5000'; process.env.HAKQN_TEST_DOI_CHO_MS = '3000'; });
  const doiP = w.evaluate(() => window.hak.congTy.doi());
  await sleep(800);
  const trongDrain = {list: await IPC(app, 'owners:list', 'main'), save: await IPC(app, 'db:save', 'main', [{v: 2, rs: {}}]), load: await IPC(app, 'db:load', 'main')};
  const rDoi = await doiP;
  await app.evaluate(() => { delete process.env.HAKQN_TEST_AUTOBK_HANG_MS; delete process.env.HAKQN_TEST_DOI_CHO_MS; });
  ok('TC-61: đang drain: owners:list / db:save / db:load đều trả DANG_BAN, không ghi',
    ['list', 'save', 'load'].every(k => trongDrain[k].r && trongDrain[k].r.ok === false && trongDrain[k].r.code === 'DANG_BAN'), JSON.stringify(trongDrain).slice(0, 300));
  ok('TC-61: drain kết thúc DANG_BAN (tác vụ treo), dữ liệu A còn nguyên và dùng tiếp được', rDoi.code === 'DANG_BAN' && JSON.stringify((await w.evaluate(() => window.hak.loadSync())).db.rs) === JSON.stringify(gocSync.r.db.rs), JSON.stringify(rDoi));
  await sleep(2500);   // tác vụ treo giả lập kết thúc

  // ---- TC-61: phiên cũ — sau khi rời hồ sơ (đổi công ty xong, tiến trình mới ở màn chọn), mọi kênh nghiệp vụ bị khóa ----
  const p = app.process(); const exited = new Promise(r => p.once('exit', r));
  await w.evaluate(() => window.hak.congTy.doi()).catch(() => {});
  await exited;
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#dsCongTy .muc', {timeout: 30000});
  const cu = {list: await IPC(app, 'owners:list', 'main'), load: await IPC(app, 'db:load', 'main'), save: await IPC(app, 'db:save', 'main', [{v: 2, rs: {}}]), restore: await IPC(app, 'bk:restore', 'main')};
  ok('TC-61: ở màn chọn (phiên cũ đã đóng): owners:list/db:load/db:save/bk:restore bị từ chối, không trả dữ liệu',
    Object.values(cu).every(x => x.r && x.r.ok === false && !x.r.db), JSON.stringify(cu).slice(0, 300));
  await w.click('#dsCongTy .muc[data-mst="4001234567"]'); await w.click('#moBtn'); await loginCompany(w, false);
  ok('TC-61: đăng nhập lại A: dữ liệu nguyên vẹn', JSON.stringify((await w.evaluate(() => window.hak.loadSync())).db.rs) === JSON.stringify(gocSync.r.db.rs));
  await app.close();
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
