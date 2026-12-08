'use strict';
/* TC-04 / TC-05 / TC-47 — Giấy phép theo công ty với ĐỒNG HỒ GIẢ (không sleep), trên APP THẬT (Electron, mã nguồn).
 * Biến thử HAKQN_TEST_CLOCK_OFFSET_FILE (chỉ chạy từ mã nguồn, bản đóng gói xóa): giờ giấy phép = giờ máy + độ lệch trong tệp.
 *  • TC-05 (migration đồng hồ): bản cài chưa có license-clock.bin → kích hoạt lần đầu tạo đồng hồ, mốc ≥ giờ hiện tại.
 *  • TC-04 (mốc cảnh báo): A hết hạn sau 10 ngày, B sau 365 ngày: màn chọn hiện "Còn 10 ngày" (cảnh báo 15), +8 ngày → "Còn 2 ngày" (cảnh báo 3); B không cảnh báo.
 *  • TC-47 (hết hạn giữa phiên): đang mở A, đồng hồ nhảy qua hạn → db:save / owners.list bị từ chối, SQLite của A không đổi một byte.
 *  • TC-04 (chuyển công ty khi A hết hạn): Tệp → Đổi công ty… vẫn dùng được; màn chọn: A "hết hạn", B dùng được; chọn A bị từ chối, mở B làm việc bình thường.
 *  • TC-05 (lùi đồng hồ trên phiên rồi mở công ty khác): lùi 10 ngày khi đang ở B → ghi bị từ chối; khởi động lại: cả A và B đều không mở được
 *    (đồng hồ dùng chung); trả đồng hồ về → B dùng lại được, A vẫn hết hạn.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc04-dong-ho-gia.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc04-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
const CT2 = {TenCty: 'CÔNG TY TNHH LÂM SẢN ĐÀ NẴNG', DiaChi: 'Đà Nẵng', MST: '0309999999', SDT: ''};
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OFF = path.join(base, 'clock-offset.txt'); fs.writeFileSync(OFF, '0');
const datLech = days => fs.writeFileSync(OFF, String(Math.round(days * 86400000)));
const NOW = Math.floor(Date.now() / 1000), DAY = 86400;
const launch = (ud, e = {}) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_RELAUNCH: 'manual', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, HAKQN_TEST_CLOCK_OFFSET_FILE: OFF, ...e}});
const layMa = async w => { await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000}); return w.inputValue('#requestCode'); };
const guiGiayPhep = async (w, cfg, expiresAt) => {
  const wire = await layMa(w);
  await w.fill('#replyCode', maPhanHoi(wire, KHOA));
  await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFileGoc(wire, KHOA, {config: cfg, ...(expiresAt ? {expiresAt} : {})})});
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
  await w.click('#themBtn'); await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2, NOW + 365 * DAY);
  const k = await khung(w);
  if (!k.includes('0309999999')) throw Error('Không hiện khung tạo dữ liệu B: ' + k.slice(0, 200));
  await w.click('#chonThuMucBtn'); await sleep(500);
  // Tiến trình chính treo giữa lúc xử lý: không chờ cú bấm hoàn tất (Playwright chờ trình duyệt xác nhận input).
  if (treo) { w.click('#taoBtn').catch(() => {}); } else await w.click('#taoBtn');
};
const doc = f => { try { return fs.readFileSync(f); } catch (e) { return null; } };
const bang = (a, b) => (a === null && b === null) || (!!a && !!b && a.equals(b));


const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const ds = w => w.evaluate(() => window.hak.congTy.ds());
const dong = (r, mst) => (r.items || []).find(i => i.mst === mst) || {};
const doiCongTyMenu = a => a.evaluate(({Menu}) => { Menu.getApplicationMenu().getMenuItemById('doiCongTy').click(); });
async function relaunch(oldApp, ud, trigger) {
  const p = oldApp.process(); const exited = new Promise(r => { if (p.exitCode !== null) r(true); else p.once('exit', () => r(true)); });
  await trigger();
  const thoat = await Promise.race([exited, sleep(30000).then(() => false)]);
  ok('Tệp → Đổi công ty… đóng phiên và khởi động lại (không treo)', thoat);
  if (!thoat) { try { p.kill('SIGKILL'); } catch (_) {} }
  const app = await launch(ud); const w = await app.firstWindow(); await manChon(w); return {app, w};
}

(async () => {
  const errs = [];
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1'), D2 = path.join(base, 'D2');
  fs.mkdirSync(D1, {recursive: true}); fs.mkdirSync(D2, {recursive: true});
  const clockFile = path.join(ud, 'license-clock.bin');
  // ---- Chuẩn bị (đồng hồ lệch 0): A hết hạn sau 10 ngày; Install Admin; B hết hạn sau 365 ngày ----
  let app = await launch(ud, {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  ok('TC-05: bản cài mới chưa có license-clock.bin trước khi kích hoạt', !fs.existsSync(clockFile));
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1, NOW + 10 * DAY); await khung(w);
  await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn');
  await loginCompany(w, true);
  ok('chuẩn bị: tạo Install Admin', (await w.evaluate(x => window.hak.installAdmin.create(x), install)).ok);
  ok('TC-05: kích hoạt lần đầu tạo license-clock.bin (migration từ bản chưa có đồng hồ)', fs.existsSync(clockFile));
  await app.close();
  app = await launch(ud, {HAKQN_PICK_DIR: D2}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await manChon(w); await themB(w); await loginCompany(w, true); await app.close();

  // ---- TC-04: mốc cảnh báo trên màn chọn công ty ----
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await manChon(w);
  let r = await ds(w);
  ok('TC-04: lệch 0 — A còn 10 ngày (cảnh báo mốc 15), B còn 365 ngày không cảnh báo',
    dong(r, '4001234567').daysRemaining === 10 && dong(r, '4001234567').warningDays === 15 && dong(r, '0309999999').daysRemaining === 365 && dong(r, '0309999999').warningDays === null, JSON.stringify(r.items.map(i => [i.mst, i.giayPhep, i.daysRemaining, i.warningDays])));
  ok('TC-04: giao diện hiện "Còn 10 ngày" có kiểu cảnh báo ở dòng A', await w.evaluate(() => [...document.querySelectorAll('#dsCongTy .muc[data-mst="4001234567"] .phu.loi')].some(e => /Còn 10 ngày/.test(e.textContent))));
  datLech(8); await w.reload(); await manChon(w); r = await ds(w);
  ok('TC-04: +8 ngày — A còn 2 ngày (cảnh báo mốc 3), vẫn dùng được', dong(r, '4001234567').daysRemaining === 2 && dong(r, '4001234567').warningDays === 3 && dong(r, '4001234567').giayPhep === 'ok', JSON.stringify(dong(r, '4001234567')));
  ok('TC-04: giao diện hiện "Còn 2 ngày" ở dòng A', await w.evaluate(() => /Còn 2 ngày/.test(document.querySelector('#dsCongTy .muc[data-mst="4001234567"]').textContent)));

  // ---- TC-47: hết hạn giữa phiên A (đồng hồ nhảy, không sleep) ----
  await w.click('#dsCongTy .muc[data-mst="4001234567"]'); await w.click('#moBtn'); await loginCompany(w, false);
  const fileA = path.join(D1, '4001234567', 'hakqn.sqlite');
  const truocHan = await w.evaluate(async () => { const c = window.hak.loadSync(); const db = c.db; db.rs.o_tc47 = {id: 'o_tc47', info: {ten: 'TRƯỚC HẠN'}, forests: {}}; return window.hak.save(db); });
  ok('TC-47: trước hạn: ghi thật thành công', truocHan && truocHan.ok !== false, JSON.stringify(truocHan).slice(0, 160));
  await sleep(300);
  const shaA = sha(fileA);
  datLech(11);
  const sauHan = {save: await w.evaluate(async () => { const db = {v: 2, rs: {o_x: {id: 'o_x', info: {ten: 'SAU HẠN'}, forests: {}}}}; return window.hak.save(db); }),
    list: await w.evaluate(() => window.hak.owners.list()), load: await w.evaluate(() => window.hak.loadSync())};
  ok('TC-47: đồng hồ qua hạn giữa phiên: db:save, owners.list, db:load đều bị từ chối', sauHan.save.ok === false && sauHan.list.ok === false && sauHan.load.ok === false, JSON.stringify(sauHan).slice(0, 300));
  await sleep(300);
  ok('TC-47: SQLite của A không đổi một byte sau lần ghi bị từ chối', sha(fileA) === shaA);

  // ---- TC-04: chuyển công ty khi A đã hết hạn ----
  // Trước bản sửa: menu Đổi công ty bị vô hiệu khi giấy phép không hợp lệ → không thoát được về màn chọn (treo ở đây).
  ({app, w} = await relaunch(app, ud, () => doiCongTyMenu(app))); w.on('pageerror', e => errs.push(e.message));
  r = await ds(w);
  ok('TC-04: màn chọn — A hết hạn, B dùng được', dong(r, '4001234567').giayPhep === 'HET_HAN' && dong(r, '0309999999').giayPhep === 'ok', JSON.stringify(r.items.map(i => [i.mst, i.giayPhep])));
  const chonA = await w.evaluate(() => window.hak.congTy.chon('4001234567'));
  ok('TC-04: chọn A (hết hạn) bị từ chối, không mở dữ liệu', chonA.ok === false, JSON.stringify(chonA).slice(0, 200));
  await w.reload(); await manChon(w);
  await w.click('#dsCongTy .muc[data-mst="0309999999"]'); await w.click('#moBtn'); await loginCompany(w, false);
  const fileB = path.join(D2, '0309999999', 'hakqn.sqlite');
  const ghiB = await w.evaluate(async () => { const db = window.hak.loadSync().db; db.rs.o_b = {id: 'o_b', info: {ten: 'CÔNG TY B'}, forests: {}}; return window.hak.save(db); });
  ok('TC-04: B (còn hạn) mở và ghi bình thường khi A hết hạn', ghiB && ghiB.ok !== false && (await w.evaluate(() => window.hak.owners.list())).ok, JSON.stringify(ghiB).slice(0, 160));
  await sleep(300);

  // ---- TC-05: lùi đồng hồ khi đang ở B, rồi mở công ty khác ----
  const shaB = sha(fileB);
  datLech(1);
  const lui = {save: await w.evaluate(async () => window.hak.save({v: 2, rs: {}})), list: await w.evaluate(() => window.hak.owners.list())};
  ok('TC-05: lùi 10 ngày giữa phiên B: ghi/đọc bị từ chối', lui.save.ok === false && lui.list.ok === false, JSON.stringify(lui).slice(0, 300));
  await sleep(300);
  ok('TC-05: SQLite của B không đổi', sha(fileB) === shaB);
  await app.close();
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await manChon(w);
  r = await ds(w);
  ok('TC-05: khởi động lại khi đồng hồ vẫn lùi: cả A và B đều không mở được (đồng hồ dùng chung)',
    dong(r, '4001234567').giayPhep !== 'ok' && dong(r, '0309999999').giayPhep !== 'ok' && /lùi/i.test(dong(r, '0309999999').lyDoGp || ''), JSON.stringify(r.items.map(i => [i.mst, i.giayPhep, i.lyDoGp])));
  ok('TC-05: chọn B khi đồng hồ lùi bị từ chối', (await w.evaluate(() => window.hak.congTy.chon('0309999999'))).ok === false);
  await app.close();
  datLech(11);
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await manChon(w);
  r = await ds(w);
  ok('TC-05: trả đồng hồ về: B dùng lại được, A vẫn hết hạn (không gia hạn ngầm)', dong(r, '0309999999').giayPhep === 'ok' && dong(r, '4001234567').giayPhep === 'HET_HAN', JSON.stringify(r.items.map(i => [i.mst, i.giayPhep])));
  await w.click('#dsCongTy .muc[data-mst="0309999999"]'); await w.click('#moBtn'); await loginCompany(w, false);
  ok('TC-05: mở B sau khi trả đồng hồ: dữ liệu B nguyên vẹn', JSON.stringify((await w.evaluate(() => window.hak.loadSync())).db.rs).includes('CÔNG TY B'));
  await app.close();
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
