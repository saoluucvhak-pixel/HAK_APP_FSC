'use strict';
/* Kiểm kích thước và cấu trúc mã theo .hakquality.json (maxLines, exclude) — bổ sung cho hak_code_quality_test, chạy offline:
 *  1. CẢNH BÁO (không chặn): file mã ứng dụng (src/, ui/app/) lớn hơn 40 KB hoặc có dòng dài hơn 300 ký tự.
 *  2. maxLines: mọi file văn bản của repo (trừ thư mục trong exclude, .git, .claude). File MÃ ỨNG DỤNG (src/, ui/) vượt maxLines là LỖI;
 *     file khác vượt (lockfile sinh tự động, công cụ QA một-file...) được LIỆT KÊ là cảnh báo để người duyệt thấy, không ẩn.
 *  3. Vòng phụ thuộc require: đồ thị require('./…') / require('../…') giữa file .js/.cjs/.mjs (cả require trì hoãn trong hàm,
 *     như hak_code_quality_test); mọi vòng là LỖI.
 * Chạy: node scripts/kiem-kich-thuoc.js [--ngat] [--ngat-cau-truc] [--json <file>]
 *   --ngat: thoát 1 nếu có bất kỳ cảnh báo/lỗi nào; --ngat-cau-truc: thoát 1 nếu có LỖI ở mục 2 hoặc 3 (dùng trong CI). */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MAX_KB = 40, MAX_DONG = 300;
const CFG = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, '.hakquality.json'), 'utf8')); } catch (_) { return {}; } })();
const MAX_LINES = Number(CFG.maxLines) || 1000;
const EXCLUDE = new Set((CFG.exclude || []).concat(['.git', '.claude']));
const MA_UNG_DUNG = f => /^(src|ui)\//.test(f);
const LA_VAN_BAN = f => /\.(js|cjs|mjs|ts|gs|json|html|css|md|yml|yaml|ps1|nsh|py|txt|xml|svg)$/i.test(f);

function quet(d, out) {
  for (const e of fs.readdirSync(path.join(ROOT, d), {withFileTypes: true})) {
    const rel = d ? d + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!EXCLUDE.has(e.name) && !EXCLUDE.has(rel)) quet(rel, out); }
    else if (e.isFile()) out.push(rel);
  }
  return out;
}
/* danh sách file: theo git (file đã theo dõi + chưa theo dõi không bị .gitignore) nếu có, để khớp nội dung repo; không có git thì duyệt thư mục */
const tatCa = (() => {
  try {
    const r = require('child_process').spawnSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {cwd: ROOT, encoding: 'utf8'});
    if (r.status === 0 && r.stdout) return r.stdout.split('\0').filter(f => f && !f.split('/').some(p => EXCLUDE.has(p)) && fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).isFile());
  } catch (_) { /* không có git: duyệt thư mục */ }
  return quet('', []);
})();
const kq = {canhBao: [], loi: [], dai: [], vong: []};

/* 1. kích thước mã ứng dụng (như trước) */
for (const f of tatCa.filter(f => /^(src|ui\/app)\/.*\.js$/.test(f))) {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8'), kb = Buffer.byteLength(s) / 1024, dai = s.split('\n').filter(l => l.length > MAX_DONG);
  if (kb > MAX_KB) { kq.canhBao.push(f); console.log('::warning file=' + f + '::File ' + kb.toFixed(0) + ' KB (> ' + MAX_KB + ' KB): cân nhắc chia nhỏ theo chức năng'); }
  if (dai.length) { kq.canhBao.push(f); console.log('::warning file=' + f + '::' + dai.length + ' dòng dài hơn ' + MAX_DONG + ' ký tự (dòng dài nhất ' + Math.max(...dai.map(l => l.length)) + '): cân nhắc ngắt dòng'); }
}

/* 2. maxLines */
for (const f of tatCa.filter(LA_VAN_BAN)) {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8'), n = s.split('\n').length - (s.endsWith('\n') ? 1 : 0);
  if (n <= MAX_LINES) continue;
  kq.dai.push({file: f, dong: n, loi: MA_UNG_DUNG(f)});
  if (MA_UNG_DUNG(f)) { kq.loi.push(f); console.log('::error file=' + f + '::' + n + ' dòng > maxLines ' + MAX_LINES + ' (.hakquality.json): mã ứng dụng phải tách module'); }
  else console.log('::warning file=' + f + '::' + n + ' dòng > maxLines ' + MAX_LINES + ' (ngoài mã ứng dụng: liệt kê để duyệt)');
}

/* 3. vòng phụ thuộc require */
const JS = tatCa.filter(f => /\.(js|cjs|mjs)$/.test(f));
const coFile = new Set(tatCa);
function giai(tu, spec) {
  const goc = path.posix.normalize(path.posix.join(path.posix.dirname(tu), spec));
  for (const c of [goc, goc + '.js', goc + '.cjs', goc + '.mjs', goc + '.json', goc + '/index.js']) if (coFile.has(c)) return c;
  return null;
}
const canh = new Map();
for (const f of JS) {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8'), ra = new Set();
  for (const m of s.matchAll(/\brequire\(\s*(['"])(\.{1,2}\/[^'"]+)\1\s*\)/g)) { const d = giai(f, m[2]); if (d && /\.(js|cjs|mjs)$/.test(d) && d !== f) ra.add(d); }
  canh.set(f, [...ra]);
}
{ // Tarjan
  let chiSo = 0; const idx = new Map(), low = new Map(), ngan = [], trong = new Set();
  const tham = v => {
    idx.set(v, chiSo); low.set(v, chiSo); chiSo++; ngan.push(v); trong.add(v);
    for (const w of canh.get(v) || []) {
      if (!idx.has(w)) { tham(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (trong.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
    }
    if (low.get(v) === idx.get(v)) {
      const tp = []; let w; do { w = ngan.pop(); trong.delete(w); tp.push(w); } while (w !== v);
      if (tp.length > 1) kq.vong.push(tp.sort());
    }
  };
  for (const v of canh.keys()) if (!idx.has(v)) tham(v);
}
for (const v of kq.vong) { kq.loi.push(v[0]); console.log('::error file=' + v[0] + '::Vòng phụ thuộc require: ' + v.join(' <-> ')); }

const soCanh = [...canh.values()].reduce((t, a) => t + a.length, 0);
console.log('Kiểm tra mã: ' + tatCa.length + ' file (maxLines ' + MAX_LINES + ', exclude ' + [...EXCLUDE].join(',') + ')');
console.log('  1. kích thước mã ứng dụng: ' + kq.canhBao.length + ' cảnh báo (không chặn)');
console.log('  2. vượt maxLines: ' + kq.dai.length + ' file' + (kq.dai.length ? ' — ' + kq.dai.map(x => x.file + ' (' + x.dong + (x.loi ? ', LỖI' : ', liệt kê') + ')').join('; ') : ''));
console.log('  3. vòng phụ thuộc: ' + kq.vong.length + ' (đồ thị ' + JS.length + ' file JS, ' + soCanh + ' cạnh require tương đối)');
const iJson = process.argv.indexOf('--json');
if (iJson > 0) fs.mkdirSync(path.dirname(path.resolve(process.argv[iJson + 1])), {recursive: true}), fs.writeFileSync(process.argv[iJson + 1], JSON.stringify({maxLines: MAX_LINES, files: tatCa.length, edges: soCanh, ...kq}, null, 1) + '\n');
if (process.argv.includes('--ngat') && (kq.canhBao.length || kq.loi.length || kq.dai.length)) process.exit(1);
if (process.argv.includes('--ngat-cau-truc') && kq.loi.length) process.exit(1);
