'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const test = require('node:test');
const {LocalAccount} = require('../src/local-account');
const {LicenseClock} = require('../src/license-clock');
const HAKR1 = require('../src/hakr1');
const {RecoveryGrant} = require('../src/recovery-grant');

const MINUTE = 60;
const oldPassword = 'Fixture-Initial-Password';
const newPassword = 'Fixture-Renewed-Password';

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

function fixture(t, scopeKind = 'COMPANY_ADMIN', {withClock = false, audit} = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-o04-qa-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const machine = HAKR1.encodeBase64Url(crypto.randomBytes(16));
  const installationId = HAKR1.encodeBase64Url(crypto.randomBytes(16));
  const context = {
    product: HAKR1.PRODUCT_ID,
    machine,
    installationId,
    scope: scopeKind === 'COMPANY_ADMIN'
      ? {kind: 'COMPANY_ADMIN', accountId: 'qa-admin', companyId: '4001234567', databaseId: '11111111-2222-4333-8444-555555555555', mst: '4001234567'}
      : {kind: 'INSTALL_ADMIN', accountId: 'qa-install-admin', companyId: '', databaseId: '', mst: ''}
  };
  const key = crypto.generateKeyPairSync('ed25519');
  let clockMs = 1850000000 * 1000;
  const {protect, unprotect} = makeProtect();
  const clock = withClock ? new LicenseClock({dir, protect, unprotect, now: () => clockMs}) : null;
  const journalDir = path.join(dir, 'recovery-journal');
  const gate = new RecoveryGrant({
    publicKey: key.publicKey,
    now: () => clockMs,
    clock,
    protect,
    unprotect,
    journalDir,
    audit
  });
  const issueResponse = (reqWire, overrides = {}) => HAKR1.signResponse(
    reqWire, key.privateKey, key.publicKey, Math.floor(clockMs / 1000), overrides
  ).wire;
  return {
    dir, context, gate, journalDir, clock, protect, unprotect, key,
    issueResponse,
    advanceSec: s => { clockMs += s * 1000; },
    nowSec: () => Math.floor(clockMs / 1000)
  };
}

for (const scopeKind of ['COMPANY_ADMIN', 'INSTALL_ADMIN']) {
  test('QA issuer → grant → credential reset → re-login for ' + scopeKind, async t => {
    const {dir, context, gate, journalDir, issueResponse} = fixture(t, scopeKind);
    const accountDir = path.join(dir, 'target');
    const unrelatedDir = path.join(dir, 'other');
    const initial = {user: context.scope.accountId, password: oldPassword, confirm: oldPassword};
    assert.ok((await new LocalAccount(accountDir, {requireSetup: true}).request('create', initial)).ok);
    assert.ok((await new LocalAccount(unrelatedDir, {requireSetup: true}).request('create', initial)).ok);
    const otherBefore = fs.readFileSync(path.join(unrelatedDir, 'local-account.json'));
    const account = new LocalAccount(accountDir);

    const created = gate.issue(context);
    assert.equal(created.request.expiresAt - created.request.createdAt, 24 * 60 * MINUTE);
    const respWire = issueResponse(created.wire);
    const authz = gate.authorize(respWire, context);
    assert.equal(authz.ok, true);
    assert.equal(authz.expiresAt, created.request.createdAt + 5 * MINUTE);

    const revocations = [];
    const credentials = {password: newPassword, confirm: newPassword};
    const [result, replay] = await Promise.all([
      gate.reset(account, () => context, credentials, x => revocations.push(x.scope.kind)),
      gate.reset(account, () => context, credentials, () => assert.fail('replayed'))
    ]);
    assert.ok(result.ok);
    assert.ok(!replay.ok);
    assert.ok(!gate.authorize(respWire, context).ok);
    assert.deepEqual(revocations, [scopeKind]);
    assert.equal(account.unlocked, false);
    assert.equal(JSON.parse(fs.readFileSync(path.join(journalDir, 'spent', created.request.requestId + '.spent'), 'utf8')).scope.kind, scopeKind);
    assert.ok(!(await account.request('login', initial)).ok);
    assert.ok((await account.request('login', {user: context.scope.accountId, password: newPassword})).ok);
    assert.deepEqual(fs.readFileSync(path.join(unrelatedDir, 'local-account.json')), otherBefore);
  });
}

test('Pending survives restart without extending TTL; new request supersedes old', async t => {
  const {dir, context, gate, journalDir, protect, unprotect, key, issueResponse, advanceSec} = fixture(t, 'COMPANY_ADMIN');
  const r1 = gate.issue(context);
  const w1 = issueResponse(r1.wire);
  const r2 = gate.issue(context);
  assert.ok(!gate.authorize(w1, context).ok);

  advanceSec(100);
  const gateRestarted = new RecoveryGrant({
    publicKey: key.publicKey,
    now: () => (1850000000 + 100) * 1000,
    protect,
    unprotect,
    journalDir
  });
  const pending = gateRestarted.getPending(context);
  assert.equal(pending.request.requestId, r2.request.requestId);
  assert.equal(pending.request.expiresAt, r2.request.expiresAt);
});

test('Crash before commit rolls back; crash after COMMITTED rolls forward without replay; corrupt journal fails closed', async t => {
  const {dir, context, gate, journalDir, protect, unprotect, key, issueResponse} = fixture(t, 'COMPANY_ADMIN');
  const accountDir = path.join(dir, 'target');
  const initial = {user: context.scope.accountId, password: oldPassword, confirm: oldPassword};
  assert.ok((await new LocalAccount(accountDir, {requireSetup: true}).request('create', initial)).ok);
  const account = new LocalAccount(accountDir);

  // 1. Crash at STAGED -> journal stays STAGED; recover() rolls back and preserves old password
  const req1 = gate.issue(context);
  assert.ok(gate.authorize(issueResponse(req1.wire), context).ok);
  const res1 = await gate.reset(account, () => context, {password: newPassword, confirm: newPassword}, () => {}, {
    onPhase: phase => { if (phase === 'STAGED') throw new Error('Simulated crash at STAGED'); }
  });
  assert.equal(res1.ok, false);
  assert.deepEqual(gate.recover(), {recovered: true, action: 'rolled_back', from: 'STAGED'});
  assert.ok((await new LocalAccount(accountDir).request('login', initial)).ok);

  // 2. Crash at COMMITTED -> recover() rolls forward, marks spent, revokes session, cleans journal
  const req2 = gate.issue(context);
  const resp2 = issueResponse(req2.wire);
  assert.ok(gate.authorize(resp2, context).ok);
  const revoked = [];
  const res2 = await gate.reset(account, () => context, {password: newPassword, confirm: newPassword}, () => {}, {
    onPhase: phase => { if (phase === 'COMMITTED') throw new Error('Simulated crash after COMMITTED'); }
  });
  assert.equal(res2.ok, true); // roll-forward in catch or via recover()
  const gate2 = new RecoveryGrant({publicKey: key.publicKey, protect, unprotect, journalDir});
  const rec = gate2.recover({revokeSession: x => revoked.push(x.requestId)});
  assert.equal(rec.recovered, false); // already cleaned by roll-forward
  assert.ok(!gate2.authorize(resp2, context).ok);
  assert.ok((await new LocalAccount(accountDir).request('login', {user: context.scope.accountId, password: newPassword})).ok);

  // 3. Corrupt journal fails closed
  fs.writeFileSync(path.join(journalDir, 'recovery-journal.json'), '{corrupt');
  assert.throws(() => gate2.recover());
  assert.throws(() => gate2.issue(context));
});

test('Mandatory audit failure aborts pre-commit without mutating password', async t => {
  let failAudit = true;
  const {dir, context, gate, issueResponse} = fixture(t, 'COMPANY_ADMIN', {
    audit: () => { if (failAudit) throw new Error('Audit disk full'); return true; }
  });
  const accountDir = path.join(dir, 'target');
  const initial = {user: context.scope.accountId, password: oldPassword, confirm: oldPassword};
  assert.ok((await new LocalAccount(accountDir, {requireSetup: true}).request('create', initial)).ok);
  const account = new LocalAccount(accountDir);

  const req = gate.issue(context);
  assert.ok(gate.authorize(issueResponse(req.wire), context).ok);
  const res = await gate.reset(account, () => context, {password: newPassword, confirm: newPassword});
  assert.equal(res.ok, false);
  assert.ok((await new LocalAccount(accountDir).request('login', initial)).ok);
});

test('Failed COMMITTED write retains recovery files when credential rollback must wait', async t => {
  const {dir, context, gate, issueResponse} = fixture(t);
  const accountDir = path.join(dir, 'target');
  const initial = {user: context.scope.accountId, password: oldPassword, confirm: oldPassword};
  assert.ok((await new LocalAccount(accountDir, {requireSetup: true}).request('create', initial)).ok);
  const account = new LocalAccount(accountDir);
  const before = fs.readFileSync(account.file);
  const request = gate.issue(context);
  const reply = issueResponse(request.wire);
  assert.ok(gate.authorize(reply, context).ok);

  const rename = fs.renameSync;
  let failedCommit = false;
  fs.renameSync = function (source, target) {
    if (target === gate.journalFile && JSON.parse(fs.readFileSync(source, 'utf8')).state === 'COMMITTED') {
      failedCommit = true;
      throw Object.assign(new Error('Journal write failed'), {code: 'ENOSPC'});
    }
    if (target === account.file && failedCommit) throw Object.assign(new Error('Restore write failed'), {code: 'EIO'});
    return rename.call(this, source, target);
  };
  let result;
  try {
    result = await gate.reset(account, () => context, {password: newPassword, confirm: newPassword});
  } finally {
    fs.renameSync = rename;
  }

  assert.equal(result.code, 'ENOSPC');
  assert.equal(gate.readJournalOrNull().state, 'COMMITTING');
  assert.ok(fs.existsSync(gate.snapshotFile));
  assert.equal(gate.isSpent(request.request.requestId), false);
  assert.deepEqual(gate.recover(), {recovered: true, action: 'rolled_back', from: 'COMMITTING'});
  assert.deepEqual(fs.readFileSync(account.file), before);
  assert.equal(gate.authorize(reply, context).code, 'RECOVERY_NO_PENDING');
  const next = gate.issue(context);
  assert.ok(gate.authorize(issueResponse(next.wire), context).ok);
});

test('QA recovery denies a missing clock anchor in the same process and after restart', async t => {
  const {dir, journalDir, context, protect, unprotect, key, issueResponse, nowSec} = fixture(t);
  const clockOptions = {dir: journalDir, protect, unprotect, now: () => nowSec() * 1000};
  const createGate = clock => new RecoveryGrant({
    publicKey: key.publicKey, journalDir, protect, unprotect, clock, requireClockAnchor: true
  });
  const clock = new LicenseClock(clockOptions);
  const gate = createGate(clock);
  const request = gate.issue(context);
  const response = issueResponse(request.wire);
  const anchor = fs.readFileSync(clock.file);
  const pending = fs.readFileSync(gate.pendingPath(context.scope));

  fs.rmSync(clock.file);
  assert.equal(gate.authorize(response, context).code, 'CLOCK_UNAVAILABLE');
  const restarted = createGate(new LicenseClock(clockOptions));
  assert.throws(() => restarted.issue(context), {code: 'CLOCK_UNAVAILABLE'});
  assert.equal(restarted.authorize(response, context).code, 'CLOCK_UNAVAILABLE');
  assert.deepEqual(fs.readFileSync(restarted.pendingPath(context.scope)), pending);
  assert.equal(fs.existsSync(clock.file), false);

  fs.writeFileSync(clock.file, anchor);
  assert.equal(restarted.authorize(response, context).ok, true);
  const accountDir = path.join(dir, 'clock-target');
  const initial = {user: context.scope.accountId, password: oldPassword, confirm: oldPassword};
  assert.equal((await new LocalAccount(accountDir, {requireSetup: true}).request('create', initial)).ok, true);
  const account = new LocalAccount(accountDir);
  const prior = fs.readFileSync(account.file);
  fs.rmSync(clock.file);
  const result = await restarted.reset(account, () => context, {password: newPassword, confirm: newPassword});
  assert.equal(result.code, 'CLOCK_UNAVAILABLE');
  assert.deepEqual(fs.readFileSync(account.file), prior);
});

test('khóa recovery mồ côi (tiến trình đã chết) được dọn; khóa của tiến trình sống vẫn RECOVERY_BUSY', t => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
  const {RecoveryGrant} = require('../src/recovery-grant');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lock-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const protect = s => Buffer.from(s, 'utf8'), unprotect = b => Buffer.from(b).toString('utf8');
  const {LicenseClock} = require('../src/license-clock');
  const gate = new RecoveryGrant({publicKey: crypto.generateKeyPairSync('ed25519').publicKey, journalDir: dir, protect, unprotect, clock: new LicenseClock({dir: path.join(dir, 'c'), protect, unprotect})});
  fs.mkdirSync(dir, {recursive: true});
  // pid chắc chắn không tồn tại
  const chet = require('node:child_process').spawnSync(process.execPath, ['-e', '0']).pid;
  fs.writeFileSync(gate.lockFile, JSON.stringify({pid: chet, at: Date.now()}));
  assert.equal(gate.withLock(() => 'ok'), 'ok');
  assert.equal(fs.existsSync(gate.lockFile), false);
  // tiến trình cha còn sống
  fs.writeFileSync(gate.lockFile, JSON.stringify({pid: process.ppid, at: Date.now()}));
  assert.throws(() => gate.withLock(() => 'x'), {code: 'RECOVERY_BUSY'});
  assert.equal(fs.existsSync(gate.lockFile), true);
  // nội dung hỏng: không dọn
  fs.writeFileSync(gate.lockFile, 'rac');
  assert.throws(() => gate.withLock(() => 'x'), {code: 'RECOVERY_BUSY'});
});
