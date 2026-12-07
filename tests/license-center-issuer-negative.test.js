'use strict';
/* LC-02 — issuer License Center RC2 (Chromium thật) KHÔNG ký phản hồi cho payload không hợp lệ:
 * product dạng mảng/đối tượng, trường thừa/thiếu, sai kiểu, sai định dạng và ràng buộc phạm vi, chuỗi không chuẩn tắc, quá cỡ.
 * Đối chứng: yêu cầu hợp lệ cùng cấu trúc VẪN được ký (bác bỏ khả năng test đạt do hỏng giao diện). Sổ phát hành không tăng sau mỗi ca từ chối. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const {chromium} = require('playwright-core');
const HAKR1 = require('../src/hakr1');
const {RecoveryGrant} = require('../src/recovery-grant');
const {LicenseClock} = require('../src/license-clock');

const exe = [process.env.HAK_RC2_CHROMIUM, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
const b64 = b => Buffer.from(b).toString('base64url');
const canon = x => Array.isArray(x) ? '[' + x.map(canon).join(',') + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}' : JSON.stringify(x);
const wireTu = obj => 'HAKR1.' + b64(Buffer.from(canon(obj), 'utf8'));
const VAULT = 'QA-Vault-Password-2026!';
const MST = '4001234567', DB = '11111111-2222-4333-8444-555555555555';

function goc(kind = 'COMPANY_ADMIN') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lc02-')), protect = s => Buffer.from(s, 'utf8'), unprotect = b => Buffer.from(b).toString('utf8');
  const gate = new RecoveryGrant({publicKey: crypto.generateKeyPairSync('ed25519').publicKey, journalDir: dir, protect, unprotect, clock: new LicenseClock({dir: path.join(dir, 'c'), protect, unprotect})});
  const wire = gate.issue({product: HAKR1.PRODUCT_ID, machine: b64(crypto.randomBytes(16)), installationId: b64(crypto.randomBytes(16)),
    scope: kind === 'COMPANY_ADMIN' ? {kind, accountId: 'admin-fsc', companyId: MST, databaseId: DB, mst: MST} : {kind, accountId: 'install-admin', companyId: '', databaseId: '', mst: ''}}).wire;
  fs.rmSync(dir, {recursive: true, force: true});
  return JSON.parse(Buffer.from(wire.slice(6), 'base64url').toString('utf8'));
}
const sua = (kind, f) => { const r = goc(kind); const o = JSON.parse(JSON.stringify(r)); f(o); return o; };

test('LC-02: issuer RC2 từ chối ký payload không hợp lệ (không phát hành, sổ không tăng) và vẫn ký payload hợp lệ', {timeout: 180000}, async t => {
  if (!exe) { t.skip('Không có Chromium/Chrome/Edge'); return; }
  const html = fs.readFileSync(path.join(__dirname, '..', '10_LICENSE_CENTER', 'HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html'));
  const server = http.createServer((q, s) => { s.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}); s.end(html); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => server.close());
  const browser = await chromium.launch({executablePath: exe, headless: true, args: ['--no-sandbox']}); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/#recovery`);
  await page.fill('#rqNew', VAULT); await page.fill('#rqRepeat', VAULT);
  await page.click('#rqKeyForm button[type="submit"]'); await page.waitForSelector('#rqPublic:not([hidden])');
  const soSo = () => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('hak-recovery-qa-ledger-v1') || '[]').length; } catch (_) { return -1; } });
  const thuKy = async wire => {
    await page.fill('#rqWire', wire); await page.click('#rqInspect');
    const daKiemTra = await page.evaluate(() => !document.getElementById('rqSign').disabled);
    if (!daKiemTra) return {signed: false, stage: 'inspect', status: await page.textContent('#rqStatus')};
    await page.selectOption('#rqChannel', 'Gọi lại số đã đăng ký'); await page.fill('#rqOperator', 'QA'); await page.fill('#rqReason', 'LC-02');
    await page.check('#rqVerified'); await page.fill('#rqPassword', VAULT); await page.click('#rqSign');
    await page.waitForTimeout(700);
    const hien = await page.evaluate(() => !document.getElementById('rqResult').hidden);
    return {signed: hien, stage: 'sign', status: await page.textContent('#rqStatus')};
  };
  // Đối chứng: hợp lệ thì ký (cả hai phạm vi)
  for (const kind of ['COMPANY_ADMIN', 'INSTALL_ADMIN']) {
    const n0 = await soSo(), r = await thuKy(wireTu(goc(kind)));
    assert.equal(r.signed, true, 'đối chứng ' + kind + ': ' + JSON.stringify(r));
    assert.equal(await soSo(), n0 + 1);
    await page.click('#rqClear');
  }
  const xau = [
    ['product là mảng', goc(), o => { o.product = [o.product]; }],
    ['product là mảng rỗng', goc(), o => { o.product = []; }],
    ['product là đối tượng', goc(), o => { o.product = {id: o.product}; }],
    ['product là số', goc(), o => { o.product = 7; }],
    ['product lạ chưa đăng ký', goc(), o => { o.product = 'com.hakgroup.khongco'; }],
    ['product thừa tiền tố/hậu tố', goc(), o => { o.product = o.product + ' '; }],
    ['trường thừa ở gốc', goc(), o => { o.extra = 'x'; }],
    ['trường __proto__ thừa', goc(), o => { Object.defineProperty(o, '__proto__', {value: {a: 1}, enumerable: true}); }],
    ['thiếu trường nonce', goc(), o => { delete o.nonce; }],
    ['trường thừa trong scope', goc(), o => { o.scope.extra = 'x'; }],
    ['thiếu trường trong scope', goc(), o => { delete o.scope.databaseId; }],
    ['scope là mảng', goc(), o => { o.scope = [o.scope]; }],
    ['scope.kind lạ', goc(), o => { o.scope.kind = 'SUPER_ADMIN'; }],
    ['scope.kind là mảng', goc(), o => { o.scope.kind = ['COMPANY_ADMIN']; }],
    ['MST sai định dạng', goc(), o => { o.scope.mst = '12345'; o.scope.companyId = '12345'; }],
    ['companyId khác MST', goc(), o => { o.scope.companyId = '0309999999'; }],
    ['databaseId không phải UUID v4', goc(), o => { o.scope.databaseId = 'not-a-uuid'; }],
    ['databaseId là mảng', goc(), o => { o.scope.databaseId = [DB]; }],
    ['accountId chứa khoảng trắng', goc(), o => { o.scope.accountId = 'admin fsc'; }],
    ['accountId rỗng', goc(), o => { o.scope.accountId = ''; }],
    ['INSTALL_ADMIN mang MST', goc('INSTALL_ADMIN'), o => { o.scope.mst = MST; }],
    ['createdAt là chuỗi', goc(), o => { o.createdAt = String(o.createdAt); }],
    ['createdAt là số thực', goc(), o => { o.createdAt += 0.5; }],
    ['expiresAt ≠ createdAt + 86400', goc(), o => { o.expiresAt += 1; }],
    ['createdAt ở tương lai quá xa', goc(), o => { o.createdAt += 7200; o.expiresAt += 7200; }],
    ['yêu cầu hết hạn', goc(), o => { o.createdAt -= 200000; o.expiresAt -= 200000; }],
    ['machine không phải Base64URL 16 byte', goc(), o => { o.machine = '***'; }],
    ['nonce quá ngắn', goc(), o => { o.nonce = b64(Buffer.alloc(4)); }],
    ['purpose sai', goc(), o => { o.purpose = 'RESET_ALL'; }],
    ['type sai', goc(), o => { o.type = 'recovery-response'; }],
    ['version khác 1', goc(), o => { o.v = 2; }]
  ];
  for (const [ten, base, f] of xau) {
    const o = JSON.parse(JSON.stringify(base)); f(o);
    const n0 = await soSo(), r = await thuKy(wireTu(o));
    assert.equal(r.signed, false, 'PHẢI từ chối: ' + ten + ' → ' + JSON.stringify(r));
    assert.equal(await soSo(), n0, 'sổ không được tăng khi từ chối: ' + ten);
    assert.equal(await page.evaluate(() => document.getElementById('rqReply').value), '', 'không lộ phản hồi: ' + ten);
  }
  // Chuỗi không chuẩn tắc / không đúng giao thức
  const hopLe = canon(goc());
  const rawCases = [
    ['JSON không chuẩn tắc (khoảng trắng)', 'HAKR1.' + b64(Buffer.from(hopLe.replace('{', '{ '), 'utf8'))],
    ['thứ tự khóa sai (không sắp xếp)', 'HAKR1.' + b64(Buffer.from(JSON.stringify(Object.fromEntries(Object.entries(goc()).reverse())), 'utf8'))],
    ['sai tiền tố', 'HAKR2.' + b64(Buffer.from(hopLe, 'utf8'))],
    ['Base64 chuẩn có ký tự + /', 'HAKR1.' + Buffer.from(hopLe, 'utf8').toString('base64')],
    ['UTF-8 hỏng', 'HAKR1.' + b64(Buffer.from([0xff, 0xfe, 0x7b, 0x7d]))],
    ['quá 2048 ký tự', 'HAKR1.' + 'A'.repeat(2100)],
    ['rỗng', '']
  ];
  for (const [ten, wire] of rawCases) {
    const n0 = await soSo(), r = await thuKy(wire);
    assert.equal(r.signed, false, 'PHẢI từ chối: ' + ten + ' → ' + JSON.stringify(r));
    assert.equal(await soSo(), n0, ten);
  }
  // Thay payload SAU khi đã kiểm tra: không ký bản mới (ngữ cảnh đổi)
  await page.fill('#rqWire', wireTu(goc())); await page.click('#rqInspect');
  await page.fill('#rqWire', wireTu(sua('COMPANY_ADMIN', o => { o.product = [o.product]; })));
  await page.selectOption('#rqChannel', 'Gọi lại số đã đăng ký'); await page.fill('#rqOperator', 'QA'); await page.fill('#rqReason', 'LC-02');
  await page.check('#rqVerified'); await page.fill('#rqPassword', VAULT);
  const n0 = await soSo();
  assert.equal(await page.evaluate(() => document.getElementById('rqSign').disabled), true, 'đổi payload sau khi kiểm tra phải khóa nút ký');
  await page.evaluate(() => document.getElementById('rqForm').requestSubmit());   // ép gửi biểu mẫu bỏ qua nút bị khóa
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => !document.getElementById('rqResult').hidden), false, 'ép gửi sau khi đổi payload cũng không được ký');
  assert.equal(await soSo(), n0);
});
