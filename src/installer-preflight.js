'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {FILE: companyJournal} = require('./company-journal');
const {acquire, canonical, checkExisting, handoff} = require('./database-lease');
const {docDuLieu} = require('./congtygp');

const SETUP_LOCK_NAME = 'hakqn-setup';
const comparable = name => process.platform === 'win32' ? name.toLowerCase() : name;

function statIfPresent(file) {
  try { return fs.lstatSync(file); }
  catch (e) { if (e.code !== 'ENOENT') throw e; return null; }
}

function assertIdle(userDir, dbFile) {
  if (statIfPresent(path.join(userDir, companyJournal))) throw Error('Còn giao dịch công ty chưa hoàn tất.');
  if (statIfPresent(userDir)) checkExisting(path.join(userDir, SETUP_LOCK_NAME));
  const dir = path.dirname(dbFile);
  if (!statIfPresent(dir)) return;
  checkExisting(dbFile);
  const prefix = comparable(path.basename(dbFile));
  const pending = fs.readdirSync(dir).some(name => {
    const candidate = comparable(name);
    return candidate.startsWith(prefix) && /^(?:\.tmp-\d+-\d+|(?:-wal|-shm)?\.thay-.+|\.hakreplace-journal|\.replace-stage-.+)$/.test(candidate.slice(prefix.length));
  });
  if (pending) {
    throw Error('Còn giao dịch chuyển dữ liệu chưa hoàn tất.');
  }
}

function acquireSetupLock(userDir, dbFile) {
  assertIdle(userDir, dbFile);
  fs.mkdirSync(userDir, {recursive: true});
  const setupLease = acquire(path.join(userDir, SETUP_LOCK_NAME));
  let dbLease = null;
  try {
    const dir = path.dirname(dbFile);
    if (statIfPresent(dir)) dbLease = acquire(dbFile);
  } catch (e) {
    setupLease.release();
    throw e;
  }
  let released = false;
  return {
    dbLease,
    matchesDb(file) {
      if (!dbLease || !file || released) return false;
      const target = comparable(dbLease.target);
      try { return comparable(canonical(file)) === target; }
      catch (_) { return comparable(path.resolve(file)) === target; }
    },
    handoffDb(open) {
      return dbLease ? handoff(dbLease, open) : open();
    },
    release() {
      if (released) return;
      released = true;
      try { if (dbLease) dbLease.release(); } finally { setupLease.release(); }
    }
  };
}

function assertNoSetupRunning(userDir) {
  if (statIfPresent(userDir)) checkExisting(path.join(userDir, SETUP_LOCK_NAME));
}

function assertSettledSqlite(file) {
  for (const suffix of ['-journal', '-wal']) {
    const sidecar = statIfPresent(file + suffix);
    if (sidecar && (!sidecar.isFile() || sidecar.size > 0)) throw Error('SQLite còn nhật ký cần phục hồi.');
  }
}

// Đọc bản chép riêng để SQLite không tạo WAL/SHM bên cạnh dữ liệu của khách hàng.
function readBinding(dbFile) {
  const before = fs.statSync(dbFile);
  assertSettledSqlite(dbFile);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-install-check-'));
  try {
    const snapshot = path.join(dir, 'check.sqlite');
    fs.copyFileSync(dbFile, snapshot, fs.constants.COPYFILE_EXCL | fs.constants.COPYFILE_FICLONE);
    checkExisting(dbFile);
    assertSettledSqlite(dbFile);
    const after = fs.statSync(dbFile);
    if (before.dev !== after.dev || before.ino !== after.ino || before.size !== after.size ||
        before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) {
      throw Error('Dữ liệu thay đổi trong lúc kiểm tra.');
    }
    return docDuLieu(snapshot);
  } finally { fs.rmSync(dir, {recursive: true, force: true, maxRetries: 3}); }
}

module.exports = {assertIdle, assertNoSetupRunning, acquireSetupLock, readBinding, statIfPresent, SETUP_LOCK_NAME};
