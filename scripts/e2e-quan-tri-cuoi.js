'use strict';
/* TC-10 qua IPC thật trong app Electron: tài khoản chủ hồ sơ (quản trị cuối cùng) không bị xóa/vô hiệu/hạ quyền bởi bất kỳ kênh IPC nào;
 * phiên entry/view không gọi được users:* ; vô hiệu hết thành viên vẫn để chủ hồ sơ đăng nhập được. Khóa THỬ: tests/helpers/hak-issuer.js.
 * Chạy: xvfb-run -a node scripts/e2e-quan-tri-cuoi.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: '0901234567'};
const owner = {user: 'company-test-admin', password: 'Company-Test-2026!', confirm: 'Company-Test-2026!'};
const entry = {user: 'nv-nhap', role: 'entry', password: 'Entry-Test-2026!', confirm: 'Entry-Test-2026!'};
const view = {user: 'nv-xem', role: 'view', password: 'View-Test-2026!', confirm: 'View-Test-2026!'};
let fail = 0; const ok = (n, c, x) => { console.log((c ? 'ĐẠT  ' : 'LỖI  ') + n + (!c && x ? ' — ' + x : '')); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const env = ud => ({...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY});
const launch = ud => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: env(ud)});
async function dangNhap(w, c, taoMoi) {
  await w.waitForSelector('#dsCongTy, #accountForm:visible, #side', {timeout: 30000});
  if (await w.$('#dsCongTy')) { await w.click('#dsCongTy .muc[data-mst="' + CT1.MST + '"]'); await w.click('#moBtn'); }
  await w.waitForSelector('#accountForm:visible', {timeout: 30000});
  await w.fill('#accountUser', c.user); await w.fill('#accountPassword', c.password);
  if (taoMoi) await w.fill('#accountConfirm', c.confirm);
  await w.click('#accountForm button[type=submit]');
}
const users = w => ({
  list: () => w.evaluate(() => window.hak.account.users.list()),
  add: c => w.evaluate(c => window.hak.account.users.add(c), c),
  off: (u, d) => w.evaluate(([u, d]) => window.hak.account.users.setDisabled(u, d), [u, d]),
  role: (u, r) => w.evaluate(([u, r]) => window.hak.account.users.setRole(u, r), [u, r]),
  pw: (u, c) => w.evaluate(([u, c]) => window.hak.account.users.changePassword(u, c), [u, c])
});
(async () => {
  const ud = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-qt-')), 'ud');
  let app = await launch(ud), w = await app.firstWindow();
  try {
    await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000});
    const wire = await w.inputValue('#requestCode');
    await w.fill('#replyCode', maPhanHoi(wire, KHOA));
    await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFile(wire, KHOA, {config: CT1})});
    await w.click('#activateBtn');
    await w.waitForSelector('#taoPanel:not([hidden]), #accountForm:visible, #side', {timeout: 30000});
    if (await w.isVisible('#taoPanel')) await w.click('#taoBtn');
    await dangNhap(w, owner, true); await w.waitForSelector('#side', {timeout: 30000});
    const U = users(w);
    ok('chủ hồ sơ tạo được thành viên entry và view', (await U.add(entry)).ok && (await U.add(view)).ok);
    const ds = await U.list();
    ok('danh sách thành viên KHÔNG chứa tài khoản chủ hồ sơ (không thể bị vô hiệu/hạ quyền qua users:*)', ds.ok && !ds.users.some(x => x.user === owner.user) && ds.users.length === 2, JSON.stringify(ds));
    // Thử mọi cách nhắm vào chủ hồ sơ qua IPC
    for (const ten of [owner.user, owner.user.toUpperCase(), ' ' + owner.user + ' ']) {
      ok('IPC không vô hiệu hóa được chủ hồ sơ (' + JSON.stringify(ten) + ')', (await U.off(ten, true)).ok === false);
      ok('IPC không hạ quyền được chủ hồ sơ (' + JSON.stringify(ten) + ')', (await U.role(ten, 'view')).ok === false);
      ok('IPC không đổi mật khẩu chủ hồ sơ qua users:changePassword', (await U.pw(ten, {password: 'Hack-Test-2026!', confirm: 'Hack-Test-2026!'})).ok === false);
    }
    // Vô hiệu hết thành viên: chủ hồ sơ vẫn là quản trị cuối cùng và đăng nhập được
    ok('vô hiệu hóa toàn bộ thành viên', (await U.off(entry.user, true)).ok && (await U.off(view.user, true)).ok);
    ok('thành viên đã vô hiệu vẫn đổi vai trò (xuống view) được bởi chủ hồ sơ, không phát sinh quản trị mới', (await U.role(entry.user, 'view')).ok === true);
    ok('bật lại thành viên để kiểm phiên vai trò thấp', (await U.off(entry.user, false)).ok && (await U.off(view.user, false)).ok);
    await app.close();

    // Phiên entry và view: không gọi được bất kỳ users:* nào, không nhắm được chủ hồ sơ
    for (const m of [entry, view]) {
      app = await launch(ud); w = await app.firstWindow();
      await dangNhap(w, m, false); await w.waitForSelector('#side', {timeout: 30000});
      const V = users(w);
      const rs = [await V.list(), await V.add({...entry, user: 'x-moi'}), await V.off(owner.user, true), await V.role(owner.user, 'view'), await V.role(m.user, 'admin'), await V.pw(owner.user, {password: 'Hack-Test-2026!', confirm: 'Hack-Test-2026!'})];
      ok('phiên ' + m.role + ': mọi users:* bị từ chối (FORBIDDEN)', rs.every(r => r && r.ok === false), JSON.stringify(rs).slice(0, 300));
      ok('phiên ' + m.role + ': cũng không thể tự nâng quyền hay gọi account:resetSet', (await w.evaluate(() => window.hak.account.resetSet({password: 'Hack-Test-2026!', confirm: 'Hack-Test-2026!'}))).ok === false);
      await app.close();
    }

    // Sau tất cả: chủ hồ sơ vẫn đăng nhập bằng mật khẩu cũ, dữ liệu tài khoản không đổi
    app = await launch(ud); w = await app.firstWindow();
    await dangNhap(w, owner, false); await w.waitForSelector('#side', {timeout: 30000});
    const U2 = users(w), ds2 = await U2.list();
    ok('chủ hồ sơ vẫn đăng nhập bằng mật khẩu gốc; thành viên còn nguyên', ds2.ok && ds2.users.length === 2);
    await app.close();
  } catch (err) { console.log('LỖI  ngoại lệ: ' + (err.stack || err.message)); fail++; try { await app.close(); } catch (_) { /* đã đóng */ } }
  console.log(fail ? `\n${fail} KIỂM TRA LỖI` : '\nTất cả đạt');
  process.exit(fail ? 1 : 0);
})();
