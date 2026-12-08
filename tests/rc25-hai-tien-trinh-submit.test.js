'use strict';
// RC-25 — Hai lần submit đồng thời bằng HAI TIẾN TRÌNH THẬT (không phải Promise.all trong một tiến trình):
// cả hai giữ cùng một mã phản hồi HAKR1 (khóa QA) trên cùng thư mục nhật ký, chờ chung một hiệu lệnh
// rồi cùng submit (authorize + reset) với hai mật khẩu khác nhau. Yêu cầu: đúng một tiến trình thành công, tiến trình kia
// bị từ chối (BUSY/REPLAY), mật khẩu cuối là của bên thắng, phản hồi tiêu đúng một lần, nhật ký và khóa sạch.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const test = require('node:test');
const {spawn} = require('node:child_process');
const HAKR1 = require('../src/hakr1');
const {LocalAccount} = require('../src/local-account');
const {RecoveryGrant} = require('../src/recovery-grant');

const OLD = 'Fixture-Initial-Password';

const CHILD = `
const fs=require('node:fs'),crypto=require('node:crypto');
const [laPath,rgPath,cfgFile,pw,go]=process.argv.slice(1);
const {LocalAccount}=require(laPath);const {RecoveryGrant}=require(rgPath);
const cfg=JSON.parse(fs.readFileSync(cfgFile,'utf8'));
const key=Buffer.from(cfg.protectKey,'hex');
const protect=s=>{const iv=crypto.randomBytes(12);const c=crypto.createCipheriv('aes-256-gcm',key,iv);const b=Buffer.concat([c.update(s,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),b]);};
const unprotect=b=>{const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8');};
const gate=new RecoveryGrant({publicKey:crypto.createPublicKey(cfg.pub),protect,unprotect,journalDir:cfg.journalDir});
const account=new LocalAccount(cfg.accountDir);
const wire=fs.readFileSync(cfg.wireFile,'utf8');
fs.writeSync(1,'AUTH '+JSON.stringify({ok:true})+'\\n');
while(!fs.existsSync(go)){}
(async()=>{
  // Một lần submit = xác minh mã phản hồi (authorize) rồi đặt mật khẩu (reset), như kênh IPC của app.
  const a=gate.authorize(wire,cfg.context);
  if(!a.ok){fs.writeSync(1,'RESULT '+JSON.stringify({ok:false,code:a.code||null,step:'authorize'})+'\\n');return;}
  // Giữ khóa lâu hơn một chút ở pha STAGED để hai tiến trình chắc chắn chồng lấn.
  const r=await gate.reset(account,()=>cfg.context,{password:pw,confirm:pw},()=>{},{onPhase:async p=>{if(p==='STAGED')await new Promise(r=>setTimeout(r,300));}});
  fs.writeSync(1,'RESULT '+JSON.stringify({ok:r.ok,code:r.code||null})+'\\n');
})().catch(e=>{fs.writeSync(2,String(e&&e.stack||e));process.exit(3);});
`;

function run(cfgFile, pw, go) {
  const child = spawn(process.execPath, ['-e', CHILD, require.resolve('../src/local-account'),
    require.resolve('../src/recovery-grant'), cfgFile, pw, go], {stdio: ['ignore', 'pipe', 'pipe']});
  let out = '', err = '';
  child.stdout.on('data', b => { out += b; });
  child.stderr.on('data', b => { err += b; });
  const auth = new Promise((resolve, reject) => {
    const tm = setTimeout(() => reject(Error('quá giờ authorize ' + err)), 15000);
    child.stdout.on('data', () => { const m = /AUTH (.*)\n/.exec(out); if (m) { clearTimeout(tm); resolve(JSON.parse(m[1])); } });
  });
  const done = new Promise((resolve, reject) => {
    const tm = setTimeout(() => { child.kill('SIGKILL'); reject(Error('quá giờ reset ' + err)); }, 30000);
    child.once('close', code => {
      clearTimeout(tm);
      const m = /RESULT (.*)\n/.exec(out);
      if (code !== 0 || !m) return reject(Error('tiến trình con lỗi ' + code + ' ' + err));
      resolve({pid: child.pid, ...JSON.parse(m[1])});
    });
  });
  return {auth, done};
}

for (let round = 1; round <= 3; round++) {
  test('RC-25: hai tiến trình thật submit đồng thời cùng một phản hồi (lượt ' + round + ')', {timeout: 60000}, async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-rc25-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const kp = crypto.generateKeyPairSync('ed25519');
    const cfg = {
      protectKey: crypto.randomBytes(32).toString('hex'),
      pub: kp.publicKey.export({type: 'spki', format: 'pem'}),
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
    assert.ok((await new LocalAccount(cfg.accountDir, {requireSetup: true})
      .request('create', {user: 'qa-admin', password: OLD, confirm: OLD})).ok);
    // Tiến trình cha phát hành yêu cầu (pending ghi vào nhật ký) và ký phản hồi bằng khóa QA.
    const key = Buffer.from(cfg.protectKey, 'hex');
    const protect = s => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const b = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]); };
    const unprotect = b => { const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };
    const gate = new RecoveryGrant({publicKey: kp.publicKey, protect, unprotect, journalDir: cfg.journalDir});
    const req = gate.issue(cfg.context);
    fs.writeFileSync(cfg.wireFile, HAKR1.signResponse(req.wire, kp.privateKey, kp.publicKey, Math.floor(Date.now() / 1000)).wire);

    const go = path.join(dir, 'go');
    const PW = ['Process-A-Password-1', 'Process-B-Password-2'];
    const a = run(cfgFile, PW[0], go), b = run(cfgFile, PW[1], go);
    await Promise.all([a.auth, b.auth]);   // cả hai đã sẵn sàng, chờ chung hiệu lệnh
    fs.writeFileSync(go, '1');
    const res = await Promise.all([a.done, b.done]);

    const winners = res.filter(r => r.ok);
    assert.equal(winners.length, 1, 'đúng một tiến trình thành công: ' + JSON.stringify(res));
    const loser = res.find(r => !r.ok);
    assert.ok(['RECOVERY_BUSY', 'RECOVERY_REPLAY', 'RECOVERY_NO_PENDING'].includes(loser.code), 'bên thua bị từ chối có mã: ' + loser.code);
    const winPw = PW[res.indexOf(winners[0])], losePw = PW[res.indexOf(loser)];

    const login = async pw => (await new LocalAccount(cfg.accountDir).request('login', {user: 'qa-admin', password: pw})).ok;
    assert.equal(await login(winPw), true, 'mật khẩu của bên thắng có hiệu lực');
    assert.equal(await login(losePw), false, 'mật khẩu của bên thua không có hiệu lực');
    assert.equal(await login(OLD), false, 'mật khẩu cũ hết hiệu lực');
    assert.equal(fs.readdirSync(path.join(cfg.journalDir, 'spent')).length, 1, 'phản hồi tiêu đúng một lần');
    assert.equal(fs.existsSync(path.join(cfg.journalDir, 'recovery-journal.json')), false);
    assert.equal(fs.existsSync(path.join(cfg.journalDir, 'recovery.lock')), false);
    // Lần thứ ba (tiến trình mới) dùng lại phản hồi: bị từ chối.
    const gate2 = new RecoveryGrant({publicKey: kp.publicKey, protect, unprotect, journalDir: cfg.journalDir});
    assert.equal(gate2.authorize(fs.readFileSync(cfg.wireFile, 'utf8'), cfg.context).ok, false);
  });
}
