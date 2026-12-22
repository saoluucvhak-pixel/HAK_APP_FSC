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

test('archiving a conflict copies exactly the observed draft and keeps the active file within its original scope', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-draft-conflict-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const binding = {productId: 'fsc', marker: '4001234567', databaseId: 'database'};
  const principal = ['single'], payload = '{"lots":{"a":{}}}';
  access(dir, binding, principal, 'write', payload);
  assert.throws(() => access(dir, binding, ['member', 'other'], 'archive', payload), /đã thay đổi/);
  assert.throws(() => access(dir, binding, principal, 'archive', '{}'), /đã thay đổi/);
  const copy = access(dir, binding, principal, 'archive', payload);
  assert.equal(fs.readFileSync(copy, 'utf8'), payload);
  assert.equal(access(dir, binding, principal, 'read'), payload);
  assert.equal(access(dir, binding, principal, 'archive', payload), copy);
});
