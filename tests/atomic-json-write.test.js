'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Settings = require('../src/settings');
const Companies = require('../src/congty-ds');

test('settings và danh sách công ty fsync file tạm trước khi rename; dọn file tạm nếu fsync lỗi', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-atomic-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const original = fs.fsyncSync;
  let syncs = 0;
  fs.fsyncSync = function (fd) { syncs++; return original.call(this, fd); };
  try {
    Settings.save(dir, {dataDir: '', backupDir: '', autoKeep: 7});
    Companies.ghiDs(dir, {v: 1, active: '', items: []});
    assert.equal(syncs, 2);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).autoKeep, 7);
    assert.equal(Companies.docDs(dir).items.length, 0);
    assert.deepEqual(fs.readdirSync(dir).filter(n => n.includes('.tmp-')), []);

    const beforeSettings = fs.readFileSync(path.join(dir, 'settings.json'), 'utf8');
    const beforeCompanies = fs.readFileSync(path.join(dir, Companies.FILE), 'utf8');
    fs.fsyncSync = () => { throw Object.assign(new Error('sync failed'), {code: 'EIO'}); };
    assert.throws(() => Settings.save(dir, {dataDir: 'new'}), /sync failed/);
    assert.throws(() => Companies.ghiDs(dir, {v: 1, active: '', items: []}), /sync failed/);
    assert.equal(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'), beforeSettings);
    assert.equal(fs.readFileSync(path.join(dir, Companies.FILE), 'utf8'), beforeCompanies);
    assert.deepEqual(fs.readdirSync(dir).filter(n => n.includes('.tmp-')), []);
  } finally { fs.fsyncSync = original; }
});
