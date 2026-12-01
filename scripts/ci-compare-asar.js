'use strict';
/* So hai gói app.asar: bản QA đã cài thử và bản PHÁT HÀNH đóng lại.
 *   node scripts/ci-compare-asar.js <qa.asar> <release.asar>
 * Hai gói phải giống nhau từng file (SHA-256), CHỈ được khác src/license-policy.json.
 * Mục đích: bản .exe tới tay người dùng không mang thay đổi nào chưa được cài thử ở bước QA. */
const fs = require('fs'), crypto = require('crypto');
const asar = require('@electron/asar');
const ALLOWED = new Set(['src/license-policy.json']);
const norm = f => f.replace(/\\/g, '/').replace(/^\/+/, '');
/* Thư mục: asar 3.x ném lỗi "found a directory or link" khi đọc, asar 4.x trả đối tượng có .files qua statFile. File lỗi khác thì ném tiếp. */
function docFile(pkg, f) {
  try { return asar.extractFile(pkg, f); } catch (e) {
    if (/directory or link/.test(String(e.message))) return null;
    try { if (asar.statFile(pkg, f).files !== undefined) return null; } catch (e2) { /* không phải thư mục */ }
    throw e;
  }
}
function digest(pkg) {
  const out = new Map();
  for (const raw of asar.listPackage(pkg)) {
    const f = norm(raw), buf = docFile(pkg, f);
    if (buf) out.set(f, crypto.createHash('sha256').update(buf).digest('hex'));
  }
  if (!out.size) throw new Error('Không đọc được file nào trong ' + pkg + ' (không thể kết luận khớp)');
  return out;
}
function so(qa, rel) {
  const a = digest(qa), b = digest(rel), khac = [];
  for (const [f, h] of a) { if (!b.has(f)) khac.push('thiếu ở bản phát hành: ' + f); else if (b.get(f) !== h && !ALLOWED.has(f)) khac.push('khác nội dung: ' + f); }
  for (const f of b.keys()) if (!a.has(f)) khac.push('thừa ở bản phát hành: ' + f);
  return {khac, soFile: a.size};
}
module.exports = {so};
if (require.main === module) {
  const [qa, rel] = process.argv.slice(2);
  if (!qa || !rel || !fs.existsSync(qa) || !fs.existsSync(rel)) { console.error('Dùng: node scripts/ci-compare-asar.js <qa.asar> <release.asar>'); process.exit(2); }
  const r = so(qa, rel);
  if (r.khac.length) { console.error('Bản phát hành khác bản đã cài thử:\n' + r.khac.join('\n')); process.exit(1); }
  console.log('Bản phát hành khớp bản đã cài thử (' + r.soFile + ' file), chỉ được khác src/license-policy.json');
}
