'use strict';
/* E2E Electron (Windows/Linux) — OAuth Ca 03: A → B → C → A với Google GIẢ LẬP (chỉ nhánh thử).
 * Kiểm: mỗi công ty có phiên Google riêng; đổi công ty không dùng lại phiên/Sheet của công ty khác;
 * dữ liệu offline của từng công ty còn nguyên; số lần mở đăng nhập/đổi mã/xuất Sheets đo bằng GIẢ LẬP, không phải Google thật. */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const {GoogleGiaLap} = require('../tests/helpers/google-gia-lap');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-ca03-'));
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
  // Token Google legacy tồn tại sẵn từ bản cũ: không được nạp, chuyển, xóa hay hồi sinh (quyết định chính sách 3.9.1)
  fs.mkdirSync(ud, {recursive: true});
  const legacyFile = path.join(ud, 'google-token.bin');
  let app = await launch(ud, gBase);
  // Token legacy MÃ HÓA HỢP LỆ bằng safeStorage thật của Electron (nếu có đường chuyển đổi, nó giải mã được và sẽ tạo token theo công ty)
  const legacyB64 = await app.evaluate(({safeStorage}) => safeStorage.isEncryptionAvailable() ? safeStorage.encryptString('legacy-refresh-token-khong-duoc-nap').toString('base64') : null);
  if (legacyB64) ok('tạo được token legacy mã hóa hợp lệ bằng safeStorage', true);
  else if (process.platform === 'win32') ok('tạo được token legacy mã hóa hợp lệ bằng safeStorage (DPAPI trên Windows)', false);
  else console.log('BỎ QUA  token legacy mã hóa hợp lệ: safeStorage không khả dụng trên máy này (không có kho khóa); ca chạy bắt buộc trên Windows');
  const legacyBytes = Buffer.from(legacyB64 || 'AA==', 'base64');
  fs.writeFileSync(legacyFile, legacyBytes);
  const tokenFilesDuoi = dir => { const out = []; const walk = d => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, {withFileTypes: true}) : []) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name === 'google-tokens') for (const t of fs.readdirSync(f)) out.push(path.join(f, t)); else walk(f); } } }; walk(dir); return out; };
  try {
    // ---- Công ty A: thiết lập, đăng nhập Google, dùng Sheets, ghi dữ liệu offline
    let w = await app.firstWindow();
    await activateCompany(w, CT.A);
    await setupAccount(w, cred.A, 'single');
    const stA0 = await (await cur(app)).evaluate(() => window.hak.google.status());
    ok('A: có token legacy trên đĩa nhưng KHÔNG tự đăng nhập Google', stA0.signedIn === false, JSON.stringify(stA0).slice(0, 160));
    ok('A: token legacy hợp lệ trên đĩa không sinh tệp token theo công ty và không có yêu cầu đổi mã', tokenFilesDuoi(ud).length === 0 && fake.tokenRequests === 0, 'files=' + JSON.stringify(tokenFilesDuoi(ud)) + ' tokenRequests=' + fake.tokenRequests);
    const instA = await withAdminPrompt(app, cred.A, () => (async () => (await cur(app)).evaluate(c => window.hak.installAdmin.create(c), installCred))());
    ok('A: tạo quản trị bản cài', !!instA && instA.ok !== false, JSON.stringify(instA).slice(0, 120));
    await sleep(1000);
    const sheetA = await withAdminPrompt(app, cred.A, () => (async () => (await cur(app)).evaluate(() => window.hak.lookup.setSheet('https://docs.google.com/spreadsheets/d/SHEET_A_CA03/edit')))());
    ok('A: đặt Sheet A', !!sheetA && sheetA.ok !== false, JSON.stringify(sheetA).slice(0, 120));
    const lgA = await withAdminPrompt(app, cred.A, () => (async () => (await cur(app)).evaluate(() => window.hak.google.login()))());
    ok('A: đăng nhập Google (giả lập)', lgA && lgA.ok === true, JSON.stringify(lgA).slice(0, 160));
    const syncA1 = await (await cur(app)).evaluate(() => window.hak.lookup.sync());
    ok('A: Sheets dùng được sau đăng nhập', !!syncA1 && syncA1.ok !== false, JSON.stringify(syncA1).slice(0, 120));
    await (await cur(app)).evaluate(() => window.hak.save({v: 2, rs: {oa: {id: 'oa', info: {ma: 'CR-A', ten: 'CHỦ RỪNG A', cccd: '049000000001'}, forests: {fa: {id: 'fa', info: {maRung: 'R-A', tenRung: 'Rừng A'}, nc: [], dx: [], pc: [], exp: {}}}}}}));
    const ownA1 = await ownerIds(app);
    console.log('[A] số đếm sau bước A: authPrompts=' + fake.authPrompts + ' exports=' + fake.exports + ' owners=' + JSON.stringify(ownA1));
    const authAfterA = fake.authPrompts, exportsAfterA = fake.exports;
    await app.close();

    // ---- Công ty B: thêm từ launcher; B không được kế thừa phiên/Sheet của A
    app = await dongMo(app, ud, gBase);
    await themCongTy(app, 'B');
    const stB0 = await (await cur(app)).evaluate(() => window.hak.google.status());
    ok('B: không có phiên Google (không dùng lại của A)', stB0.signedIn === false, JSON.stringify(stB0).slice(0, 160));
    const syncB0 = await (await cur(app)).evaluate(() => window.hak.lookup.sync());
    ok('B: không dùng phiên Google của A để xuất Sheets', fake.exports === exportsAfterA, 'exports=' + fake.exports + ' ' + JSON.stringify(syncB0).slice(0, 120));
    await sensitive(app, 'B', () => (async () => (await cur(app)).evaluate(() => window.hak.lookup.setSheet('https://docs.google.com/spreadsheets/d/SHEET_B_CA03/edit')))());
    const lgB = await sensitive(app, 'B', () => (async () => (await cur(app)).evaluate(() => window.hak.google.login()))());
    ok('B: đăng nhập Google riêng (giả lập)', lgB && lgB.ok === true, JSON.stringify(lgB).slice(0, 160));
    const syncB1 = await (await cur(app)).evaluate(() => window.hak.lookup.sync());
    ok('B: Sheets dùng được bằng phiên của B', !!syncB1 && syncB1.ok !== false, JSON.stringify(syncB1).slice(0, 120));
    await (await cur(app)).evaluate(() => window.hak.save({v: 2, rs: {ob: {id: 'ob', info: {ma: 'CR-B', ten: 'CHỦ RỪNG B', cccd: '049000000002'}, forests: {fb: {id: 'fb', info: {maRung: 'R-B', tenRung: 'Rừng B'}, nc: [], dx: [], pc: [], exp: {}}}}}}));
    const authAfterB = fake.authPrompts, exportsAfterB = fake.exports;
    console.log('[B] số đếm sau bước B: authPrompts=' + authAfterB + ' exports=' + exportsAfterB);
    await app.close();

    // ---- Công ty C
    app = await dongMo(app, ud, gBase);
    await themCongTy(app, 'C');
    const stC0 = await (await cur(app)).evaluate(() => window.hak.google.status());
    ok('C: không có phiên Google từ A hay B', stC0.signedIn === false, JSON.stringify(stC0).slice(0, 160));
    await sensitive(app, 'C', () => (async () => (await cur(app)).evaluate(() => window.hak.lookup.setSheet('https://docs.google.com/spreadsheets/d/SHEET_C_CA03/edit')))());
    const lgC = await sensitive(app, 'C', () => (async () => (await cur(app)).evaluate(() => window.hak.google.login()))());
    ok('C: đăng nhập Google riêng (giả lập)', lgC && lgC.ok === true, JSON.stringify(lgC).slice(0, 160));
    const syncC1 = await (await cur(app)).evaluate(() => window.hak.lookup.sync());
    ok('C: Sheets dùng được bằng phiên của C', !!syncC1 && syncC1.ok !== false, JSON.stringify(syncC1).slice(0, 120));
    await (await cur(app)).evaluate(() => window.hak.save({v: 2, rs: {oc: {id: 'oc', info: {ma: 'CR-C', ten: 'CHỦ RỪNG C', cccd: '049000000003'}, forests: {fc: {id: 'fc', info: {maRung: 'R-C', tenRung: 'Rừng C'}, nc: [], dx: [], pc: [], exp: {}}}}}}));
    const authAfterC = fake.authPrompts, exportsAfterC = fake.exports;
    await app.close();

    // ---- Quay lại A: phiên Google của A không được tự dùng; dữ liệu A còn, không thấy B/C
    app = await dongMo(app, ud, gBase);
    await openCongTy(app, 'A');
    const stA2 = await (await cur(app)).evaluate(() => window.hak.google.status());
    ok('A (quay lại): không tự nạp phiên Google cũ', stA2.signedIn === false, JSON.stringify(stA2).slice(0, 160));
    const ownA2 = await ownerIds(app);
    ok('A (quay lại): dữ liệu offline của A còn nguyên và không lẫn B/C', JSON.stringify(ownA2) === JSON.stringify(ownA1) && ownA2.length > 0 && !ownA2.some(x => /ob|oc/.test(x)), JSON.stringify(ownA2));
    const syncA2 = await (await cur(app)).evaluate(() => window.hak.lookup.sync());
    ok('A (quay lại): Sheets báo lỗi khi chưa đăng nhập lại, không xuất file', !(syncA2 && syncA2.ok) && fake.exports === exportsAfterC, 'exports=' + fake.exports + ' ' + JSON.stringify(syncA2).slice(0, 120));
    const lgA2 = await withAdminPrompt(app, cred.A, () => (async () => (await cur(app)).evaluate(() => window.hak.google.login()))());
    ok('A (quay lại): đăng nhập Google lại (giả lập) thành công', lgA2 && lgA2.ok === true, JSON.stringify(lgA2).slice(0, 160));
    const syncA3 = await (await cur(app)).evaluate(() => window.hak.lookup.sync());
    ok('A (quay lại): Sheets hoạt động sau đăng nhập lại', !!syncA3 && syncA3.ok !== false, JSON.stringify(syncA3).slice(0, 120));
    await app.close();

    ok('token legacy google-token.bin còn nguyên từng byte, không bị xóa/ghi đè sau A→B→C→A và đăng nhập/đăng xuất', fs.existsSync(legacyFile) && fs.readFileSync(legacyFile).equals(legacyBytes));
    ok('không sinh marker di chuyển token legacy', !fs.existsSync(path.join(ud, 'google-token-migration.json')));
    const tong = {authPrompts: fake.authPrompts, tokenRequests: fake.tokenRequests, exports: fake.exports};
    console.log('SỐ LIỆU GIẢ LẬP THEO CÔNG TY: sau A auth=' + authAfterA + ' xuất=' + exportsAfterA + ' | sau B auth=' + authAfterB + ' xuất=' + exportsAfterB + ' | sau C auth=' + authAfterC + ' xuất=' + exportsAfterC + ' | tổng=' + JSON.stringify(tong));
  } catch (e) {
    fail++; console.log('LỖI  ngoại lệ: ' + e.message);
    try { await app.close(); } catch (_) {}
  } finally {
    await fake.stop();
    if (!process.env.KEEP_CA03) fs.rmSync(base, {recursive: true, force: true});
  }
  console.log(fail ? 'KẾT QUẢ: CÓ LỖI' : 'KẾT QUẢ: ĐẠT');
  process.exit(fail ? 1 : 0);
})();
