'use strict';
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const { generateKeyPairSync, randomBytes, createHash } = require('node:crypto');
const path = require('node:path');
const issuer = process.argv[2] || path.join(__dirname, 'HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html');
const html = fs.readFileSync(issuer);
const pass = 'Fixture password for Chromium QA only';
const wrong = 'Wrong synthetic QA password';
const vaultKey = 'hak-ed25519-issuer-v1';
const historyKey = 'hak-issuance-ledger-v2-rc1';
const profileKey = 'hak-company-profiles-v1';
const issuerHash = createHash('sha256').update(html).digest('hex');
const company = { TenCty: 'QA Synthetic Company', DiaChi: 'Fixture address', MST: '0100004321', SDT: '0123456789' };
let issues = 0;
const report = (line) => console.log(line);
async function waitText(page, id, re) {
  await page.locator(id).filter({hasText: re}).waitFor({state: 'visible', timeout: 6000});
}
const withDownload = async (page, sel) => {
  const [download] = await Promise.all([page.waitForEvent('download', {timeout: 6000}), page.locator(sel).click()]);
  return fs.readFileSync(await download.path());
};
const raw = (p, k) => p.evaluate(k => localStorage.getItem(k), k);
const statusError = (p, which) => waitText(p, which + '.error', /\p{L}/u);
async function check(id, fn) {
  try { report(id + ' ' + await fn()); }
  catch (err) { issues++; report(id + ' HARNESS_FAILURE ' + err.message.split('\n')[0]); }
}
function request() {
  const body = { product:'com.hakgroup.luongoffline', machine:randomBytes(16).toString('base64url'),
    nonce:randomBytes(16).toString('base64url'), key:generateKeyPairSync('x25519').publicKey.export({format:'jwk'}).x };
  return 'HAK4.' + Buffer.from(JSON.stringify(body)).toString('base64url');
}
async function select(p, page) {
  await p.locator('aside a[href="#' + page + '"]').click();
}
async function prepare(p, wire, opts = {}) {
  await select(p, 'issue-title');
  await p.locator('#requestCode').fill(wire);
  if (!await p.locator('#companyDetails').evaluate(d => d.open)) await p.locator('#companyDetails summary').click();
  for (const [k, v] of Object.entries(company)) await p.locator('#' + k).fill(v);
  if (opts.name) await p.locator('#TenCty').fill(opts.name);
  await p.locator('#issueNote').fill(opts.note || 'QA test issue');
  await p.locator('#issueConfirm').check();
  if (opts.password !== false) await p.locator('#unlockIssuerPassword').fill(pass);
}
async function tryIssue(p) {
  await p.locator('#issueForm button[type=submit]').click();
  await statusError(p, '#issueStatus');
  assert.equal(await p.locator('#replyCode').inputValue(), '');
}
async function goodIssue(p) {
  const result = await withDownload(p, '#issueForm button[type=submit]');
  await waitText(p, '#issueStatus', /Đã cấp cho/);
  assert.match(await p.locator('#replyCode').inputValue(), /^HAKA4\./);
  return result;
}
async function restore(p, code, password) {
  await p.locator('#restoreIssuer').setInputFiles({name:'fixture.hakkey',mimeType:'application/json',buffer:Buffer.from(code)});
  await p.locator('#restoreIssuerPassword').fill(password);
  await p.locator('#restoreIssuerForm button').click();
}
async function openVault(p) {
  await select(p, 'issuerTitle');
  if (!await p.locator('#issuerDetails').evaluate(d => d.open)) await p.locator('#issuerDetails summary').click();
}
async function main() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, {'content-type':'text/html; charset=utf-8'});
    res.end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROMIUM_BINARY || undefined,headless:true,args:['--no-sandbox']});
    report('ENV SOURCE_SHA256=' + issuerHash + ' BrowserVersion=' + browser.version() + ' Linux WebCrypto/loopback; synthetic-only');
    const context = await browser.newContext({acceptDownloads:true});
    const p = await context.newPage();
    let downloads = 0;
    p.on('download', () => { downloads++; });
    const pageErrors = [];
    p.on('pageerror', e => pageErrors.push(e.name));
    await p.goto(url);
    const web = await p.evaluate(() => ({secure:isSecureContext, crypto:!!crypto.subtle, locks:!!navigator.locks}));
    assert.deepEqual(web, {secure:true, crypto:true, locks:true});
    await openVault(p);
    await p.locator('#newIssuerPassword').fill(pass);
    await p.locator('#repeatIssuerPassword').fill(pass);
    const backed = await withDownload(p, '#initializeIssuer button');
    const vault = JSON.parse(backed);
    assert.deepEqual(Object.keys(vault).sort(), ['encrypted','format','iv','publicKey','salt']);
    assert.equal(vault.publicKey.d, undefined);

    const w1 = request();
    await check('LC-25', async () => {
      await prepare(p, w1);
      await goodIssue(p);
      assert.equal(await p.locator('#unlockIssuerPassword').inputValue(), '');
      await p.reload();
      await prepare(p, request(), {password:false});
      await tryIssue(p);
      const buttons = await p.locator('button').allTextContents();
      assert.equal(buttons.some(b => /khóa (tay|ngay)|tự khóa/i.test(b)), false);
      return 'PARTIAL sign consumes password; actual page reload still needs it. Manual lock and inactivity timer UI absent.';
    });
    await check('LC-26', async () => {
      await openVault(p);
      const before = downloads;
      await p.locator('#unlockIssuerPassword').fill(wrong);
      await p.locator('#exportIssuer').click();
      await statusError(p, '#issuerStatus');
      assert.equal(downloads, before);
      await p.locator('#unlockIssuerPassword').fill(pass);
      const download = await withDownload(p, '#exportIssuer');
      assert.deepEqual(JSON.parse(download), vault);
      assert.equal(await p.locator('#unlockIssuerPassword').inputValue(), '');
      const buttons = await p.locator('button').allTextContents();
      assert.equal(buttons.some(b => /đổi mật khẩu kho|hàng loạt/i.test(b)), false);
      return 'PARTIAL encrypted vault export rejects wrong password and requests password again. No vault rotation or batch flow; O04 reset belongs to RC cases.';
    });
    await check('LC-27', async () => {
      await openVault(p);
      assert.equal(await p.getByRole('button', {name:/đổi mật khẩu|thay mật khẩu/i}).count(), 0);
      return 'BLOCKED vault password rotation is not implemented in the tested issuer.';
    });
    await check('LC-28', async () => {
      const fresh = await browser.newContext({acceptDownloads:true});
      try {
        const q = await fresh.newPage();
        await q.goto(url);
        await openVault(q);
        const publicKey = generateKeyPairSync('ed25519').publicKey.export({format:'jwk'});
        const cases = [[backed, wrong], [JSON.stringify({...vault, publicKey}), pass], ['{ bad JSON', pass]];
        for (const [data, password] of cases) {
          await p.waitForTimeout(45);
          await q.locator('#issuerStatus.error').evaluateAll(nodes => nodes.forEach(x => x.classList.remove('error')));
          await restore(q, data, password);
          await statusError(q, '#issuerStatus');
          assert.equal(await raw(q, vaultKey), null);
        }
        await restore(q, backed, pass);
        await waitText(q, '#issuerStatus', /Đã lưu khóa/);
        assert.deepEqual(JSON.parse(await raw(q, vaultKey)), vault);
        const publicDownload = await withDownload(q, '#exportVerificationKey');
        assert.deepEqual(JSON.parse(publicDownload), vault.publicKey);
        return 'PASS fresh Chromium profile: rejects wrong password, mismatched public key and malformed JSON; original encrypted .hakkey restores same fingerprint.';
      } finally { await fresh.close(); }
    });
    await check('LC-30', async () => {
      const existing = JSON.parse(await raw(p, historyKey)).length;
      let before = downloads;
      // Isolated write-fault injection in this browser profile. No original data is used.
      try {
        for (const state of ['prepared', 'generated']) {
          await p.evaluate(({key, state}) => {
            window.qaOriginalWrite ||= Storage.prototype.setItem;
            Storage.prototype.setItem = function(k, value) {
              if (k === key && JSON.parse(value).at(-1)?.state === state) throw new DOMException('QA injected storage-full', 'QuotaExceededError');
              return window.qaOriginalWrite.call(this, k, value);
            };
          }, {key:historyKey, state});
          await prepare(p, request());
          await p.locator('#issueStatus.error').evaluateAll(nodes => nodes.forEach(x => x.classList.remove('error')));
          await tryIssue(p);
          await waitText(p, '#issueStatus', /QA injected storage-full/);
          assert.equal(await p.locator('#replyPanel').isVisible(), false);
          assert.equal(downloads, before);
          const records = JSON.parse(await raw(p, historyKey));
          assert.equal(records.length, existing + Number(state === 'generated'));
          if (state === 'generated') assert.equal(records.at(-1).state, 'prepared');
        }
      } finally {
        await p.evaluate(() => { if (window.qaOriginalWrite) Storage.prototype.setItem = window.qaOriginalWrite; });
      }
      return 'PASS prepare/finalize quota failures both suppress reply and download; failed finalize retains prepared journal entry.';
    });
    await check('LC-31', async () => {
      const before = JSON.parse(await raw(p, historyKey));
      const tab = await context.newPage();
      await tab.goto(url);
      try {
        await Promise.all([prepare(p, request()), prepare(tab, request())]);
        await Promise.all([goodIssue(p), goodIssue(tab)]);
      } finally { await tab.close(); }
      const after = JSON.parse(await raw(p, historyKey));
      assert.deepEqual(after.slice(0, before.length), before);
      assert.equal(after.length, before.length + 2);
      assert.equal(new Set(after.map(row => row.id)).size, after.length);
      assert.notEqual(after.at(-1).requestHash, after.at(-2).requestHash);
      assert.ok(after.slice(-2).every(row => row.state === 'generated'));
      return 'PASS concurrent real two-tab signing shares one origin; prior rows preserved plus two unique committed rows.';
    });
    await check('LC-32', async () => {
      await prepare(p, request(), {password:false});
      await p.locator('#saveCompany').click();
      await waitText(p, '#issueStatus', /Đã lưu/);
      const backupBlock = p.locator('details.profiles');
      await backupBlock.locator('summary').click();
      const companyBackup = await withDownload(p, '#exportCompanies');
      const unchangedVault = await raw(p, vaultKey);
      const unchangedHistory = await raw(p, historyKey);
      const unchangedProfiles = await raw(p, profileKey);
      await p.evaluate(k => localStorage.removeItem(k), profileKey);
      await p.locator('#importCompanies').setInputFiles({name:'fixtures.json',mimeType:'application/json',buffer:companyBackup});
      await waitText(p, '#issueStatus', /Đã thêm 1 công ty/);
      assert.equal(await raw(p, profileKey), unchangedProfiles);
      assert.equal(await raw(p, historyKey), unchangedHistory);
      assert.equal(await raw(p, vaultKey), unchangedVault);
      return 'PASS directory export/re-import after deleting profile catalog restores rows and byte-preserves previously stored vault and ledger.';
    });
    await check('LC-33', async () => {
      const tag = '=SYNTHETIC_QA_MARKER';
      await prepare(p, request(), {name:tag, note:tag});
      await goodIssue(p);
      const signedFixture = await p.locator('#replyCode').inputValue();
      const historyBefore = await raw(p, historyKey);
      const downloadsBefore = downloads;
      await prepare(p, request(), {note:'Mã thử: ' + signedFixture});
      await tryIssue(p);
      await waitText(p, '#issueStatus', /Xóa mã cấp phép/);
      assert.equal(await raw(p, historyKey), historyBefore);
      assert.equal(downloads, downloadsBefore);
      await p.evaluate(({ key, fixture }) => {
        const rows = JSON.parse(localStorage.getItem(key));
        rows[0].id = '=QA_SPREADSHEET_MARKER';
        rows[0].note = fixture;
        localStorage.setItem(key, JSON.stringify(rows));
      }, { key: historyKey, fixture: signedFixture });
      await select(p, 'history');
      const exported = (await withDownload(p, '#exportHistory')).toString();
      const csv = (await withDownload(p, '#exportCsv')).toString();
      assert.equal(JSON.parse(exported).format, historyKey);
      assert.match(exported, /SYNTHETIC_QA_MARKER/);
      assert.equal(exported.includes(signedFixture), false);
      const generatedRows = JSON.parse(exported).records;
      assert.match(generatedRows[0].note, /Đã ẩn dữ liệu nhạy cảm/);
      for (const s of [pass,w1,vault.encrypted,vault.iv,vault.salt,'HAKA4.','HAKR1.','HAKRA1.','"privateKey"','"token"','"d"']) {
        assert.equal(JSON.stringify(generatedRows).includes(s), false);
        assert.equal(csv.includes(s), false);
      }
      assert.equal(csv.includes('SYNTHETIC_QA_MARKER'), false);
      assert.ok(csv.includes(`"'=QA_SPREADSHEET_MARKER"`));
      const expected = /^"(?:'|[^=+@-])/;
      assert.ok(csv.split(/\r?\n/).slice(1).filter(Boolean).every(line => line.split(',').every(cell => expected.test(cell))));
      assert.deepEqual(pageErrors, []);
      return 'PASS token in audit note refused before write, existing token redacted from JSON, CSV omits notes and escapes formula-prefixed historical ID.';
    });
    await check('LC-29 and LC-40', async () => {
      await p.evaluate(k => localStorage.removeItem(k), vaultKey);
      await p.reload();
      await openVault(p);
      assert.equal(await raw(p, vaultKey), null);
      assert.ok(await p.locator('#initializeIssuer').isVisible());
      assert.ok(await p.locator('#restoreIssuerForm').isVisible());
      // Fail before signing when the vault disappeared after initialization.
      await prepare(p, request(), {password:false});
      await tryIssue(p);
      await waitText(p, '#issueStatus', /Tạo khóa chung HAK hoặc nạp bản sao/);
      assert.equal(await raw(p, vaultKey), null);
      assert.deepEqual(pageErrors, []);
      return 'LC-29 PASS. LC-40 browser scope PASS: WebCrypto signing, reload and deleted-vault safe stop. Windows app acceptance is separate.';
    });
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
  if (issues) process.exitCode = 1;
}
main().catch(e => { console.error('HARNESS_ERROR ' + e.message.split('\n')[0]); process.exitCode = 1; });
