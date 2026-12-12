'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {durableWrite} = require('../src/durable-write');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-durable-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'state.json');
  fs.writeFileSync(file, 'old bytes');
  return {dir, file};
}

test('durableWrite opens exclusively, syncs before close, and closes before replacing', t => {
  const {dir, file} = fixture(t), calls = [];
  let fd, tmp;
  const original = {...fs};
  t.mock.method(fs, 'openSync', (name, flag, mode) => {
    if (name === file) return original.openSync(name, flag, mode);
    assert.equal(path.dirname(name), dir);
    assert.equal(flag, 'wx');
    assert.equal(mode, 0o600);
    calls.push('open');
    tmp = name;
    return fd = original.openSync(name, flag, mode);
  });
  t.mock.method(fs, 'writeFileSync', (descriptor, value) => {
    assert.equal(descriptor, fd);
    calls.push('write');
    original.writeFileSync(descriptor, value);
  });
  t.mock.method(fs, 'fsyncSync', descriptor => {
    assert.equal(descriptor, fd);
    calls.push('fsync');
    original.fsyncSync(descriptor);
  });
  const close = t.mock.method(fs, 'closeSync', descriptor => {
    assert.equal(descriptor, fd);
    calls.push('close');
    original.closeSync(descriptor);
  });
  t.mock.method(fs, 'renameSync', (from, to) => {
    assert.equal(from, tmp);
    assert.equal(to, file);
    calls.push('rename');
    original.renameSync(from, to);
  });
  const payload = Buffer.from([0, 69, 255]);
  durableWrite(file, payload);
  close.mock.restore();
  assert.deepEqual(calls, ['open', 'write', 'fsync', 'close', 'rename']);
  assert.deepEqual(fs.readFileSync(file), payload);
  assert.deepEqual(fs.readdirSync(dir), ['state.json']);
});

for (const step of ['writeFileSync', 'fsyncSync', 'closeSync', 'renameSync']) {
  test(`durableWrite preserves the previous file and removes its temp file after ${step} fails`, t => {
    const {dir, file} = fixture(t);
    const failure = Object.assign(Error('simulated disk failure'), {code: 'EIO'});
    const close = fs.closeSync;
    const mock = t.mock.method(fs, step, (...args) => {
      if (step === 'closeSync') close(...args);
      throw failure;
    });
    assert.throws(() => durableWrite(file, 'new bytes'), error => error === failure);
    mock.mock.restore();
    assert.equal(fs.readFileSync(file, 'utf8'), 'old bytes');
    assert.deepEqual(fs.readdirSync(dir), ['state.json']);
    durableWrite(file, 'retry');
    assert.equal(fs.readFileSync(file, 'utf8'), 'retry');
  });
}
