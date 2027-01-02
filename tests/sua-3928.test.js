'use strict';
/* 3.9.28: thanh menu trên cùng hiện đủ mọi mục. Lỗi 3.9.27: thiếu chỗ thì menu cuộn ngang với thanh cuộn ẩn nên “Định mức” bị che một nửa,
 * “Cài đặt” nằm ngoài khung, nút Tìm tràn mép phải. Nay ui/app/37-thanh-tren-cung.js đo và gắn bậc gọn (hdrGon) rồi hai hàng (hdr2).
 * Kiểm bằng mắt / bấm thật ở scripts/e2e-menu-tren.js (Electron). */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const SHELL = rd('ui/app.src.html'), MOD = rd('ui/app/37-thanh-tren-cung.js');

/* DOM giả: bề rộng menu cần (can) so với chỗ có (co) theo lớp đang gắn trên thanh; gon = số px bậc hdrGon bớt được; hdr2 thì menu có cả hàng */
function chay(p) {
  p = Object.assign({gon: 0, hai: 2000, tenRong: 300, tenAn: false}, p);
  const lop = new Set();
  const classList = {add: (...a) => a.forEach(x => lop.add(x)), remove: (...a) => a.forEach(x => lop.delete(x)), contains: x => lop.has(x)};
  const rongCan = () => p.can - (lop.has('hdrGon') ? p.gon : 0), rongCo = () => (lop.has('hdr2') ? p.hai : p.co);
  const nav = {get scrollWidth() { return Math.max(rongCan(), rongCo()); }, get clientWidth() { return rongCo(); }};
  const ten = {getBoundingClientRect: () => ({width: lop.size ? 300 : p.tenRong})};
  const h = {classList, children: [], scrollWidth: 1000, clientWidth: 1000, querySelector: q => (q === '.nav' ? nav : q === '.brand h1' ? ten : null), get className() { return [...lop].join(' '); }};
  const nghe = {};
  const ctx = {document: {querySelector: q => (q === 'header.top' ? h : null), documentElement: {}, fonts: null}, window: {addEventListener: (e, f) => { nghe[e] = f; }},
    getComputedStyle: () => ({display: p.tenAn ? 'none' : 'block'}), MutationObserver: undefined};
  vm.runInNewContext(MOD + '\nthis.T = THANH_TREN;', ctx);
  return {lop: () => [...lop].sort(), nghe, T: ctx.T, p};
}

test('đủ chỗ: thanh giữ nguyên như cũ, không gắn lớp', () => {
  assert.deepEqual(chay({can: 700, co: 800}).lop(), []);
});
test('lỗi 3.9.27 (menu cần rộng hơn chỗ có): gắn hdrGon; gọn xong đủ chỗ thì dừng, không xuống hàng', () => {
  assert.deepEqual(chay({can: 760, co: 700, gon: 120}).lop(), ['hdrGon']);
});
test('gọn rồi vẫn thiếu chỗ: menu xuống hàng riêng (hdrGon + hdr2)', () => {
  assert.deepEqual(chay({can: 900, co: 600, gon: 120}).lop(), ['hdr2', 'hdrGon']);
});
test('tên phần mềm bị ép còn dưới 120 px cũng coi là chật; tên đang ẩn (700–950 px chỉ còn logo) thì không', () => {
  assert.deepEqual(chay({can: 500, co: 600, tenRong: 80}).lop(), ['hdrGon']);
  assert.deepEqual(chay({can: 500, co: 600, tenRong: 80, tenAn: true}).lop(), []);
});
test('đo lại khi đổi cỡ cửa sổ: rộng ra thì bỏ hết lớp, hẹp lại thì gắn lại', () => {
  const r = chay({can: 900, co: 600, gon: 120});
  assert.deepEqual(r.lop(), ['hdr2', 'hdrGon']);
  assert.equal(typeof r.nghe.resize, 'function');
  r.p.co = 1000; r.nghe.resize(); assert.deepEqual(r.lop(), []);
  r.p.co = 800; r.nghe.resize(); assert.deepEqual(r.lop(), ['hdrGon']);
  r.p.co = 600; r.T.canLai(); assert.deepEqual(r.lop(), ['hdr2', 'hdrGon']);
});
test('CSS: bậc gọn bỏ biểu tượng menu và chữ nút, giữ ô chọn nhanh bảng màu (e2e-skins chọn ở 1366 px); bậc hai hàng cho menu cả hàng, xuống dòng, không cuộn ẩn', () => {
  const khoi = SHELL.slice(SHELL.indexOf('/* 3.9.28: thanh trên cùng'), SHELL.indexOf('</style>'));
  assert.ok(khoi.length > 0, 'thiếu khối CSS 3.9.28 ở cuối <style>');
  assert.match(khoi, /header\.top\.hdrGon \.nav \.nb::before\{content:none!important\}/);
  assert.doesNotMatch(khoi, /skinQuick/);
  assert.match(khoi, /header\.top\.hdrGon \.hbChu\{display:none\}/);
  assert.match(khoi, /header\.top\.hdr2\{flex-wrap:wrap;/);
  assert.match(khoi, /header\.top\.hdr2 \.nav\{order:3;flex:1 1 100%;flex-wrap:wrap;[^}]*overflow:visible/);
});
test('nút Tối / Sao lưu / Tìm: chữ nằm trong span.hbChu (ẩn được khi chật), có tên cho trình đọc màn hình; đổi Sáng/Tối giữ span', () => {
  assert.match(SHELL, /id="themeBtn"[^>]*aria-label="[^"]+">🌙 <span class="hbChu">Tối<\/span><\/button>/);
  assert.match(SHELL, /id="quickBackupBtn"[^>]*aria-label="Sao lưu">💾 <span class="hbChu">Sao lưu<\/span><\/button>/);
  assert.match(SHELL, /id="tkBtn"[^>]*aria-label="Tìm">🔍 <span class="hbChu">Tìm<\/span><\/button>/);
  const ev = rd('ui/app/18-su-kien.js');
  assert.ok(ev.includes(`'☀ <span class="hbChu">Sáng</span>' : '🌙 <span class="hbChu">Tối</span>'`));
  assert.ok(!/b\.textContent = id === 'themeBtn'/.test(ev), 'setTheme không được ghi textContent lên themeBtn (mất span)');
});
test('module không theo dõi chính thanh trên cùng (tránh vòng lặp đổi lớp), chỉ các phần tử con và bảng màu / chế độ', () => {
  assert.match(MOD, /\[\.\.\.h\.children\]\.forEach\(el => ob\.observe\(el,/);
  assert.ok(!/ob\.observe\(h,/.test(MOD));
  assert.match(MOD, /attributeFilter: \['data-skin', 'data-theme'\]/);
});
test('e2e-menu-tren có trong danh sách bộ kiểm thử đầu-cuối', () => {
  assert.ok(/'e2e-menu-tren'/.test(rd('scripts/e2e-all.js')));
});
test('e2e-quet-man (rà bố cục mọi màn) có trong danh sách bộ kiểm thử đầu-cuối', () => {
  assert.ok(/'e2e-quet-man'/.test(rd('scripts/e2e-all.js')));
  const q = rd('scripts/e2e-quet-man.js');
  for (const loai of ['cuon-ngang', 'ngoai-khung', 'bi-cat', 'chong', 'bi-che', 'chu-bi-cat']) assert.ok(q.includes("'" + loai), 'thiếu loại lỗi ' + loai);
});
