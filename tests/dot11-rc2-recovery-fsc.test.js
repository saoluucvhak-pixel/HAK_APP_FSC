'use strict';
/* Đợt 11 — RC-19, RC-51, RC-52, RC-53, RC-54 tự chứa trong FSC (không cần checkout app Lương):
 * License Center RC2 Recovery QA (HTML thật, Chromium thật) <-> bộ kiểm HAKR1/RecoveryGrant thật của FSC.
 * Kho khóa QA tạo mới mỗi lần chạy, chỉ trong bộ nhớ trình duyệt tạm; HAKR1/HAKRA1 production không dùng.
 *   RC-19 phản hồi ký hợp lệ cho app khác (Báo cáo ngày) không mở được reset của FSC (RECOVERY_PRODUCT / requestHash);
 *   RC-51 product chưa đăng ký / chưa có adapter Recovery: không ký, không phản hồi, sổ không thêm bản ghi;
 *   RC-52 chưa tích xác minh quyền độc lập: không phát hành, sổ trống;
 *   RC-53 mật khẩu kho QA sai: không phát hành, sổ trống, mật khẩu tài khoản FSC không đổi;
 *   RC-54 lỗi ghi sổ QA: không báo thành công, không lộ phản hồi, sổ giữ nguyên byte. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const {chromium} = require('playwright-core');
const {LocalAccount} = require('../src/local-account');
const {LicenseClock} = require('../src/license-clock');
const HAKR1 = require('../src/hakr1');
const {RecoveryGrant} = require('../src/recovery-grant');

const HTML = fs.readFileSync(path.join(__dirname, '..', '10_LICENSE_CENTER', 'HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html'));
const VAULT_PW = 'QA-Vault-Dot11-2026!';
const LEDGER = 'hak-recovery-qa-ledger-v1';
const b64 = b => Buffer.from(b).toString('base64url');

function findBrowser() {
  return [process.env.HAK_RC2_CHROMIUM, process.env.PW_CHROMIUM, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome', '/opt/pw-browsers/chromium']
    .filter(Boolean).find(p => fs.existsSync(p));
}
function makeProtect() {
  const key = crypto.randomBytes(32);
  return {
    protect: s => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); const body = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]); },
    unprotect: b => { const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); }
  };
}

async function moi(t) {
  const exe = findBrowser();
  if (!exe) { t.skip('Không có Chromium/Chrome/Edge'); return null; }
  const server = http.createServer((q, r) => { r.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}); r.end(HTML); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  const browser = await chromium.launch({executablePath: exe, headless: true, args: ['--no-sandbox']});
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.loi = []; page.on('pageerror', e => page.loi.push(e.message));
  await page.goto('http://127.0.0.1:' + server.address().port + '/#recovery');
  await page.fill('#rqNew', VAULT_PW); await page.fill('#rqRepeat', VAULT_PW);
  await page.click('#rqKeyForm button[type="submit"]');
  await page.waitForSelector('#rqPublic:not([hidden])');
  const jwk = await page.evaluate(() => JSON.parse(localStorage.getItem('hak-recovery-qa-vault-v1')).publicKey);
  const publicKey = crypto.createPublicKey({key: jwk, format: 'jwk'});

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-dot11-rc2-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const {protect, unprotect} = makeProtect();
  const accDir = path.join(dir, 'acc');
  const creator = new LocalAccount(accDir, {requireSetup: true});
  assert.ok((await creator.request('create', {user: 'admin-fsc', password: 'OldPassword123!', confirm: 'OldPassword123!'})).ok);
  const account = new LocalAccount(accDir);
  const clock = new LicenseClock({dir: path.join(dir, 'clock'), protect, unprotect});
  const gate = new RecoveryGrant({publicKey, journalDir: path.join(dir, 'journal'), protect, unprotect, clock});
  const ctx = {
    product: HAKR1.PRODUCT_ID, machine: b64(crypto.randomBytes(16)), installationId: b64(crypto.randomBytes(16)),
    scope: {kind: 'COMPANY_ADMIN', accountId: 'admin-fsc', companyId: '4001234567', databaseId: crypto.randomUUID(), mst: '4001234567'}
  };
  return {page, publicKey, account, gate, ctx};
}

async function kiemTra(page, wire) {
  await page.fill('#rqWire', wire);
  await page.click('#rqInspect');
}
async function dienVaKy(page, wire, {matKhau = VAULT_PW, xacMinh = true} = {}) {
  await kiemTra(page, wire);
  await page.selectOption('#rqChannel', 'Gọi lại số đã đăng ký');
  await page.fill('#rqOperator', 'QA-Dot11');
  await page.fill('#rqReason', 'Kiểm thử đợt 11');
  if (xacMinh) await page.check('#rqVerified');
  await page.fill('#rqPassword', matKhau);
  await page.evaluate(() => { document.getElementById('rqStatus').textContent = ''; });
  await page.click('#rqSign');
  if (xacMinh) await page.waitForFunction(() => document.getElementById('rqStatus').textContent.trim() !== '', null, {timeout: 15000});
  else await page.waitForTimeout(500);
  return {
    status: (await page.textContent('#rqStatus')).trim(),
    reply: await page.inputValue('#rqReply'),
    hidden: await page.evaluate(() => document.getElementById('rqResult').hidden)
  };
}
const soQA = page => page.evaluate(k => localStorage.getItem(k), LEDGER);
/* Yêu cầu HAKR1 cùng cấu trúc FSC nhưng đổi product/scope (mã chuẩn tắc, không chữ ký — yêu cầu không ký theo giao thức) */
function yeuCauKhac(ctx, product, scope) {
  const now = Math.floor(Date.now() / 1000);
  const r = {v: 1, type: 'recovery-request', product, purpose: 'RESET_ADMIN_PASSWORD', machine: ctx.machine, installationId: ctx.installationId,
    requestId: b64(crypto.randomBytes(16)), nonce: b64(crypto.randomBytes(16)), createdAt: now, expiresAt: now + 86400, scope};
  const raw = HAKR1.canonicalJson(r);
  return {request: r, raw, wire: 'HAKR1.' + Buffer.from(raw, 'utf8').toString('base64url')};
}

test('RC-51: product chưa đăng ký hoặc chưa có adapter Recovery QA — RC2 không cho ký, không phản hồi, sổ QA không thêm bản ghi; FSC hợp lệ vẫn ký được', async t => {
  const env = await moi(t); if (!env) return;
  const {page, ctx, gate} = env;
  for (const product of ['com.hakgroup.unregistered', 'com.hakgroup.vccost', 'com.hakgroup.khodamkeo']) {
    const {wire} = yeuCauKhac(ctx, product, ctx.scope);
    await kiemTra(page, wire);
    assert.ok(await page.locator('#rqSign').isDisabled(), product + ': nút ký phải bị khóa');
    assert.match(await page.textContent('#rqStatus'), /chưa có adapter Recovery QA/, product);
    assert.equal(await page.inputValue('#rqReply'), '');
    assert.equal(await soQA(page), null, product + ': sổ QA không được tạo bản ghi');
  }
  // đối chứng: yêu cầu FSC thật được ký (chứng minh lý do bị chặn ở trên là product, không phải trang hỏng)
  const ok = await dienVaKy(page, gate.issue(ctx).wire);
  assert.ok(ok.reply.startsWith('HAKRA1.'), ok.status);
  assert.equal(JSON.parse(await soQA(page)).length, 1);
  assert.deepEqual(page.loi, []);
});

test('RC-52: chưa tích "Đã xác minh quyền người yêu cầu qua kênh độc lập" — không phát hành, sổ QA trống, FSC không reset được', async t => {
  const env = await moi(t); if (!env) return;
  const {page, ctx, gate, account} = env;
  const wire = gate.issue(ctx).wire;
  const r = await dienVaKy(page, wire, {xacMinh: false});
  assert.equal(await page.locator('#rqVerified').evaluate(e => e.validity.valueMissing), true);
  assert.equal(r.reply, ''); assert.equal(r.hidden, true);
  assert.equal(await soQA(page), null);
  // không có phản hồi → FSC không có đường reset: mật khẩu cũ vẫn dùng được
  assert.equal((await account.request('login', {user: 'admin-fsc', password: 'OldPassword123!'})).ok, true);
  assert.deepEqual(page.loi, []);
});

test('RC-53: mật khẩu kho QA sai — không phát hành, sổ QA trống, mật khẩu tài khoản FSC không đổi; nhập đúng sau đó vẫn ký được đúng một lần', async t => {
  const env = await moi(t); if (!env) return;
  const {page, ctx, gate, account} = env;
  const wire = gate.issue(ctx).wire;
  const sai = await dienVaKy(page, wire, {matKhau: 'Sai-Mat-Khau-Kho-QA!'});
  assert.equal(sai.reply, ''); assert.equal(sai.hidden, true);
  assert.doesNotMatch(sai.status, /Đã phát hành/);
  assert.equal(await soQA(page), null);
  assert.equal((await account.request('login', {user: 'admin-fsc', password: 'OldPassword123!'})).ok, true);
  const dung = await dienVaKy(page, wire);
  assert.ok(dung.reply.startsWith('HAKRA1.'), dung.status);
  assert.equal(JSON.parse(await soQA(page)).length, 1);
  assert.equal(gate.authorize(dung.reply, ctx).ok, true);
  assert.deepEqual(page.loi, []);
});

test('RC-54: lỗi ghi sổ QA (setItem ném lỗi) — không báo thành công, không hiện phản hồi, sổ giữ nguyên byte; FSC không nhận được mã', async t => {
  const env = await moi(t); if (!env) return;
  const {page, ctx, gate, account} = env;
  const truoc = await dienVaKy(page, gate.issue(ctx).wire);
  assert.ok(truoc.reply.startsWith('HAKRA1.'));
  const so = await soQA(page);
  const ctx2 = {...ctx, scope: {kind: 'INSTALL_ADMIN', accountId: 'install-admin', companyId: '', databaseId: '', mst: ''}};
  const wire2 = gate.issue(ctx2).wire;
  await page.evaluate(k => {
    const s = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) { if (name === k) throw new DOMException('QA ledger full', 'QuotaExceededError'); return s.call(this, name, value); };
  }, LEDGER);
  const r = await dienVaKy(page, wire2);
  assert.equal(r.reply, ''); assert.equal(r.hidden, true);
  assert.doesNotMatch(r.status, /Đã phát hành/);
  assert.match(r.status, /QA ledger full|sổ/i);
  assert.equal(await soQA(page), so, 'sổ QA phải giữ nguyên byte');
  // không có mã cho yêu cầu INSTALL_ADMIN → phản hồi cũ (COMPANY_ADMIN) không dùng được cho phạm vi khác
  assert.equal(gate.authorize(truoc.reply, ctx2).ok, false);
  assert.equal((await account.request('login', {user: 'admin-fsc', password: 'OldPassword123!'})).ok, true);
});

test('RC-19: phản hồi HAKRA1 ký hợp lệ cho app khác (Báo cáo ngày) không dùng được cho FSC — RECOVERY_PRODUCT, RecoveryGrant từ chối, mật khẩu không đổi', async t => {
  const env = await moi(t); if (!env) return;
  const {page, ctx, gate, account, publicKey} = env;
  const pendingFsc = gate.issue(ctx);
  // yêu cầu Báo cáo ngày cùng máy/bản cài/tài khoản/MST/DB — chỉ khác product
  const bc = yeuCauKhac(ctx, 'com.hakgroup.baocaongay', {...ctx.scope});
  const r = await dienVaKy(page, bc.wire);
  assert.ok(r.reply.startsWith('HAKRA1.'), 'RC2 phải ký được cho app Báo cáo ngày: ' + r.status);
  const claims = JSON.parse(Buffer.from(r.reply.split('.')[1], 'base64url').toString('utf8'));
  assert.equal(claims.product, 'com.hakgroup.baocaongay');
  const nowSec = Math.floor(Date.now() / 1000);
  // ngay cả khi kẻ tấn công trình yêu cầu khớp hash, product vẫn bị chặn
  assert.throws(() => HAKR1.verifyResponse(r.reply, {publicKey, expectedRequest: bc.request, expectedContext: ctx, nowSec}),
    e => e.code === 'RECOVERY_PRODUCT');
  // đường thật của app: so với yêu cầu FSC đang chờ → từ chối
  assert.throws(() => HAKR1.verifyResponse(r.reply, {publicKey, expectedRequest: pendingFsc.request, expectedContext: ctx, nowSec}),
    e => ['RECOVERY_REQUEST_HASH', 'RECOVERY_PRODUCT'].includes(e.code));
  const auth = gate.authorize(r.reply, ctx);
  assert.equal(auth.ok, false);
  assert.equal((await account.request('login', {user: 'admin-fsc', password: 'OldPassword123!'})).ok, true);
  // đối chứng: phản hồi cho chính yêu cầu FSC được chấp nhận
  const fsc = await dienVaKy(page, pendingFsc.wire);
  assert.equal(gate.authorize(fsc.reply, ctx).ok, true);
  assert.deepEqual(page.loi, []);
});
