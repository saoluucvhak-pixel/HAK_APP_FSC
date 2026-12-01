'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {LocalAccount} = require('../src/local-account');
const {openCompanyAccount, migrateLegacyAccount, accountDir} = require('../src/company-account');
const A = '4001234567', B = '0309999999';
function root(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-company-account-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  return dir;
}
test('company accounts are isolated, require setup and do not share sessions', async t => {
  const dir = root(t), a = openCompanyAccount(dir, A), b = openCompanyAccount(dir, B);
  assert.equal(a.mode, 'setup');
  assert.equal(b.unlocked, false);
  assert.equal((await a.request('create', {user:'adminA',password:'Mat-khau-A123',confirm:'Mat-khau-A123'})).ok,true);
  assert.equal(b.unlocked,false);
  assert.equal(openCompanyAccount(dir,A).unlocked,false);
  assert.equal(openCompanyAccount(dir,B).mode,'setup');
  assert.throws(() => accountDir(dir,'../evil'));
});
test('legacy migration preserves credentials and source, cannot clone into a second company', async t => {
  const dir = root(t), legacy = new LocalAccount(dir);
  const credentials = {user:'admin',password:'Mat-khau-cu123',confirm:'Mat-khau-cu123'};
  assert.equal((await legacy.request('create',credentials)).ok,true);
  const before = fs.readFileSync(legacy.file);
  assert.throws(() => migrateLegacyAccount(dir,B,A));
  assert.equal(migrateLegacyAccount(dir,A,A).migrated,true);
  assert.equal(migrateLegacyAccount(dir,A,A).migrated,false);
  assert.throws(() => migrateLegacyAccount(dir,B,B));
  assert.deepEqual(fs.readFileSync(legacy.file),before);
  const a = openCompanyAccount(dir,A);
  assert.equal(a.unlocked,false);
  assert.equal((await a.request('login',credentials)).ok,true);
  assert.equal(openCompanyAccount(dir,B).mode,'setup');
});
