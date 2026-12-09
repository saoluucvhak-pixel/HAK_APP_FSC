'use strict';
/* TC-39 — Registry hỏng hoặc tệp lockout lỗi, trên APP THẬT (Electron, mã nguồn). Hai công ty A (D1) và B (D2, đang dùng).
 *  • companies.json JSON hỏng: giữ nguyên byte hỏng ở companies.json.bad; danh sách dựng lại CHỈ từ giấy phép đã xác minh; chỉ công ty
 *    khớp dữ liệu theo settings.json nhận thư mục, công ty kia "chưa rõ thư mục" và bị từ chối mở (không đoán, không tạo dữ liệu trống);
 *    file SQLite của cả hai không đổi một byte; công ty đã khớp mở và đọc được.
 *  • companies.json không đọc được (là thư mục): app dừng an toàn (mã thoát 3, HAKQN_DS_LOI=thoat thay hộp thoại), không ghi đè/không tạo danh sách mới.
 *  • local-account.json của công ty có lockout hỏng: màn chọn báo chế độ "unavailable", đăng nhập đúng mật khẩu bị từ chối, tệp không bị sửa.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc39-registry-hong.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc39-'));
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


const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
(async () => {
  const errs = [];
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1'), D2 = path.join(base, 'D2');
  fs.mkdirSync(D1, {recursive: true}); fs.mkdirSync(D2, {recursive: true});
  let app = await launch(ud, {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1); await khung(w);
  await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn'); await loginCompany(w, true);
  ok('chuẩn bị: Install Admin', (await w.evaluate(x => window.hak.installAdmin.create(x), install)).ok);
  await app.close();
  app = await launch(ud, {HAKQN_PICK_DIR: D2}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await manChon(w); await themB(w); await loginCompany(w, true); await app.close();
  const fA = path.join(D1, '4001234567', 'hakqn.sqlite'), fB = path.join(D2, '0309999999', 'hakqn.sqlite');
  let shaA = sha(fA), shaB = sha(fB);
  const dsFile = path.join(ud, 'companies.json');
  const cfgDir = JSON.parse(fs.readFileSync(path.join(ud, 'settings.json'), 'utf8')).dataDir;
  const khop = cfgDir === path.join(D2, '0309999999') ? '0309999999' : '4001234567', khac = khop === '0309999999' ? '4001234567' : '0309999999';

  // ---- 1. companies.json JSON hỏng ----
  const hong = Buffer.from('{"v":1,"active":"0309999999","items":[{"mst":"4001234567","ten":"CÔNG TY');
  fs.writeFileSync(dsFile, hong);
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await manChon(w);
  ok('JSON hỏng: giữ nguyên byte hỏng ở companies.json.bad', fs.existsSync(dsFile + '.bad') && fs.readFileSync(dsFile + '.bad').equals(hong));
  const r = await w.evaluate(() => window.hak.congTy.ds());
  const it = m => (r.items || []).find(i => i.mst === m) || {};
  ok('JSON hỏng: danh sách dựng lại từ giấy phép, đủ hai công ty', (r.items || []).length === 2, JSON.stringify(r).slice(0, 300));
  ok('JSON hỏng: chỉ công ty khớp dữ liệu theo settings.json nhận thư mục (' + khop + ')', it(khop).dataDir === cfgDir && !it(khop).chuaRo, JSON.stringify(it(khop)));
  ok('JSON hỏng: công ty còn lại "chưa rõ thư mục", không đoán thư mục', it(khac).chuaRo === true && !it(khac).dataDir, JSON.stringify(it(khac)));
  const chonKhac = await w.evaluate(m => window.hak.congTy.chon(m), khac);
  ok('JSON hỏng: mở công ty chưa rõ thư mục bị từ chối (CHUA_RO_THU_MUC)', chonKhac.ok === false && chonKhac.code === 'CHUA_RO_THU_MUC', JSON.stringify(chonKhac).slice(0, 200));
  ok('JSON hỏng: SQLite của A và B không đổi một byte', sha(fA) === shaA && sha(fB) === shaB);
  await w.reload(); await manChon(w);
  await w.click('#dsCongTy .muc[data-mst="' + khop + '"]'); await w.click('#moBtn'); await loginCompany(w, false);
  ok('JSON hỏng: công ty khớp mở và đọc hồ sơ được', (await w.evaluate(() => window.hak.owners.list())).ok === true);
  await app.close();
  ok('JSON hỏng: lần mở sau không ghi đè .bad', fs.readFileSync(dsFile + '.bad').equals(hong));
  shaA = sha(fA); shaB = sha(fB);   // công ty khớp vừa được mở/đăng nhập hợp lệ: lấy lại mốc

  // ---- 2. companies.json không đọc được (là thư mục) ----
  const dsGood = fs.readFileSync(dsFile);
  fs.rmSync(dsFile); fs.mkdirSync(dsFile);
  const app2 = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'],
    env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_RELAUNCH: 'manual', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, HAKQN_DS_LOI: 'thoat'}});
  const p2 = app2.process();
  const code = await Promise.race([new Promise(res => { if (p2.exitCode !== null) res(p2.exitCode); else p2.once('exit', c => res(c)); }), sleep(30000).then(() => 'treo')]);
  ok('không đọc được danh sách: app dừng an toàn (mã thoát 3)', code === 3, String(code));
  ok('không đọc được danh sách: không ghi đè, không tạo danh sách mới (vẫn là thư mục rỗng)', fs.statSync(dsFile).isDirectory() && fs.readdirSync(dsFile).length === 0);
  ok('không đọc được danh sách: SQLite của A và B không đổi', sha(fA) === shaA && sha(fB) === shaB);
  fs.rmdirSync(dsFile); fs.writeFileSync(dsFile, dsGood);

  // ---- 3. lockout hỏng trong tệp tài khoản công ty ----
  const accFile = path.join(ud, 'company-accounts', khop, 'local-account.json');
  const acc = JSON.parse(fs.readFileSync(accFile, 'utf8')); acc.lockout = {failures: -1, retryAt: 0};
  const accBytes = Buffer.from(JSON.stringify(acc) + '\n'); fs.writeFileSync(accFile, accBytes);
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await manChon(w);
  const r3 = await w.evaluate(() => window.hak.congTy.ds());
  ok('lockout hỏng: màn chọn báo tài khoản công ty không dùng được (unavailable)', ((r3.items || []).find(i => i.mst === khop) || {}).mode === 'unavailable', JSON.stringify(r3.items.map(i => [i.mst, i.mode])));
  const chon3 = await w.evaluate(m => window.hak.congTy.chon(m), khop);
  const dn = await w.evaluate(cr => window.hak.account.login(cr), admin).catch(e => ({ok: false, error: e.message}));
  const list3 = await w.evaluate(() => window.hak.owners.list());
  ok('lockout hỏng: đăng nhập đúng mật khẩu vẫn bị từ chối, hồ sơ không đọc được', dn.ok !== true && list3.ok === false, JSON.stringify({chon3, dn, list3}).slice(0, 300));
  await app.close();
  ok('lockout hỏng: tệp tài khoản không bị sửa/reset (nguyên byte)', fs.readFileSync(accFile).equals(accBytes));
  // công ty khớp vừa được chọn (mở SQLite trước bước đăng nhập là hành vi bình thường) — chỉ so byte công ty kia
  ok('lockout hỏng: SQLite của công ty không liên quan không đổi', khop === '0309999999' ? sha(fA) === shaA : sha(fB) === shaB);
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
