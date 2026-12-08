'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {randomBytes} = require('node:crypto');
const {LocalAccount} = require('./local-account');
const {canhBao} = require('./canh-bao');

const FILE = 'local-account.json';
function accountDir(root, mst) {
  if (typeof mst !== 'string' || !/^(?:\d{10}|\d{13})$/.test(mst)) throw new Error('MST tài khoản không hợp lệ.');
  return path.join(root, 'company-accounts', mst);
}
function openCompanyAccount(root, mst, opts = {}) {
  return new LocalAccount(accountDir(root, mst), {...opts, requireSetup: true});
}

/* Only call after verified legacy database/license ownership. Never copy a
 * legacy password to every company. Keep source intact for rollback. */
function migrateLegacyAccount(root, mst, verifiedMst) {
  if (mst !== verifiedMst) throw new Error('Chưa xác minh chủ sở hữu tài khoản cũ.');
  const dir = accountDir(root, mst);
  const dest = path.join(dir, FILE);
  const marker = path.join(root, 'company-account-migration.json');
  let claimed;
  try { claimed = JSON.parse(fs.readFileSync(marker, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (claimed && (claimed.v !== 1 || claimed.mst !== mst)) throw new Error('Tài khoản cũ đã thuộc hồ sơ khác hoặc nhật ký không hợp lệ.');
  if (fs.existsSync(dest)) return {migrated: false, reason: 'exists'};
  const legacy = new LocalAccount(root);
  if (legacy.mode === 'unavailable') throw new Error('Không đọc được tài khoản cũ.');
  if (!legacy.record) return {migrated: false, reason: 'missing'};
  if (!claimed) {
    fs.writeFileSync(marker, JSON.stringify({v: 1, mst}) + '\n', {flag: 'wx', mode: 0o600});
  }
  fs.mkdirSync(dir, {recursive: true});
  const tmp = dest + '.' + randomBytes(8).toString('hex') + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(legacy.record) + '\n', {flag: 'wx', mode: 0o600});
    try { const fd = fs.openSync(tmp, 'r+'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } } catch (e) { canhBao('company-account', 'fsync tệp tạm tài khoản khi chuyển', e); }
    /* TC-63: linkSync tạo tên đích nguyên tử (EEXIST nếu đã có) — tiến trình chết ở bất kỳ
     * điểm nào cũng không để lại local-account.json chép dở (copyFileSync thì có thể). */
    try { fs.linkSync(tmp, dest); }
    catch (e) {
      // Hệ tệp không hỗ trợ liên kết cứng (FAT/exFAT): quay về chép EXCL như trước.
      if (e.code === 'EEXIST' || !['EPERM', 'ENOTSUP', 'EXDEV', 'EINVAL', 'ENOSYS'].includes(e.code)) throw e;
      fs.copyFileSync(tmp, dest, fs.constants.COPYFILE_EXCL);
    }
  } finally { fs.rmSync(tmp, {force: true}); }
  return {migrated: true};
}
module.exports = {accountDir, openCompanyAccount, migrateLegacyAccount};
