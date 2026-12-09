'use strict';
/* Recovery QA (HAKR1/HAKRA1) trong app Electron thật với issuer THẬT: HTML License Center RC2 (Chromium) tạo kho khóa QA và ký phản hồi;
 * app chỉ ghim khóa công khai QA qua HAKQN_RECOVERY_HAKR1_KEY (chỉ chạy từ mã nguồn, không đóng gói). HAKR1/HAKRA1 production vẫn TẮT.
 *  TC-56  issuer HTML ký -> app xác minh COMPANY_ADMIN và INSTALL_ADMIN, phát lại bị từ chối
 *  TC-33  phản hồi cấp cho công ty/DB khác (B) không đặt lại được mật khẩu A; credential A giữ nguyên
 *  TC-50  quên mật khẩu quản trị bản cài: đặt lại bằng issuer, mật khẩu cũ không còn dùng được
 *  TC-54  khóa vì nhập sai nhiều lần được mở bằng recovery; giấy phép hết hạn: recovery chỉ đổi mật khẩu, KHÔNG mở nghiệp vụ
 * Chạy: xvfb-run -a node scripts/e2e-recovery-qa.js */
const {_electron: electron, chromium} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto'), http = require('http');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('../tests/helpers/hak-issuer');
const HAKR1 = require('../src/hakr1');
const {RecoveryGrant} = require('../src/recovery-grant');
const {LicenseClock} = require('../src/license-clock');
const root = path.join(__dirname, '..');
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: '0901234567'};
const admin = {user: 'company-test-admin', password: 'Company-Test-2026!', confirm: 'Company-Test-2026!'};
const install = {user: 'install-test-admin', password: 'Install-Test-2026!', confirm: 'Install-Test-2026!'};
const VAULT_PW = 'QA-Vault-Password-2026!';
let fail = 0; const ok = (n, c, x) => { console.log((c ? 'ĐẠT  ' : 'LỖI  ') + n + (!c && x ? ' — ' + x : '')); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nowS = () => Math.floor(Date.now() / 1000);

function findBrowser() {
  const c = [process.env.HAK_RC2_CHROMIUM, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome'];
  return c.find(p => p && fs.existsSync(p));
}
function mkEnv(ud, e = {}) {
  return {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, ...e};
}
const launch = (ud, e) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: mkEnv(ud, e)});

/* Issuer thật: trang License Center RC2, kho khóa QA tạo trong trang, ký bằng giao diện. */
async function openIssuer() {
  const exe = findBrowser();
  if (!exe) throw Error('Không tìm thấy Chromium/Chrome/Edge (đặt HAK_RC2_CHROMIUM)');
  const html = fs.readFileSync(path.join(root, '10_LICENSE_CENTER', 'HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html'));
  const server = http.createServer((q, s) => { s.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}); s.end(html); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({executablePath: exe, headless: true, args: ['--no-sandbox']});
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/#recovery`);
  await page.fill('#rqNew', VAULT_PW); await page.fill('#rqRepeat', VAULT_PW);
  await page.click('#rqKeyForm button[type="submit"]'); await page.waitForSelector('#rqPublic:not([hidden])');
  const jwk = await page.evaluate(() => JSON.parse(localStorage.getItem('hak-recovery-qa-vault-v1')).publicKey);
  const publicPem = crypto.createPublicKey({key: jwk, format: 'jwk'}).export({type: 'spki', format: 'pem'});
  const sign = async (wire, reason) => {
    await page.fill('#rqWire', wire); await page.click('#rqInspect');
    await page.selectOption('#rqChannel', 'Gọi lại số đã đăng ký');
    await page.fill('#rqOperator', 'QA-Verifier'); await page.fill('#rqReason', reason || 'E2E Recovery QA');
    await page.check('#rqVerified'); await page.fill('#rqPassword', VAULT_PW); await page.click('#rqSign');
    await page.waitForFunction(() => { const r = document.getElementById('rqResult'); return r && !r.hidden; }, null, {timeout: 15000});
    return page.inputValue('#rqReply');
  };
  return {sign, publicPem, close: async () => { await browser.close(); server.close(); }};
}

const guiGiayPhep = async (w, cfg, expiresAt) => {
  await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000});
  const wire = await w.inputValue('#requestCode');
  await w.fill('#replyCode', maPhanHoi(wire, KHOA));
  await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFile(wire, KHOA, {config: cfg, ...(expiresAt ? {expiresAt} : {})})});
  await w.click('#activateBtn');
};
async function openCompany(w, setup, creds = admin) {
  await w.waitForSelector('#dsCongTy, #accountForm:visible, #side', {timeout: 30000});
  if (await w.$('#dsCongTy')) { await w.click('#dsCongTy .muc[data-mst="' + CT1.MST + '"]'); await w.click('#moBtn'); }
  await w.waitForSelector('#accountForm:visible', {timeout: 30000});
  await w.fill('#accountUser', creds.user); await w.fill('#accountPassword', creds.password);
  if (setup) await w.fill('#accountConfirm', creds.confirm);
  await w.click('#accountForm button[type=submit]'); await w.waitForSelector('#side', {timeout: 30000});
}
const taoUd = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-rec-')), 'ud');
async function chuanBi(ud, expiresAt) {
  const app = await launch(ud); const w = await app.firstWindow();
  await guiGiayPhep(w, CT1, expiresAt);
  await w.waitForSelector('#taoPanel:not([hidden]), #accountForm:visible, #side', {timeout: 30000});
  if (await w.isVisible('#taoPanel')) await w.click('#taoBtn');
  await openCompany(w, true);
  const c = await w.evaluate(cr => window.hak.installAdmin.create(cr), install);
  if (!c.ok) throw Error('Install Admin fixture: ' + c.error);
  await app.close();
}
/* yêu cầu HAKR1 cho phạm vi bất kỳ bằng chính bộ phát của app (RecoveryGrant) — dùng cho phạm vi công ty KHÁC */
function wireTuPhamVi(scope, cung) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-rec-b-'));
  const key = crypto.randomBytes(32), protect = s => Buffer.from(s, 'utf8'), unprotect = b => Buffer.from(b).toString('utf8');
  const gate = new RecoveryGrant({publicKey: crypto.generateKeyPairSync('ed25519').publicKey, journalDir: dir, protect, unprotect, clock: new LicenseClock({dir: path.join(dir, 'c'), protect, unprotect})});
  void key;
  return gate.issue({product: HAKR1.PRODUCT_ID, machine: cung ? cung.machine : b64(crypto.randomBytes(16)), installationId: cung ? cung.installationId : b64(crypto.randomBytes(16)), scope}).wire;
}

(async () => {
  const issuer = await openIssuer();
  const recEnv = {HAKQN_RECOVERY_HAKR1_KEY: issuer.publicPem};
  const credFile = ud => path.join(require('../src/company-account').accountDir(ud, CT1.MST), 'local-account.json');
  try {
    // ================= Giấy phép còn hạn =================
    const ud = taoUd(); await chuanBi(ud);

    // ---- TC-54 (khóa do nhập sai) + TC-56 (COMPANY_ADMIN) ----
    let app = await launch(ud, recEnv), w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy'); await w.click('#dsCongTy .muc[data-mst="' + CT1.MST + '"]'); await w.click('#moBtn');
    await w.waitForSelector('#accountForm:visible');
    for (let i = 0; i < 5; i++) { await w.fill('#accountUser', admin.user); await w.fill('#accountPassword', 'Sai-Mat-Khau-' + i); await w.click('#accountForm button[type=submit]'); await sleep(1200); }
    const locked = await w.evaluate(() => window.hak.account.status());
    const bad6 = await w.evaluate(cr => window.hak.account.login ? window.hak.account.login(cr) : null, {user: admin.user, password: admin.password});
    ok('TC-54: nhập sai nhiều lần → tài khoản bị khóa, mật khẩu đúng cũng bị từ chối', locked.unlocked === false && (!bad6 || bad6.ok === false), JSON.stringify({locked, bad6}).slice(0, 220));
    await sleep(1500);
    const before = fs.readFileSync(credFile(ud));
    await w.click('#forgotBtn');
    await w.waitForFunction(() => document.getElementById('resetRequest')?.value.startsWith('HAKR1.'), null, {timeout: 8000}).catch(async e => { throw Error('Không có yêu cầu HAKR1: ' + JSON.stringify(await w.evaluate(() => window.hak.account.resetRequest())) + await w.evaluate(() => String(document.querySelector('[role=status],#feedback,.feedback,main p')?.textContent) + ' | ' + JSON.stringify({req: document.getElementById('resetRequest')?.value.slice(0, 30), all: document.body.innerText.slice(0, 300)}))); });
    const wireA = await w.inputValue('#resetRequest');
    const reqA = HAKR1.parseRequest(wireA).request;
    ok('TC-56: yêu cầu của app đúng sản phẩm FSC, phạm vi COMPANY_ADMIN, MST/DB của hồ sơ', reqA.product === 'com.hakgroup.hakqn' && reqA.scope.kind === 'COMPANY_ADMIN' && reqA.scope.mst === CT1.MST && !!reqA.scope.databaseId);

    // TC-33: phản hồi issuer cấp cho công ty B (MST/DB khác) → A từ chối, credential A giữ nguyên
    const wireB = wireTuPhamVi({kind: 'COMPANY_ADMIN', accountId: admin.user, companyId: '0309999999', databaseId: crypto.randomUUID(), mst: '0309999999'});
    const replyB = await issuer.sign(wireB, 'E2E TC-33 công ty B');
    const rB = await w.evaluate(r => window.hak.account.resetVerify(r), replyB);
    ok('TC-33: phản hồi của công ty B (issuer thật) bị app của công ty A từ chối', rB.ok === false, JSON.stringify(rB));
    // cùng MST, DB khác
    const wireDb = wireTuPhamVi({kind: 'COMPANY_ADMIN', accountId: admin.user, companyId: CT1.MST, databaseId: crypto.randomUUID(), mst: CT1.MST});
    const rDb = await w.evaluate(r => window.hak.account.resetVerify(r), await issuer.sign(wireDb, 'E2E TC-33 sai databaseId'));
    ok('TC-33: cùng MST nhưng khác databaseId cũng bị từ chối', rDb.ok === false, JSON.stringify(rDb));
    ok('TC-33: credential của A không đổi, hồ sơ vẫn khóa', before.equals(fs.readFileSync(credFile(ud))) && !(await w.evaluate(() => window.hak.owners.list())).ok);
    // LC-44 / RC-18 (đợt 12): chiều ngược — phản hồi phạm vi INSTALL_ADMIN (issuer thật, CÙNG máy và CÙNG installationId của app)
    // đưa vào account.resetVerify của hồ sơ công ty → bị từ chối; credential công ty nguyên byte; yêu cầu công ty đang chờ vẫn dùng được.
    const wireIA = wireTuPhamVi({kind: 'INSTALL_ADMIN', accountId: install.user, companyId: '', databaseId: '', mst: ''}, reqA);
    ok('RC-18: yêu cầu INSTALL_ADMIN dựng cùng máy/installationId với yêu cầu thật của app', HAKR1.parseRequest(wireIA).request.machine === reqA.machine && HAKR1.parseRequest(wireIA).request.installationId === reqA.installationId);
    const rIA = await w.evaluate(r => window.hak.account.resetVerify(r), await issuer.sign(wireIA, 'E2E RC-18 INSTALL_ADMIN cho công ty'));
    ok('RC-18 / LC-44: phản hồi INSTALL_ADMIN (issuer thật) bị account.resetVerify của hồ sơ công ty từ chối', rIA.ok === false, JSON.stringify(rIA).slice(0, 200));
    ok('RC-18: credential công ty nguyên byte, hồ sơ vẫn khóa, chưa có grant (resetSet bị từ chối)', before.equals(fs.readFileSync(credFile(ud))) && !(await w.evaluate(() => window.hak.owners.list())).ok &&
      (await w.evaluate(() => window.hak.account.resetSet({password: 'Install-Scope-Abuse-2026!', confirm: 'Install-Scope-Abuse-2026!'}))).ok === false && before.equals(fs.readFileSync(credFile(ud))));

    // RC-43 (đợt 8): renderer tự khai vai trò/phạm vi trong tham số IPC — main process tự suy ra, không có grant thì không ghi gì
    const tuKhai = await w.evaluate(() => window.hak.account.resetSet({password: 'Forged-Pass-2026!', confirm: 'Forged-Pass-2026!', scope: {kind: 'INSTALL_ADMIN'}, role: 'admin', admin: true, mst: '0309999999', user: 'ke-gia-mao'}));
    const tuKhaiI = await w.evaluate(() => window.hak.installAdmin.resetSet({password: 'Forged-Pass-2026!', confirm: 'Forged-Pass-2026!', scope: {kind: 'INSTALL_ADMIN'}, role: 'admin'}));
    ok('RC-43: tự khai admin/scope trong account.resetSet và installAdmin.resetSet (không có grant) bị từ chối, credential nguyên byte, hồ sơ vẫn khóa', tuKhai.ok === false && tuKhaiI.ok === false && before.equals(fs.readFileSync(credFile(ud))) && !(await w.evaluate(() => window.hak.owners.list())).ok, JSON.stringify({tuKhai, tuKhaiI}).slice(0, 200));
    const replyA = await issuer.sign(wireA, 'E2E TC-56 COMPANY_ADMIN');
    ok('TC-56: phản hồi HAKRA1 do issuer HTML thật ký', replyA.startsWith('HAKRA1.'));
    await w.fill('#resetReply', replyA); await w.click('#resetVerifyBtn'); await w.waitForSelector('#resetNewForm:visible');
    // RC-41 (đợt 8): đã xác minh phản hồi thành công nhưng CHƯA đổi mật khẩu — kênh dữ liệu/nghiệp vụ vẫn bị từ chối, credential nguyên byte, chưa mở khóa
    const giuaChung = {owners: await w.evaluate(() => window.hak.owners.list()), load: await w.evaluate(() => window.hak.loadSync()), st: await w.evaluate(() => window.hak.account.status())};
    ok('RC-41: sau resetVerify thành công, trước khi đặt mật khẩu: owners.list/loadSync bị từ chối, tài khoản chưa mở khóa, credential nguyên byte', giuaChung.owners.ok === false && giuaChung.load && giuaChung.load.ok === false && giuaChung.st.unlocked === false && before.equals(fs.readFileSync(credFile(ud))), JSON.stringify(giuaChung).slice(0, 240));
    const tuKhai2 = await w.evaluate(() => window.hak.account.resetSet({password: 'Wk', confirm: 'Wk', scope: {kind: 'INSTALL_ADMIN'}, role: 'admin'}));
    ok('RC-43: sau xác minh, tham số tự khai thêm (role/scope) không đổi phạm vi: mật khẩu sai chính sách vẫn bị từ chối, credential nguyên byte', tuKhai2.ok === false && before.equals(fs.readFileSync(credFile(ud))), JSON.stringify(tuKhai2).slice(0, 200));
    // TC-60 (đợt 12): HAI lần submit đặt mật khẩu đồng thời qua IPC Electron thật (cùng grant, hai mật khẩu khác nhau):
    // đúng một lần thành công, lần kia bị từ chối; credential là của bên thắng.
    const PWS = ['FSC-Company-QA-Recovery-2026!', 'FSC-Company-QA-Recovery-2026!-B'];
    const dongThoi = await w.evaluate(p => Promise.all(p.map(x => window.hak.account.resetSet({password: x, confirm: x}))), PWS);
    ok('TC-60: hai resetSet đồng thời qua IPC: đúng một ok, một bị từ chối', dongThoi.filter(r => r && r.ok).length === 1 && dongThoi.filter(r => r && r.ok === false).length === 1, JSON.stringify(dongThoi).slice(0, 240));
    const npw = PWS[Math.max(0, dongThoi.findIndex(r => r && r.ok))], npwThua = PWS[1 - PWS.indexOf(npw)];
    await w.reload(); await w.waitForSelector('#dsCongTy .muc, #accountForm:visible', {timeout: 30000});
    if (await w.$('#dsCongTy .muc')) { await w.click('#dsCongTy .muc[data-mst="' + CT1.MST + '"]'); await w.click('#moBtn'); }
    await w.waitForSelector('#accountForm:visible');
    const thua = await w.evaluate(cr => window.hak.account.login(cr), {user: admin.user, password: npwThua});
    ok('TC-60: mật khẩu của lần submit thua không đăng nhập được', thua.ok === false, JSON.stringify(thua).slice(0, 160));
    // RC-46 (đợt 12): reset thành công → không để lại phiên/grant nào: tài khoản ở trạng thái khóa, nghiệp vụ bị từ chối,
    // grant đã tiêu (resetSet lần hai không ghi gì), mã yêu cầu chờ đã xóa.
    const sauReset = fs.readFileSync(credFile(ud));
    const rc46 = {st: await w.evaluate(() => window.hak.account.status()), owners: await w.evaluate(() => window.hak.owners.list()),
      lai: await w.evaluate(() => window.hak.account.resetSet({password: 'Second-Reset-2026!', confirm: 'Second-Reset-2026!'})),
      copy: await w.evaluate(() => window.hak.account.resetCopy())};
    ok('RC-46: sau reset thành công: chưa mở khóa, nghiệp vụ bị từ chối, resetSet lần hai (không grant) bị từ chối, không còn mã yêu cầu chờ',
      rc46.st.unlocked === false && rc46.owners.ok === false && rc46.lai.ok === false && !(rc46.copy && rc46.copy.ok) && !sauReset.equals(before) && sauReset.equals(fs.readFileSync(credFile(ud))),
      JSON.stringify(rc46).slice(0, 300));
    ok('TC-56: phát lại cùng phản hồi bị từ chối', (await w.evaluate(r => window.hak.account.resetVerify(r), replyA)).ok === false);
    await w.fill('#accountUser', admin.user); await w.fill('#accountPassword', admin.password); await w.click('#accountForm button[type=submit]'); await sleep(500);
    ok('TC-54: mật khẩu cũ không còn dùng được sau recovery', (await w.$('#side')) === null && !(await w.evaluate(() => window.hak.owners.list())).ok);
    await w.fill('#accountPassword', npw); await w.click('#accountForm button[type=submit]'); await w.waitForSelector('#side', {timeout: 20000});
    ok('TC-54: sau recovery lockout được xóa, đăng nhập mật khẩu mới vào lại hồ sơ', (await w.evaluate(() => window.hak.owners.list())).ok === true);
    // RC-46: đang có phiên đăng nhập thì kênh đặt lại mật khẩu bị đóng — không thể đặt lại ngầm tài khoản đang dùng.
    const dangDn = fs.readFileSync(credFile(ud));
    const rc46b = {req: await w.evaluate(() => window.hak.account.resetRequest()), ver: await w.evaluate(r => window.hak.account.resetVerify(r), replyA),
      set: await w.evaluate(() => window.hak.account.resetSet({password: 'While-Logged-In-2026!', confirm: 'While-Logged-In-2026!'}))};
    ok('RC-46: khi đang đăng nhập: resetRequest/resetVerify/resetSet đều bị từ chối, credential nguyên byte, phiên vẫn dùng được',
      rc46b.req.ok === false && rc46b.ver.ok === false && rc46b.set.ok === false && dangDn.equals(fs.readFileSync(credFile(ud))) && (await w.evaluate(() => window.hak.owners.list())).ok === true,
      JSON.stringify(rc46b).slice(0, 300));
    await app.close();

    // ---- TC-50 + TC-56 (INSTALL_ADMIN) ----
    app = await launch(ud, recEnv); w = await app.firstWindow();
    await w.waitForSelector('#installForgot'); await w.click('#installForgot');
    const wireI = await w.inputValue('#installResetWire');
    ok('TC-50: yêu cầu INSTALL_ADMIN, không mang MST/công ty', HAKR1.parseRequest(wireI).request.scope.kind === 'INSTALL_ADMIN' && HAKR1.parseRequest(wireI).request.scope.mst === '');
    ok('TC-50: phản hồi COMPANY_ADMIN (issuer thật) không đặt lại được Install Admin', (await w.evaluate(r => window.hak.installAdmin.resetVerify(r), replyA)).ok === false);
    const replyI = await issuer.sign(wireI, 'E2E TC-50 INSTALL_ADMIN');
    await w.fill('#installResetReply', replyI); await w.click('#installResetVerify button[type=submit]'); await w.waitForSelector('#installResetSet:visible');
    const ipw = 'FSC-Install-QA-Recovery-2026!';
    await w.fill('#installResetPassword', ipw); await w.fill('#installResetConfirm', ipw); await w.click('#installResetSet button[type=submit]');
    await w.waitForSelector('#installLogin:visible');
    await w.fill('#installUser', install.user); await w.fill('#installPassword', install.password); await w.click('#installLogin button[type=submit]'); await sleep(500);
    ok('TC-50: mật khẩu Install Admin cũ bị từ chối', (await w.$('#installLock:visible')) === null && (await w.isVisible('#installLogin')));
    await sleep(1500); await w.fill('#installUser', install.user); await w.fill('#installPassword', ipw); await w.click('#installLogin button[type=submit]');
    await w.waitForSelector('#installLock:visible', {timeout: 15000}).catch(async () => { throw Error('Install login lỗi: ' + (await w.innerText('body')).slice(0, 300)); });
    ok('TC-50: mật khẩu mới vào được Install Admin; hồ sơ công ty vẫn khóa, credential công ty nguyên vẹn',
      !(await w.evaluate(() => window.hak.owners.list())).ok && fs.existsSync(credFile(ud)));
    ok('TC-50: phản hồi đã dùng không dùng lại được', (await w.evaluate(r => window.hak.installAdmin.resetVerify(r), replyI)).ok === false);
    await app.close();

    // ================= TC-54: giấy phép HẾT HẠN =================
    const ud2 = taoUd(); const het = nowS() + 50;
    await chuanBi(ud2, het);
    await sleep(Math.max(0, (het + 2) * 1000 - Date.now()));
    app = await launch(ud2, recEnv); w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy');
    // Thành công thì app tải account.html ngay trong lúc IPC trả lời → ngữ cảnh trang cũ bị hủy; coi là thành công CHỈ khi trang đích đúng là chế độ chỉ-khôi-phục.
    const rec = await w.evaluate(m => window.hak.congTy.recovery(m), CT1.MST).catch(e => /context was destroyed|navigation/i.test(e.message) ? {ok: true, dieuHuong: true} : {ok: false, error: e.message});
    await w.waitForURL(/account\.html/, {timeout: 20000});
    const trangThai = await w.evaluate(() => window.hak.account.status());
    ok('TC-54: giấy phép hết hạn → vào chế độ chỉ-khôi-phục-quản-trị', rec.ok === true && trangThai.recoveryOnly === true && trangThai.mst === CT1.MST, JSON.stringify({rec, trangThai}));
    await w.waitForSelector('#resetPanel:visible, #forgotBtn:visible', {timeout: 20000});
    if (await w.isVisible('#forgotBtn')) await w.click('#forgotBtn');
    await w.waitForFunction(() => document.getElementById('resetRequest')?.value.startsWith('HAKR1.'));
    const wireE = await w.inputValue('#resetRequest');
    const replyE = await issuer.sign(wireE, 'E2E TC-54 giấy phép hết hạn');
    await w.fill('#resetReply', replyE); await w.click('#resetVerifyBtn'); await w.waitForSelector('#resetNewForm:visible');
    const epw = 'FSC-Expired-QA-Recovery-2026!';
    await w.fill('#resetNew', epw); await w.fill('#resetConfirm', epw); await w.click('#resetSaveBtn'); await sleep(1500);
    const msg = await w.innerText('body');
    ok('TC-54: màn khôi phục báo giấy phép vẫn hết hạn, yêu cầu gia hạn trước khi đăng nhập', /vẫn hết hạn/.test(msg), msg.slice(0, 200));
    ok('TC-54: trong chế độ chỉ-khôi-phục, kênh giấy phép/dữ liệu nghiệp vụ bị từ chối', (await w.evaluate(() => window.hak.license.status())).ok === false);
    await app.close();
    app = await launch(ud2, recEnv); w = await app.firstWindow(); await w.waitForSelector('#dsCongTy');
    const lic = await w.evaluate(() => window.hak.license.status());
    ok('TC-54: sau reset khi hết hạn, giấy phép VẪN hết hạn (không gia hạn ngầm)', lic.valid === false && /hết hạn/i.test(JSON.stringify(lic)), JSON.stringify(lic).slice(0, 200));
    ok('TC-54: sau reset khi hết hạn, nghiệp vụ vẫn khóa (không vào được hồ sơ, IPC từ chối)', (await w.$('#side')) === null && !(await w.evaluate(() => window.hak.owners.list())).ok);
    const wr = await w.evaluate(() => window.hak.loadSync());
    ok('TC-54: ghi/đọc dữ liệu nghiệp vụ khi hết hạn bị từ chối', wr && wr.ok === false, JSON.stringify(wr).slice(0, 160));
    await app.close();
  } catch (err) { console.log('LỖI  ngoại lệ: ' + (err.stack || err.message)); fail++; }
  finally { await issuer.close(); }
  console.log(fail ? `\n${fail} KIỂM TRA LỖI` : '\nTất cả đạt');
  process.exit(fail ? 1 : 0);
})();
