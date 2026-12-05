'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash, randomBytes} = require('node:crypto');

const MAX_BYTES = 8 * 1024 * 1024;

function access(dir, binding, principal, operation, payload) {
  const key = createHash('sha256').update(JSON.stringify([
    binding.productId, binding.marker, binding.databaseId, principal
  ])).digest('hex');
  const file = path.join(dir, 'work-drafts', key + '.json');
  if (operation === 'read') {
    try {
      const info = fs.lstatSync(file);
      if (!info.isFile() || info.size > MAX_BYTES) throw Error('Tệp bản nháp không hợp lệ hoặc quá lớn.');
      return fs.readFileSync(file, 'utf8');
    } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  }
  if (operation === 'remove') { fs.rmSync(file, {force: true}); return null; }
  if (typeof payload !== 'string' || Buffer.byteLength(payload) > MAX_BYTES) throw Error('Bản nháp không hợp lệ hoặc quá lớn.');
  fs.mkdirSync(path.dirname(file), {recursive: true, mode: 0o700});
  const tmp = file + '.' + randomBytes(8).toString('hex') + '.tmp';
  try {
    fs.writeFileSync(tmp, payload, {flag: 'wx', mode: 0o600});
    fs.renameSync(tmp, file);
  } finally { fs.rmSync(tmp, {force: true}); }
  return null;
}

module.exports = {access};
