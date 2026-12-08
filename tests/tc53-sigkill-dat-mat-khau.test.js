'use strict';
// TC-53 — Hủy/crash khi đặt mật khẩu mới: SIGKILL TIẾN TRÌNH THẬT ở từng pha của
// RecoveryGrant.reset (HAKR1, khóa QA sinh tại chỗ — không phải khóa production).
// Tiến trình con đi đủ luồng issue → signResponse → authorize → reset và tự treo
// (Atomics.wait) tại pha cần thử; tiến trình cha bắn SIGKILL rồi chạy recover() ở
// một tiến trình mới. Yêu cầu: trạng thái cuối luôn nhất quán —
//   • chết trước COMMITTED  → mật khẩu cũ còn hiệu lực, mới không vào được,
//                             phản hồi chưa tiêu (không có tệp .spent);
//   • chết từ COMMITTED     → mật khẩu mới có hiệu lực, cũ bị từ chối,
//                             phản hồi đã tiêu (dùng lại bị từ chối REPLAY);
//   • recover() lặp lại không đổi gì; khóa mồ côi của tiến trình chết được gỡ.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const test = require('node:test');
const {spawn, spawnSync} = require('node:child_process');

const OLD = 'Fixture-Initial-Password';
const NEW = 'Fixture-Renewed-Password';

const CHILD = `
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const [laPath,rgPath,h1Path,cfgFile]=process.argv.slice(1);
const {LocalAccount}=require(laPath);const {RecoveryGrant}=require(rgPath);const HAKR1=require(h1Path);
const cfg=JSON.parse(fs.readFileSync(cfgFile,'utf8'));
const key=Buffer.from(cfg.protectKey,'hex');
const protect=s=>{const iv=crypto.randomBytes(12);const c=crypto.createCipheriv('aes-256-gcm',key,iv);const b=Buffer.concat([c.update(s,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),b]);};
const unprotect=b=>{const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8');};
const pub=crypto.createPublicKey(cfg.pub),priv=crypto.createPrivateKey(cfg.priv);
const hang=tag=>{fs.writeSync(1,'READY '+tag+'\\n');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0);};
(async()=>{
  const gate=new RecoveryGrant({publicKey:pub,protect,unprotect,journalDir:cfg.journalDir});
  const account=new LocalAccount(cfg.accountDir);
  const req=gate.issue(cfg.context);
  const wire=HAKR1.signResponse(req.wire,priv,pub,Math.floor(Date.now()/1000)).wire;
  fs.writeFileSync(cfg.wireFile,wire);
  const a=gate.authorize(wire,cfg.context);if(!a.ok)throw Error('authorize '+JSON.stringify(a));
  if(cfg.phase==='MID-WRITE'){const orig=account.resetPassword.bind(account);account.resetPassword=async c=>{const r=await orig(c);hang('MID-WRITE');return r;};}
  const r=await gate.reset(account,()=>cfg.context,{password:cfg.NEW,confirm:cfg.NEW},()=>{},{onPhase:p=>{if(p===cfg.phase)hang(p);}});
  fs.writeSync(1,'DONE '+JSON.stringify(r)+'\\n');
})().catch(e=>{fs.writeSync(2,String(e&&e.stack||e));process.exit(3);});
`;

const RECOVER = `
const fs=require('node:fs'),crypto=require('node:crypto');
const [rgPath,h1Path,cfgFile]=process.argv.slice(1);
const {RecoveryGrant}=require(rgPath);
const cfg=JSON.parse(fs.readFileSync(cfgFile,'utf8'));
const key=Buffer.from(cfg.protectKey,'hex');
const protect=s=>{const iv=crypto.randomBytes(12);const c=crypto.createCipheriv('aes-256-gcm',key,iv);const b=Buffer.concat([c.update(s,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),b]);};
const unprotect=b=>{const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8');};
const gate=new RecoveryGrant({publicKey:crypto.createPublicKey(cfg.pub),protect,unprotect,journalDir:cfg.journalDir});
const revoked=[];
const r=gate.recover({revokeSession:x=>revoked.push(x.requestId)});
const wire=fs.readFileSync(cfg.wireFile,'utf8');
const again=gate.authorize(wire,cfg.context);
console.log(JSON.stringify({r,revoked,authorizeAgain:again.ok,code:again.code||null}));
`;

function setup(t, phase) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc53-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const HAKR1 = require('../src/hakr1');
  const kp = crypto.generateKeyPairSync('ed25519');
  const cfg = {
    phase, NEW,
    protectKey: crypto.randomBytes(32).toString('hex'),
    pub: kp.publicKey.export({type: 'spki', format: 'pem'}),
    priv: kp.privateKey.export({type: 'pkcs8', format: 'pem'}),
    journalDir: path.join(dir, 'recovery-journal'),
    accountDir: path.join(dir, 'target'),
    wireFile: path.join(dir, 'response.wire'),
    context: {
      product: HAKR1.PRODUCT_ID,
      machine: HAKR1.encodeBase64Url(crypto.randomBytes(16)),
      installationId: HAKR1.encodeBase64Url(crypto.randomBytes(16)),
      scope: {kind: 'COMPANY_ADMIN', accountId: 'qa-admin', companyId: '4001234567',
        databaseId: '11111111-2222-4333-8444-555555555555', mst: '4001234567'}
    }
  };
  const cfgFile = path.join(dir, 'cfg.json');
  fs.writeFileSync(cfgFile, JSON.stringify(cfg));
  return {dir, cfg, cfgFile};
}

async function runUntilKilled(cfgFile, phase) {
  const child = spawn(process.execPath, ['-e', CHILD,
    require.resolve('../src/local-account'), require.resolve('../src/recovery-grant'),
    require.resolve('../src/hakr1'), cfgFile], {stdio: ['ignore', 'pipe', 'pipe']});
  let out = '', err = '';
  child.stderr.on('data', b => { err += b; });
  const closed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({code, signal}));
  });
  let timer;
  try {
    await Promise.race([
      new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(Error('quá giờ chờ pha ' + phase + ' ' + err)), 15000);
        child.stdout.on('data', b => {
          out += b;
          if (out.includes('READY ' + phase)) resolve();
          if (out.includes('DONE ')) reject(Error('reset chạy hết, không treo ở ' + phase + ': ' + out));
        });
      }),
      closed.then(c => { throw Error('tiến trình con thoát trước pha ' + phase + ' ' + JSON.stringify(c) + ' ' + err); })
    ]);
    assert.equal(child.kill('SIGKILL'), true);
    assert.deepEqual(await closed, {code: null, signal: 'SIGKILL'});
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await closed.catch(() => {});
  }
  return child.pid;
}

function recoverInNewProcess(cfgFile) {
  const r = spawnSync(process.execPath, ['-e', RECOVER, require.resolve('../src/recovery-grant'),
    require.resolve('../src/hakr1'), cfgFile], {encoding: 'utf8', timeout: 15000});
  assert.equal(r.status, 0, r.stderr || r.error?.message);
  return JSON.parse(r.stdout.trim().split('\n').pop());
}

async function login(accountDir, password) {
  const {LocalAccount} = require('../src/local-account');
  return (await new LocalAccount(accountDir).request('login', {user: 'qa-admin', password})).ok;
}

const CASES = [
  // [pha treo, dự kiến recover(), mật khẩu có hiệu lực]
  ['PREPARED', {recovered: true, action: 'rolled_back', from: 'PREPARED'}, 'old'],
  ['VERIFIED', {recovered: true, action: 'rolled_back', from: 'VERIFIED'}, 'old'],
  ['STAGED', {recovered: true, action: 'rolled_back', from: 'STAGED'}, 'old'],
  ['COMMITTING', {recovered: true, action: 'rolled_back', from: 'COMMITTING'}, 'old'],
  // Đã ghi tệp tài khoản mới nhưng chưa kịp ghi nhật ký COMMITTED: phải quay về mật khẩu cũ.
  ['MID-WRITE', {recovered: true, action: 'rolled_back', from: 'COMMITTING'}, 'old'],
  ['COMMITTED', {recovered: true, action: 'rolled_forward', from: 'COMMITTED'}, 'new'],
  // CLEANED đã ghi nhưng chưa xóa nhật ký: chỉ dọn, không làm lại.
  ['CLEANED', {recovered: false}, 'new']
];

for (const [phase, expected, effective] of CASES) {
  test('TC-53: SIGKILL tiến trình thật tại ' + phase + ' khi đặt mật khẩu mới → phục hồi nhất quán', {timeout: 60000}, async t => {
    const {cfg, cfgFile} = setup(t, phase);
    const {LocalAccount} = require('../src/local-account');
    assert.ok((await new LocalAccount(cfg.accountDir, {requireSetup: true})
      .request('create', {user: 'qa-admin', password: OLD, confirm: OLD})).ok);
    const accountFile = new LocalAccount(cfg.accountDir).file;
    const before = fs.readFileSync(accountFile);

    const pid = await runUntilKilled(cfgFile, phase);
    // Khóa của tiến trình đã chết còn nằm lại — phải được nhận ra là mồ côi.
    const lock = path.join(cfg.journalDir, 'recovery.lock');
    assert.ok(fs.existsSync(lock), 'khóa còn lại sau SIGKILL');
    assert.equal(JSON.parse(fs.readFileSync(lock, 'utf8')).pid, pid);

    const res = recoverInNewProcess(cfgFile);
    assert.deepEqual(res.r, expected);
    assert.equal(fs.existsSync(path.join(cfg.journalDir, 'recovery-journal.json')), false, 'nhật ký đã dọn');
    assert.equal(fs.existsSync(lock), false, 'khóa đã gỡ');

    const spentDir = path.join(cfg.journalDir, 'spent');
    const spent = fs.existsSync(spentDir) ? fs.readdirSync(spentDir) : [];
    if (effective === 'old') {
      // So byte trước khi đăng nhập (đăng nhập cập nhật bộ đếm trong tệp).
      assert.deepEqual(fs.readFileSync(accountFile), before, 'tệp tài khoản về đúng byte cũ');
      assert.equal(await login(cfg.accountDir, OLD), true, 'mật khẩu cũ còn hiệu lực');
      assert.equal(await login(cfg.accountDir, NEW), false, 'mật khẩu mới không có hiệu lực');
      assert.deepEqual(spent, [], 'phản hồi chưa bị tiêu');
      assert.deepEqual(res.revoked, []);
    } else {
      assert.equal(await login(cfg.accountDir, NEW), true, 'mật khẩu mới có hiệu lực');
      assert.equal(await login(cfg.accountDir, OLD), false, 'mật khẩu cũ bị từ chối');
      assert.equal(spent.length, 1, 'phản hồi đã tiêu đúng một lần');
      if (phase === 'COMMITTED') assert.equal(res.revoked.length, 1, 'phiên cũ bị thu hồi khi cuộn tới');
      // Dùng lại đúng mã phản hồi sau khi đã tiêu: bị từ chối.
      assert.equal(res.authorizeAgain, false);
    }
    // recover() lần hai: không còn gì để làm.
    assert.deepEqual(recoverInNewProcess(cfgFile).r, {recovered: false});
  });
}
