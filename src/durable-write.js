'use strict';
const fs = require('node:fs');
const {randomBytes} = require('node:crypto');

function durableWrite(file, data) {
  const tmp = file + '.' + randomBytes(8).toString('hex') + '.tmp';
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, data);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, file);
  } finally {
    try { fs.rmSync(tmp, {force: true}); } catch (_) { /* Giữ lỗi ghi gốc nếu ổ đĩa cũng chặn dọn tệp. */ }
  }
}

module.exports = {durableWrite};
