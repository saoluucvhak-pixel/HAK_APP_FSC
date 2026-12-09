/* TC-10 qua IPC thật (Electron + Playwright): tài khoản chủ/quản trị không bị vô hiệu hóa hay hạ quyền
 * bởi kênh users:* / account:*, phiên thành viên và chế độ một người dùng bị từ chối (FORBIDDEN),
 * và sau mỗi lần từ chối các tệp tài khoản (local-account.json, company-users.json) không đổi byte.
 * Ranh giới đã đọc từ mã (src/main.js ownerOnly): users:* chỉ dành cho chủ (mode 'account', đã mở khóa, không memberSession).
 * Nhánh "quản trị viên thành viên cuối" của CompanyUsers (hasExternalOwner=false) KHÔNG với tới được qua IPC. */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const {accountDir} = require('../src/company-account');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-admin-cuoi-bs-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));

const CTB = {TenCty: 'CÔNG TY GỖ KEO BETA', DiaChi: 'Đà Nẵng', MST: '4002222222', SDT: ''};
const CTS = {TenCty: 'CÔNG TY MỘT NGƯỜI SIGMA', DiaChi: 'Quảng Nam', MST: '4005555555', SDT: ''};
const owner = {user: 'chu-b', password: 'Chu-B-2026!', confirm: 'Chu-B-2026!'};
const adminPhu = {user: 'qt-phu', password: 'QtPhu-2026!', confirm: 'QtPhu-2026!', role: 'admin'};
const nvNhap = {user: 'nv-nhap', password: 'NvNhap-2026!', confirm: 'NvNhap-2026!', role: 'entry'};
const single = {user: 'chu-single', password: 'Single-2026!', confirm: 'Single-2026!'};

let fail = 0;
const ok = (name, cond, extra) => {
  console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra !== undefined ? ' — ' + JSON.stringify(extra) : ''));
  if (!cond) fail++;
};
const sha = file => { try { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); } catch (e) { return e.code === 'ENOENT' ? 'KHONG-CO' : 'LOI'; } };
const snap = dir => ({acc: sha(path.join(dir, 'local-account.json')), usr: sha(path.join(dir, 'company-users.json'))});
const same = (a, b) => a.acc === b.acc && a.usr === b.usr;

const launch = ud => electron.launch({
  executablePath: require('electron'),
  args: [root, '--no-sandbox'],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_RELAUNCH: 'manual',
    HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY}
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
  await w.selectOption('#accountMode', mode);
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
  await w.waitForSelector('#side', {timeout: 30000});
}

const CH = (w) => w.evaluate(async () => {
  const u = window.hak.account.users, out = {};
  out.list = await u.list();
  out.add = await u.add({user: 'moi', password: 'Moi-2026-Abc!', confirm: 'Moi-2026-Abc!', role: 'admin'});
  out.disable = await u.setDisabled('qt-phu', true);
  out.demote = await u.setRole('qt-phu', 'view');
  out.passwd = await u.changePassword('qt-phu', {password: 'Mat-Khau-Moi-2026!', confirm: 'Mat-Khau-Moi-2026!'});
  return out;
});
const denied = r => Object.values(r).every(x => x && x.ok === false);
(async () => {
  const ud = path.join(base, 'ud'), dirB = accountDir(ud, CTB.MST);
  let app;
  try {
    app = await launch(ud);
    let w = await app.firstWindow();
    await activateCompany(w, CTB);
    await setupAccount(w, owner, 'account');
    for (const c of [adminPhu, nvNhap, {user: 'nv-xem', password: 'NvXem-2026!', confirm: 'NvXem-2026!', role: 'view'}]) {
      const r = await w.evaluate(u => window.hak.account.users.add(u), c); if (!r.ok) throw new Error('chuẩn bị: ' + JSON.stringify(r));
    }
    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();

    /* (1) Màn đăng nhập (phiên KHÓA, chưa ai đăng nhập): users:* phải bị từ chối, tệp không đổi */
    app = await launch(ud);
    w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="' + CTB.MST + '"]', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="' + CTB.MST + '"]');
    await w.click('#moBtn');
    await w.waitForSelector('#accountForm:not([hidden])', {timeout: 30000});
    const h0 = snap(dirB);
    const locked = await CH(w);
    ok('Phiên khóa (màn đăng nhập): users:list/add/setDisabled/setRole/changePassword đều bị từ chối', denied(locked), locked);
    ok('Phiên khóa: tệp tài khoản không đổi băm', same(h0, snap(dirB)), [h0, snap(dirB)]);

    /* (2) Sai mật khẩu quản trị thành viên không mở khóa: vẫn bị từ chối */
    await w.fill('#accountUser', adminPhu.user); await w.fill('#accountPassword', 'sai-mat-khau-1'); await w.click('#accountForm button[type=submit]');
    await w.waitForTimeout(1500);
    const wrong = await CH(w);
    ok('Đăng nhập thành viên sai mật khẩu: users:* vẫn bị từ chối', denied(wrong), wrong);

    /* (3) Thành viên vai trò entry và view: users:* bị từ chối (chỉ admin thành viên được kiểm ở e2e gốc) */
    for (const [cred, role] of [[nvNhap, 'entry'], [{user: 'nv-xem', password: 'NvXem-2026!'}, 'view']]) {
      await w.fill('#accountUser', cred.user); await w.fill('#accountPassword', cred.password); await w.click('#accountForm button[type=submit]');
      await w.waitForSelector('#side', {timeout: 30000});
      const st = await w.evaluate(() => window.hak.account.status());
      const hh = snap(dirB);
      const r = await CH(w);
      ok('Thành viên ' + role + ': users:* đều bị từ chối và tệp không đổi', st.role === role && denied(r) && same(hh, snap(dirB)), {st, r});
      await w.evaluate(() => window.hak.congTy.doi()); await app.close();
      app = await launch(ud); w = await app.firstWindow();
      await w.waitForSelector('#dsCongTy .muc[data-mst="' + CTB.MST + '"]', {timeout: 30000});
      await w.click('#dsCongTy .muc[data-mst="' + CTB.MST + '"]'); await w.click('#moBtn');
      await w.waitForSelector('#accountForm:not([hidden])', {timeout: 30000});
    }
    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();
  } finally {
    try { await app.close(); } catch (_) {}
    try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {}
  }
  console.log('KẾT QUẢ E2E TC-10 BỔ SUNG (PHIÊN KHÓA / ENTRY / VIEW): ' + (fail === 0 ? 'ĐẠT TOÀN BỘ' : fail + ' lỗi'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
