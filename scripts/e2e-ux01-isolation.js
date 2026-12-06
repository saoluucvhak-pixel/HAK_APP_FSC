'use strict';
/* Nghiệm thu E2E thật (Electron + Playwright) cho UX-01, cách ly phiên A->B->C->A,
 * bản nháp, phân quyền view, tìm kiếm Launcher, và kiểm tra URL Google Sheets. */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-ux01-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));

const CTA = {TenCty: 'CÔNG TY LÂM NGHIỆP ALPHA', DiaChi: 'Quảng Nam', MST: '4001111111', SDT: ''};
const CTB = {TenCty: 'CÔNG TY GỖ KEO BETA', DiaChi: 'Đà Nẵng', MST: '4002222222', SDT: ''};
const CTC = {TenCty: 'CÔNG TY KHAI THÁC GAMMA', DiaChi: 'Quảng Ngãi', MST: '4003333333', SDT: ''};

const installCred = {user: 'install-admin', password: 'Install-Admin-2026!', confirm: 'Install-Admin-2026!'};
const credA = {user: 'single-admin-a', password: 'Single-A-2026!', confirm: 'Single-A-2026!'};
const credB = {user: 'admin-b', password: 'Admin-B-2026!', confirm: 'Admin-B-2026!'};
const entryB = {user: 'entry-b', password: 'Entry-B-2026!', confirm: 'Entry-B-2026!', role: 'entry'};
const viewB = {user: 'view-b', password: 'View-B-2026!', confirm: 'View-B-2026!', role: 'view'};
const credC = {user: 'admin-c', password: 'Admin-C-2026!', confirm: 'Admin-C-2026!'};

let fail = 0;
const ok = (name, cond, extra) => {
  console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : ''));
  if (!cond) fail++;
};

const launch = (ud, extraEnv = {}) => electron.launch({
  executablePath: require('electron'),
  args: [root, '--no-sandbox'],
  env: {
    ...process.env,
    HAKQN_USERDATA: ud,
    HAKQN_CLOSE: 'discard',
    HAKQN_PRINT_DIR: path.join(base, 'pdf'),
    HAKQN_TEST_RELAUNCH: 'manual',
    HAKQN_LICENSE_ENFORCE: '1',
    HAKQN_LICENSE_ISSUER: KHOA.publicKey,
    HAKQN_LICENSE_PLAIN: '1',
    HAKQN_LICENSE_MACHINE: MAY,
    ...extraEnv
  }
});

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

async function setupAccount(w, cred, mode) {
  await w.waitForSelector('#accountForm:not([hidden])', {timeout: 30000});
  if (mode === 'single') {
    await w.selectOption('#accountMode', 'single');
  } else {
    await w.selectOption('#accountMode', 'account');
  }
  await w.fill('#accountUser', cred.user);
  await w.fill('#accountPassword', cred.password);
  await w.fill('#accountConfirm', cred.confirm);
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side', {timeout: 30000});
}

async function loginAccount(w, cred) {
  await w.waitForSelector('#accountForm:not([hidden])', {timeout: 30000});
  await w.fill('#accountUser', cred.user);
  await w.fill('#accountPassword', cred.password);
  await w.click('#accountForm button[type=submit]');
}

async function seedCompany(w, ownerId, ownerName, forestId, maRung) {
  const db = {
    v: 2,
    rs: {
      [ownerId]: {
        id: ownerId,
        info: {ma: 'CR-' + maRung, ten: ownerName, cccd: '049000000001'},
        forests: {
          [forestId]: {
            id: forestId,
            info: {maRung, tenRung: 'Rừng ' + maRung, diaDiem: 'Thôn ' + maRung, dienTich: 2, dinhMucTanHa: 10, donGia: 340000, giayTo: [{loai: 'Khác', ten: 'Hồ sơ ' + maRung, so: 'ATTACH-' + maRung}]},
            nc: [],
            dx: [],
            pc: [{stt: 1, ngay: '05/01/2026', bienSo: '92C-11111', soPhieu: 'P-' + maRung, kl: 12.5}],
            exp: {}
          }
        }
      }
    }
  };
  const res = await w.evaluate(d => window.hak.save(d), db);
  return res;
}

async function printConcurrently(app, w) {
  await app.evaluate(({BrowserWindow}) => {
    const loadFile = BrowserWindow.prototype.loadFile;
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    const files = [];
    globalThis.reportProbe = {files, release};
    BrowserWindow.prototype.loadFile = async function (file, ...args) {
      if (/[/\\]in-tam[/\\]/.test(file)) {
        files.push(file);
        await wait;
      }
      return loadFile.call(this, file, ...args);
    };
  });
  const printed = w.evaluate(() => Promise.all(['A1', 'A2'].map(id =>
    window.hak.inHtml('<!doctype html><html><head><title>' + id + '</title></head><body>REPORT-' + id + '</body></html>', 'report-' + id))));
  let files = [];
  try {
    for (let tries = 0; tries < 50 && files.length !== 2; tries++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      files = await app.evaluate(() => globalThis.reportProbe.files);
    }
    ok('Hai báo cáo đang in đồng thời giữ tệp HTML riêng, không xóa của nhau',
      files.length === 2 && path.dirname(files[0]) !== path.dirname(files[1]) &&
      files.every(f => fs.existsSync(f)) && files.every(f => fs.readFileSync(f, 'utf8').includes('Content-Security-Policy')));
  } finally { await app.evaluate(() => globalThis.reportProbe.release()); }
  const reports = await printed;
  ok('Chromium xuất đủ hai PDF và dọn từng thư mục tạm sau khi đóng cửa sổ',
    reports.every(r => r.ok && fs.readFileSync(r.file).subarray(0, 5).toString() === '%PDF-') &&
    files.length === 2 && files.every(f => !fs.existsSync(path.dirname(f))));
  return files[0] && path.dirname(path.dirname(files[0]));
}

async function withAdminPrompt(app, cred, fn) {
  const popupPromise = app.waitForEvent('window', {timeout: 15000});
  const opPromise = fn();
  const popup = await popupPromise;
  await popup.waitForSelector('#adminUser', {timeout: 10000});
  await popup.fill('#adminUser', cred.user);
  await popup.fill('#adminPassword', cred.password);
  await popup.click('#adminSubmit');
  return await opPromise;
}

(async () => {
  const ud = path.join(base, 'ud');
  let app = await launch(ud);
  try {
    let w = await app.firstWindow();

    // 1. Tạo công ty A (Single/Direct)
    await activateCompany(w, CTA);
    await setupAccount(w, credA, 'single');
    ok('Công ty A (Single): lưu dữ liệu thành công', (await seedCompany(w, 'oa', 'CHỦ RỪNG A', 'fa', 'RA1')).ok);
    const instCreate = await withAdminPrompt(app, credA, () => w.evaluate(c => window.hak.installAdmin.create(c), installCred));
    ok('Thiết lập Install Admin thành công từ công ty đầu tiên', instCreate && instCreate.ok);
    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();

    // 2. Mở lại app -> Launcher luôn xuất hiện, không tự mở A, hiển thị đủ thông tin & tìm kiếm
    app = await launch(ud);
    w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="4001111111"]', {timeout: 30000});
    const textA = await w.innerText('#dsCongTy .muc[data-mst="4001111111"]');
    ok('Launcher hiển thị tên, MST, hạn giấy phép và chế độ Một người dùng',
      textA.includes('ALPHA') && textA.includes('4001111111') && textA.includes('Một người dùng') && textA.includes('Hết hạn:'));

    // Đăng nhập Install Admin để thêm công ty B
    await w.fill('#installUser', installCred.user);
    await w.fill('#installPassword', installCred.password);
    await w.click('#installLogin button[type=submit]');
    await w.waitForSelector('#installLock:not([hidden])', {timeout: 15000});
    await w.click('#themBtn');
    await activateCompany(w, CTB);
    await setupAccount(w, credB, 'account');
    ok('Công ty B (Account): lưu dữ liệu thành công', (await seedCompany(w, 'ob', 'CHỦ RỪNG B', 'fb', 'RB1')).ok);
    ok('Tạo tài khoản entry và view cho Công ty B',
      (await w.evaluate(u => window.hak.account.users.add(u), entryB)).ok &&
      (await w.evaluate(u => window.hak.account.users.add(u), viewB)).ok);
    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();

    // 3. Thêm công ty C (Account)
    app = await launch(ud);
    w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="4002222222"]', {timeout: 30000});
    await w.fill('#installUser', installCred.user);
    await w.fill('#installPassword', installCred.password);
    await w.click('#installLogin button[type=submit]');
    await w.waitForSelector('#installLock:not([hidden])', {timeout: 15000});
    await w.click('#themBtn');
    await activateCompany(w, CTC);
    await setupAccount(w, credC, 'account');
    ok('Công ty C (Account): lưu dữ liệu thành công', (await seedCompany(w, 'oc', 'CHỦ RỪNG C', 'fc', 'RC1')).ok);
    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();

    // 4. Mở lại app: kiểm tra Launcher tìm kiếm + mở A (Single không mật khẩu, không Install Admin)
    app = await launch(ud);
    w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="4003333333"]', {timeout: 30000});
    const textB = await w.innerText('#dsCongTy .muc[data-mst="4002222222"]');
    ok('Launcher hiển thị chế độ Nhiều người dùng (Tài khoản) cho B', textB.includes('Nhiều người dùng'));
    await w.fill('#timCongTy', 'BETA');
    ok('Tìm kiếm công ty theo tên lọc đúng công ty B',
      (await w.$$('#dsCongTy .muc')).length === 1 && !!(await w.$('#dsCongTy .muc[data-mst="4002222222"]')));
    await w.fill('#timCongTy', '4001111111');
    ok('Tìm kiếm công ty theo MST lọc đúng công ty A',
      (await w.$$('#dsCongTy .muc')).length === 1 && !!(await w.$('#dsCongTy .muc[data-mst="4001111111"]')));
    await w.fill('#timCongTy', '');
    await w.click('#dsCongTy .muc[data-mst="4001111111"]');
    await w.click('#moBtn');
    await w.waitForSelector('#side', {timeout: 30000});
    const ownersA = await w.evaluate(() => window.hak.loadSync().db.rs);
    const scopeA = await printConcurrently(app, w);
    ok('A->B->C->A: mở A (Single) không cần Install Admin hay mật khẩu, đúng dữ liệu A',
      ownersA.oa?.info?.ten === 'CHỦ RỪNG A' && !ownersA.ob && !ownersA.oc);

    // Kiểm tra Google Sheets URL validation trên app thật (trong single mode cần step-up prompt)
    const badSheet = await withAdminPrompt(app, credA, () => w.evaluate(() => window.hak.lookup.setSheet('https://evil.com/spreadsheets/d/ABC123/edit')));
    const goodSheet = await withAdminPrompt(app, credA, () => w.evaluate(() => window.hak.lookup.setSheet('https://docs.google.com/spreadsheets/d/ABC123/edit')));
    ok('Google Sheets URL từ chối domain lạ và chấp nhận docs.google.com', !badSheet.ok && goodSheet.ok);

    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();

    // 5. Mở B bằng viewB -> kiểm tra chặn draft:write, db:save, google:login
    app = await launch(ud);
    w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="4002222222"]', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="4002222222"]');
    await w.click('#moBtn');
    // Đăng nhập sai bằng tài khoản của C phải thất bại
    await loginAccount(w, credC);
    await w.locator('#accountFeedback').filter({hasText: 'không đúng'}).waitFor();
    ok('Tài khoản công ty C không đăng nhập được vào công ty B', true);
    // Đăng nhập bằng viewB
    await loginAccount(w, viewB);
    await w.waitForSelector('#side', {timeout: 30000});
    const viewChecks = await w.evaluate(async () => {
      const dr = window.hak.draft.write('{"test":1}');
      const sv = await window.hak.save({v: 2, rs: {}});
      const gl = await window.hak.google.login();
      const report = await window.hak.inHtml('<p>VIEW EXPORT</p>', 'denied');
      return {dr, sv, gl, report};
    });
    ok('Tài khoản view bị chặn draft:write, db:save, google:login và print:html ở IPC',
      viewChecks.dr.code === 'FORBIDDEN' && viewChecks.sv.code === 'FORBIDDEN' && viewChecks.gl.code === 'FORBIDDEN' && viewChecks.report.code === 'FORBIDDEN');
    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();

    // 6. Mở B bằng adminB -> tạo bản nháp, kiểm tra Quay lại (back) giữ nguyên, rồi Lưu (save) khi đổi sang C
    app = await launch(ud, {HAKQN_CLOSE: 'back'});
    w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="4002222222"]', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="4002222222"]');
    await w.click('#moBtn');
    await loginAccount(w, credB);
    await w.waitForSelector('#side', {timeout: 30000});
    const draftRes = await w.evaluate(() => window.hak.draft.write(JSON.stringify({at: new Date().toISOString(), congTy: '4002222222', lots: {'ob|fb': {id: 'fb'}}, stages: {}})));
    ok('adminB ghi được bản nháp IPC cho B', draftRes && draftRes.ok);
    await w.evaluate(() => {
      const db = window.hak.loadSync().db;
      db.rs.ob.forests.fb.info.tenRung = 'Rừng B đã sửa';
      window.__stDirty = () => ['ob|fb'];
      window.__stSaveAll = async () => window.hak.save(db);
    });
    const backSwitch = await w.evaluate(() => window.hak.congTy.doi());
    ok('Hủy đổi công ty (Quay lại) khi có thay đổi chưa lưu giữ nguyên phiên B', backSwitch && backSwitch.canceled === true);
    await w.evaluate(() => { window.__stDirty = () => []; });
    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();

    // 7. Mở C bằng adminC -> không thấy bản nháp của B, đúng dữ liệu C
    app = await launch(ud);
    w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="4003333333"]', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="4003333333"]');
    await w.click('#moBtn');
    await loginAccount(w, credC);
    await w.waitForSelector('#side', {timeout: 30000});
    const cCheck = await w.evaluate(() => ({
      draft: window.hak.draft.read(),
      rs: window.hak.loadSync().db.rs
    }));
    ok('Công ty C không thấy bản nháp của B và chỉ thấy dữ liệu C',
      cCheck.draft.ok && cCheck.draft.data === null && cCheck.rs.oc?.info?.ten === 'CHỦ RỪNG C' && !cCheck.rs.oa && !cCheck.rs.ob);

    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();

    // 8. Trở về A sau B và C; kiểm tra hồ sơ giấy tờ và lượt in quay lại đúng phạm vi.
    app = await launch(ud);
    w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="4001111111"]', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="4001111111"]');
    await w.click('#moBtn');
    await w.waitForSelector('#side', {timeout: 30000});
    const finalA = await w.evaluate(() => window.hak.loadSync().db.rs);
    ok('A → B → C → A: hồ sơ giấy tờ của A giữ nguyên và không có hồ sơ B/C',
      finalA.oa?.forests?.fa?.info.giayTo?.[0]?.so === 'ATTACH-RA1' && !finalA.ob && !finalA.oc);
    const repeatedScopeA = await printConcurrently(app, w);
    ok('A → B → C → A: cùng danh tính báo cáo qua hai tiến trình Electron', !!scopeA && scopeA === repeatedScopeA);
    await app.close();
  } finally {
    try { await app.close(); } catch (_) {}
    try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {}
  }
  console.log('KẾT QUẢ E2E UX-01 & CÁCH LY: ' + (fail === 0 ? 'ĐẠT TOÀN BỘ' : fail + ' lỗi'));
  process.exit(fail ? 1 : 0);
})();
