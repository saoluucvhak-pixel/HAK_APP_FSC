'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn, spawnSync} = require('node:child_process');
const Lease = require('../src/database-lease');
const {Store} = require('../src/store');
const DM = require('../src/datamove');
const Preflight = require('../src/installer-preflight');

test('SIGKILL trên tiến trình giữ khóa tự động giải phóng khóa cho tiến trình mới', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lease-kill-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'data.sqlite');
  const child = spawn(process.execPath, ['-e', "require(process.argv[1]).acquire(process.argv[2]);console.log('LOCKED');setInterval(()=>{},1000);", require.resolve('../src/database-lease'), file], {stdio: ['ignore', 'pipe', 'pipe']});
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Child did not lock in time')), 10000);
    child.stdout.on('data', d => { if (String(d).includes('LOCKED')) { clearTimeout(timer); resolve(); } });
    child.on('exit', c => { clearTimeout(timer); reject(new Error('Child exited early: ' + c)); });
  });
  assert.throws(() => Lease.acquire(file), {code: 'DATABASE_IN_USE'});
  const exited = new Promise(r => child.once('exit', r));
  child.kill('SIGKILL');
  await exited;
  const next = Lease.acquire(file);
  next.release();
});

test('khóa bị hỏng hoặc không truy cập được thì fail closed, không xóa file khóa', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lease-corrupt-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'data.sqlite');
  const lockFile = file + '.hak-writer-lock.sqlite';
  fs.writeFileSync(lockFile, 'NOT_A_VALID_SQLITE_LOCK_FILE');
  assert.throws(() => Lease.acquire(file));
  assert.equal(fs.readFileSync(lockFile, 'utf8'), 'NOT_A_VALID_SQLITE_LOCK_FILE');

  const file2 = path.join(dir, 'dirlock.sqlite');
  fs.mkdirSync(file2 + '.hak-writer-lock.sqlite');
  assert.throws(() => Lease.acquire(file2), /Unsafe database lease path/);
});

test('handoff thất bại, lease đã release, và Store.close() lỗi vẫn giữ khóa an toàn', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lease-handoff-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'data.sqlite');
  const held = Lease.acquire(file);
  assert.throws(() => Lease.handoff(held, () => {
    assert.throws(() => Lease.handoff(held, () => {}), /Duplicate lease handoff/);
    throw new Error('handoff open failed');
  }), /handoff open failed/);
  assert.throws(() => Lease.acquire(file), {code: 'DATABASE_IN_USE'});
  held.release();
  assert.throws(() => Lease.handoff(held, () => {}), /Lease released/);
  assert.throws(() => Lease.handoff(Lease.acquire(':memory:'), () => {}), /Invalid lease/);

  // Store.close() thất bại: giữ writerLease đến khi đóng thành công
  const s = new Store(file);
  const origClose = s.db.close.bind(s.db);
  let failClose = true;
  const patchedClose = () => {
    if (failClose) throw new Error('disk close error');
    const r = origClose();
    s.writerLease.release();
    return r;
  };
  s.db.close = patchedClose;
  assert.throws(() => s.close(), /disk close error/);
  assert.throws(() => Lease.acquire(file), {code: 'DATABASE_IN_USE'});
  failClose = false;
  s.close();
  const after = Lease.acquire(file);
  after.release();
});

test('canonical path trên Windows: chữ hoa/thường, junction và thư mục chưa tồn tại', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lease-canon-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const realDir = path.join(dir, 'real');
  fs.mkdirSync(realDir);
  const db = path.join(realDir, 'hakqn.sqlite');
  fs.writeFileSync(db, '');
  const juncDir = path.join(dir, 'junc');
  let juncOk = false;
  try {
    fs.symlinkSync(realDir, juncDir, process.platform === 'win32' ? 'junction' : 'dir');
    juncOk = true;
  } catch (_) {}

  const l = Lease.acquire(db);
  try {
    if (process.platform === 'win32') {
      assert.throws(() => Lease.acquire(path.join(realDir, 'HAKQN.SQLITE')), {code: 'DATABASE_IN_USE'});
    }
    if (juncOk) {
      assert.throws(() => Lease.acquire(path.join(juncDir, 'hakqn.sqlite')), {code: 'DATABASE_IN_USE'});
    }
  } finally { l.release(); }

  // Nested non-existent directory
  const nested = path.join(dir, 'a', 'b', 'c', 'new.sqlite');
  assert.throws(() => Lease.acquire(nested)); // cannot open sqlite in missing dir, but canonical() didn't throw ENOENT
  fs.mkdirSync(path.join(dir, 'a', 'b', 'c'), {recursive: true});
  const ln = Lease.acquire(nested);
  ln.release();
});

test('Setup và App chạy đồng thời bị loại trừ xuyên suốt thời gian Setup', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-setup-lock-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const db = path.join(dir, 'hakqn.sqlite');
  const setupLock = Preflight.acquireSetupLock(dir, db);
  try {
    assert.throws(() => Preflight.assertNoSetupRunning(dir), {code: 'SQLITE_BUSY'});
    assert.throws(() => new Store(db), {code: 'DATABASE_IN_USE'});
    assert.throws(() => Preflight.acquireSetupLock(dir, db), {code: 'SQLITE_BUSY'});
  } finally {
    setupLock.release();
  }
  Preflight.assertNoSetupRunning(dir);
  const s = new Store(db);
  try {
    assert.throws(() => Preflight.acquireSetupLock(dir, db), {code: 'SQLITE_BUSY'});
  } finally { s.close(); }
});

test('relocate cutover bị từ chối khi writer khác đang giữ khóa ở đích', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-reloc-busy-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const srcDir = path.join(dir, 'src'), destDir = path.join(dir, 'dest');
  fs.mkdirSync(srcDir); fs.mkdirSync(destDir);
  const src = new Store(path.join(srcDir, 'hakqn.sqlite'));
  const destDb = path.join(destDir, 'hakqn.sqlite');
  const destWriter = new Store(destDb);
  try {
    await assert.rejects(() => DM.relocate({
      srcDb: src.db, srcFile: src.file, destDir, choice: 'overwrite',
      backupDir: path.join(dir, 'bk'), supportedVersion: 15,
      openNew: f => new Store(f), commitConfig: () => {}
    }), {code: 'IN_USE'});
  } finally {
    destWriter.close();
    src.close();
  }
});
