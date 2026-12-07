'use strict';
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
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-admin-cuoi-'));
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
/* Gọi toàn bộ kênh có thể chạm tới quyền/tài khoản; trả mã kết quả của từng lệnh. */
const probe = (w, target, pwd, boQuaTatDangNhap = false) => w.evaluate(async ({target, pwd, boQua}) => {
  const u = window.hak.account.users, out = {};
  out.list = await u.list();
  out.disable = await u.setDisabled(target, true);
  out.disableUpper = await u.setDisabled(' ' + target.toUpperCase() + ' ', true);
  out.demote = await u.setRole(target, 'view');
  out.demoteEntry = await u.setRole(target, 'entry');
  out.passwd = await u.changePassword(target, {password: 'Mat-Khau-Moi-2026!', confirm: 'Mat-Khau-Moi-2026!'});
  // Chế độ single: account:disable cần hộp thoại xác thực quản trị (step-up) nên không gọi ở đây.
  if (!boQua) out.accDisable = await window.hak.account.disable({user: target, password: pwd});
  return out;
}, {target, pwd, boQua: boQuaTatDangNhap});

(async () => {
  const ud = path.join(base, 'ud'), ud2 = path.join(base, 'ud-single');
  const dirB = accountDir(ud, CTB.MST), dirS = accountDir(ud2, CTS.MST);
  let app;
  try {
    /* ---- Công ty B: chế độ tài khoản, chủ + quản trị thành viên + nhân viên ---- */
    app = await launch(ud);
    let w = await app.firstWindow();
    await activateCompany(w, CTB);
    await setupAccount(w, owner, 'account');
    const add1 = await w.evaluate(u => window.hak.account.users.add(u), adminPhu);
    const add2 = await w.evaluate(u => window.hak.account.users.add(u), nvNhap);
    ok('Chuẩn bị: chủ thêm được quản trị thành viên và nhân viên nhập liệu', add1.ok && add2.ok, [add1, add2]);

    const channels = await app.evaluate(({ipcMain}) => Object.keys(ipcMain._invokeHandlers ? Object.fromEntries(ipcMain._invokeHandlers) : {}).filter(c => /^(users|account):/.test(c)).sort());
    ok('Kênh IPC users:/account: hiện có không có thao tác xóa tài khoản',
      channels.length > 5 && !channels.some(c => /remove|delete|xoa|purge/i.test(c)), channels);
    const api = await w.evaluate(() => Object.keys(window.hak.account.users).sort());
    ok('API giao diện users chỉ gồm list/add/setDisabled/setRole/changePassword', JSON.stringify(api) === JSON.stringify(['add', 'changePassword', 'list', 'setDisabled', 'setRole']), api);

    // Đối chứng dương: kênh hoạt động thật với chủ (nếu không, các ca từ chối bên dưới là vô nghĩa)
    const dis = await w.evaluate(() => window.hak.account.users.setDisabled('nv-nhap', true));
    const en = await w.evaluate(() => window.hak.account.users.setDisabled('nv-nhap', false));
    const rl = await w.evaluate(() => window.hak.account.users.setRole('nv-nhap', 'view'));
    const rl2 = await w.evaluate(() => window.hak.account.users.setRole('nv-nhap', 'entry'));
    ok('Đối chứng: chủ vô hiệu hóa/kích hoạt và đổi vai trò thành viên được qua IPC', dis.ok && en.ok && rl.ok && rl2.ok, [dis, en, rl, rl2]);

    // (a) Chủ không nằm trong danh sách người dùng nên không thể bị vô hiệu hóa/hạ quyền bằng users:*; account:disable bị chặn khi còn thành viên
    const list0 = await w.evaluate(() => window.hak.account.users.list());
    ok('Danh sách users:list chỉ chứa thành viên, không chứa tài khoản chủ',
      list0.ok && list0.users.length === 2 && !list0.users.some(x => x.user === owner.user), list0);
    const h0 = snap(dirB);
    const ro = await probe(w, owner.user, owner.password);
    ok('Chủ: vô hiệu hóa/hạ quyền/đổi mật khẩu chính tài khoản chủ qua users:* đều bị từ chối',
      ![ro.disable, ro.disableUpper, ro.demote, ro.demoteEntry, ro.passwd].some(r => r.ok), ro);
    ok('Chủ: account:disable bị FORBIDDEN khi còn tài khoản thành viên', ro.accDisable.ok === false && ro.accDisable.code === 'FORBIDDEN', ro.accDisable);
    ok('Sau khi từ chối với tài khoản chủ: local-account.json và company-users.json không đổi băm', same(h0, snap(dirB)), [h0, snap(dirB)]);
    const st = await w.evaluate(() => window.hak.account.status());
    ok('Sau các lệnh trên chủ vẫn ở chế độ tài khoản đã mở khóa', st.mode === 'account' && st.unlocked === true, st);

    // Ranh giới đã biết (không phải bảo vệ): CompanyUsers mặc định hasExternalOwner=true nên chủ vô hiệu hóa được quản trị thành viên duy nhất
    const sole1 = await w.evaluate(() => window.hak.account.users.setDisabled('qt-phu', true));
    const sole2 = await w.evaluate(() => window.hak.account.users.setDisabled('qt-phu', false));
    ok('Ranh giới (theo thiết kế, chủ còn nguyên): chủ vẫn vô hiệu hóa/kích hoạt lại được quản trị thành viên', sole1.ok && sole2.ok, [sole1, sole2]);
    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();

    /* ---- (b) Phiên thành viên (quản trị thành viên) ---- */
    app = await launch(ud);
    w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="' + CTB.MST + '"]', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="' + CTB.MST + '"]');
    await w.click('#moBtn');
    await loginAccount(w, adminPhu);
    const stm = await w.evaluate(() => window.hak.account.status());
    ok('Đăng nhập được bằng quản trị thành viên (memberSession, vai trò admin)', stm.unlocked && stm.user === 'qt-phu' && stm.role === 'admin', stm);
    const h1 = snap(dirB);
    const pm = await w.evaluate(async () => {
      const u = window.hak.account.users;
      return {list: await u.list(), add: await u.add({user: 'moi', password: 'Moi-2026-Abc!', confirm: 'Moi-2026-Abc!', role: 'admin'})};
    });
    const targets = [owner.user, 'qt-phu', 'nv-nhap'];
    const results = [];
    for (const t of targets) results.push([t, await probe(w, t, adminPhu.password)]);
    const allDenied = results.every(([, r]) => [r.list, r.disable, r.disableUpper, r.demote, r.demoteEntry, r.passwd, r.accDisable].every(x => x.ok === false && x.code === 'FORBIDDEN'));
    ok('Phiên thành viên admin: users:list/add/setDisabled/setRole/changePassword và account:disable (nhắm chủ, chính mình, nhân viên) đều FORBIDDEN',
      allDenied && pm.list.code === 'FORBIDDEN' && pm.add.code === 'FORBIDDEN', {pm, results});
    ok('Sau khi phiên thành viên bị từ chối: local-account.json và company-users.json không đổi băm', same(h1, snap(dirB)), [h1, snap(dirB)]);
    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();

    /* ---- Chế độ một người dùng ---- */
    app = await launch(ud2);
    w = await app.firstWindow();
    await activateCompany(w, CTS);
    await setupAccount(w, single, 'single');
    const sst = await w.evaluate(() => window.hak.account.status());
    const hs = snap(dirS);
    const ps = await probe(w, single.user, single.password, true);
    ps.add = await w.evaluate(() => window.hak.account.users.add({user: 'moi', password: 'Moi-2026-Abc!', confirm: 'Moi-2026-Abc!', role: 'admin'}));
    ok('Chế độ single: users:* bị FORBIDDEN (list/add/setDisabled/setRole/changePassword)',
      sst.mode === 'single' && [ps.list, ps.add, ps.disable, ps.disableUpper, ps.demote, ps.demoteEntry, ps.passwd].every(x => x.ok === false && x.code === 'FORBIDDEN'), {sst, ps});
    ok('Chế độ single: sau khi từ chối, local-account.json không đổi băm và company-users.json vẫn không tồn tại', same(hs, snap(dirS)) && snap(dirS).usr === 'KHONG-CO', [hs, snap(dirS)]);
    await w.evaluate(() => window.hak.congTy.doi());
    await app.close();
  } finally {
    try { await app.close(); } catch (_) {}
    try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {}
  }
  console.log('KẾT QUẢ E2E TC-10 (ADMIN CUỐI QUA IPC): ' + (fail === 0 ? 'ĐẠT TOÀN BỘ' : fail + ' lỗi'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
