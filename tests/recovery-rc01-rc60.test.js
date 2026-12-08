'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {LocalAccount} = require('../src/local-account');
const {CompanyUsers} = require('../src/company-users');
const {allows} = require('../src/account-permissions');
const {LicenseClock} = require('../src/license-clock');
const {GiayPhep} = require('../src/giayphep');
const CP = require('../src/capphep');
const HAKR1 = require('../src/hakr1');
const {RecoveryGrant} = require('../src/recovery-grant');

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

function setupEnv(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-rc-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  let nowMs = 1850000000 * 1000;
  const {protect, unprotect} = makeProtect();
  const clock = new LicenseClock({dir, protect, unprotect, now: () => nowMs});
  const key = crypto.generateKeyPairSync('ed25519');
  const gate = new RecoveryGrant({
    publicKey: key.publicKey,
    journalDir: path.join(dir, 'journal'),
    protect,
    unprotect,
    clock,
    now: () => nowMs
  });
  const ctx = {
    product: HAKR1.PRODUCT_ID,
    machine: HAKR1.encodeBase64Url(crypto.randomBytes(16)),
    installationId: HAKR1.encodeBase64Url(crypto.randomBytes(16)),
    scope: {
      kind: 'COMPANY_ADMIN',
      accountId: 'admin',
      companyId: '4001234567',
      databaseId: '11111111-2222-4333-8444-555555555555',
      mst: '4001234567'
    }
  };
  return {
    dir, clock, key, gate, ctx, protect, unprotect,
    advanceMs: ms => { nowMs += ms; },
    sign: (reqWire, over) => HAKR1.signResponse(reqWire, key.privateKey, key.publicKey, Math.floor(nowMs / 1000), over).wire
  };
}

test('RC-20, RC-21, RC-22, RC-26, RC-27, RC-29, RC-30: HAKA4 rejected, expiry, clock rollback, missing clock, cancel, deleted account', async t => {
  const {dir, clock, gate, ctx, sign, advanceMs} = setupEnv(t);
  const accDir = path.join(dir, 'acc');
  const creator = new LocalAccount(accDir, {requireSetup: true});
  assert.ok((await creator.request('create', {user: 'admin', password: 'OldPassword1!', confirm: 'OldPassword1!'})).ok);
  const account = new LocalAccount(accDir);

  // RC-20: HAKA4 activation string cannot be used as HAKRA1 recovery response
  const req = gate.issue(ctx);
  assert.equal(gate.authorize('HAKA4.' + HAKR1.encodeBase64Url(crypto.randomBytes(64)), ctx).ok, false);

  // RC-29: Cancel invalidates pending request
  gate.cancel(ctx);
  assert.equal(gate.authorize(sign(req.wire), ctx).ok, false);

  // RC-22: Response expired (> 15m + 60s skew)
  const req2 = gate.issue(ctx);
  const resp2 = sign(req2.wire);
  advanceMs(16 * 60 * 1000 + 5000);
  assert.equal(gate.authorize(resp2, ctx).ok, false);

  // RC-21: Request expired (> 24h + 60s skew)
  const req3 = gate.issue(ctx);
  advanceMs(24 * 60 * 60 * 1000 + 120 * 1000);
  assert.equal(gate.authorize(sign(req3.wire), ctx).ok, false);

  // RC-26: Clock rollback detected by LicenseClock -> fail closed
  const req4 = gate.issue(ctx);
  const resp4 = sign(req4.wire);
  advanceMs(-300 * 1000); // > 120s tolerance
  const rollbackAuth = gate.authorize(resp4, ctx);
  assert.equal(rollbackAuth.ok, false);
  assert.equal(rollbackAuth.code, 'CLOCK_ROLLBACK');

  // RC-27: Corrupt/unreadable clock file fails closed (no bypass)
  advanceMs(300 * 1000);
  fs.writeFileSync(clock.file, 'corrupted-clock');
  const clock2 = new LicenseClock({dir, protect: clock.protect, unprotect: clock.unprotect, now: clock.now});
  const gate2 = new RecoveryGrant({publicKey: gate.key, journalDir: path.join(dir, 'journal2'), protect: clock.protect, unprotect: clock.unprotect, clock: clock2});
  assert.throws(() => gate2.issue(ctx));

  // RC-30: Deleted account fails closed at commit
  const env2 = setupEnv(t);
  const accDir2 = path.join(env2.dir, 'acc2');
  assert.ok((await new LocalAccount(accDir2, {requireSetup: true}).request('create', {user: 'admin', password: 'OldPassword1!', confirm: 'OldPassword1!'})).ok);
  const acc2 = new LocalAccount(accDir2);
  const reqDel = env2.gate.issue(env2.ctx);
  assert.ok(env2.gate.authorize(env2.sign(reqDel.wire), env2.ctx).ok);
  fs.rmSync(acc2.file);
  acc2.reload();
  const resDel = await env2.gate.reset(acc2, () => env2.ctx, {password: 'NewPassword2!', confirm: 'NewPassword2!'});
  assert.equal(resDel.ok, false);
});

test('RC-30 (LC-42 đóng khoảng trống): tài khoản bị xóa sau authorize → reset trả RECOVERY_DENIED, không mở journal/snapshot, không tạo lại tệp tài khoản, grant không dùng lại được', async t => {
  const env = setupEnv(t);
  const accDir = path.join(env.dir, 'acc-xoa');
  assert.ok((await new LocalAccount(accDir, {requireSetup: true}).request('create', {user: 'admin', password: 'OldPassword1!', confirm: 'OldPassword1!'})).ok);
  const acc = new LocalAccount(accDir);
  const goc = fs.readFileSync(acc.file);
  const req = env.gate.issue(env.ctx);
  assert.ok(env.gate.authorize(env.sign(req.wire), env.ctx).ok);
  fs.rmSync(acc.file);
  acc.reload();
  const truocThuMuc = fs.readdirSync(accDir).sort();
  const res = await env.gate.reset(acc, () => env.ctx, {password: 'NewPassword2!', confirm: 'NewPassword2!'});
  assert.deepEqual({ok: res.ok, code: res.code}, {ok: false, code: 'RECOVERY_DENIED'}, 'mã lỗi cụ thể, không phải lỗi chung');
  assert.equal(fs.existsSync(env.gate.journalFile), false, 'không mở giao dịch: không có recovery-journal.json');
  assert.equal(fs.existsSync(env.gate.snapshotFile), false, 'không chụp credential: không có credential-snapshot.bin');
  assert.equal(fs.existsSync(acc.file), false, 'không tạo lại tệp tài khoản đã xóa');
  assert.deepEqual(fs.readdirSync(accDir).sort(), truocThuMuc, 'thư mục tài khoản không đổi');
  // Khôi phục tệp tài khoản gốc: grant đã bị tiêu ở lần reset lỗi nên không dùng lại được (không có đường vòng)
  fs.writeFileSync(acc.file, goc); acc.reload();
  const lai = await env.gate.reset(acc, () => env.ctx, {password: 'NewPassword2!', confirm: 'NewPassword2!'});
  assert.equal(lai.ok, false);
  assert.ok(fs.readFileSync(acc.file).equals(goc), 'credential cũ nguyên byte');
  assert.ok((await new LocalAccount(accDir).request('login', {user: 'admin', password: 'OldPassword1!'})).ok, 'mật khẩu cũ vẫn dùng được');
});

test('RC-33, RC-34, RC-44, RC-48, RC-49, RC-55: invalid password, expired license not extended, mode/license preserved, V4 golden intact', async t => {
  const {dir, gate, ctx, sign, protect, unprotect} = setupEnv(t);
  const accDir = path.join(dir, 'acc');
  assert.ok((await new LocalAccount(accDir, {requireSetup: true}).request('create', {user: 'admin', password: 'OldPassword1!', confirm: 'OldPassword1!'})).ok);
  const account = new LocalAccount(accDir);

  // Create expired V4 license file and snapshot its bytes
  const licKey = crypto.generateKeyPairSync('ed25519');
  const licPub = licKey.publicKey.export({format: 'jwk'}).x;
  const gp = new GiayPhep({dir, product: HAKR1.PRODUCT_ID, issuer: licPub, protect, unprotect, layMaMay: async () => ctx.machine});
  const reqV4 = await gp.taoYeuCau();
  const reqObj = CP.docMaYeuCau(reqV4.wire);
  const eph = crypto.generateKeyPairSync('x25519');
  const shared = crypto.diffieHellman({privateKey: eph.privateKey, publicKey: crypto.createPublicKey({key: {kty: 'OKP', crv: 'X25519', x: reqObj.key}, format: 'jwk'})});
  const aesKey = Buffer.from(crypto.hkdfSync('sha256', shared, Buffer.from(reqV4.wire, 'utf8'), Buffer.from('hak-company-v4', 'utf8'), 32));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
  cipher.setAAD(Buffer.from(reqV4.wire, 'utf8'));
  const enc = Buffer.concat([cipher.update(JSON.stringify({TenCty: 'Cong ty A', DiaChi: 'Ha Noi', MST: '4001234567'}), 'utf8'), cipher.final(), cipher.getAuthTag()]);
  const bodyB64 = Buffer.from(JSON.stringify({request: reqV4.wire, issuedAt: 1000, expiresAt: 2000, ephemeral: eph.publicKey.export({format: 'jwk'}).x, iv: iv.toString('base64url'), ciphertext: enc.toString('base64url')}), 'utf8').toString('base64url');
  const setupBuf = Buffer.from(JSON.stringify({format: CP.FORMAT, body: bodyB64, signature: crypto.sign(null, Buffer.from('hak-setup-v4\n' + bodyB64, 'utf8'), licKey.privateKey).toString('base64url')}), 'utf8');
  const haka4 = 'HAKA4.' + crypto.sign(null, Buffer.from('hak-unlock-v4\n' + reqV4.wire, 'utf8'), licKey.privateKey).toString('base64url');
  // RC-55: V4 activation with valid time works
  const gpValid = new GiayPhep({dir, product: HAKR1.PRODUCT_ID, issuer: licPub, protect, unprotect, layMaMay: async () => ctx.machine, now: () => 1500 * 1000});
  gpValid.pending = gp.pending;
  assert.equal((await gpValid.nhan(haka4, setupBuf)).ok, true);
  const licBytesBefore = fs.readFileSync(gpValid.file);

  // RC-33 & RC-34: invalid password / mismatch does not consume or commit
  const reqR = gate.issue(ctx);
  assert.ok(gate.authorize(sign(reqR.wire), ctx).ok);
  assert.equal((await gate.reset(account, () => ctx, {password: 'short', confirm: 'short'})).code, 'RECOVERY_INPUT');
  assert.equal((await gate.reset(account, () => ctx, {password: 'ValidPass123!', confirm: 'Mismatch123!'})).code, 'RECOVERY_INPUT');
  // Grant still valid after invalid input
  assert.equal((await gate.reset(account, () => ctx, {password: 'NewValidPass123!', confirm: 'NewValidPass123!'})).ok, true);

  // RC-44, RC-48, RC-49: mode stays 'account', unlocked stays false, license file untouched
  assert.equal(account.mode, 'account');
  assert.equal(account.unlocked, false);
  assert.deepEqual(fs.readFileSync(gpValid.file), licBytesBefore);
});

test('RC-42, RC-43, Last-Admin Protection: permissions default deny & standalone last-admin protection', async t => {
  assert.equal(allows('install-admin', 'db:load'), false);
  assert.equal(allows('view', 'account:resetSet'), false);
  assert.equal(allows('entry', 'users:add'), false);
  assert.equal(allows(null, 'account:status'), false);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-last-admin-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const users = new CompanyUsers(dir, {hasExternalOwner: false});
  assert.ok((await users.add('admin', {user: 'sole-admin', role: 'admin', password: 'Password123!', confirm: 'Password123!'}, 'owner')).ok);
  assert.equal(users.setDisabled('admin', 'sole-admin', true).ok, false);
  assert.equal(users.setRole('admin', 'sole-admin', 'view').ok, false);
});
