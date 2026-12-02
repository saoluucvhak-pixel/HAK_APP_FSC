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
