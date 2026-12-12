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
  try { await page.locator(id).filter({hasText: re}).waitFor({state: 'visible', timeout: 6000}); }
  catch { throw Error('Missing expected visible status at ' + id + ' for ' + re); }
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
    report('ENV SOURCE_SHA256=' + issuerHash + ' BrowserVersion=' + browser.version() + ' ' + process.platform + ' WebCrypto/loopback; synthetic-only');
    const context = await browser.newContext({acceptDownloads:true});
    const p = await context.newPage();
    let downloads = 0;
    p.on('download', () => { downloads++; });
    const pageErrors = [];
    p.on('pageerror', e => pageErrors.push(e.name));
    await p.clock.install();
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
      await prepare(p, request());
      await goodIssue(p);
      await p.locator('#unlockIssuerPassword').fill(pass);
      await p.locator('#issuerLock').click();
      assert.equal(await p.locator('#unlockIssuerPassword').inputValue(), '');
      assert.equal(await p.locator('#replyCode').inputValue(), '');
      await prepare(p, request(), {password:false});
      await tryIssue(p);
      await prepare(p, request());
      await p.clock.fastForward(299_000);
      assert.equal(await p.locator('#unlockIssuerPassword').inputValue(), pass);
      await p.clock.fastForward(1_010);
      assert.equal(await p.locator('#unlockIssuerPassword').inputValue(), '');
      await prepare(p, request(), {password:false});
      await tryIssue(p);
      return 'PASS per-operation re-auth after reload, manual lock, and five minutes of inactivity; lock clears passwords and sensitive output.';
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
      assert.equal(buttons.some(b => /hàng loạt/i.test(b)), false);
      return 'PARTIAL encrypted vault export rejects wrong password and requests password again; rotation tested in LC-27 and recovery in real RC2 E2E. Batch is outside approved scope.';
    });
    await check('LC-27', async () => {
      const fresh = await browser.newContext({acceptDownloads:true}), verify = await browser.newContext({acceptDownloads:true});
      const nextPass = 'A different synthetic vault password';
      try {
        const page = await fresh.newPage(), checkRestore = await verify.newPage();
        await page.goto(url);
        await openVault(page);
        await restore(page, backed, pass);
        await waitText(page, '#issuerStatus', /Đã lưu khóa/);
        const before = await raw(page, vaultKey);
        async function rotate(old) {
          await page.locator('#oldIssuerPassword').fill(old);
          await page.locator('#nextIssuerPassword').fill(nextPass);
          await page.locator('#repeatNextIssuerPassword').fill(nextPass);
          await page.locator('#rotateIssuerForm button').click();
        }
        await rotate(wrong);
        await statusError(page, '#issuerStatus');
        assert.equal(await raw(page, vaultKey), before);
        await rotate(pass);
        await waitText(page, '#issuerStatus', /Đã đổi mật khẩu/);
        const rotated = JSON.parse(await raw(page, vaultKey));
        assert.deepEqual(rotated.publicKey, vault.publicKey);
        for (const field of ['salt','iv','encrypted']) assert.notEqual(rotated[field], vault[field]);
        await page.locator('#unlockIssuerPassword').fill(pass);
        await page.locator('#exportIssuer').click();
        await statusError(page, '#issuerStatus');
        await page.locator('#unlockIssuerPassword').fill(nextPass);
        const newBackup = await withDownload(page, '#exportIssuer');
        await checkRestore.goto(url);
        await openVault(checkRestore);
        await restore(checkRestore, newBackup, nextPass);
        await waitText(checkRestore, '#issuerStatus', /Đã lưu khóa/);
        assert.deepEqual(JSON.parse(await raw(checkRestore, vaultKey)), rotated);
        return 'PASS wrong old password leaves vault intact. Correct rotation keeps public fingerprint, replaces salt/IV/ciphertext, rejects old password and restores new encrypted backup in a separate browser profile.';
      } finally { await Promise.all([fresh.close(), verify.close()]); }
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
      const backupBlock = p.locator('details.profiles').filter({has:p.locator('#exportCompanies')});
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
      const passBackup = 'Separate backup password just for QA';
      const qaLedger = 'hak-recovery-qa-ledger-v1', journal = 'hak-license-admin-restore-v1';
      const qaVaultKey = 'hak-recovery-qa-vault-v1';
      await select(p, 'recovery');
      await p.locator('#rqNew').fill(pass);
      await p.locator('#rqRepeat').fill(pass);
      await p.locator('#rqKeyForm button').click();
      await waitText(p, '#rqStatus', /Đã tạo kho/);
      await p.locator('#rqExportPassword').fill(pass);
      const qaVault = await withDownload(p, '#rqVaultExport button');
      // Minimal QA metadata fixture; does not embed wire, key material or user data.
      const issuedAt = Math.floor(Date.now() / 1000);
      const qaHistory = [{id:'fixture-request',responseId:'fixture-response',product:'com.hakgroup.luongoffline',
        scope:'INSTALL_ADMIN',mst:'',hash:'fixture-hash',keyRef:'fixture-public-key',issuedAt,expiresAt:issuedAt+900,state:'generated'}];
      await p.evaluate(({key, rows}) => localStorage.setItem(key, JSON.stringify(rows)), {key:qaLedger,rows:qaHistory});
      async function showManagement(page) {
        await select(page, 'issue-title');
        const controls = page.locator('details.profiles').filter({has:page.locator('#exportManagement')});
        if (!await controls.evaluate(el => el.open)) await controls.locator('summary').click();
      }
      async function preview(page, backup, password = passBackup) {
        await page.locator('#managementFile').setInputFiles({name:'fixture.hakadmin',mimeType:'application/json',buffer:backup});
        await page.locator('#restoreManagementPassword').fill(password);
        await page.locator('#stageManagement button').click();
      }
      await showManagement(p);
      await p.locator('#exportManagementPassword').fill(passBackup);
      const managementBackup = await withDownload(p, '#exportManagement button');
      const envelope = JSON.parse(managementBackup);
      assert.deepEqual(Object.keys(envelope).sort(), ['encrypted','format','iv','salt','sha256']);
      assert.ok(!String(managementBackup).includes(company.MST));
      const receiver = await browser.newContext({acceptDownloads:true});
      try {
        const dest = await receiver.newPage();
        await dest.goto(url);
        await openVault(dest);
        await restore(dest, backed, pass);
        await waitText(dest, '#issuerStatus', /Đã lưu khóa/);
        await select(dest, 'recovery');
        await dest.locator('#rqBackupFile').setInputFiles({name:'fixture-qa.hakkey',mimeType:'application/json',buffer:qaVault});
        await dest.locator('#rqRestorePassword').fill(pass);
        await dest.locator('#rqVaultRestore button').click();
        await waitText(dest, '#rqStatus', /Đã nạp lại/);
        await showManagement(dest);
        const beforeVault = await raw(dest, vaultKey), beforeQa = await raw(dest, qaVaultKey);
        await preview(dest, managementBackup, wrong);
        await waitText(dest, '#managementStatus', /Sai mật khẩu/);
        await preview(dest, Buffer.from(JSON.stringify({...envelope, sha256:'wrong-checksum'})));
        await waitText(dest, '#managementStatus', /SHA-256 của gói không khớp/);
        assert.equal(await dest.locator('#commitManagement').isVisible(), false);
        await preview(dest, managementBackup);
        await waitText(dest, '#managementPreview', /Sẽ thêm 1 công ty/);
        for (const key of [profileKey, historyKey, qaLedger, journal]) assert.equal(await raw(dest, key), null);
        // Fail the second slot: previous catalog write must be rolled back and no ledger overwritten.
        await dest.evaluate(key => {
          window.qaSet = Storage.prototype.setItem;
          Storage.prototype.setItem = function(k, v) {
            if (k === key) throw new DOMException('QA forced full storage', 'QuotaExceededError');
            return window.qaSet.call(this, k, v);
          };
        }, historyKey);
        await dest.locator('#commitManagement').click();
        await waitText(dest, '#managementStatus', /QA forced full storage/);
        for (const key of [profileKey, historyKey, qaLedger, journal]) assert.equal(await raw(dest, key), null);
        await dest.evaluate(() => { Storage.prototype.setItem = window.qaSet; });
        await preview(dest, managementBackup);
        await waitText(dest, '#managementPreview', /Sẽ thêm 1 công ty/);
        await dest.locator('#commitManagement').click();
        await waitText(dest, '#managementStatus', /Đã nhập gói/);
        assert.equal(await raw(dest, vaultKey), beforeVault);
        assert.equal(await raw(dest, qaVaultKey), beforeQa);
        assert.deepEqual(JSON.parse(await raw(dest, profileKey)), JSON.parse(unchangedProfiles));
        assert.deepEqual(JSON.parse(await raw(dest, historyKey)), JSON.parse(unchangedHistory));
        assert.deepEqual(JSON.parse(await raw(dest, qaLedger)), qaHistory);
        assert.equal(await raw(dest, journal), null);
        // Simulate an unfinished browser transaction; reload recovers before next edit.
        await dest.evaluate(({journal,key}) => {
          const original = Object.fromEntries([key,'hak-issuance-ledger-v2-rc1','hak-recovery-qa-ledger-v1'].map(k => [k,localStorage.getItem(k)]));
          localStorage.setItem(journal, JSON.stringify(original));
          localStorage.removeItem(key);
        }, {journal,key:profileKey});
        await dest.reload();
        await showManagement(dest);
        await waitText(dest, '#managementStatus', /lần nhập chưa hoàn tất/);
        assert.deepEqual(JSON.parse(await raw(dest, profileKey)), JSON.parse(unchangedProfiles));
        assert.equal(await raw(dest, journal), null);
        await dest.evaluate(key => {
          const existing = JSON.parse(localStorage.getItem(key));
          existing.companies[0].TenCty = 'Conflicting QA catalog';
          localStorage.setItem(key, JSON.stringify(existing));
        }, profileKey);
        const conflicting = await raw(dest, profileKey);
        await preview(dest, managementBackup);
        await waitText(dest, '#managementStatus', /bản ghi xung đột/);
        assert.equal(await raw(dest, profileKey), conflicting);
        assert.equal(await raw(dest, vaultKey), beforeVault);
        assert.equal(await dest.locator('#commitManagement').isVisible(), false);
      } finally { await receiver.close(); }
      return 'PASS directory + encrypted management archive to fresh browser. Preview is write-free; checksum/password, journal rollback, and reload recovery protect both ledgers and both independently managed keys.';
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
        rows[0].kind = '＝QA_WIDE_SPREADSHEET_MARKER';
        rows[0].note = fixture;
        rows[0].token = fixture;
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
      assert.ok(csv.includes(`"'=SYNTHETIC_QA_MARKER"`), 'companyName bắt đầu bằng dấu = phải được escape trong CSV');
      assert.ok(csv.includes(`"'=QA_SPREADSHEET_MARKER"`));
      assert.ok(csv.includes(`"'＝QA_WIDE_SPREADSHEET_MARKER"`));
      const expected = /^"(?:'|[^=+@-])/;
      assert.ok(csv.split(/\r?\n/).slice(1).filter(Boolean).every(line => line.split(',').every(cell => expected.test(cell))));

      // Old versions accepted arbitrary text in some ledger fields.
      // Keep the raw record for review, but do not display or export its token.
      await p.evaluate(({ key, fixture }) => {
        const rows = JSON.parse(localStorage.getItem(key));
        rows[0].kind = fixture;
        localStorage.setItem(key, JSON.stringify(rows));
      }, { key: historyKey, fixture: signedFixture });
      const legacy = await raw(p, historyKey);
      const blockedDownloads = downloads;
      await p.reload();
      assert.equal((await p.locator('#historyRows').textContent()).includes(signedFixture), false);
      for (const format of ['#exportHistory', '#exportCsv']) {
        await p.reload();
        await select(p, 'history');
        await p.locator(format).click();
        await waitText(p, '#historyStatus.error', /Sổ cũ chứa dữ liệu nhạy cảm/);
      }
      assert.equal(downloads, blockedDownloads);
      assert.equal(await raw(p, historyKey), legacy);

      const recoveryLedger = 'hak-recovery-qa-ledger-v1';
      await p.evaluate(({ key, fixture }) => {
        const rows = JSON.parse(localStorage.getItem(key));
        rows[0].scope = fixture;
        rows[0].mst = fixture;
        localStorage.setItem(key, JSON.stringify(rows));
      }, { key: recoveryLedger, fixture: signedFixture });
      const legacyRecovery = await raw(p, recoveryLedger);
      await p.reload();
      await select(p, 'recovery');
      assert.equal((await p.locator('#rqRows').textContent()).includes(signedFixture), false);
      await p.locator('#rqExport').click();
      await waitText(p, '#rqStatus.error', /Sổ cũ chứa dữ liệu nhạy cảm/);
      assert.equal(downloads, blockedDownloads);
      assert.equal(await raw(p, recoveryLedger), legacyRecovery);
      assert.deepEqual(pageErrors, []);
      return 'PASS audit token refused before write; old notes redacted; both ledgers hide legacy tokens and refuse unsafe export without rewriting the records; CSV defuses formula prefixes.';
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
