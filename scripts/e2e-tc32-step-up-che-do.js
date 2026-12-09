'use strict';
/* TC-32 — Chuyển chế độ Một người dùng ↔ Tài khoản phải qua xác thực quản trị (step-up), trên APP THẬT (Electron, mã nguồn),
 * dùng CỬA SỔ XÁC THỰC QUẢN TRỊ THẬT của app (renderer/admin-prompt.html).
 * Giao diện chính không có nút chuyển chế độ; đường duy nhất là gọi IPC account:create (single → account) và
 * account:disable (account → single) — chính là đường một mã độc trong trang có thể thử. Kiểm:
 *  • single → account: Hủy / đóng cửa sổ / sai mật khẩu ở cửa sổ xác thực → bị từ chối, vẫn single, hash/salt giữ nguyên;
 *    xác thực đúng nhưng gửi thông tin quản trị KHÁC (cố ghi đè mật khẩu) → bị từ chối, hash không đổi;
 *    đúng cả hai → chuyển sang account, hash/salt/user giữ nguyên; mở lại app phải đăng nhập.
 *  • Trong lúc cửa sổ xác thực đang mở, thao tác nhạy cảm thứ hai trả DANG_BAN (không mở cửa sổ thứ hai).
 *  • Cửa sổ xác thực không có cầu nối window.hak (chỉ adminPrompt.submit/cancel).
 *  • account → single: sai mật khẩu bị từ chối (vẫn account); đúng → single, hash/salt giữ nguyên; mở lại không cần đăng nhập
 *    nhưng thao tác nhạy cảm vẫn đòi xác thực.
 *  • Sai 5 lần ở cửa sổ xác thực → lần 6 dù đúng mật khẩu vẫn bị từ chối "đợi 30 giây" (không có đường vòng).
 *  • Dữ liệu nghiệp vụ không đổi qua mọi lần chuyển.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc32-step-up-che-do.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc32-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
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
const admin = {user: 'single-test-admin', password: 'Single-Test-2026!', confirm: 'Single-Test-2026!'};
const SAI = {user: admin.user, password: 'Sai-Mat-Khau-2026!'};
const MAU = {v: 2, rs: {own32: {id: 'own32', info: {ma: 'CR-TC32', ten: 'CHỦ RỪNG TC32', cccd: '049000003232'}, forests: {f1: {id: 'f1', info: {maRung: 'R-TC32', tenRung: 'Rừng TC32'}, nc: [], dx: [], pc: [], exp: {}}}}}};
const DU_LIEU = w => w.evaluate(() => JSON.stringify(window.hak.loadSync().db.rs));

// Gọi thao tác từ trang, rồi xử lý CỬA SỔ XÁC THỰC thật: 'huy' (nút Hủy), 'dong' (đóng cửa sổ), 'sai' / 'dung' (nhập rồi gửi).
async function quaXacThuc(app, w, goi, cach, extra) {
  const pop = app.waitForEvent('window', {timeout: 15000});
  const op = w.evaluate(goi, extra);
  const p = await pop;
  await p.waitForSelector('#adminUser', {timeout: 10000});
  const info = {title: await p.title(), hak: await p.evaluate(() => typeof window.hak), prompt: await p.evaluate(() => window.adminPrompt ? Object.keys(window.adminPrompt).sort().join(',') : '')};
  let song = null;
  if (cach === 'song') { song = await w.evaluate(() => window.hak.lookup.setSheet('https://docs.google.com/spreadsheets/d/TC32/edit')); cach = 'huy'; }
  if (cach === 'huy') await p.click('#adminCancel');
  else if (cach === 'dong') await p.close();
  else {
    const c = cach === 'dung' ? admin : SAI;
    await p.fill('#adminUser', c.user); await p.fill('#adminPassword', c.password); await p.click('#adminSubmit');
  }
  return {r: await op, info, song};
}
const docTk = ud => JSON.parse(fs.readFileSync(path.join(ud, 'company-accounts', CT1.MST, 'local-account.json'), 'utf8'));
const loi = (r, re) => !!r && r.ok === false && (!re || re.test(r.error || ''));

(async () => {
  const errs = [];
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1');
  fs.mkdirSync(D1, {recursive: true});
  let app = await launch(ud, {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  try {
    await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1); await khung(w);
    await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn');
    await w.waitForSelector('#accountForm:visible', {timeout: 30000});
    await w.selectOption('#accountMode', 'single');
    await w.fill('#accountUser', admin.user); await w.fill('#accountPassword', admin.password); await w.fill('#accountConfirm', admin.confirm);
    await w.click('#accountForm button[type=submit]');
    await w.waitForSelector('#side', {timeout: 30000});
    const st0 = await w.evaluate(() => window.hak.account.status());
    ok('chuẩn bị: hồ sơ A ở chế độ một người dùng có bảo vệ (protectedSingle)', st0.mode === 'single' && st0.protectedSingle === true, JSON.stringify(st0));
    // db:save là kênh không nhạy cảm: ghi dữ liệu mẫu không cần xác thực
    const ghi = await w.evaluate(m => window.hak.save(m), MAU);
    ok('chuẩn bị: ghi dữ liệu mẫu', !!ghi && ghi.ok !== false, JSON.stringify(ghi).slice(0, 120));
    const goc = await DU_LIEU(w);
    const tk0 = docTk(ud);
    ok('chuẩn bị: tệp tài khoản ở mode single, có hash/salt', tk0.mode === 'single' && /^[0-9a-f]{64}$/.test(tk0.hash) && /^[0-9a-f]{64}$/.test(tk0.salt));
    const giuNguyen = (tk, mode) => tk.mode === mode && tk.hash === tk0.hash && tk.salt === tk0.salt && tk.user === tk0.user;
    const taoTK = c => window.hak.account.create(c);

    // ===== single → account =====
    const a1 = await quaXacThuc(app, w, taoTK, 'huy', admin);
    ok('TC-32: cửa sổ xác thực quản trị thật: tiêu đề đúng, KHÔNG có window.hak, chỉ có adminPrompt.cancel/submit',
      a1.info.title === 'Xác thực quản trị' && a1.info.hak === 'undefined' && a1.info.prompt === 'cancel,submit', JSON.stringify(a1.info));
    ok('TC-32: single → account, bấm Hủy ở cửa sổ xác thực → CANCELLED, vẫn single, hash/salt giữ nguyên', loi(a1.r) && a1.r.code === 'CANCELLED' && giuNguyen(docTk(ud), 'single'), JSON.stringify(a1.r));
    const a2 = await quaXacThuc(app, w, taoTK, 'dong', admin);
    ok('TC-32: single → account, đóng cửa sổ xác thực → bị từ chối, vẫn single', loi(a2.r) && giuNguyen(docTk(ud), 'single'), JSON.stringify(a2.r));
    const a3 = await quaXacThuc(app, w, taoTK, 'sai', admin);
    ok('TC-32: single → account, sai mật khẩu ở cửa sổ xác thực → bị từ chối, vẫn single, hash/salt giữ nguyên', loi(a3.r, /không đúng/) && giuNguyen(docTk(ud), 'single'), JSON.stringify(a3.r));
    const a4 = await quaXacThuc(app, w, taoTK, 'song', admin);
    ok('TC-32: trong lúc cửa sổ xác thực đang mở, thao tác nhạy cảm thứ hai trả DANG_BAN, không mở cửa sổ thứ hai',
      a4.song && a4.song.ok === false && a4.song.code === 'DANG_BAN' && app.windows().filter(x => !x.isClosed()).length === 1, JSON.stringify(a4.song));
    const khac = {user: admin.user, password: 'Mat-Khau-Moi-2026!', confirm: 'Mat-Khau-Moi-2026!'};
    const a5 = await quaXacThuc(app, w, taoTK, 'dung', khac);
    ok('TC-32: xác thực đúng nhưng gửi mật khẩu quản trị MỚI (cố ghi đè) → bị từ chối, hash/salt không đổi, vẫn single', loi(a5.r) && giuNguyen(docTk(ud), 'single'), JSON.stringify(a5.r));
    const a5b = await quaXacThuc(app, w, taoTK, 'dung', {user: 'nguoi-khac', password: admin.password, confirm: admin.password});
    ok('TC-32: xác thực đúng nhưng đổi TÊN quản trị → bị từ chối, vẫn single', loi(a5b.r) && giuNguyen(docTk(ud), 'single'), JSON.stringify(a5b.r));
    const a6 = await quaXacThuc(app, w, taoTK, 'dung', admin);
    ok('TC-32: xác thực đúng + đúng thông tin quản trị → chuyển sang account, hash/salt/user giữ nguyên', a6.r && a6.r.ok === true && a6.r.mode === 'account' && giuNguyen(docTk(ud), 'account'), JSON.stringify(a6.r));
    ok('TC-32: sau khi chuyển: dữ liệu nghiệp vụ không đổi', (await DU_LIEU(w)) === goc);
    await app.close();

    // Mở lại: chế độ account phải đăng nhập; sai mật khẩu bị từ chối
    app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
    await w.waitForSelector('#dsCongTy .muc', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="4001234567"]'); await w.click('#moBtn');
    await w.waitForSelector('#accountForm:visible', {timeout: 30000});
    ok('TC-32: mở lại sau khi chuyển sang account: hiện màn đăng nhập, chưa vào dữ liệu', !(await w.$('#side')) && (await w.evaluate(() => window.hak.account.status())).unlocked === false);
    const lgSai = await w.evaluate(c => window.hak.account.login(c), SAI);
    ok('TC-32: đăng nhập sai mật khẩu bị từ chối', loi(lgSai, /không đúng/), JSON.stringify(lgSai));
    await w.fill('#accountUser', admin.user); await w.fill('#accountPassword', admin.password);
    await w.click('#accountForm button[type=submit]'); await w.waitForSelector('#side', {timeout: 30000});
    ok('TC-32: đăng nhập đúng → vào hồ sơ, dữ liệu nguyên vẹn', (await DU_LIEU(w)) === goc);

    // ===== account → single =====
    const d1 = await w.evaluate(c => window.hak.account.disable(c), SAI);
    ok('TC-32: account → single sai mật khẩu → bị từ chối, vẫn account, hash/salt giữ nguyên', loi(d1, /không đúng/) && giuNguyen(docTk(ud), 'account'), JSON.stringify(d1));
    const d2 = await w.evaluate(c => window.hak.account.disable(c), {user: admin.user, password: admin.password});
    ok('TC-32: account → single đúng mật khẩu → single, hash/salt/user giữ nguyên (vẫn còn mật khẩu để step-up)', d2 && d2.ok === true && d2.mode === 'single' && d2.protectedSingle === true && giuNguyen(docTk(ud), 'single'), JSON.stringify(d2));
    await app.close();
    app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
    await w.waitForSelector('#dsCongTy .muc', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="4001234567"]'); await w.click('#moBtn');
    await w.waitForSelector('#side', {timeout: 30000});
    ok('TC-32: mở lại ở single: vào thẳng không cần đăng nhập, dữ liệu nguyên vẹn', (await DU_LIEU(w)) === goc);
    const s1 = await quaXacThuc(app, w, () => window.hak.lookup.setSheet('https://docs.google.com/spreadsheets/d/TC32/edit'), 'sai');
    ok('TC-32: ở single, thao tác nhạy cảm (đặt liên kết Sheets) vẫn đòi xác thực; sai → bị từ chối', loi(s1.r), JSON.stringify(s1.r));

    // ===== khóa tạm sau 5 lần sai: lần 6 dù đúng vẫn bị từ chối =====
    for (let i = 0; i < 4; i++) await quaXacThuc(app, w, taoTK, 'sai', admin);   // cộng với lần sai ở trên = 5
    const k6 = await quaXacThuc(app, w, taoTK, 'dung', admin);
    ok('TC-32: sau 5 lần sai ở cửa sổ xác thực, lần 6 đúng mật khẩu vẫn bị từ chối "đợi 30 giây", vẫn single', loi(k6.r, /30 giây/) && giuNguyen(docTk(ud), 'single'), JSON.stringify(k6.r));
    ok('TC-32: tệp tài khoản ghi mốc khóa (retryAt) — khóa không chỉ nằm trong bộ nhớ', +(docTk(ud).lockout || {}).retryAt > Date.now(), JSON.stringify(docTk(ud).lockout));
    ok('TC-32: cuối cùng dữ liệu nghiệp vụ không đổi', (await DU_LIEU(w)) === goc);
    await app.close();
  } catch (e) {
    fail++; console.log('LỖI  ngoại lệ: ' + (e && e.stack || e));
    try { await app.close(); } catch (_) {}
  }
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  if (!process.env.KEEP_TC32) fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
