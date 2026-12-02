'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const {chromium} = require('playwright-core');

const password = 'Ephemeral-QA-Vault-Password-2026!';
const ledgerKey = 'hak-recovery-qa-ledger-v1';
const html = fs.readFileSync(path.join(__dirname, '..', 'HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html'));
const verifierRelativePath = path.join('LuongHAK_Offline', 'main', 'license', 'recovery-o04.js');

async function inspect(page, wire) {
  await page.locator('#rqWire').fill(wire);
  await page.locator('#rqInspect').click();
}

async function prepare(page, wire, suppliedPassword = password) {
  await inspect(page, wire);
  await page.locator('#rqChannel').selectOption('Gọi lại số đã đăng ký');
  await page.locator('#rqOperator').fill('QA-RC2');
  await page.locator('#rqReason').fill('Kiểm thử độc lập adapter Lương Offline');
  await page.locator('#rqVerified').check();
  await page.locator('#rqPassword').fill(suppliedPassword);
}

async function submit(page) {
  await page.locator('#rqSign').click();
  await page.waitForFunction(() => !document.getElementById('rqVerified').checked);
  return {
    response: await page.locator('#rqReply').inputValue(),
    status: await page.locator('#rqStatus').textContent()
  };
}

test('published Luong golden vectors bind both scopes to the Ed25519 QA key', () => {
  const golden = require('./luong-golden-vectors.json');
  const key = crypto.createPublicKey({key: golden.publicKey, format: 'jwk'});
  const expectedKid = crypto.createHash('sha256').update(key.export({format: 'der', type: 'spki'})).digest('base64url').slice(0, 11);
  assert.deepEqual(golden.vectors.map(vector => vector.scope), ['COMPANY_ADMIN', 'INSTALL_ADMIN']);
  for (const vector of golden.vectors) {
    const [, requestBody] = vector.request.split('.');
    const [, responseBody, signature] = vector.response.split('.');
    const request = JSON.parse(Buffer.from(requestBody, 'base64url').toString('utf8'));
    const responseText = Buffer.from(responseBody, 'base64url').toString('utf8');
    const response = JSON.parse(responseText);
    assert.equal(response.product, 'com.hakgroup.luongoffline');
    assert.equal(response.requestId, request.requestId);
    assert.equal(response.requestHash, crypto.createHash('sha256').update(vector.request).digest('base64url'));
    assert.equal(response.kid, expectedKid);
    assert.equal(response.scope.kind, vector.scope);
    assert.deepEqual(response.scope, request.scope);
    assert.ok(crypto.verify(null, Buffer.from('hak-recovery-response-v1\n' + responseText), key, Buffer.from(signature, 'base64url')));
  }
});

test('RC2 HTML signs real Luong requests for both scopes and fails closed', {timeout: 60_000}, async t => {
  assert.ok(process.env.HAK_LUONG_ROOT, 'Set HAK_LUONG_ROOT to the pinned HAK_LUONG_OFFLINE checkout.');
  const {createO04Recovery, canon, PRODUCT_ID} = require(path.resolve(process.env.HAK_LUONG_ROOT, verifierRelativePath));
  const browserPath = process.env.HAK_RC2_CHROMIUM || [
    '/usr/bin/chromium', '/usr/bin/google-chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ].find(file => fs.existsSync(file));
  assert.ok(browserPath, 'Set HAK_RC2_CHROMIUM to a Chromium-family browser.');
  const server = http.createServer((_req, res) => {
    res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
    res.end(html);
  });
  await new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-rc2-luong-'));
  let browser;
  t.after(async () => {
    try { await browser?.close(); }
    finally {
      await new Promise(resolve => server.close(resolve));
      fs.rmSync(root, {recursive: true, force: true});
    }
  });
  browser = await chromium.launch({executablePath: browserPath, headless: true, args: ['--no-sandbox']});
  const context = await browser.newContext();
  const url = `http://127.0.0.1:${server.address().port}/#recovery`;
  const page = await context.newPage();
  await page.goto(url);
  await page.locator('#rqNew').fill(password);
  await page.locator('#rqRepeat').fill(password);
  await page.locator('#rqKeyForm button[type="submit"]').click();
  await page.locator('#rqPublic').waitFor({state: 'visible'});
  const publicKey = await page.evaluate(() => JSON.parse(localStorage.getItem('hak-recovery-qa-vault-v1')).publicKey.x);
  const verifier = createO04Recovery({
    enabled: true,
    publicKey,
    machine: () => crypto.createHash('sha256').update('synthetic-luong-machine').digest().subarray(0, 16).toString('base64url'),
    stateDir: root
  });
  const company = {scope: 'COMPANY_ADMIN', accountId: 'qa-owner', companyId: 'luong-company-a', databaseId: 'luong-db-a', mst: '4001234567001'};
  const install = {scope: 'INSTALL_ADMIN', accountId: 'qa-install'};

  const expected = record => ({
    expectedScope: record.scope,
    expectedAccountId: record.accountId,
    expectedCompanyId: record.companyId,
    expectedDatabaseId: record.databaseId,
    expectedMst: record.mst
  });
  const decode = wire => JSON.parse(Buffer.from(wire.split('.')[1], 'base64url').toString('utf8'));

  for (const fixture of [company, install]) {
    const wire = verifier.request(fixture);
    await prepare(page, wire);
    const details = await page.locator('#rqDetails').textContent();
    assert.match(details, /Lương Offline · LG/);
    assert.match(details, new RegExp(fixture.scope));
    if (fixture.companyId) assert.ok(details.includes(`${fixture.companyId} / ${fixture.databaseId}`));
    const {response, status} = await submit(page);
    assert.ok(response.startsWith('HAKRA1.'), status);
    const claims = decode(response);
    assert.equal(claims.product, PRODUCT_ID);
    assert.equal(claims.requestHash, crypto.createHash('sha256').update(wire).digest('base64url'));
    assert.equal(claims.expiresAt - claims.issuedAt, 900);
    assert.deepEqual(claims.scope, decode(wire).scope);
    assert.throws(() => verifier.verifyResponse(response, {...expected(fixture), expectedScope: fixture === install ? company.scope : install.scope}), /scope/);
    const authorized = verifier.verifyResponse(response, expected(fixture));
    assert.ok(authorized.ok);
    assert.equal(verifier.consumeGrant(authorized.grantId, expected(fixture)).accountId, fixture.accountId);
    assert.throws(() => verifier.verifyResponse(response, expected(fixture)), /sử dụng/);
  }

  const concurrentWire = verifier.request(install);
  await prepare(page, concurrentWire, 'Wrong-QA-Vault-Password!');
  assert.equal((await submit(page)).response, '');
  const second = await context.newPage();
  await second.goto(url);
  await Promise.all([prepare(page, concurrentWire), prepare(second, concurrentWire)]);
  const results = await Promise.all([submit(page), submit(second)]);
  assert.equal(results.filter(result => result.response.startsWith('HAKRA1.')).length, 1);
  assert.match(results.find(result => !result.response).status, /đã cấp/);

  const editRequest = change => {
    const request = decode(verifier.request(company));
    change(request);
    return 'HAKR1.' + Buffer.from(canon(request), 'utf8').toString('base64url');
  };
  for (const change of [
    request => { request.createdAt = request.issuedAt; delete request.issuedAt; },
    request => { request.product = 'com.hakgroup.vccost'; },
    request => { request.scope.databaseId = ''; },
    request => { request.scope.kind = 'INSTALL_ADMIN'; }
  ]) {
    await inspect(page, editRequest(change));
    assert.ok(await page.locator('#rqSign').isDisabled());
    assert.equal(await page.locator('#rqReply').inputValue(), '');
  }

  const ledger = await page.evaluate(key => localStorage.getItem(key), ledgerKey);
  assert.equal(JSON.parse(ledger).length, 3);
  await prepare(page, verifier.request(install));
  await page.evaluate(key => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function writeTestRecord(name, value) {
      if (name === key) throw new Error('QA ledger write failure');
      return setItem.call(this, name, value);
    };
  }, ledgerKey);
  const failedWrite = await submit(page);
  assert.equal(failedWrite.response, '');
  assert.match(failedWrite.status, /QA ledger write failure/);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), ledgerKey), ledger);

  await page.reload();
  await page.evaluate(key => localStorage.setItem(key, '{'), ledgerKey);
  await prepare(page, verifier.request(install));
  const badLedger = await submit(page);
  assert.equal(badLedger.response, '');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), ledgerKey), '{');
});
