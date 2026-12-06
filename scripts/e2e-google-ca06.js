'use strict';
/* E2E Electron (Windows/Linux) — OAuth Ca 06: đổi công ty khi yêu cầu Google đang xử lý, Google GIẢ LẬP (chỉ bộ kiểm thử).
 * Kiểm: mỗi công ty có phiên Google riêng; đổi công ty không dùng lại phiên/Sheet của công ty khác;
 * dữ liệu offline của từng công ty còn nguyên; số lần mở đăng nhập/đổi mã/xuất Sheets đo bằng GIẢ LẬP, không phải Google thật. */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const {GoogleGiaLap} = require('../tests/helpers/google-gia-lap');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-ca06-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT = {
  A: {TenCty: 'CÔNG TY GOOGLE THỬ A', DiaChi: 'Quảng Nam', MST: '4005555555', SDT: ''},
  B: {TenCty: 'CÔNG TY GOOGLE THỬ B', DiaChi: 'Đà Nẵng', MST: '4006666666', SDT: ''},
  C: {TenCty: 'CÔNG TY GOOGLE THỬ C', DiaChi: 'Quảng Ngãi', MST: '4007777777', SDT: ''}
};
const installCred = {user: 'install-admin', password: 'Install-Admin-2026!', confirm: 'Install-Admin-2026!'};
const cred = {
  A: {user: 'gg-admin-a', password: 'Google-Thu-A-2026!', confirm: 'Google-Thu-A-2026!'},
  B: {user: 'gg-admin-b', password: 'Google-Thu-B-2026!', confirm: 'Google-Thu-B-2026!'},
  C: {user: 'gg-admin-c', password: 'Google-Thu-C-2026!', confirm: 'Google-Thu-C-2026!'}
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const launch = (ud, gBase) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env,
  HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1',
  HAKQN_LICENSE_MACHINE: MAY, HAKQN_TEST_GOOGLE_BASE: gBase, HAKQN_TEST_RELAUNCH: 'manual',
  HAKQN_GOOGLE_CLIENT_ID: 'fake-client-id.apps.googleusercontent.com', HAKQN_GOOGLE_CLIENT_SECRET: 'fake-secret'}});

// Cửa sổ nghiệp vụ đang sống (có #side); app có thể thay cửa sổ sau khi đổi trạng thái.
async function cur(app) {
  for (let i = 0; i < 120; i++) {
    for (const x of app.windows()) { if (!x.isClosed() && await x.$('#side').catch(() => null)) return x; }
    await sleep(250);
  }
  throw new Error('không thấy cửa sổ #side');
}
// Thao tác cần quyền quản trị bản cài: app mở cửa sổ xác nhận; script nhập đúng tài khoản quản trị của công ty đang thao tác.
async function withAdminPrompt(app, c, fn) {
  const popupPromise = app.waitForEvent('window', {timeout: 15000});
  const opPromise = fn();
  const popup = await popupPromise;
  await popup.waitForSelector('#adminUser', {timeout: 10000});
  await popup.fill('#adminUser', c.user);
  await popup.fill('#adminPassword', c.password);
  await popup.click('#adminSubmit');
  return await opPromise;
}
// Chỉ công ty chế độ Một người dùng (A) có cửa sổ xác nhận quản trị; công ty chế độ Tài khoản (B, C) chạy trực tiếp.
function sensitive(app, key, fn) { return key === 'A' ? withAdminPrompt(app, cred[key], fn) : fn(); }
async function activateCompany(w, cfg) {
  await w.waitForSelector('#requestCode', {timeout: 30000});
  await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000});
  const wire = await w.inputValue('#requestCode');
  await w.fill('#replyCode', maPhanHoi(wire, KHOA));
  await w.setInputFiles('#setupFile', {name: 'HAK.haksetup', mimeType: 'application/json', buffer: taoFileGoc(wire, KHOA, {config: cfg})});
  await w.click('#activateBtn');
  await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000});
  await w.click('#taoBtn');
}
async function setupAccount(w, c, mode) {
  await w.waitForSelector('#accountForm:not([hidden])', {timeout: 30000});
  await w.selectOption('#accountMode', mode);
  await w.fill('#accountUser', c.user); await w.fill('#accountPassword', c.password); await w.fill('#accountConfirm', c.confirm);
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side', {timeout: 30000});
}
// Mở lại app và chọn công ty theo tên: màn chọn công ty -> #moBtn -> đăng nhập tài khoản của công ty đó -> #side.
async function openCongTy(app, key) {
  await sleep(1500);
  await cur(app).catch(() => null);
  for (let i = 0; i < 120; i++) {
    const x = app.windows().find(y => !y.isClosed());
    if (x && (await x.$('#moBtn').catch(() => null))) {
      await x.locator('text=' + CT[key].TenCty).first().click();
      await x.waitForSelector('#moBtn:not([disabled])', {timeout: 15000});
      await x.click('#moBtn');
    }
    const y = app.windows().find(z => !z.isClosed());
    if (y && (await y.$('#accountForm:not([hidden])').catch(() => null))) {
      await y.fill('#accountUser', cred[key].user); await y.fill('#accountPassword', cred[key].password);
      await y.click('#accountForm button[type=submit]');
    }
    const side = app.windows().find(z => !z.isClosed());
    if (side && (await side.$('#side').catch(() => null))) return;
    await sleep(400);
  }
  throw new Error('không mở được công ty ' + key);
}
// Thêm công ty mới từ màn chọn công ty: đăng nhập quản trị bản cài rồi bấm Thêm.
async function themCongTy(app, key) {
  await sleep(1500);
  const w = app.windows().find(y => !y.isClosed());
  await w.waitForSelector('#installUser', {timeout: 30000});
  await w.fill('#installUser', installCred.user);
  await w.fill('#installPassword', installCred.password);
  await w.click('#installLogin button[type=submit]');
  await w.waitForSelector('#installLock:not([hidden])', {timeout: 15000});
  await w.click('#themBtn');
  await activateCompany(w, CT[key]);
  await setupAccount(w, cred[key], 'account');
}
// App đã đóng (app.close() ở bước trước); chờ tiến trình ghi xong rồi mở lại.
async function dongMo(app, ud, gBase) {
  await sleep(3000);
  return launch(ud, gBase);
}
const ownerIds = async app => (await (await cur(app)).evaluate(async () => (await window.hak.owners.list()).owners.map(o => o.id || o.ma || JSON.stringify(o).slice(0, 40)))).sort();

(async () => {
  const fake = new GoogleGiaLap(); const gBase = await fake.start();
  const ud = path.join(base, 'ud');
  let app = await launch(ud, gBase);
  try {
    let w = await app.firstWindow();
    await activateCompany(w, CT.A);
    await setupAccount(w, cred.A, 'single');
    await withAdminPrompt(app, cred.A, () => (async () => (await cur(app)).evaluate(c => window.hak.installAdmin.create(c), installCred))());
    await sleep(1000);
    await withAdminPrompt(app, cred.A, () => (async () => (await cur(app)).evaluate(() => window.hak.lookup.setSheet('https://docs.google.com/spreadsheets/d/SHEET_A_CA06/edit')))());
    const lg = await withAdminPrompt(app, cred.A, () => (async () => (await cur(app)).evaluate(() => window.hak.google.login()))());
    ok('A: đăng nhập Google (giả lập)', lg && lg.ok === true, JSON.stringify(lg).slice(0, 160));
    await (await cur(app)).evaluate(() => window.hak.save({v: 2, rs: {oa: {id: 'oa', info: {ma: 'CR-A', ten: 'CHỦ RỪNG A', cccd: '049000000001'}, forests: {fa: {id: 'fa', info: {maRung: 'R-A', tenRung: 'Rừng A'}, nc: [], dx: [], pc: [], exp: {}}}}}}));
    const ownA1 = await ownerIds(app);

    // Yêu cầu Sheets chậm (giả lập giữ phản hồi 6 giây) rồi đổi công ty trong lúc đang chờ.
    fake.exportDelayMs = 6000;
    const wA = await cur(app);
    const syncDangCho = wA.evaluate(() => window.hak.lookup.sync()).then(r => ({r}), e => ({loi: String(e && e.message || e).slice(0, 160)}));
    for (let i = 0; i < 40 && fake.exportsStarted < 1; i++) await sleep(250);
    ok('giả lập: yêu cầu xuất Sheets đã đến máy chủ và đang bị giữ', fake.exportsStarted === 1 && fake.exports === 0, 'started=' + fake.exportsStarted + ' done=' + fake.exports);
    const doi = await wA.evaluate(() => window.hak.congTy.doi()).catch(e => ({loi: String(e && e.message || e).slice(0, 160)}));
    ok('đổi công ty khi đang có tác vụ Google: bị từ chối (DANG_BAN), không bỏ dở giữa chừng', !!doi && doi.ok === false && doi.code === 'DANG_BAN', JSON.stringify(doi).slice(0, 160));
    const kq = await syncDangCho;
    ok('tác vụ Sheets đang chạy hoàn tất đúng trong công ty A (kết quả đến muộn vẫn thuộc A)', !!kq.r && kq.r.ok === true && fake.exports === 1, JSON.stringify(kq).slice(0, 200));
    // Đăng xuất Google trong lúc yêu cầu đang chờ: kết quả đến muộn không được áp dụng
    fake.exportDelayMs = 6000;
    const sync2 = wA.evaluate(() => window.hak.lookup.sync()).then(r => ({r}), e => ({loi: String(e && e.message || e).slice(0, 160)}));
    for (let i = 0; i < 40 && fake.exportsStarted < 2; i++) await sleep(250);
    const lo = await withAdminPrompt(app, cred.A, () => wA.evaluate(() => window.hak.google.logout())).catch(e => ({loi: String(e && e.message || e).slice(0, 160)}));
    const kq2 = await sync2;
    const stSauLo = await (await cur(app)).evaluate(() => window.hak.google.status());
    const dangXuatThanhCong = lo && lo.ok !== false && !lo.loi;
    ok('đăng xuất trong lúc có yêu cầu đang chờ: đăng xuất thành công và phiên bị xóa', !!dangXuatThanhCong && stSauLo.signedIn === false, 'logout=' + JSON.stringify(lo).slice(0, 100) + ' status=' + JSON.stringify(stSauLo).slice(0, 80));
    ok('kết quả Sheets đến muộn sau đăng xuất bị loại, không báo thành công', !(kq2.r && kq2.r.ok === true), JSON.stringify(kq2).slice(0, 160));
    // Đăng nhập lại để lúc đổi công ty A đang CÓ phiên sống: kiểm tra "mở lại không tự nạp" về sau có ý nghĩa
    const lgTruocDoi = await withAdminPrompt(app, cred.A, () => (async () => (await cur(app)).evaluate(() => window.hak.google.login()))());
    ok('A: đăng nhập lại trước khi đổi công ty (có phiên sống lúc rời A)', lgTruocDoi && lgTruocDoi.ok === true, JSON.stringify(lgTruocDoi).slice(0, 120));
    const stTruocDoi = await (await cur(app)).evaluate(() => window.hak.google.status());
    ok('A: phiên Google đang đăng nhập khi đổi công ty', stTruocDoi.signedIn === true, JSON.stringify(stTruocDoi).slice(0, 120));
    const doi2 = await (await cur(app)).evaluate(() => window.hak.congTy.doi()).catch(e => ({loi: String(e && e.message || e).slice(0, 160)}));
    console.log('đổi công ty sau khi hết tác vụ: ' + JSON.stringify(doi2).slice(0, 120));
    fake.exportDelayMs = 0;
    await app.close();

    // Mở lại: thêm công ty B. B không được nhận kết quả muộn/phiên của A.
    app = await dongMo(app, ud, gBase);
    await themCongTy(app, 'B');
    const stB = await (await cur(app)).evaluate(() => window.hak.google.status());
    ok('B: không có phiên Google của A', stB.signedIn === false, JSON.stringify(stB).slice(0, 160));
    const lkB = await (await cur(app)).evaluate(() => window.hak.lookup.status());
    ok('B: bản tra cứu/Sheet không mang dữ liệu hay liên kết của A', !JSON.stringify(lkB).includes('SHEET_A_CA06') && !/google/i.test(String(lkB.source || '')) , JSON.stringify(lkB).slice(0, 200));
    const ownB = await ownerIds(app);
    ok('B: không lẫn chủ rừng của A', !ownB.includes('oa'), JSON.stringify(ownB));
    await app.close();

    // Quay lại A: dữ liệu offline còn nguyên, không tự nạp phiên Google, kết quả muộn không ghi vào bản tra cứu A
    app = await dongMo(app, ud, gBase);
    await openCongTy(app, 'A');
    const stA = await (await cur(app)).evaluate(() => window.hak.google.status());
    ok('A (quay lại): không tự nạp phiên Google', stA.signedIn === false, JSON.stringify(stA).slice(0, 160));
    const ownA2 = await ownerIds(app);
    ok('A (quay lại): dữ liệu offline còn nguyên', JSON.stringify(ownA2) === JSON.stringify(ownA1) && ownA2.length > 0, JSON.stringify(ownA2));
    const lkA = await (await cur(app)).evaluate(() => window.hak.lookup.status());
    ok('A (quay lại): kết quả đến muộn không được ghi thành bản tra cứu Google của A', !/google/i.test(String(lkA.source || '')), JSON.stringify(lkA).slice(0, 200));
    const lg2 = await withAdminPrompt(app, cred.A, () => (async () => (await cur(app)).evaluate(() => window.hak.google.login()))());
    ok('A (quay lại): đăng nhập lại và dùng Sheets bình thường', lg2 && lg2.ok === true, JSON.stringify(lg2).slice(0, 160));
    const s2 = await (await cur(app)).evaluate(() => window.hak.lookup.sync());
    ok('A (quay lại): Sheets hoạt động sau đăng nhập lại', !!s2 && s2.ok !== false, JSON.stringify(s2).slice(0, 160));
    await app.close();
    console.log('SỐ LIỆU GIẢ LẬP: authPrompts=' + fake.authPrompts + ' tokenRequests=' + fake.tokenRequests + ' exportsStarted=' + fake.exportsStarted + ' exports=' + fake.exports);
  } catch (e) {
    fail++; console.log('LỖI  ngoại lệ: ' + e.message);
    try { await app.close(); } catch (_) {}
  } finally {
    await fake.stop();
    if (!process.env.KEEP_CA06) fs.rmSync(base, {recursive: true, force: true});
  }
  console.log(fail ? 'KẾT QUẢ: CÓ LỖI' : 'KẾT QUẢ: ĐẠT');
  process.exit(fail ? 1 : 0);
})();
