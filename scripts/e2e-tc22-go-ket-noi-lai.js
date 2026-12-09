'use strict';
/* TC-22 / TC-23 / TC-67 — Gỡ hồ sơ, đăng ký lại (tombstone) và mất tài khoản quản trị hồ sơ, trên APP THẬT (Electron, mã nguồn), IPC thật.
 *  • TC-22: chưa đăng nhập Quản trị bản cài → gỡ bị từ chối; hủy ở hộp xác nhận → không đổi; gỡ A → chỉ đặt cờ removed, SQLite/giấy phép/
 *    tài khoản/sao lưu của A nguyên byte; mở A bị từ chối (CONG_TY_DA_GO); khóa Quản trị bản cài thì A ẩn khỏi màn chọn.
 *  • TC-23: kết nối lại khi chưa xác thực bị từ chối; xác thực rồi kết nối lại → mục y hệt trước khi gỡ; mở A bằng MẬT KHẨU CŨ (không reset auth), dữ liệu nguyên vẹn.
 *  • TC-67: tệp tài khoản quản trị hồ sơ A bị xóa → không ai tạo được quản trị mới âm thầm (QUAN_TRI_HO_SO_MAT, có nhật ký kiểm toán), hồ sơ vẫn khóa;
 *    chỉ khi Quản trị bản cài đăng nhập ở màn chọn rồi mở A mới thiết lập lại được; hồ sơ B và công ty mới không bị ảnh hưởng.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc22-go-ket-noi-lai.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc22-'));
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
const ds = w => w.evaluate(() => window.hak.congTy.ds());
const traLoiHop = (app, response) => app.evaluate(({dialog}, response) => { dialog.showMessageBox = async () => ({response, checkboxChecked: false}); }, response);
const loginInst = async w => { const r = await w.evaluate(x => window.hak.installAdmin.login(x), install); if (!r.ok) throw Error('install ' + JSON.stringify(r)); };
const docLog = ud => { const d = path.join(ud, 'logs'); try { return fs.readdirSync(d).map(n => fs.readFileSync(path.join(d, n), 'utf8')).join('\n'); } catch (e) { return ''; } };

(async () => {
  const errs = [];
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1'), D2 = path.join(base, 'D2');
  fs.mkdirSync(D1, {recursive: true}); fs.mkdirSync(D2, {recursive: true});
  let app = await launch(ud, {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1); await khung(w);
  await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn'); await loginCompany(w, true);
  await w.evaluate(async () => { const db = window.hak.loadSync().db; db.rs.oA = {id: 'oA', info: {ten: 'CHỦ RỪNG CÔNG TY A'}, forests: {}}; return window.hak.save(db); });
  ok('chuẩn bị: Install Admin', (await w.evaluate(x => window.hak.installAdmin.create(x), install)).ok);
  await app.close();
  app = await launch(ud, {HAKQN_PICK_DIR: D2}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await manChon(w); await themB(w); await loginCompany(w, true); await app.close();
  const A = '4001234567';
  const fA = path.join(D1, A, 'hakqn.sqlite'), lA = path.join(ud, 'license-' + A + '.haklic'), accA = path.join(ud, 'company-accounts', A, 'local-account.json');
  const dsFile = path.join(ud, 'companies.json');
  const truoc = {db: sha(fA), lic: sha(lA), acc: sha(accA)};
  const mucTruoc = JSON.parse(fs.readFileSync(dsFile, 'utf8')).items.find(i => i.mst === A);

  // ---- TC-22: gỡ hồ sơ ----
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await manChon(w);
  const goChuaXt = await w.evaluate(m => window.hak.congTy.go(m), A);
  ok('TC-22: chưa xác thực Quản trị bản cài → gỡ bị từ chối', goChuaXt.ok === false, JSON.stringify(goChuaXt));
  await loginInst(w);
  await traLoiHop(app, 0);
  const goHuy = await w.evaluate(m => window.hak.congTy.go(m), A);
  ok('TC-22: hủy ở hộp xác nhận → không gỡ, danh sách không đổi', goHuy.ok === false && goHuy.canceled === true && !JSON.parse(fs.readFileSync(dsFile, 'utf8')).items.find(i => i.mst === A).removed, JSON.stringify(goHuy));
  await traLoiHop(app, 1);
  const goOk = await w.evaluate(m => window.hak.congTy.go(m), A);
  const mucGo = JSON.parse(fs.readFileSync(dsFile, 'utf8')).items.find(i => i.mst === A);
  ok('TC-22: gỡ A → chỉ đặt cờ removed trong danh sách', goOk.ok === true && mucGo.removed && mucGo.dataDir === mucTruoc.dataDir && mucGo.licenseFile === mucTruoc.licenseFile, JSON.stringify({goOk, mucGo}));
  ok('TC-22: SQLite, giấy phép, tài khoản quản trị của A nguyên byte sau khi gỡ', sha(fA) === truoc.db && sha(lA) === truoc.lic && sha(accA) === truoc.acc);
  const chonGo = await w.evaluate(m => window.hak.congTy.chon(m), A);
  ok('TC-22: mở A đã gỡ bị từ chối (CONG_TY_DA_GO)', chonGo.ok === false && chonGo.code === 'CONG_TY_DA_GO', JSON.stringify(chonGo));
  await w.evaluate(() => window.hak.installAdmin.lock());
  const dsKhoa = await ds(w);
  ok('TC-22: khóa Quản trị bản cài → A ẩn khỏi màn chọn, B vẫn hiện', !dsKhoa.items.some(i => i.mst === A) && dsKhoa.items.some(i => i.mst === '0309999999'), JSON.stringify(dsKhoa.items.map(i => i.mst)));

  // ---- TC-23: kết nối lại (tombstone) ----
  const knChuaXt = await w.evaluate(m => window.hak.congTy.ketNoiLai(m), A);
  ok('TC-23: kết nối lại khi chưa xác thực bị từ chối', knChuaXt.ok === false, JSON.stringify(knChuaXt));
  await loginInst(w);
  const kn = await w.evaluate(m => window.hak.congTy.ketNoiLai(m), A);
  const mucSau = JSON.parse(fs.readFileSync(dsFile, 'utf8')).items.find(i => i.mst === A);
  const bo = o => { const x = {...o}; delete x.removed; delete x.removedAt; return x; };
  ok('TC-23: kết nối lại → mục A y hệt trước khi gỡ (cùng MST, databaseId, thư mục, giấy phép)', kn.ok === true && !mucSau.removed && JSON.stringify(bo(mucSau)) === JSON.stringify(bo(mucTruoc)), JSON.stringify({kn, mucSau, mucTruoc}).slice(0, 400));
  await w.evaluate(() => window.hak.installAdmin.lock());
  await w.reload(); await manChon(w);
  await w.click('#dsCongTy .muc[data-mst="' + A + '"]'); await w.click('#moBtn'); await loginCompany(w, false);
  ok('TC-23: mở A bằng mật khẩu CŨ (không reset auth), dữ liệu A nguyên vẹn', JSON.stringify((await w.evaluate(() => window.hak.loadSync())).db.rs).includes('CHỦ RỪNG CÔNG TY A'));
  await app.close();
  ok('TC-23: tài khoản quản trị A nguyên byte sau gỡ + kết nối lại', sha(accA) === truoc.acc);

  // ---- TC-67: mất tệp tài khoản quản trị hồ sơ A ----
  fs.rmSync(accA);
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await manChon(w);
  ok('TC-67: màn chọn: A ở chế độ cần thiết lập', ((await ds(w)).items.find(i => i.mst === A) || {}).mode === 'setup');
  await w.evaluate(m => window.hak.congTy.chon(m), A);
  await w.waitForSelector('#accountForm', {timeout: 30000}).catch(() => {});
  const taoLau = await w.evaluate(() => window.hak.account.create({user: 'nguoi-la', password: 'Nguoi-La-2026!!', confirm: 'Nguoi-La-2026!!'}));
  const don = await w.evaluate(() => window.hak.account.configureSingle({password: 'Nguoi-La-2026!!', confirm: 'Nguoi-La-2026!!'})).catch(e => ({ok: false, error: e.message}));
  const doc1 = await w.evaluate(() => window.hak.owners.list());
  ok('TC-67: không có Quản trị bản cài xác thực → tạo quản trị mới bị từ chối (QUAN_TRI_HO_SO_MAT), cả chế độ một người dùng',
    taoLau.ok === false && taoLau.code === 'QUAN_TRI_HO_SO_MAT' && don.ok === false, JSON.stringify({taoLau, don}).slice(0, 300));
  ok('TC-67: hồ sơ A vẫn khóa, không tạo tệp tài khoản mới', doc1.ok === false && !fs.existsSync(accA));
  await app.close();
  ok('TC-67: nhật ký kiểm toán ghi lần bị từ chối', /AUDIT COMPANY_ADMIN_MISSING_DENIED mst=\*\*\*/.test(docLog(ud)));
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await manChon(w);
  await loginInst(w);
  await w.evaluate(m => window.hak.congTy.chon(m), A);
  await w.waitForSelector('#accountForm', {timeout: 30000}).catch(() => {});
  const taoQt = await w.evaluate(() => window.hak.account.create({user: 'quan-tri-moi', password: 'Quan-Tri-Moi-2026!', confirm: 'Quan-Tri-Moi-2026!'}));
  await sleep(1500);
  ok('TC-67: Quản trị bản cài đã xác thực ở màn chọn → thiết lập lại quản trị hồ sơ A được, dữ liệu A còn nguyên',
    taoQt.ok === true && JSON.stringify((await w.evaluate(() => window.hak.loadSync())).db.rs).includes('CHỦ RỪNG CÔNG TY A'), JSON.stringify(taoQt).slice(0, 200));
  await app.close();
  ok('TC-67: nhật ký kiểm toán ghi lần thiết lập lại bởi Quản trị bản cài', /AUDIT COMPANY_ADMIN_RESETUP mst=\*\*\* by=install-admin/.test(docLog(ud)));
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await manChon(w);
  await w.click('#dsCongTy .muc[data-mst="0309999999"]'); await w.click('#moBtn'); await loginCompany(w, false);
  ok('TC-67: công ty B không bị ảnh hưởng (đăng nhập bình thường)', (await w.evaluate(() => window.hak.owners.list())).ok === true);
  await app.close();
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
