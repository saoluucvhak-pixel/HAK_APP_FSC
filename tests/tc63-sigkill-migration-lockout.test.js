'use strict';
// TC-63 — Crash trong migration tài khoản và khi ghi lockout: SIGKILL TIẾN TRÌNH THẬT.
//  • migrateLegacyAccount: treo ở sau-marker / sau-ghi-tạm / sau-tạo-tên-đích rồi SIGKILL;
//    chạy lại migration ở tiến trình mới → tài khoản công ty đọc được, đăng nhập bằng
//    mật khẩu cũ, nguồn cũ còn nguyên, không bao giờ có local-account.json dở dang.
//  • lockout: tiến trình con đăng nhập sai liên tục (ghi bộ đếm thất bại), bị SIGKILL ở
//    thời điểm bất kỳ hoặc ngay trước rename → tệp tài khoản luôn hợp lệ, bộ đếm trong
//    miền 0..4, mật khẩu đúng vẫn vào được.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {spawn} = require('node:child_process');
const {LocalAccount} = require('../src/local-account');
const {migrateLegacyAccount, accountDir, openCompanyAccount} = require('../src/company-account');

const MST = '4001234567';
const PW = 'Legacy-Password-123';

function tmpdir(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc63-'));
  t.after(() => fs.rmSync(d, {recursive: true, force: true}));
  return d;
}

async function runUntil(script, args, tag, {killAfterMs} = {}) {
  const child = spawn(process.execPath, ['-e', script, ...args], {stdio: ['ignore', 'pipe', 'pipe']});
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
        timer = setTimeout(() => reject(Error('quá giờ chờ ' + tag + ' ' + err)), 15000);
        child.stdout.on('data', b => {
          out += b;
          if (out.includes('READY ' + tag)) {
            if (killAfterMs) setTimeout(resolve, killAfterMs); else resolve();
          }
          if (out.includes('DONE')) reject(Error('chạy hết, không treo ở ' + tag + ': ' + out));
        });
      }),
      closed.then(c => { throw Error('tiến trình con thoát sớm ' + JSON.stringify(c) + ' ' + err); })
    ]);
    assert.equal(child.kill('SIGKILL'), true);
    assert.deepEqual(await closed, {code: null, signal: 'SIGKILL'});
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await closed.catch(() => {});
  }
}

const MIGRATE_CHILD = `
const fs=require('node:fs');
const [caPath,root,mst,phase]=process.argv.slice(1);
const hang=tag=>{fs.writeSync(1,'READY '+tag+'\\n');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0);};
const wfs=fs.writeFileSync, lnk=fs.linkSync;
fs.writeFileSync=function(p,...a){const r=wfs.call(this,p,...a);
  if(typeof p==='string'&&phase==='after-marker'&&p.endsWith('company-account-migration.json'))hang(phase);
  if(typeof p==='string'&&phase==='after-tmp'&&p.endsWith('.tmp'))hang(phase);
  return r;};
fs.linkSync=function(...a){const r=lnk.apply(this,a);if(phase==='after-link')hang(phase);return r;};
require(caPath).migrateLegacyAccount(root,mst,mst);
fs.writeSync(1,'DONE\\n');
`;

async function legacyRoot(t) {
  const root = tmpdir(t);
  assert.ok((await new LocalAccount(root, {requireSetup: true})
    .request('create', {user: 'admin', password: PW, confirm: PW})).ok);
  return root;
}

for (const phase of ['after-marker', 'after-tmp', 'after-link']) {
  test('TC-63: SIGKILL migration tài khoản tại ' + phase + ' → chạy lại cho tài khoản hợp lệ', {timeout: 60000}, async t => {
    const root = await legacyRoot(t);
    const legacyBytes = fs.readFileSync(path.join(root, 'local-account.json'));
    await runUntil(MIGRATE_CHILD, [require.resolve('../src/company-account'), root, MST, phase], phase);

    const dest = path.join(accountDir(root, MST), 'local-account.json');
    // Không bao giờ có tệp đích dở: hoặc chưa có, hoặc đã đủ byte của nguồn.
    if (fs.existsSync(dest)) {
      assert.equal(phase, 'after-link');
      assert.deepEqual(JSON.parse(fs.readFileSync(dest, 'utf8')), JSON.parse(legacyBytes));
    } else {
      assert.notEqual(phase, 'after-link');
    }
    const again = migrateLegacyAccount(root, MST, MST);
    assert.equal(again.migrated, phase !== 'after-link');
    assert.deepEqual(migrateLegacyAccount(root, MST, MST), {migrated: false, reason: 'exists'});

    const acc = openCompanyAccount(root, MST);
    assert.equal(acc.mode, 'account');
    assert.ok((await acc.request('login', {user: 'admin', password: PW})).ok, 'đăng nhập bằng mật khẩu cũ');
    assert.deepEqual(fs.readFileSync(path.join(root, 'local-account.json')), legacyBytes, 'nguồn cũ còn nguyên');
    // Dấu migration giữ chủ sở hữu: công ty khác không nhận được tài khoản cũ.
    assert.throws(() => migrateLegacyAccount(root, '0309999999', '0309999999'));
  });
}

test('TC-63: migration không dùng copyFileSync (không chép từng phần) trên hệ tệp có liên kết cứng', async t => {
  const root = await legacyRoot(t);
  const orig = fs.copyFileSync;
  let copies = 0;
  fs.copyFileSync = (...a) => { copies++; return orig(...a); };
  try { assert.equal(migrateLegacyAccount(root, MST, MST).migrated, true); }
  finally { fs.copyFileSync = orig; }
  assert.equal(copies, 0);
  assert.equal(fs.readdirSync(accountDir(root, MST)).filter(f => f.endsWith('.tmp')).length, 0, 'không để lại tệp tạm');
});

const LOCKOUT_CHILD = `
const fs=require('node:fs');
const [laPath,dir,mode]=process.argv.slice(1);
const {LocalAccount}=require(laPath);
const hang=tag=>{fs.writeSync(1,'READY '+tag+'\\n');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0);};
let t=Date.now();
const acc=new LocalAccount(dir,{now:()=>(t+=60000)});   // luôn qua hạn khóa: ghi lockout liên tục
if(mode==='before-rename'){let n=0;const rn=fs.renameSync;fs.renameSync=function(...a){if(++n===3)hang(mode);return rn.apply(this,a);};}
else fs.writeSync(1,'READY loop\\n');
(async()=>{for(;;){await acc.request('login',{user:'admin',password:'sai-mat-khau-'+Math.random()});}})();
`;

for (const [mode, delay] of [['before-rename', 0], ['loop', 5], ['loop', 40], ['loop', 150], ['loop', 400]]) {
  test('TC-63: SIGKILL khi đang ghi lockout (' + mode + (delay ? ' +' + delay + 'ms' : '') + ') → tệp tài khoản luôn hợp lệ', {timeout: 60000}, async t => {
    const dir = tmpdir(t);
    assert.ok((await new LocalAccount(dir, {requireSetup: true})
      .request('create', {user: 'admin', password: PW, confirm: PW})).ok);
    await runUntil(LOCKOUT_CHILD, [require.resolve('../src/local-account'), dir, mode], mode, {killAfterMs: delay});

    const file = path.join(dir, 'local-account.json');
    const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(rec.mode, 'account');
    assert.ok(Number.isInteger(rec.lockout.failures) && rec.lockout.failures >= 0 && rec.lockout.failures <= 4);
    if (mode === 'before-rename') assert.equal(rec.lockout.failures, 2, 'lần ghi thứ ba chưa rename: giữ trạng thái lần hai');
    const acc = new LocalAccount(dir, {now: () => Date.now() + 120000});
    assert.equal(acc.mode, 'account', 'không rơi vào unavailable');
    assert.ok((await acc.request('login', {user: 'admin', password: PW})).ok, 'mật khẩu đúng vẫn đăng nhập được');
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).lockout, {failures: 0, retryAt: 0});
  });
}
