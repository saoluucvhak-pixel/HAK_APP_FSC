'use strict';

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

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome'
  ];
  return candidates.find(p => fs.existsSync(p));
}

function makeProtect() {
  const key = crypto.randomBytes(32);
  return {
    protect: s => {
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([c.update(s, 'utf8'), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), body]);
    },
    unprotect: b => {
      const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
      d.setAuthTag(b.subarray(12, 28));
      return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
    }
  };
}

test('E2E Chromium: License Center RC2 HTML <-> actual FSC verifier (COMPANY_ADMIN & INSTALL_ADMIN + negative checks)', async t => {
  const exe = findBrowser();
  if (!exe) { t.skip('No Chromium/Chrome/Edge binary found'); return; }

  const htmlPath = path.join(__dirname, '..', '10_LICENSE_CENTER', 'HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const server = http.createServer((req, res) => {
    res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
    res.end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const port = server.address().port;

  const browser = await chromium.launch({executablePath: exe, headless: true, args: ['--no-sandbox']});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/#recovery`);

  // 1. Create QA vault in RC2 HTML
  await page.fill('#rqNew', 'QA-Vault-Password-2026!');
  await page.fill('#rqRepeat', 'QA-Vault-Password-2026!');
  await page.click('#rqKeyForm button[type="submit"]');
  await page.waitForSelector('#rqPublic:not([hidden])');

  const vaultJwk = await page.evaluate(() => JSON.parse(localStorage.getItem('hak-recovery-qa-vault-v1')).publicKey);
  const publicKey = crypto.createPublicKey({key: vaultJwk, format: 'jwk'});

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-rc2-e2e-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const {protect, unprotect} = makeProtect();
  const machine = HAKR1.encodeBase64Url(crypto.randomBytes(16));
  const installationId = HAKR1.encodeBase64Url(crypto.randomBytes(16));

  for (const kind of ['COMPANY_ADMIN', 'INSTALL_ADMIN']) {
    const accDir = path.join(dir, kind);
    const initial = {user: kind === 'COMPANY_ADMIN' ? 'admin-fsc' : 'install-admin', password: 'OldPassword123!', confirm: 'OldPassword123!'};
    const creator = new LocalAccount(accDir, {requireSetup: true});
    assert.ok((await creator.request('create', initial)).ok);
    // Trigger 5 failures to verify lockout is cleared ONLY after recovery commit
    for (let i = 0; i < 5; i++) {
      assert.equal((await creator.request('login', {user: initial.user, password: 'WrongPassword!'})).ok, false);
    }
    const account = new LocalAccount(accDir);
    assert.equal(account.unlocked, false);

    const clock = new LicenseClock({dir: path.join(dir, 'clock-' + kind), protect, unprotect});
    const gate = new RecoveryGrant({
      publicKey,
      journalDir: path.join(dir, 'journal-' + kind),
      protect,
      unprotect,
      clock
    });
    const ctx = {
      product: HAKR1.PRODUCT_ID,
      machine,
      installationId,
      scope: kind === 'COMPANY_ADMIN'
        ? {kind: 'COMPANY_ADMIN', accountId: 'admin-fsc', companyId: '4001234567', databaseId: '11111111-2222-4333-8444-555555555555', mst: '4001234567'}
        : {kind: 'INSTALL_ADMIN', accountId: 'install-admin', companyId: '', databaseId: '', mst: ''}
    };

    const req = gate.issue(ctx);
    await page.fill('#rqWire', req.wire);
    await page.click('#rqInspect');
    const details = await page.textContent('#rqDetails');
    assert.match(details, /Hồ sơ FSC · FSC/);
    assert.match(details, new RegExp(kind));

    await page.selectOption('#rqChannel', 'Gọi lại số đã đăng ký');
    await page.fill('#rqOperator', 'QA-Verifier');
    await page.fill('#rqReason', 'E2E Recovery Test ' + kind);
    await page.check('#rqVerified');
    await page.fill('#rqPassword', 'QA-Vault-Password-2026!');
    await page.click('#rqSign');
    await page.waitForFunction(() => {
      const res = document.getElementById('rqResult');
      const st = document.getElementById('rqStatus');
      return (res && !res.hidden) || (st && st.textContent && !st.textContent.includes('Đã kiểm tra'));
    }, {timeout: 10000});
    const statusText = await page.textContent('#rqStatus');
    const isHidden = await page.evaluate(() => document.getElementById('rqResult').hidden);
    assert.equal(isHidden, false, 'Expected rqResult visible, got status: ' + statusText);
    const hakaReply = await page.inputValue('#rqReply');
    assert.ok(hakaReply.startsWith('HAKRA1.'));

    // Duplicate issuance for same request must be rejected by RC2 ledger
    await page.fill('#rqWire', req.wire);
    await page.click('#rqInspect');
    await page.selectOption('#rqChannel', 'Gọi lại số đã đăng ký');
    await page.fill('#rqOperator', 'QA-Verifier');
    await page.fill('#rqReason', 'Duplicate test');
    await page.check('#rqVerified');
    await page.fill('#rqPassword', 'QA-Vault-Password-2026!');
    await page.click('#rqSign');
    await page.waitForFunction(() => document.getElementById('rqStatus').textContent.includes('đã cấp'), {timeout: 10000});
    const dupMsg = await page.textContent('#rqStatus');
    assert.match(dupMsg, /đã cấp/);

    // Verify in actual FSC RecoveryGrant
    const auth = gate.authorize(hakaReply, ctx);
    assert.equal(auth.ok, true);

    // Reset password twice (with confirm)
    let revoked = false;
    const resetRes = await gate.reset(account, () => ctx, {password: 'NewPassword456!', confirm: 'NewPassword456!'}, () => { revoked = true; });
    assert.equal(resetRes.ok, true);
    assert.equal(revoked, true);
    assert.equal(account.unlocked, false);

    // Replay rejected
    assert.equal(gate.authorize(hakaReply, ctx).ok, false);

    // Old password rejected, new password succeeds immediately (lockout cleared!)
    assert.equal((await account.request('login', initial)).ok, false);
    assert.equal((await account.request('login', {user: initial.user, password: 'NewPassword456!'})).ok, true);
  }
});
