'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {allows} = require('../src/account-permissions');

test('company roles have explicitly bounded IPC permissions', () => {
  for (const role of ['admin', 'entry', 'view']) {
    assert.equal(allows(role, 'db:load'), true);
    assert.equal(allows(role, 'unknown:channel'), false);
    assert.equal(allows(role, 'license:submit'), false);
    assert.equal(allows(role, 'congty:them'), false);
  }
  for (const channel of ['db:save', 'db:saveDelta', 'owners:remove', 'lot:remove']) {
    assert.equal(allows('entry', channel), true);
    assert.equal(allows('view', channel), false);
  }
  for (const channel of ['account:disable', 'settings:setData', 'lookup:sync', 'google:login', 'bk:restore', 'bk:delete', 'app:openData']) {
    assert.equal(allows('admin', channel), true);
    assert.equal(allows('entry', channel), false);
    assert.equal(allows('view', channel), false);
  }
  assert.equal(allows('install-admin', 'db:load'), false);
  assert.equal(allows(null, 'db:load'), false);
});
