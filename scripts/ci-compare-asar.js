'use strict';
/* So hai gói app.asar: bản QA đã cài thử và bản PHÁT HÀNH đóng lại.
 *   node scripts/ci-compare-asar.js <qa.asar> <release.asar>
 * Hai gói phải giống nhau từng file (SHA-256), CHỈ được khác src/license-policy.json.
 * Mục đích: bản .exe tới tay người dùng không mang thay đổi nào chưa được cài thử ở bước QA. */
const fs = require('fs'), crypto = require('crypto');
const asar = require('@electron/asar');
const ALLOWED = new Set(['src/license-policy.json']);
const os = require('os'), path = require('path');
const norm = f => f.split(path.sep).join('/');

/* Giải nén ra thư mục tạm rồi băm từng file: dùng extractAll (đường chính của asar) thay vì tự dò từng mục,
   vì cách tự dò cho kết quả khác nhau giữa các môi trường (lần CI đầu thấy 0 file). */
function digest(pkg) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar-cmp-')), out = new Map();
  try {
    asar.extractAll(pkg, tmp);
    const walk = d => { for (const e of fs.readdirSync(d, {withFileTypes: true})) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else out.set(norm(path.relative(tmp, full)), crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex'));
    } };
    walk(tmp);
  } finally { fs.rmSync(tmp, {recursive: true, force: true}); }
  if (!out.size) {
    let ds = '?'; try { ds = JSON.stringify(asar.listPackage(pkg).slice(0, 5)) + ' size=' + fs.statSync(pkg).size; } catch (e) { ds = String(e.message); }
    throw new Error('Không đọc được file nào trong ' + pkg + ' (không thể kết luận khớp). Chẩn đoán: ' + ds);
  }
  return out;
}
function compare(a, b) {
  const khac = [];
  for (const [f, h] of a) { if (!b.has(f)) khac.push('thiếu ở bản phát hành: ' + f); else if (b.get(f) !== h && !ALLOWED.has(f)) khac.push('khác nội dung: ' + f); }
  for (const f of b.keys()) if (!a.has(f)) khac.push('thừa ở bản phát hành: ' + f);
  return khac;
}
function so(qa, rel) { const a = digest(qa), b = digest(rel); return {khac: compare(a, b), soFile: a.size}; }
module.exports = {so, compare};
if (require.main === module) {
  const [qa, rel] = process.argv.slice(2);
  if (!qa || !rel || !fs.existsSync(qa) || !fs.existsSync(rel)) { console.error('Dùng: node scripts/ci-compare-asar.js <qa.asar> <release.asar>'); process.exit(2); }
  const r = so(qa, rel);
  if (r.khac.length) { console.error('Bản phát hành khác bản đã cài thử:\n' + r.khac.join('\n')); process.exit(1); }
  console.log('Bản phát hành khớp bản đã cài thử (' + r.soFile + ' file), chỉ được khác src/license-policy.json');
}
