'use strict';
/* TRẠNG THÁI: CHƯA ĐẠT. Chưa thêm vào scripts/e2e-all.js. Lỗi còn lại: app khởi động lại nhiều lần khi tạo công ty và tài khoản, harness chưa xử lý hết. */
/* E2E Electron (Windows/Linux) — Google GIẢ LẬP trong bộ kiểm thử, chỉ nhánh thử OAuth.
 * Kiểm: (1) mở lại app không nạp token Google cũ, vẫn vào được FSC và dữ liệu offline;
 * (2) đăng nhập Google lại rồi dùng Sheets. Số lần đăng nhập đo bằng GIẢ LẬP, không phải số lần Google thật hỏi.
 * Không kiểm ca lỗi ghi phiên bằng fs (đã có trong bộ đơn vị); không kiểm đổi công ty B→C→A ở đây (xem ux01). */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const {GoogleGiaLap} = require('../tests/helpers/google-gia-lap');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-gg-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CTA = {TenCty: 'CÔNG TY GOOGLE THỬ A', DiaChi: 'Quảng Nam', MST: '4005555555', SDT: ''};
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const launch = (ud, gBase) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env,
  HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1',
  HAKQN_LICENSE_MACHINE: MAY, HAKQN_TEST_GOOGLE_BASE: gBase, HAKQN_TEST_RELAUNCH: 'manual',
  HAKQN_GOOGLE_CLIENT_ID: 'fake-client-id.apps.googleusercontent.com', HAKQN_GOOGLE_CLIENT_SECRET: 'fake-secret'}});


// Sau khi tạo dữ liệu/tài khoản, app chuyển công ty bằng cách thoát và khởi động lại (chế độ manual): script mở lại và chọn công ty A.
async function moLaiCongTy(app, ud, gBase) {
  await new Promise(r => { const p = app.process(); if (p.exitCode !== null) return r(); p.once('exit', r); setTimeout(r, 60000); });
  try { await app.close(); } catch (_) { /* đã thoát */ }
  await new Promise(r => setTimeout(r, 3000));
  const app2 = await launch(ud, gBase);
  const w2 = await app2.firstWindow();
  await w2.waitForSelector('#accountForm:not([hidden]), #side, #requestCode, #moBtn', {timeout: 30000});
  if (await w2.$('#moBtn')) {
    await w2.locator('text=CÔNG TY GOOGLE THỬ A').first().click();
    await w2.waitForSelector('#moBtn:not([disabled])', {timeout: 15000});
    await w2.click('#moBtn');
    await w2.waitForSelector('#accountForm:not([hidden]), #side, #requestCode', {timeout: 60000});
  }
  return {app: app2, w: w2};
}

(async () => {
  const fake = new GoogleGiaLap(); const gBase = await fake.start();
  const ud = path.join(base, 'ud');
  let app = await launch(ud, gBase);
  try {
    let w = await app.firstWindow();
    await w.waitForSelector('#requestCode', {timeout: 30000});
    await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000});
    console.log('BƯỚC activate'); const wire = await w.inputValue('#requestCode');
    await w.fill('#replyCode', maPhanHoi(wire, KHOA));
    await w.setInputFiles('#setupFile', {name: 'HAK.haksetup', mimeType: 'application/json', buffer: taoFileGoc(wire, KHOA, {config: CTA})});
    await w.click('#activateBtn');
    await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000});
    console.log('BƯỚC taoBtn'); await w.click('#taoBtn');
    // Tạo dữ liệu công ty xong, app chuyển sang công ty (khởi động lại)
    ({app, w} = await moLaiCongTy(app, ud, gBase));
    console.log('BƯỚC account'); await w.selectOption('#accountMode', 'single');
    await w.fill('#accountUser', 'gg-admin'); await w.fill('#accountPassword', 'Google-Thu-2026!'); await w.fill('#accountConfirm', 'Google-Thu-2026!');
    await w.click('#accountForm button[type=submit]');
    const thoat = await Promise.race([new Promise(r => app.process().once('exit', () => r(true))), new Promise(r => setTimeout(() => r(false), 15000))]);
    if (thoat) { const r2 = await moLaiCongTy(app, ud, gBase); app = r2.app; w = r2.w; }
    await w.waitForSelector('#side', {timeout: 30000});
    console.log('BƯỚC setSheet'); const sheet = await w.evaluate(() => window.hak.lookup.setSheet('https://docs.google.com/spreadsheets/d/ABCGG1/edit'));
    ok('đặt liên kết Sheets (không cần đăng nhập)', !!sheet && sheet.ok !== false, JSON.stringify(sheet).slice(0, 160));
    console.log('BƯỚC status0'); const st0 = await w.evaluate(() => window.hak.google.status());
    ok('lần đầu: chưa có phiên Google', st0.signedIn === false, JSON.stringify(st0).slice(0, 160));
    const lg1 = await w.evaluate(() => window.hak.google.login());
    ok('đăng nhập Google lần 1 (giả lập) thành công', lg1 && lg1.ok === true, JSON.stringify(lg1).slice(0, 200));
    ok('giả lập: app mở đăng nhập đúng 1 lần', fake.authPrompts === 1, 'authPrompts=' + fake.authPrompts);
    const s1 = await w.evaluate(() => window.hak.lookup.sync());
    const s2 = await w.evaluate(() => window.hak.lookup.sync());
    ok('dùng Sheets hai lần khi đã đăng nhập: không hỏi lại, cả hai thành công', s1 && s2 && fake.exports === 2 && fake.authPrompts === 1, 'exports=' + fake.exports + ' auth=' + fake.authPrompts + ' s1=' + JSON.stringify(s1).slice(0, 120));
    const ownersTruoc = await w.evaluate(async () => (await window.hak.owners.list()).owners.length);
    await app.close();

    // Mở lại app: không được nạp token cũ
    app = await launch(ud, gBase);
    w = await app.firstWindow();
    await w.waitForSelector('#accountForm:not([hidden])', {timeout: 30000});
    await w.fill('#accountUser', 'gg-admin'); await w.fill('#accountPassword', 'Google-Thu-2026!');
    await w.click('#accountForm button[type=submit]');
    await w.waitForSelector('#side', {timeout: 30000});
    const st2 = await w.evaluate(() => window.hak.google.status());
    ok('mở lại app: KHÔNG tự nạp phiên Google cũ', st2.signedIn === false, JSON.stringify(st2).slice(0, 160));
    const syncKhiMo = await w.evaluate(() => window.hak.lookup.sync());
    ok('mở lại app: dùng Sheets khi chưa đăng nhập báo lỗi, không xuất file', !(syncKhiMo && syncKhiMo.ok) && fake.exports === 2, 'exports=' + fake.exports + ' sync=' + JSON.stringify(syncKhiMo).slice(0, 160));
    const ownersSau = await w.evaluate(async () => (await window.hak.owners.list()).owners.length);
    ok('mở lại app: vẫn vào FSC và dữ liệu offline còn nguyên', ownersSau === ownersTruoc && ownersSau > 0, ownersTruoc + ' -> ' + ownersSau);

    const lg2 = await w.evaluate(() => window.hak.google.login());
    ok('đăng nhập Google lại (giả lập): thành công', lg2 && lg2.ok === true, JSON.stringify(lg2).slice(0, 160));
    const s3 = await w.evaluate(() => window.hak.lookup.sync());
    ok('sau khi đăng nhập lại: Sheets hoạt động bình thường', s3 && s3.ok !== false && fake.exports === 3, 'exports=' + fake.exports + ' ' + JSON.stringify(s3).slice(0, 120));
    console.log('SỐ LIỆU GIẢ LẬP: authPrompts=' + fake.authPrompts + ' tokenRequests=' + fake.tokenRequests + ' exports=' + fake.exports);
    await app.close();
  } catch (e) {
    fail++; console.log('LỖI  ngoại lệ: ' + e.message);
    try { await app.close(); } catch (_) {}
  } finally {
    await fake.stop();
    if (!process.env.KEEP_GG) fs.rmSync(base, {recursive: true, force: true});
  }
  console.log(fail ? 'KẾT QUẢ: CÓ LỖI' : 'KẾT QUẢ: ĐẠT');
  process.exit(fail ? 1 : 0);
})();
