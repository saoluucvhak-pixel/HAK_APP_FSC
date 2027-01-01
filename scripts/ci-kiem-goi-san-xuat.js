'use strict';
/* Kiểm nội dung gói PHÁT HÀNH (resources/app.asar) — bằng chứng cho RC-58/FSC production artifact.
 *   node scripts/ci-kiem-goi-san-xuat.js <app.asar>
 * Gói phát hành KHÔNG được chứa: thư mục tests/, fixtures, máy Google giả, bộ phát hành thử (hak-issuer), file *.test.js;
 * chính sách giấy phép phải là khóa chính thức, qa=false, không bật HAKR1/HAKRA1 (recovery production OFF);
 * mã chỉ cho phép hook thử Google/thử nghiệm khi chạy từ mã nguồn: phải có cổng !app.isPackaged và TEST_ONLY_ENV bị xóa khi đóng gói. */
const fs = require('fs'), path = require('path');
const asar = require('@electron/asar');
/* asar.extractFile tách thư mục theo path.sep: trên Windows phải đưa đường dẫn dạng \\ (dạng / chỉ đúng cho file nằm ngay dưới src/) */
const docFile = (pkg, f) => asar.extractFile(pkg, f.split('/').join(path.sep));
const CAM = [/(^|\/)tests?\//, /fixtures?\//, /google-gia-lap/i, /hak-issuer/i, /hak-html-issuer/i, /\.test\.js$/, /(^|\/)scripts\/e2e-/];
/* Phần thuần (không đọc asar): danh sách file, chính sách, mã main.js. Có test đơn vị; việc đọc asar thật chạy ở CI Windows. */
function kiemNoiDung(ds, p, main) {
  const loi = [];
  if (!ds.length) return ['app.asar rỗng'];
  for (const f of ds) for (const re of CAM) if (re.test(f)) { loi.push('Gói chứa file chỉ dành cho kiểm thử: ' + f); break; }
  if (p.qa !== false) loi.push('license-policy.qa phải là false');
  for (const k of Object.keys(p)) if (/hakr1|hakra1|recovery/i.test(k) && p[k]) loi.push('Chính sách bật recovery trong bản phát hành: ' + k);
  if (!/if \(app\.isPackaged\) TEST_ONLY_ENV\.forEach\(k => \{ delete process\.env\[k\]; \}\);/.test(main)) loi.push('main.js: thiếu bước xóa biến môi trường kiểm thử khi đóng gói');
  if (/HAKQN_TEST_GOOGLE_BASE/.test(main) && !/const gBase = !app\.isPackaged && process\.env\.HAKQN_TEST_GOOGLE_BASE/.test(main)) loi.push('main.js: hook Google thử không có cổng !app.isPackaged');
  if (/HAKQN_TEST_NO_EXTERNAL_OWNER/.test(main)) {
    if (!/!app\.isPackaged && process\.env\.HAKQN_TEST_NO_EXTERNAL_OWNER === '1'/.test(main)) loi.push('main.js: hook hasExternalOwner=false không có cổng !app.isPackaged');
    const m = main.match(/const TEST_ONLY_ENV = \[([^\]]*)\]/);
    if (!m || !m[1].includes("'HAKQN_TEST_NO_EXTERNAL_OWNER'")) loi.push('main.js: HAKQN_TEST_NO_EXTERNAL_OWNER không nằm trong TEST_ONLY_ENV (bản đóng gói sẽ không xóa)');
  }
  return loi;
}
function kiem(pkg) {
  if (!pkg || !fs.existsSync(pkg)) return ['Không thấy app.asar: ' + pkg];
  const ds = asar.listPackage(pkg).map(f => f.replace(/\\/g, '/').replace(/^\//, ''));
  let p; try { p = JSON.parse(docFile(pkg, 'src/license-policy.json').toString('utf8')); } catch (e) { return ['Không đọc được src/license-policy.json: ' + e.message]; }
  /* mã tiến trình chính: main.js và các module tách từ nó (src/main-*.js, src/ipc/*.js) — hook kiểm thử chuyển file vẫn bị kiểm */
  if (!ds.includes('src/main.js')) return ['Gói thiếu src/main.js'];
  const nguon = ['src/main.js'].concat(ds.filter(f => /^src\/main-[\w-]+\.js$/.test(f) || /^src\/ipc\/[\w-]+\.js$/.test(f)).sort());
  return kiemNoiDung(ds, p, nguon.map(f => docFile(pkg, f).toString('utf8')).join('\n').replace(/\b(?:chinh|ipcChung)\./g, ''));
}
module.exports = {kiem, kiemNoiDung};
if (require.main === module) {
  const loi = kiem(process.argv[2]);
  if (loi.length) { loi.forEach(l => console.error('LỖI  ' + l)); process.exit(1); }
  console.log('ĐẠT  gói phát hành sạch: không có tests/fixtures/máy Google giả/bộ phát hành thử; chính sách chính thức qa=false, không bật recovery; hook thử chỉ chạy từ mã nguồn');
}
