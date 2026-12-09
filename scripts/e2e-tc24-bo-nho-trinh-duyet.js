'use strict';
/* TC-24 — Bộ nhớ trình duyệt / tệp tạm / bản nháp theo công ty, trên APP THẬT (Electron, mã nguồn).
 * Công ty A ghi hồ sơ và bản nháp mang CHUỖI ĐÁNH DẤU ngẫu nhiên. Sau phiên A:
 *  • quét toàn bộ thư mục lưu trữ Chromium trong userData (Local Storage, Session Storage, IndexedDB, Cache, Code Cache,
 *    blob_storage, WebStorage, Shared Dictionary…) và tệp tạm mới trong thư mục temp: KHÔNG có chuỗi đánh dấu (UTF-8 và UTF-16LE);
 *  • localStorage/sessionStorage/IndexedDB/Cache Storage của renderer chỉ chứa khóa giao diện cho phép;
 *  • mở công ty B: loadSync/draft.read/owners.list không trả dữ liệu A, renderer B không thấy chuỗi đánh dấu.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc24-bo-nho-trinh-duyet.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc24-'));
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


const TOKEN = 'TC24ZQX' + crypto.randomBytes(6).toString('hex').toUpperCase();
const CHO_PHEP_KEY = /^(hskt\.(theme|skin)|hakTheme|hakqn\.huongDan\.an|hak\.sf\.|hakqn\.lk\.|lk\.|sf\.)/;
function quet(dir, needles, out = [], depth = 0) {
  let ents = []; try { ents = fs.readdirSync(dir, {withFileTypes: true}); } catch (e) { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth < 8) quet(p, needles, out, depth + 1); continue; }
    if (!e.isFile()) continue;
    let st; try { st = fs.statSync(p); } catch (_) { continue; }
    if (st.size > 64 * 1024 * 1024) continue;
    let b; try { b = fs.readFileSync(p); } catch (_) { continue; }
    if (needles.some(n => b.includes(n))) out.push(p);
  }
  return out;
}
const NEEDLES = [Buffer.from(TOKEN, 'utf8'), Buffer.from(TOKEN, 'utf16le')];
const KHO_CHROMIUM = ['Local Storage', 'Session Storage', 'IndexedDB', 'Cache', 'Code Cache', 'GPUCache', 'blob_storage', 'WebStorage', 'Service Worker', 'Shared Dictionary', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Partitions'];
const trinhDuyet = w => w.evaluate(async () => {
  const ls = {}, ss = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = localStorage.getItem(k); }
  for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); ss[k] = sessionStorage.getItem(k); }
  let idb = []; try { idb = (await indexedDB.databases()).map(d => d.name); } catch (e) { idb = ['ERR ' + e.message]; }
  let cs = []; try { cs = await caches.keys(); } catch (e) { cs = []; }
  return {ls, ss, idb, cs};
});

(async () => {
  const errs = [], t0 = Date.now();
  const tmp0 = new Set(fs.readdirSync(os.tmpdir()));
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1'), D2 = path.join(base, 'D2');
  fs.mkdirSync(D1, {recursive: true}); fs.mkdirSync(D2, {recursive: true});
  let app = await launch(ud, {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1); await khung(w);
  await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn');
  await loginCompany(w, true);
  ok('chuẩn bị: tạo Install Admin', (await w.evaluate(x => window.hak.installAdmin.create(x), install)).ok);

  // ---- Phiên A: ghi hồ sơ + bản nháp mang chuỗi đánh dấu, hiển thị lại trên giao diện ----
  const ghi = await w.evaluate(async token => {
    const cur = window.hak.loadSync();
    const db = cur.db || {v: 2, rs: {}};
    db.rs = db.rs || {};
    db.rs.o_tc24 = {id: 'o_tc24', info: {ten: token, ma: 'CR-' + token, cccd: '001090000024'}, forests: {}};
    const s = await window.hak.save(db);
    const d = window.hak.draft.write(JSON.stringify({at: new Date().toISOString(), congTy: '4001234567', lots: {x: token}, stages: {}}));
    return {save: s, draft: d};
  }, TOKEN);
  ok('A: ghi hồ sơ và bản nháp có chuỗi đánh dấu', ghi.save && ghi.save.ok !== false && ghi.draft && ghi.draft.ok, JSON.stringify(ghi).slice(0, 200));
  await w.reload(); await w.waitForSelector('#side', {timeout: 30000}).catch(() => {});
  if (!(await w.$('#side'))) await loginCompany(w, false);
  await sleep(1500);
  const hienA = await w.evaluate(t => document.body.innerText.includes(t) || JSON.stringify(window.hak.loadSync().db || {}).includes(t), TOKEN);
  ok('A: dữ liệu có chuỗi đánh dấu được đọc lại trong phiên A (đối chứng dương)', hienA);
  const bdA = await trinhDuyet(w);
  ok('A: localStorage/sessionStorage không chứa chuỗi đánh dấu', !JSON.stringify(bdA.ls).includes(TOKEN) && !JSON.stringify(bdA.ss).includes(TOKEN), JSON.stringify(bdA).slice(0, 300));
  ok('A: localStorage chỉ có khóa giao diện cho phép', Object.keys(bdA.ls).every(k => CHO_PHEP_KEY.test(k)), JSON.stringify(Object.keys(bdA.ls)));
  ok('A: không dùng IndexedDB / Cache Storage', bdA.idb.length === 0 && bdA.cs.length === 0, JSON.stringify({idb: bdA.idb, cs: bdA.cs}));
  await app.evaluate(({BrowserWindow}) => { for (const b of BrowserWindow.getAllWindows()) b.webContents.session.flushStorageData(); });
  await sleep(600);
  await app.close();

  // ---- Quét đĩa sau phiên A ----
  const roChromium = KHO_CHROMIUM.flatMap(d => quet(path.join(ud, d), NEEDLES));
  ok('đĩa: thư mục lưu trữ Chromium trong userData không chứa chuỗi đánh dấu', roChromium.length === 0, roChromium.join(', '));
  const daQuet = KHO_CHROMIUM.filter(d => fs.existsSync(path.join(ud, d)));
  ok('đĩa: đã quét thư mục lưu trữ Chromium thật (có ít nhất Local Storage)', daQuet.includes('Local Storage'), daQuet.join(','));
  const tmpMoi = fs.readdirSync(os.tmpdir()).filter(n => !tmp0.has(n) && !path.join(os.tmpdir(), n).startsWith(base));
  const roTmp = tmpMoi.flatMap(n => quet(path.join(os.tmpdir(), n), NEEDLES)).concat(tmpMoi.filter(n => { const p = path.join(os.tmpdir(), n); try { return fs.statSync(p).isFile() && NEEDLES.some(x => fs.readFileSync(p).includes(x)); } catch (_) { return false; } }));
  ok('đĩa: tệp tạm mới trong thư mục temp không chứa chuỗi đánh dấu', roTmp.length === 0, roTmp.join(', '));
  const ngoaiDb = quet(ud, NEEDLES).filter(p => !/\.sqlite|backups|company-accounts|drafts?[\\/]/i.test(p));
  ok('đĩa: ngoài file dữ liệu/sao lưu/bản nháp theo công ty, userData không chứa chuỗi đánh dấu', ngoaiDb.length === 0, ngoaiDb.join(', '));

  const thayO = quet(D1, NEEDLES);
  ok('đối chứng bộ quét: tìm thấy chuỗi đánh dấu trong dữ liệu của A (thư mục dữ liệu A)', thayO.length > 0, 'không tìm thấy — bộ quét không hoạt động');
  // ---- Phiên B: thêm công ty B, mở B ----
  app = await launch(ud, {HAKQN_PICK_DIR: D2}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await manChon(w);
  const bdChon = await trinhDuyet(w);
  ok('màn chọn công ty: bộ nhớ trình duyệt không có chuỗi đánh dấu', !JSON.stringify(bdChon).includes(TOKEN));
  await themB(w);
  await loginCompany(w, true);
  const b = await w.evaluate(() => ({load: window.hak.loadSync(), draft: window.hak.draft.read(), owners: null}));
  const ownersB = await w.evaluate(() => window.hak.owners.list());
  ok('B: loadSync không có hồ sơ A', b.load.ok && !JSON.stringify(b.load.db || {}).includes(TOKEN), JSON.stringify(b.load).slice(0, 200));
  ok('B: bản nháp của B không mang bản nháp A', !JSON.stringify(b.draft || {}).includes(TOKEN), JSON.stringify(b.draft).slice(0, 200));
  ok('B: owners.list không có hồ sơ A', ownersB.ok && !JSON.stringify(ownersB).includes(TOKEN), JSON.stringify(ownersB).slice(0, 200));
  const bdB = await trinhDuyet(w);
  ok('B: renderer (localStorage/sessionStorage/IndexedDB/Cache/DOM) không thấy chuỗi đánh dấu', !JSON.stringify(bdB).includes(TOKEN) && !(await w.evaluate(t => document.documentElement.outerHTML.includes(t), TOKEN)));
  await app.close();
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
