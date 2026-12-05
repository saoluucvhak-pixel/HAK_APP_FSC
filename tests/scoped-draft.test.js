'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {access} = require('../src/scoped-draft');

test('drafts are isolated by product, company, database and account', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-draft-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const binding = {productId: 'fsc', marker: '4001234567', databaseId: 'original-database'};
  const owner = ['owner', 'admin'];
  const member = ['member', 'admin'];

  access(dir, binding, owner, 'write', '{"lots":{}}');
  assert.equal(access(dir, {...binding, productId: 'other-product'}, owner, 'read'), null);
  assert.equal(access(dir, {...binding, marker: '0309999999'}, owner, 'read'), null);
  assert.equal(access(dir, {...binding, databaseId: 'replacement-database'}, owner, 'read'), null);
  assert.equal(access(dir, binding, member, 'read'), null);
  assert.equal(access(dir, binding, ['single'], 'read'), null);
  access(dir, binding, member, 'write', '{"lots":{"member-lot":{}}}');
  access(dir, binding, member, 'remove');
  assert.equal(access(dir, binding, member, 'read'), null);
  assert.throws(() => access(dir, binding, owner, 'write', 'x'.repeat(8 * 1024 * 1024 + 1)), /quá lớn/);
  assert.equal(access(dir, binding, owner, 'read'), '{"lots":{}}');
});
