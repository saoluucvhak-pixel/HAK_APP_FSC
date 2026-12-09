'use strict';
/* TC-58 — Crash đăng ký công ty mới từng pha, trên APP THẬT (Electron, mã nguồn): máy đã có công ty A; Install Admin thêm công ty B
 * (giấy phép → Tạo dữ liệu). Biến thử HAKQN_TEST_TREO_DANG_KY (chỉ chạy từ mã nguồn, bản đóng gói xóa) treo tiến trình chính tại
 * pha journal / license / registry / settings / committed; bộ kiểm thử bắn SIGKILL vào tiến trình Electron rồi mở lại app.
 * Yêu cầu: trước COMMIT → companies.json, settings.json trở về đúng byte cũ, không còn license-<MST B>.haklic, không còn nhật ký,
 * công ty A mở và đăng nhập như cũ, thêm lại B thành công (dữ liệu B đã tạo được dùng lại, không ghi đè);
 * sau COMMIT → B có trong danh sách, giấy phép B còn, nhật ký sạch, A vẫn mở được.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc58-sigkill-dang-ky.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc58-'));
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

(async () => {
  const errs = [];
  // ---- Chuẩn bị bản gốc: máy có công ty A (D1/4001234567), quản trị công ty + Install Admin ----
  const ud0 = path.join(base, 'ud0'), D1 = path.join(base, 'D1');
  fs.mkdirSync(D1, {recursive: true});
  let app = await launch(ud0, {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1); await khung(w);
  await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn');
  await loginCompany(w, true);
  ok('chuẩn bị: tạo Install Admin', (await w.evaluate(x => window.hak.installAdmin.create(x), install)).ok);
  await app.close();

  for (const pha of ['journal', 'license', 'registry', 'settings', 'committed']) {
    const ud = path.join(base, 'ud-' + pha), D = path.join(base, 'D-' + pha);
    fs.cpSync(ud0, ud, {recursive: true}); fs.mkdirSync(D, {recursive: true});
    const ds0 = doc(path.join(ud, 'companies.json')), st0 = doc(path.join(ud, 'settings.json'));
    const lfB = path.join(ud, 'license-0309999999.haklic'), jf = path.join(ud, 'company-switch-journal.json'), treo = path.join(ud, 'tc58-treo.txt');

    // ---- Lần 1: treo tại pha, SIGKILL tiến trình Electron thật ----
    app = await launch(ud, {HAKQN_PICK_DIR: D, HAKQN_TEST_TREO_DANG_KY: pha}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
    await manChon(w);
    const proc = app.process();
    const exited = new Promise(r => proc.once('exit', (code, signal) => r({code, signal})));
    await themB(w, true);
    const t0 = Date.now();
    while (!fs.existsSync(treo) && Date.now() - t0 < 30000) await sleep(100);
    ok(pha + ': tiến trình chính dừng đúng pha', fs.existsSync(treo) && fs.readFileSync(treo, 'utf8').startsWith(pha + ' '), fs.existsSync(treo) ? fs.readFileSync(treo, 'utf8') : 'không treo');
    if (pha !== 'committed') ok(pha + ': lúc treo, nhật ký đăng ký đang mở', fs.existsSync(jf));
    // Linux: SIGKILL thật. Windows không có tín hiệu: taskkill /T /F = TerminateProcess cả cây tiến trình (tiến trình chính + renderer/GPU),
    // nếu chỉ giết tiến trình chính thì tiến trình con còn giữ khóa userData và lần mở lại không chạy được.
    if (process.platform === 'win32') require('child_process').execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {stdio: 'ignore'});
    else process.kill(proc.pid, 'SIGKILL');
    const ex = await exited;
    ok(pha + ': tiến trình Electron bị giết cưỡng bức (Linux: SIGKILL; Windows: TerminateProcess, mã thoát 1)',
      process.platform === 'win32' ? ex.code === 1 && ex.signal === null : ex.signal === 'SIGKILL', JSON.stringify(ex));
    try { await app.close(); } catch (_) { /* tiến trình đã chết */ }
    fs.rmSync(treo, {force: true});

    // ---- Lần 2: mở lại bình thường — phục hồi lúc khởi động ----
    app = await launch(ud, {HAKQN_PICK_DIR: D}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
    await manChon(w);
    ok(pha + ': sau khởi động lại không còn nhật ký đăng ký', !fs.existsSync(jf), fs.readdirSync(ud).join(','));
    const msts = await w.$$eval('#dsCongTy .muc', a => a.map(x => x.dataset.mst).sort());
    if (pha === 'committed') {
      const ds = JSON.parse(fs.readFileSync(path.join(ud, 'companies.json'), 'utf8'));
      ok(pha + ': đã COMMIT → B có trong danh sách và giấy phép B còn', ds.items.some(i => i.mst === '0309999999') && fs.existsSync(lfB), JSON.stringify(ds));
      ok(pha + ': màn chọn hiện cả A và B', JSON.stringify(msts) === JSON.stringify(['0309999999', '4001234567']), JSON.stringify(msts));
    } else {
      ok(pha + ': companies.json trở về đúng byte cũ', bang(doc(path.join(ud, 'companies.json')), ds0));
      ok(pha + ': settings.json trở về đúng byte cũ', bang(doc(path.join(ud, 'settings.json')), st0));
      ok(pha + ': không còn license-0309999999.haklic', !fs.existsSync(lfB), fs.readdirSync(ud).join(','));
      ok(pha + ': màn chọn chỉ có A', JSON.stringify(msts) === JSON.stringify(['4001234567']), JSON.stringify(msts));
    }
    await w.click('#dsCongTy .muc[data-mst="4001234567"]'); await w.click('#moBtn'); await loginCompany(w, false);
    const ow = await w.evaluate(() => window.hak.owners.list());
    ok(pha + ': công ty A mở và đọc hồ sơ như cũ', ow.ok, JSON.stringify(ow).slice(0, 200));
    await app.close();

    // ---- Lần 3 (trước COMMIT): thêm lại B thành công, dùng lại dữ liệu B đã tạo ----
    if (pha !== 'committed') {
      const dbB = path.join(D, '0309999999', 'hakqn.sqlite');
      const coDb = fs.existsSync(dbB);
      app = await launch(ud, {HAKQN_PICK_DIR: D}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
      await manChon(w);
      await themB(w);
      await w.waitForSelector('#accountForm:visible', {timeout: 30000}).catch(() => {});
      const ds = JSON.parse(fs.readFileSync(path.join(ud, 'companies.json'), 'utf8'));
      ok(pha + ': thêm lại B thành công sau sự cố', ds.items.some(i => i.mst === '0309999999') && fs.existsSync(lfB) && !fs.existsSync(jf), JSON.stringify(ds));
      ok(pha + ': dữ liệu B tạo ở lần chết được dùng lại (không tạo thư mục khác)', coDb && fs.existsSync(dbB));
      await app.close();
    }
  }
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
