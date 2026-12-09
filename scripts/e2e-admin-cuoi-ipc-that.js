'use strict';
/* TC-10 / lớp L13 qua IPC THẬT: nhánh "quản trị viên thành viên cuối" của CompanyUsers (hasExternalOwner=false).
 * Sản phẩm luôn tạo CompanyUsers với hasExternalOwner=true (chủ là quản trị bên ngoài sổ thành viên) nên nhánh này không với tới được;
 * cổng kiểm thử HAKQN_TEST_NO_EXTERNAL_OWNER=1 (src/main.js, chỉ hiệu lực khi !app.isPackaged, bị xóa khỏi gói phát hành) bật nó để chứng minh
 * đường users:setDisabled / users:setRole thật từ chối khi nhắm quản trị viên thành viên cuối, và dữ liệu không đổi băm.
 * Kịch bản: (1) quản trị thành viên duy nhất: khóa/hạ quyền bị từ chối kèm thông báo bảo vệ, băm không đổi;
 * (2) thêm quản trị thứ hai: khóa được một người, người còn lại bị chặn; (3) khôi phục: kích hoạt lại, đăng nhập thành viên, thao tác hợp lệ vẫn chạy;
 * (4) đối chứng: bỏ biến thử thì hành vi sản phẩm (hasExternalOwner=true) cho phép khóa quản trị thành viên duy nhất — chứng tỏ cổng thử không "chạy ngầm". */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const {accountDir} = require('../src/company-account');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-admin-cuoi-ipc-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CTB = {TenCty: 'CÔNG TY GỖ KEO BETA', DiaChi: 'Đà Nẵng', MST: '4002222222', SDT: ''};
const owner = {user: 'chu-b', password: 'Chu-B-2026!', confirm: 'Chu-B-2026!'};
const adminPhu = {user: 'qt-phu', password: 'QtPhu-2026!', confirm: 'QtPhu-2026!', role: 'admin'};
const adminHai = {user: 'qt-hai', password: 'QtHai-2026!', confirm: 'QtHai-2026!', role: 'admin'};
const nvNhap = {user: 'nv-nhap', password: 'NvNhap-2026!', confirm: 'NvNhap-2026!', role: 'entry'};

let fail = 0;
const ok = (name, cond, extra) => {
  console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra !== undefined ? ' — ' + JSON.stringify(extra) : ''));
  if (!cond) fail++;
};
const sha = file => { try { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); } catch (e) { return e.code === 'ENOENT' ? 'KHONG-CO' : 'LOI'; } };
const snap = dir => ({acc: sha(path.join(dir, 'local-account.json')), usr: sha(path.join(dir, 'company-users.json'))});
const same = (a, b) => a.acc === b.acc && a.usr === b.usr;
const bvCuoi = r => !!r && r.ok === false && /quản trị viên cuối/.test(r.error || '') && r.code === undefined;   // từ chối do CompanyUsers, không phải do cổng IPC (FORBIDDEN)
const roster = dir => { const d = JSON.parse(fs.readFileSync(path.join(dir, 'company-users.json'), 'utf8')); return d.users.map(u => u.user + ':' + u.role + ':' + (u.disabled ? 'khoa' : 'hd')).join(','); };

const launch = (ud, {hook = true} = {}) => electron.launch({
  executablePath: require('electron'),
  args: [root, '--no-sandbox'],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_RELAUNCH: 'manual',
    HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY,
    ...(hook ? {HAKQN_TEST_NO_EXTERNAL_OWNER: '1'} : {HAKQN_TEST_NO_EXTERNAL_OWNER: ''})}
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
async function moCongTy(app, mst) {
  const w = await app.firstWindow();
  await w.waitForSelector('#dsCongTy .muc[data-mst="' + mst + '"]', {timeout: 30000});
  await w.click('#dsCongTy .muc[data-mst="' + mst + '"]');
  await w.click('#moBtn');
  await w.waitForSelector('#accountForm:not([hidden])', {timeout: 30000});
  return w;
}
async function dong(app, w) { try { await w.evaluate(() => window.hak.congTy.doi()); } catch (_) {} await app.close(); }
const U = (w, fn, ...a) => w.evaluate(([f, args]) => window.hak.account.users[f](...args), [fn, a]);

(async () => {
  const ud = path.join(base, 'ud'), dirB = accountDir(ud, CTB.MST);
  let app, w;
  try {
    app = await launch(ud);
    w = await app.firstWindow();
    await activateCompany(w, CTB);
    await setupAccount(w, owner, 'account');
    for (const c of [adminPhu, nvNhap]) { const r = await U(w, 'add', c); if (!r.ok) throw new Error('chuẩn bị: ' + JSON.stringify(r)); }

    /* (1) quản trị thành viên duy nhất */
    const h1 = snap(dirB), ros1 = roster(dirB);
    const rej = {
      disable: await U(w, 'setDisabled', 'qt-phu', true),
      disableUpper: await U(w, 'setDisabled', ' QT-PHU ', true),
      demoteEntry: await U(w, 'setRole', 'qt-phu', 'entry'),
      demoteView: await U(w, 'setRole', 'qt-phu', 'view'),
      demoteUpper: await U(w, 'setRole', 'QT-Phu', 'view')
    };
    ok('IPC thật: users:setDisabled nhắm quản trị thành viên duy nhất (cả chữ HOA/khoảng trắng) bị từ chối bằng thông báo bảo vệ "quản trị viên cuối"', bvCuoi(rej.disable) && bvCuoi(rej.disableUpper), rej);
    ok('IPC thật: users:setRole hạ quyền quản trị thành viên duy nhất (entry/view, HOA/thường) bị từ chối bằng thông báo bảo vệ "quản trị viên cuối"', bvCuoi(rej.demoteEntry) && bvCuoi(rej.demoteView) && bvCuoi(rej.demoteUpper), rej);
    ok('Sau từ chối: băm local-account.json và company-users.json không đổi; danh sách vẫn qt-phu:admin:hd', same(h1, snap(dirB)) && roster(dirB) === ros1 && /qt-phu:admin:hd/.test(roster(dirB)), [h1, snap(dirB), roster(dirB)]);
    const okSame = await U(w, 'setRole', 'qt-phu', 'admin');
    const ctrl = await U(w, 'setDisabled', 'nv-nhap', true), ctrl2 = await U(w, 'setDisabled', 'nv-nhap', false);
    ok('Đối chứng dương: đặt admin->admin hợp lệ; khóa/kích hoạt nhân viên (không phải admin) không bị chặn', okSame.ok && ctrl.ok && ctrl2.ok, [okSame, ctrl, ctrl2]);

    /* (2) hai quản trị: khóa được một, người còn lại bị chặn */
    const add2 = await U(w, 'add', adminHai);
    const dis1 = await U(w, 'setDisabled', 'qt-phu', true);
    ok('Có 2 quản trị thành viên: khóa qt-phu được', add2.ok && dis1.ok && roster(dirB).includes('qt-phu:admin:khoa'), [add2, dis1, roster(dirB)]);
    const h2 = snap(dirB), ros2 = roster(dirB);
    const last = [await U(w, 'setDisabled', 'qt-hai', true), await U(w, 'setRole', 'qt-hai', 'entry'), await U(w, 'setRole', 'qt-hai', 'view')];
    ok('Còn đúng 1 quản trị hoạt động (qt-hai): khóa hoặc hạ quyền đều bị từ chối bằng thông báo bảo vệ', last.every(bvCuoi), last);
    ok('Sau từ chối thứ hai: băm hai tệp không đổi và danh sách không đổi', same(h2, snap(dirB)) && roster(dirB) === ros2, [h2, snap(dirB)]);
    const demoteLocked = await U(w, 'setRole', 'qt-phu', 'entry');
    ok('Quản trị đã bị khóa không tính là quản trị hoạt động: hạ quyền qt-phu (đã khóa) được', demoteLocked.ok === true, demoteLocked);
    const back = await U(w, 'setRole', 'qt-phu', 'admin'), en = await U(w, 'setDisabled', 'qt-phu', false);
    ok('Khôi phục: đặt lại qt-phu admin và kích hoạt lại luôn được', back.ok && en.ok && roster(dirB).includes('qt-phu:admin:hd'), [back, en, roster(dirB)]);
    const dis2 = await U(w, 'setDisabled', 'qt-hai', true);
    ok('Hai quản trị hoạt động trở lại: khóa qt-hai được (không khóa nhầm qt-phu)', dis2.ok, dis2);
    const en2 = await U(w, 'setDisabled', 'qt-hai', false);
    ok('Kích hoạt lại qt-hai', en2.ok, en2);
    const chu = await w.evaluate(() => window.hak.account.status());
    ok('Chủ vẫn ở chế độ account đã mở khóa suốt các thao tác', chu.mode === 'account' && chu.unlocked === true, chu);
    await dong(app, w);

    /* (3) mở lại ứng dụng với cổng thử: nhánh bảo vệ vẫn áp dụng sau khi nạp lại tệp; quản trị thành viên đăng nhập được */
    app = await launch(ud);
    w = await moCongTy(app, CTB.MST);
    await loginAccount(w, adminHai);
    const stm = await w.evaluate(() => window.hak.account.status());
    ok('Phục hồi sau khởi động lại: quản trị thành viên qt-hai đăng nhập được (vai trò admin)', stm.role === 'admin' && stm.user === 'qt-hai', stm);
    await dong(app, w);
    app = await launch(ud);
    w = await moCongTy(app, CTB.MST);
    await loginAccount(w, owner);
    const dis3 = await U(w, 'setDisabled', 'qt-phu', true);
    const hh = snap(dirB);
    const dis4 = await U(w, 'setDisabled', 'qt-hai', true);
    ok('Sau khởi động lại: khóa qt-phu được, rồi khóa qt-hai (người cuối) bị chặn bằng thông báo bảo vệ, băm không đổi', dis3.ok && bvCuoi(dis4) && same(hh, snap(dirB)), [dis3, dis4]);
    await dong(app, w);

    /* (4) đối chứng: không có biến thử (hành vi sản phẩm) — sổ trên đĩa còn qt-phu khóa, qt-hai hoạt động */
    app = await launch(ud, {hook: false});
    w = await moCongTy(app, CTB.MST);
    await loginAccount(w, owner);
    const prod = await U(w, 'setDisabled', 'qt-hai', true);
    ok('Đối chứng sản phẩm (không đặt biến thử): hasExternalOwner=true nên khóa quản trị thành viên cuối được — cổng thử không chạy ngầm', prod.ok === true, prod);
    const prod2 = await U(w, 'setDisabled', 'qt-hai', false);
    ok('Đối chứng: kích hoạt lại', prod2.ok === true, prod2);
    await dong(app, w);
  } finally {
    try { await app.close(); } catch (_) {}
    try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {}
  }
  console.log('KẾT QUẢ E2E TC-10 L13 QUA IPC THẬT (hasExternalOwner=false): ' + (fail === 0 ? 'ĐẠT TOÀN BỘ' : fail + ' lỗi'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
