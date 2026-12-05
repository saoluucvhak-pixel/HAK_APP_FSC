'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {FILE: companyJournal} = require('./company-journal');
const {acquire, canonical, checkExisting, handoff} = require('./database-lease');
const {docDuLieu} = require('./congtygp');
const Registry = require('./congty-ds');
const {DB_NAME} = require('./settings');

const SETUP_LOCK_NAME = 'hakqn-setup';
const comparable = name => process.platform === 'win32' ? name.toLowerCase() : name;

function statIfPresent(file) {
  try { return fs.lstatSync(file); }
  catch (e) { if (e.code !== 'ENOENT') throw e; return null; }
}

function registeredDatabases(userDir, dbFile) {
  const registryPath = path.join(userDir, Registry.FILE);
  const present = statIfPresent(registryPath);
  if (present && (!present.isFile() || present.nlink !== 1)) throw Error('Danh sách công ty không phải tệp thường độc lập.');
  const ds = Registry.docDs(userDir, {readOnly:true});
  if (ds.loi || ds.hong) throw Error(Registry.moTaLoiDoc(userDir, ds));
  const selected = canonical(dbFile);
  const files = new Set([selected]);
  for (const entry of ds.items) {
    if (entry.removed || entry.chuaRoThuMuc) continue;
    const dir = entry.dataDir || userDir;
    if (!path.isAbsolute(dir)) throw Error('Đường dẫn hồ sơ công ty chưa được xác minh.');
    Registry.kiemTraVungDuLieu(ds, userDir, entry.mst, dir);
    const located = path.join(dir, DB_NAME);
    const st = statIfPresent(located);
    if (st && (!st.isFile() || st.nlink !== 1)) throw Error('SQLite đã đăng ký không phải tệp thường độc lập.');
    const file = canonical(located);
    // A pinned database may be missing even if its containing volume/directory is online.
    // Never allow Setup to treat that identity as an empty, not-yet-created profile.
    if (entry.databaseId) {
      if (!statIfPresent(path.dirname(file))) throw Error('Chưa kết nối thư mục dữ liệu công ty đã đăng ký.');
      if (!st || st.size === 0) throw Error('Thiếu tệp SQLite hợp lệ của công ty đã đăng ký. Giữ nguyên dữ liệu và danh sách công ty.');
    }
    files.add(file);
  }
  return {selected, files};
}

function assertNoProfileJournal(userDir) {
  for (const name of [companyJournal, path.join('recovery-journal', 'recovery-journal.json')]) {
    if (statIfPresent(path.join(userDir, name))) throw Error('Còn giao dịch công ty hoặc tài khoản chưa hoàn tất.');
  }
}

function assertNoDatabaseJournal(file) {
  const dir = path.dirname(file);
  if (!statIfPresent(dir)) return;
  const prefix = comparable(path.basename(file));
  const pending = fs.readdirSync(dir).some(name => {
    const candidate = comparable(name);
    return candidate.startsWith(prefix) &&
      /^(?:\.tmp-\d+-\d+|(?:-wal|-shm|-journal)?\.thay-.+|\.hakreplace-journal(?:\.done-[a-f0-9]+)?|\.replace-stage-.+)$/.test(candidate.slice(prefix.length));
  });
  if (pending) throw Error('Còn giao dịch chuyển dữ liệu chưa hoàn tất.');
  assertSettledSqlite(file);
}

function assertIdle(userDir, dbFile) {
  assertNoProfileJournal(userDir);
  if (statIfPresent(userDir)) checkExisting(path.join(userDir, SETUP_LOCK_NAME));
  const databases = registeredDatabases(userDir, dbFile);
  for (const file of databases.files) {
    if (statIfPresent(path.dirname(file))) checkExisting(file);
    assertNoDatabaseJournal(file);
  }
  return databases;
}

function acquireSetupLock(userDir, dbFile) {
  assertIdle(userDir, dbFile);
  fs.mkdirSync(userDir, {recursive: true});
  const setupLease = acquire(path.join(userDir, SETUP_LOCK_NAME));
  const leases = new Map();
  let selected;
  try {
    const databases = registeredDatabases(userDir, dbFile);
    selected = databases.selected;
    for (const file of databases.files) {
      if (statIfPresent(path.dirname(file))) leases.set(file, acquire(file));
    }
    assertNoProfileJournal(userDir);
    for (const file of databases.files) assertNoDatabaseJournal(file);
  } catch (e) {
    try { for (const held of leases.values()) held.release(); }
    finally { setupLease.release(); }
    throw e;
  }
  let released = false;
  const leaseFor = file => released || !file ? undefined : leases.get(canonical(file));
  return {
    dbLease: leases.get(selected) || null,
    matchesDb(file) { return !!leaseFor(file); },
    handoffDb(open, file = selected) {
      const lease = leaseFor(file);
      return lease ? handoff(lease, open) : open();
    },
    release() {
      if (released) return;
      released = true;
      try { for (const held of leases.values()) held.release(); }
      finally { setupLease.release(); }
    }
  };
}

function assertNoSetupRunning(userDir) {
  if (statIfPresent(userDir)) checkExisting(path.join(userDir, SETUP_LOCK_NAME));
}

function assertSettledSqlite(file) {
  for (const suffix of ['-journal', '-wal', '-shm']) {
    const sidecar = statIfPresent(file + suffix);
    if (sidecar && (!sidecar.isFile() || sidecar.nlink !== 1 || (suffix !== '-shm' && sidecar.size > 0))) throw Error('SQLite còn nhật ký cần phục hồi.');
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
