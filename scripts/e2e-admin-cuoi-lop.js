'use strict';
/* TC-10 — kiểm thử RIÊNG từng lớp bảo vệ qua IPC thật (Electron + Playwright), mỗi ca được dựng để CHỈ MỘT lớp là lớp chặn duy nhất:
 *   L1  ownerOnly.companyUsers   hồ sơ không thuộc công ty (companyUsers=null) nhưng chủ đã mở khóa -> users:* FORBIDDEN (không ném lỗi)
 *   L2  ownerOnly.mode account   công ty ở chế độ single -> users:* FORBIDDEN, company-users.json không được tạo
 *   L7  cổng allows ở handle()   thành viên entry/view gọi kênh quản trị nghiệp vụ (bk:list) -> FORBIDDEN (users:* không dùng vì bị lớp khác che)
 *   L8  cổng phiên khóa          màn đăng nhập (chưa ai đăng nhập) gọi kênh nghiệp vụ -> ACCOUNT_LOCKED
 *   L9  vòng account:* bận       hai account:login đồng thời -> lệnh thứ hai FORBIDDEN (hành vi cuối giống nhau, chỉ khác mã; xem EVIDENCE)
 *   L10 account:disable guard    chủ gõ ĐÚNG mật khẩu nhưng còn thành viên / sổ thành viên hỏng -> FORBIDDEN, tệp không đổi
 *   L11 singleSensitive          chế độ single: account:disable phải đòi hộp xác thực quản trị (step-up) trước
 *   L14 reservedName             chủ thêm thành viên trùng tên chủ (hoa/thường, khoảng trắng) -> từ chối
 *   L15 mật khẩu khi disable     sai mật khẩu/tên -> từ chối, tệp không đổi; đúng mật khẩu mới chuyển single
 * L3/L4/L5/L6/L12/L13 không tách riêng được ở IPC (bị lớp khác che hoặc là cờ thoáng qua): xem tests/tc10-15-lop-rieng.test.js và e2e-admin-cuoi-ipc-that.js.
 * Sau mỗi ca bị từ chối: băm local-account.json/company-users.json không đổi, cấu trúc tệp còn hợp lệ, không có tệp .tmp mồ côi,
 * app.log không có lỗi/ngoại lệ, và thao tác hợp lệ ngay sau đó vẫn chạy được (khả năng phục hồi). */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const {accountDir} = require('../src/company-account');
const {LocalAccount} = require('../src/local-account');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-admin-cuoi-lop-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));

const CTB = {TenCty: 'CÔNG TY GỖ KEO BETA', DiaChi: 'Đà Nẵng', MST: '4002222222', SDT: ''};
const CTS = {TenCty: 'CÔNG TY MỘT NGƯỜI SIGMA', DiaChi: 'Quảng Nam', MST: '4005555555', SDT: ''};
const CTE = {TenCty: 'CÔNG TY CHỦ ĐƠN ĐỘC EPSILON', DiaChi: 'Huế', MST: '4007777777', SDT: ''};
const owner = {user: 'chu-b', password: 'Chu-B-2026!', confirm: 'Chu-B-2026!'};
const adminPhu = {user: 'qt-phu', password: 'QtPhu-2026!', confirm: 'QtPhu-2026!', role: 'admin'};
const nvNhap = {user: 'nv-nhap', password: 'NvNhap-2026!', confirm: 'NvNhap-2026!', role: 'entry'};
const nvXem = {user: 'nv-xem', password: 'NvXem-2026!', confirm: 'NvXem-2026!', role: 'view'};
const single = {user: 'chu-single', password: 'Single-2026!', confirm: 'Single-2026!'};
const chuE = {user: 'chu-e', password: 'Chu-E-2026!', confirm: 'Chu-E-2026!'};
const chuLegacy = {user: 'chu-legacy', password: 'Legacy-2026!', confirm: 'Legacy-2026!'};

setTimeout(() => { console.log('LỖI  quá thời gian chờ toàn bộ kịch bản (một lớp bị vô hiệu có thể làm treo luồng)'); process.exit(3); }, 300000).unref();
let fail = 0;
const ok = (name, cond, extra) => {
  console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra !== undefined ? ' — ' + JSON.stringify(extra) : ''));
  if (!cond) fail++;
};
const sha = file => { try { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); } catch (e) { return e.code === 'ENOENT' ? 'KHONG-CO' : 'LOI'; } };
const snap = dir => ({acc: sha(path.join(dir, 'local-account.json')), usr: sha(path.join(dir, 'company-users.json'))});
const same = (a, b) => a.acc === b.acc && a.usr === b.usr;
const forb = r => !!r && r.ok === false && r.code === 'FORBIDDEN';
const gioiHan = (p, ms = 20000) => Promise.race([p, new Promise(r => setTimeout(() => r({timeout: true}), ms))]);   // lớp bị vô hiệu có thể làm treo: coi là LỖI thay vì chờ mãi
const lockedR = r => !!r && r.ok === false && r.code === 'ACCOUNT_LOCKED';

/* Toàn vẹn sau từ chối: tệp tài khoản còn hợp lệ, không .tmp mồ côi, app.log không có lỗi/ngoại lệ */
function toanVen(ud, dir, nhan) {
  const loi = [];
  for (const [f, kiem] of [['local-account.json', d => d.version === 1 && ['single', 'account'].includes(d.mode) && (d.mode === 'single' && d.hash === undefined || /^[a-f0-9]{64}$/.test(d.hash) && /^[a-f0-9]{64}$/.test(d.salt))],
    ['company-users.json', d => d.version === 1 && Array.isArray(d.users) && d.users.every(u => /^[a-f0-9]{64}$/.test(u.hash) && /^[a-f0-9]{64}$/.test(u.salt) && ['admin', 'entry', 'view'].includes(u.role) && typeof u.disabled === 'boolean')]]) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) continue;
    try { if (!kiem(JSON.parse(fs.readFileSync(p, 'utf8')))) loi.push(f + ' sai cấu trúc'); } catch (e) { loi.push(f + ' không phân tích được'); }
  }
  try { const tmp = fs.readdirSync(dir).filter(n => /\.tmp$/.test(n)); if (tmp.length) loi.push('tệp tạm mồ côi: ' + tmp.join(',')); } catch (_) {}
  try {
    const lg = fs.readFileSync(path.join(ud, 'logs', 'app.log'), 'utf8').split('\n').filter(l => /\b(ERROR|FATAL)\b|TypeError|Unhandled|uncaught/i.test(l));
    if (lg.length) loi.push('app.log có lỗi: ' + lg.slice(0, 3).join(' | '));
  } catch (_) {}
  ok('Toàn vẹn dữ liệu/nhật ký sau ' + nhan + ': tệp tài khoản hợp lệ, không tệp .tmp mồ côi, app.log không có lỗi', loi.length === 0, loi);
}

const launch = (ud, {enforce = true} = {}) => electron.launch({
  executablePath: require('electron'),
  args: [root, '--no-sandbox'],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_RELAUNCH: 'manual',
    ...(enforce ? {HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY} : {})}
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
async function moCongTy(app, mst) {   // mở lại ứng dụng ở màn đăng nhập của công ty
  const w = await app.firstWindow();
  await w.waitForSelector('#dsCongTy .muc[data-mst="' + mst + '"]', {timeout: 30000});
  await w.click('#dsCongTy .muc[data-mst="' + mst + '"]');
  await w.click('#moBtn');
  await w.waitForSelector('#accountForm:not([hidden])', {timeout: 30000});
  return w;
}
async function dong(app, w) { try { await gioiHan(w.evaluate(() => window.hak.congTy.doi()), 10000); } catch (_) {} await gioiHan(app.close(), 15000); }

/* Bộ gọi toàn bộ kênh users:* (bắt cả trường hợp kênh ném lỗi thay vì từ chối có mã) */
const USERS = w => w.evaluate(async () => {
  const u = window.hak.account.users, out = {};
  const run = async (k, f) => { try { out[k] = await f(); } catch (e) { out[k] = {threw: String(e && e.message || e)}; } };
  await run('list', () => u.list());
  await run('add', () => u.add({user: 'moi', password: 'Moi-2026-Abc!', confirm: 'Moi-2026-Abc!', role: 'admin'}));
  await run('disable', () => u.setDisabled('qt-phu', true));
  await run('demote', () => u.setRole('qt-phu', 'view'));
  await run('passwd', () => u.changePassword('qt-phu', {password: 'Mat-Khau-Moi-2026!', confirm: 'Mat-Khau-Moi-2026!'}));
  return out;
});
const allForb = r => Object.values(r).every(forb);
const BIZ = w => w.evaluate(async () => {
  const out = {};
  const run = async (k, f) => { try { out[k] = await f(); } catch (e) { out[k] = {threw: String(e && e.message || e)}; } };
  await run('owners', () => window.hak.owners.list());
  await run('settings', () => window.hak.settings.get());
  await run('bk', () => window.hak.saoLuu.list());
  return out;
});

(async () => {
  const ud = path.join(base, 'ud'), dirB = accountDir(ud, CTB.MST);
  let app, w;
  try {
    /* ===== L1: hồ sơ không thuộc công ty (companyUsers=null), chủ ở chế độ account đã mở khóa ===== */
    const ud0 = path.join(base, 'ud-legacy'); fs.mkdirSync(ud0, {recursive: true});
    const cr = await new LocalAccount(ud0).request('create', chuLegacy);
    if (!cr.ok) throw new Error('chuẩn bị L1: ' + JSON.stringify(cr));
    app = await launch(ud0, {enforce: false});
    w = await app.firstWindow();
    await loginAccount(w, chuLegacy);
    const st0 = await w.evaluate(() => window.hak.account.status());
    const h0 = snap(ud0);
    const r0 = await USERS(w);
    ok('L1 (hồ sơ không có sổ thành viên công ty, chủ đã mở khóa ở chế độ account): users:* đều FORBIDDEN (không ném lỗi)',
      st0.mode === 'account' && st0.unlocked === true && st0.companyScoped === false && allForb(r0), {st0, r0});
    ok('L1: tệp tài khoản không đổi băm và company-users.json không được tạo', same(h0, snap(ud0)) && snap(ud0).usr === 'KHONG-CO', [h0, snap(ud0)]);
    toanVen(ud0, ud0, 'L1');
    await app.close();

    /* ===== Công ty B: chủ + admin/entry/view thành viên ===== */
    app = await launch(ud);
    w = await app.firstWindow();
    await activateCompany(w, CTB);
    await setupAccount(w, owner, 'account');
    for (const c of [adminPhu, nvNhap, nvXem]) {
      const r = await w.evaluate(u => window.hak.account.users.add(u), c); if (!r.ok) throw new Error('chuẩn bị: ' + JSON.stringify(r));
    }
    // Đối chứng dương: kênh chạy thật với chủ, nên các ca từ chối bên dưới có ý nghĩa
    const pos = await BIZ(w);
    ok('Đối chứng: chủ gọi được owners:list, settings:get, bk:list qua IPC', pos.owners && pos.owners.ok !== false && pos.settings && !pos.settings.threw && pos.bk && pos.bk.ok !== false && !pos.bk.threw && !forb(pos.bk), pos);

    /* ===== L10: chủ gõ ĐÚNG mật khẩu nhưng còn thành viên ===== */
    const h1 = snap(dirB);
    const d1 = await w.evaluate(c => window.hak.account.disable(c), {user: owner.user, password: owner.password});
    ok('L10: account:disable với đúng mật khẩu chủ khi còn thành viên -> FORBIDDEN', forb(d1), d1);
    ok('L10: sau đó local-account.json/company-users.json không đổi băm, chủ vẫn ở chế độ account đã mở khóa',
      same(h1, snap(dirB)) && (await w.evaluate(() => window.hak.account.status())).mode === 'account', [h1, snap(dirB)]);

    /* ===== L14: chủ thêm thành viên trùng tên chủ ===== */
    const h2 = snap(dirB);
    const dup = [];
    for (const n of [owner.user, owner.user.toUpperCase(), ' ' + owner.user + ' ']) dup.push(await w.evaluate(u => window.hak.account.users.add(u), {user: n, password: 'Trung-Ten-2026!', confirm: 'Trung-Ten-2026!', role: 'admin'}));
    ok('L14: thêm thành viên trùng tên chủ (đúng, HOA, thừa khoảng trắng) bị từ chối với lý do tên đã tồn tại', dup.every(r => r.ok === false && /đã tồn tại/.test(r.error || '')), dup);
    ok('L14: sổ thành viên không đổi băm sau khi từ chối', same(h2, snap(dirB)), [h2, snap(dirB)]);
    const list1 = await w.evaluate(() => window.hak.account.users.list());
    ok('L14: danh sách thành viên vẫn 3 người và không có bản trùng tên chủ', list1.ok && list1.users.length === 3 && !list1.users.some(x => x.user.trim().toLowerCase() === owner.user), list1);
    toanVen(ud, dirB, 'L10/L14');
    await dong(app, w);

    /* ===== Màn đăng nhập (phiên khóa): L8 và L9 ===== */
    app = await launch(ud);
    w = await moCongTy(app, CTB.MST);
    const h3 = snap(dirB);
    const bz = await BIZ(w);
    ok('L8: màn đăng nhập (chưa ai đăng nhập) gọi owners:list/settings:get/saoLuu.list -> ACCOUNT_LOCKED cả ba', Object.values(bz).every(lockedR), bz);
    const us = await USERS(w);
    ok('L8: màn đăng nhập gọi users:* -> đều bị từ chối (ACCOUNT_LOCKED hoặc FORBIDDEN)', Object.values(us).every(r => lockedR(r) || forb(r)), us);
    ok('L8: tệp không đổi băm sau khi bị khóa', same(h3, snap(dirB)), [h3, snap(dirB)]);
    // L9 (phần "bận"): hai đăng nhập chủ đồng thời, lệnh thứ hai phải bị từ chối ngay bằng FORBIDDEN (không chờ scrypt)
    const conc = await w.evaluate(async c => {
      const a = window.hak.account.login({user: c.user, password: 'sai-mat-khau-1'});
      const b = window.hak.account.login({user: c.user, password: 'sai-mat-khau-2'});
      return await Promise.all([a, b]);
    }, owner);
    ok('L9: hai account:login chủ đồng thời -> lệnh thứ hai bị FORBIDDEN (vòng account:* chặn khi bận), cả hai đều không mở khóa', conc.every(r => r.ok === false) && forb(conc[1]), conc);
    // phục hồi: đăng nhập hợp lệ ngay sau đó vẫn được
    await loginAccount(w, owner);
    const stOk = await w.evaluate(() => window.hak.account.status());
    ok('Phục hồi: sau các lần từ chối, chủ đăng nhập đúng mật khẩu vẫn mở khóa được', stOk.mode === 'account' && stOk.unlocked === true, stOk);
    toanVen(ud, dirB, 'L8/L9');
    await dong(app, w);

    /* ===== L7: thành viên entry/view gọi kênh quản trị nghiệp vụ; admin thành viên gọi được (đối chứng) ===== */
    for (const [cred, role] of [[nvNhap, 'entry'], [nvXem, 'view'], [adminPhu, 'admin']]) {
      app = await launch(ud);
      w = await moCongTy(app, CTB.MST);
      await loginAccount(w, cred);
      const st = await w.evaluate(() => window.hak.account.status());
      const hh = snap(dirB);
      const b = await BIZ(w);
      const u = await USERS(w);
      const dis = await w.evaluate(c => window.hak.account.disable(c), {user: owner.user, password: owner.password});
      if (role === 'admin') ok('L7 đối chứng: admin thành viên gọi được kênh quản trị nghiệp vụ bk:list', st.role === 'admin' && b.bk && !forb(b.bk) && !b.bk.threw, {st, b});
      else ok('L7: thành viên ' + role + ' gọi bk:list (kênh chỉ admin) -> FORBIDDEN, còn kênh đọc owners:list/settings:get thì được',
        st.role === role && forb(b.bk) && b.owners && !forb(b.owners) && b.settings && !forb(b.settings), {st, b});
      ok('Thành viên ' + role + ': users:* và account:disable đều FORBIDDEN, tệp không đổi băm', allForb(u) && forb(dis) && same(hh, snap(dirB)), {u, dis});
      toanVen(ud, dirB, 'phiên thành viên ' + role);
      await dong(app, w);
    }

    /* ===== L10 (nhánh sổ thành viên hỏng) + phục hồi ===== */
    const usersFile = path.join(dirB, 'company-users.json'), good = fs.readFileSync(usersFile);
    fs.writeFileSync(usersFile, '{"version":1,"users":[{"user":"x"');   // hỏng
    app = await launch(ud);
    w = await moCongTy(app, CTB.MST);
    await loginAccount(w, owner);
    const hc = snap(dirB);
    const dh = await w.evaluate(c => window.hak.account.disable(c), {user: owner.user, password: owner.password});
    ok('L10 (sổ thành viên không đọc được): account:disable với đúng mật khẩu chủ -> FORBIDDEN, tệp không đổi', forb(dh) && same(hc, snap(dirB)), {dh});
    const lh = await w.evaluate(() => window.hak.account.users.list());
    ok('Sổ hỏng: users:list báo lỗi có kiểm soát (ok=false), không ném lỗi', lh && lh.ok === false && !lh.threw, lh);
    await dong(app, w);
    fs.writeFileSync(usersFile, good);   // khôi phục bản tốt
    app = await launch(ud);
    w = await moCongTy(app, CTB.MST);
    await loginAccount(w, owner);
    const lg = await w.evaluate(() => window.hak.account.users.list());
    ok('Phục hồi: khôi phục sổ tốt thì chủ đăng nhập và users:list đủ 3 thành viên', lg.ok && lg.users.length === 3, lg);
    await dong(app, w);

    /* ===== L2 và L11: chế độ một người dùng ===== */
    const ud2 = path.join(base, 'ud-single'), dirS = accountDir(ud2, CTS.MST);
    app = await launch(ud2);
    w = await app.firstWindow();
    await activateCompany(w, CTS);
    await setupAccount(w, single, 'single');
    const sst = await w.evaluate(() => window.hak.account.status());
    const hs = snap(dirS);
    const rs = await USERS(w);
    ok('L2: công ty chế độ single (có sổ thành viên công ty): users:* đều FORBIDDEN', sst.mode === 'single' && allForb(rs), {sst, rs});
    ok('L2: company-users.json không được tạo và local-account.json không đổi băm', same(hs, snap(dirS)) && snap(dirS).usr === 'KHONG-CO', [hs, snap(dirS)]);
    // L11: account:disable ở single phải đòi hộp xác thực quản trị; hủy hộp -> CANCELLED, không đổi tệp
    const popupP = app.waitForEvent('window', {timeout: 8000});
    const opP = w.evaluate(c => window.hak.account.disable(c), {user: single.user, password: single.password});
    let popup = null, popupLoi = null;
    try { popup = await popupP; await popup.waitForSelector('#adminUser', {timeout: 8000}); } catch (e) { popupLoi = String(e.message || e).split('\n')[0]; }
    ok('L11: account:disable ở chế độ single mở hộp xác thực quản trị (step-up) trước khi xử lý', !!popup, popupLoi);
    let dr;
    if (popup) { await popup.close(); dr = await opP; }
    else { dr = await Promise.race([opP, new Promise(r => setTimeout(() => r({timeout: true}), 3000))]); }
    ok('L11: hủy hộp xác thực -> thao tác bị hủy (không ok), tệp tài khoản không đổi băm', dr && dr.ok === false && same(hs, snap(dirS)), dr);
    // Ngay cả khi người quản trị xác thực đúng, single không "disable" được (không có gì để tắt) và tệp vẫn không đổi
    const popup2P = app.waitForEvent('window', {timeout: 8000});
    const op2P = w.evaluate(c => window.hak.account.disable(c), {user: single.user, password: single.password});
    let dr2 = null;
    try {
      const p2 = await popup2P; await p2.waitForSelector('#adminUser', {timeout: 8000});
      const adminFit = await p2.evaluate(() => {
        const rects = ['#adminSubmit','#adminCancel'].map(id => document.querySelector(id).getBoundingClientRect());
        return {scroll: document.documentElement.scrollHeight <= window.innerHeight + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1,
          buttons: rects.every(r => r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth),
          sameRow: Math.abs(rects[0].top - rects[1].top) < 3};
      });
      ok('Hộp thoại xác thực quản trị: không cuộn, hai nút cùng hàng và không bị cắt', adminFit.scroll && adminFit.buttons && adminFit.sameRow, adminFit);
      await p2.fill('#adminUser', single.user); await p2.fill('#adminPassword', single.password); await p2.click('#adminSubmit');
      dr2 = await op2P;
    } catch (e) { dr2 = {loi: String(e.message || e).split('\n')[0]}; }
    ok('Single + xác thực đúng: account:disable vẫn không ok (không khả dụng ở chế độ này) và tệp không đổi băm', dr2 && dr2.ok === false && same(hs, snap(dirS)), dr2);
    const sst2 = await w.evaluate(() => window.hak.account.status());
    ok('Phục hồi: chế độ single vẫn nguyên và mở khóa', sst2.mode === 'single' && sst2.unlocked === true, sst2);
    toanVen(ud2, dirS, 'L2/L11');
    await dong(app, w);

    /* ===== L15: chủ công ty không có thành viên: sai mật khẩu/tên không disable được; đúng mới chuyển single ===== */
    const ud3 = path.join(base, 'ud-e'), dirE = accountDir(ud3, CTE.MST);
    app = await launch(ud3);
    w = await app.firstWindow();
    await activateCompany(w, CTE);
    await setupAccount(w, chuE, 'account');
    const recE = JSON.parse(fs.readFileSync(path.join(dirE, 'local-account.json'), 'utf8'));
    const wrong = [];
    for (const c of [{user: chuE.user, password: 'sai-mat-khau-x1'}, {user: chuE.user, password: ''}, {user: 'nguoi-khac', password: chuE.password}])
      wrong.push(await gioiHan(w.evaluate(x => window.hak.account.disable(x), c)));
    const stE = await gioiHan(w.evaluate(() => window.hak.account.status()));
    ok('L15: account:disable với sai mật khẩu / mật khẩu rỗng / sai tên đăng nhập -> đều không ok', wrong.every(r => r && r.ok === false && !forb(r)), wrong);
    ok('L15: chủ vẫn ở chế độ account đã mở khóa; local-account.json giữ nguyên mode/user/salt/hash (chỉ bộ đếm khóa sai mật khẩu được thay đổi)',
      stE.mode === 'account' && stE.unlocked === true && (() => { const a = JSON.parse(fs.readFileSync(path.join(dirE, 'local-account.json'), 'utf8')); return a.mode === 'account' && a.user === recE.user && a.salt === recE.salt && a.hash === recE.hash; })(), stE);
    toanVen(ud3, dirE, 'L15 (từ chối)');
    const good2 = await gioiHan(w.evaluate(x => window.hak.account.disable(x), {user: chuE.user, password: chuE.password}));
    ok('L15 đối chứng/phục hồi: đúng mật khẩu thì disable chuyển sang single, giữ nguyên dấu băm quản trị', good2.ok === true && good2.mode === 'single' && good2.protectedSingle === true && JSON.parse(fs.readFileSync(path.join(dirE, 'local-account.json'), 'utf8')).hash === recE.hash, good2);
    toanVen(ud3, dirE, 'L15 (disable hợp lệ)');
    await dong(app, w);
  } finally {
    try { await gioiHan(app.close(), 15000); } catch (_) {}
    try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {}
  }
  console.log('KẾT QUẢ E2E TC-10 TỪNG LỚP (L1,L2,L7-L11,L14,L15): ' + (fail === 0 ? 'ĐẠT TOÀN BỘ' : fail + ' lỗi'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
