'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Store} = require('../src/store');
const Lease = require('../src/database-lease');
const Journal = require('../src/company-journal');
const Preflight = require('../src/installer-preflight');
const Registry = require('../src/congty-ds');
const Company = require('../src/congtygp');

const fixture = t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-install-check-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  return {dir, db: path.join(dir, 'hakqn.sqlite')};
};

test('kiểm tra Setup từ chối journal và dấu vết cutover, giữ nguyên trên đĩa', t => {
  const {dir, db} = fixture(t);
  const journal = path.join(dir, Journal.FILE);
  fs.writeFileSync(journal, 'journal cannot be read');
  assert.throws(() => Preflight.assertIdle(dir, db), /giao dịch công ty/);
  assert.equal(fs.readFileSync(journal, 'utf8'), 'journal cannot be read');
  fs.unlinkSync(journal);
  const retired = db + '.thay-2026-12-02';
  fs.writeFileSync(retired, 'old data');
  assert.throws(() => Preflight.assertIdle(dir, db), /chuyển dữ liệu/);
  assert.equal(fs.readFileSync(retired, 'utf8'), 'old data');
  assert.equal(fs.existsSync(db), false);
});

test('kiểm tra Setup dùng khóa ghi hiện có, không tạo sidecar khi chưa cài', t => {
  const {dir, db} = fixture(t);
  Preflight.assertIdle(dir, db);
  assert.deepEqual(fs.readdirSync(dir), []);
  const lease = Lease.acquire(db);
  try { assert.throws(() => Preflight.assertIdle(dir, db), {code: 'SQLITE_BUSY'}); }
  finally { lease.release(); }
  const sidecar = db + '.hak-writer-lock.sqlite';
  const before = fs.readFileSync(sidecar);
  Preflight.assertIdle(dir, db);
  assert.deepEqual(fs.readFileSync(sidecar), before);
  assert.deepEqual(fs.readdirSync(dir), [path.basename(sidecar)]);
});

test('kiểm tra binding trên bản chép, giữ nguyên file nguồn và từ chối WAL chưa xử lý', t => {
  const {dir, db} = fixture(t);
  const store = new Store(db);
  store.close();
  const before = fs.readFileSync(db), entries = fs.readdirSync(dir);
  assert.equal(Preflight.readBinding(db).coFile, true);
  assert.deepEqual(fs.readFileSync(db), before);
  assert.deepEqual(fs.readdirSync(dir), entries);
  fs.writeFileSync(db + '-wal', 'pending');
  assert.throws(() => Preflight.readBinding(db), /nhật ký cần phục hồi/);
  assert.equal(fs.readFileSync(db + '-wal', 'utf8'), 'pending');
});


function companyFiles(t) {
  const {dir} = fixture(t);
  const profile = path.join(dir, 'profile');
  const external = path.join(dir, 'data-on-second-volume');
  fs.mkdirSync(profile);
  fs.mkdirSync(external);
  const db = path.join(profile, 'hakqn.sqlite');
  const externalDb = path.join(external, 'hakqn.sqlite');
  const fixtureStore = new Store(externalDb);
  let databaseId;
  try {
    Company.ganVaoStore(fixtureStore, Company.docCauHinh({TenCty:'Fixture B', DiaChi:'QA', MST:'1123456789'}));
    databaseId = Company.docTuDb(fixtureStore.db).databaseId;
  } finally { fixtureStore.close(); }
  assert.ok(databaseId);
  const first = Registry.them(Registry.docDs(profile), {mst:'0123456789'});
  const registered = Registry.them(first, {mst:'1123456789', dataDir:external, databaseId});
  Registry.ghiDs(profile, Registry.datHoatDong(registered, '0123456789'));
  return {profile, external, db, externalDb};
}

test('Setup check-only detects a pending journal and a writer in an inactive company directory', t => {
  const {profile, external, db, externalDb} = companyFiles(t);
  const originalEntries = fs.readdirSync(external).sort();
  const originalDb = fs.readFileSync(externalDb);
  const journal = externalDb + '.hakreplace-journal';
  fs.writeFileSync(journal, 'pending cutover');
  assert.throws(() => Preflight.assertIdle(profile, db), /chuyển dữ liệu/);
  assert.throws(() => Preflight.acquireSetupLock(profile, db), /chuyển dữ liệu/);
  assert.deepEqual(fs.readdirSync(external).sort(), [...originalEntries, path.basename(journal)].sort());
  assert.equal(fs.readFileSync(journal, 'utf8'), 'pending cutover');
  assert.deepEqual(fs.readdirSync(profile), [Registry.FILE]);
  fs.unlinkSync(journal);

  const otherWriter = Lease.acquire(externalDb);
  try {
    assert.throws(() => Preflight.assertIdle(profile, db), {code:'SQLITE_BUSY'});
    assert.throws(() => Preflight.acquireSetupLock(profile, db), {code:'SQLITE_BUSY'});
    assert.deepEqual(fs.readdirSync(profile), [Registry.FILE]);
  } finally { otherWriter.release(); }
  Preflight.assertIdle(profile, db);
  assert.equal(fs.existsSync(db), false);
  assert.deepEqual(fs.readFileSync(externalDb), originalDb);
});

test('Setup can hand off each registered database lease independently', t => {
  const {profile, db, externalDb, external} = companyFiles(t);
  const lock = Preflight.acquireSetupLock(profile, db);
  let opened;
  try {
    assert.equal(lock.matchesDb(db), true);
    assert.equal(lock.matchesDb(path.join(external, '.', path.basename(externalDb))), true);
    assert.throws(() => Lease.acquire(db), {code:'DATABASE_IN_USE'});
    assert.throws(() => Lease.acquire(externalDb), {code:'DATABASE_IN_USE'});
    opened = lock.handoffDb(() => new Store(externalDb), externalDb);
    assert.equal(opened.db.open, true);
  } finally { lock.release(); }
  try {
    const selected = Lease.acquire(db);
    selected.release();
    assert.throws(() => Lease.acquire(externalDb), {code:'DATABASE_IN_USE'});
  } finally { opened.close(); }
  const externalLease = Lease.acquire(externalDb);
  externalLease.release();
});

test('Setup fails closed on an unavailable registered database or malformed Registry', t => {
  const {profile, external, db} = companyFiles(t);
  fs.rmSync(external, {recursive:true});
  assert.throws(() => Preflight.assertIdle(profile, db), /Chưa kết nối/);
  assert.equal(fs.existsSync(external), false);
  const registryFile = path.join(profile, Registry.FILE);
  fs.writeFileSync(registryFile, '{invalid');
  assert.throws(() => Preflight.assertIdle(profile, db), /Không đọc được danh sách công ty/);
  assert.deepEqual(fs.readdirSync(profile), [Registry.FILE]);
  assert.equal(fs.readFileSync(registryFile, 'utf8'), '{invalid');
});

test('Setup rejects missing or empty pinned SQLite even on an online inactive-company volume', t => {
  const {profile, external, db, externalDb} = companyFiles(t);
  const registryFile = path.join(profile, Registry.FILE);
  const registryBefore = fs.readFileSync(registryFile);
  const saved = fs.readFileSync(externalDb);
  fs.unlinkSync(externalDb);
  const entriesWithoutDb = fs.readdirSync(external).sort();
  const checkDenied = () => {
    assert.throws(() => Preflight.assertIdle(profile, db), /Thiếu tệp SQLite hợp lệ/);
    assert.throws(() => Preflight.acquireSetupLock(profile, db), /Thiếu tệp SQLite hợp lệ/);
    assert.deepEqual(fs.readFileSync(registryFile), registryBefore);
    assert.deepEqual(fs.readdirSync(profile), [Registry.FILE]);
    assert.equal(fs.existsSync(db), false);
  };
  checkDenied();
  assert.deepEqual(fs.readdirSync(external).sort(), entriesWithoutDb);
  fs.writeFileSync(externalDb, Buffer.alloc(0), {flag:'wx'});
  checkDenied();
  assert.equal(fs.statSync(externalDb).size, 0);
  // Restoring the exact original bytes permits the normal preflight again.
  fs.writeFileSync(externalDb, saved);
  Preflight.assertIdle(profile, db);
  assert.deepEqual(fs.readFileSync(externalDb), saved);
  assert.deepEqual(fs.readFileSync(registryFile), registryBefore);
});
