'use strict';
const {durableWrite} = require('./durable-write');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');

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
  if (operation === 'archive') {
    if (access(dir, binding, principal, 'read') !== payload || typeof payload !== 'string') throw Error('Tệp bản nháp đã thay đổi.');
    const archive = path.join(path.dirname(file), key + '.conflict-' + createHash('sha256').update(payload).digest('hex') + '.json');
    // Giữ bản đang dùng cho tới khi giao diện ghi xong phần còn khôi phục được.
    durableWrite(archive, payload);
    return archive;
  }
  if (operation === 'remove') { fs.rmSync(file, {force: true}); return null; }
  if (typeof payload !== 'string' || Buffer.byteLength(payload) > MAX_BYTES) throw Error('Bản nháp không hợp lệ hoặc quá lớn.');
  fs.mkdirSync(path.dirname(file), {recursive: true, mode: 0o700});
  durableWrite(file, payload);
  return null;
}

module.exports = {access};
