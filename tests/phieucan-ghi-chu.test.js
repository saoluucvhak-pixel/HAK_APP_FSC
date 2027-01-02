'use strict';
/* 3.9.25: In phiếu cân có lựa chọn in chi tiết ghi chú của từng phiếu, mặc định không in.
 * Chạy đúng mã của công cụ renderer/PhieuCan.html (bản nhúng, src/phieucan.js embeddedHtml) trong vm với DOM giả tối thiểu,
 * nạp phiếu như màn In phiếu cân rồi đọc dòng “Ghi chú” của từng phiếu trong bản xem trước. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const PC = require('../src/phieucan');

function congCuNhung() {
  const html = PC.embeddedHtml(rd('renderer/PhieuCan.html'));
  const i = html.indexOf('<script>\nconst TPL='), j = html.indexOf('</script>', i);
  assert.ok(i > 0 && j > i, 'tìm thấy khối mã của công cụ');
  const el = id => ({id, value: '', innerHTML: '', textContent: '', style: {}, dataset: {}, checked: false, disabled: false, options: [],
    classList: {add() {}, remove() {}, toggle() {}, contains: () => false}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, removeAttribute() {}, getAttribute: () => null,
    querySelector: () => el('q'), querySelectorAll: () => [], appendChild: c => c, append() {}, replaceChildren() {}, remove() {}, closest: () => null, focus() {}, click() {},
    scrollIntoView() {}, getBoundingClientRect: () => ({width: 0, height: 0}), scrollWidth: 0, clientWidth: 0, parentElement: null});
  const macDinh = {perPage: '2D', soCol: 'so', showPrice: '1', color: '#000', lbl1: 'Liên 1', lbl2: 'Liên 2', printNo: '1', priceCol: 'ag', goods: 'Keo', note: '', weigher: '', paper: '240x279', place: 'Đà Nẵng'};
  const els = {};
  const document = {getElementById: id => els[id] || (els[id] = Object.assign(el(id), macDinh[id] != null ? {value: macDinh[id]} : {})),
    querySelector: () => el('q'), querySelectorAll: () => [], createElement: t => el(t), documentElement: {dataset: {}, setAttribute() {}, removeAttribute() {}}, head: {append() {}}, body: el('body'), addEventListener() {}};
  const ctx = {document, console, localStorage: {getItem: () => null, setItem() {}, removeItem() {}}, setTimeout, clearTimeout, requestAnimationFrame: f => f(),
    matchMedia: () => ({matches: false, addEventListener() {}}), navigator: {}, location: {search: '?nhung=1'}, addEventListener() {}, getComputedStyle: () => ({}),
    Event: class {}, DataTransfer: class {}, File: class {}, XLSX: {}};
  ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(html.slice(i + 8, j), ctx);
  const nap = (data, opts) => { assert.equal(vm.runInContext(PC.injectEmbedded(data, {}, false, opts), ctx), true); return els.render.innerHTML; };
  return {nap, els};
}
const dongGhiChu = h => [...h.matchAll(/>Ghi chú<\/span><span[^>]*>: ([^<]*)<\/span>/g)].map(m => m[1]);
const REC = {info: {ten: 'CHỦ', diaDiem: 'Thôn A'}, pc: [
  {soPhieu: 'PA1', ngay: '05/10/2026', gioCan1: '08:00', gioCan2: '09:00', bienSo: '92C-1', can1: 40000, can2: 15000, klKg: 25000, ghiChu: '  Xe chở <gỗ>\n keo  '},
  {soPhieu: 'PA2', ngay: '05/10/2026', gioCan1: '10:00', gioCan2: '11:00', bienSo: '92C-2', can1: 30000, can2: 15000, klKg: 15000}]};

test('bảng nạp có cột cuối “Ghi chú” là ghi chú riêng của phiếu (gọn một dòng); công cụ gốc không đọc cột này', () => {
  assert.equal(PC.HEAD[PC.HEAD.length - 1], 'Ghi chú');
  const a = PC.aoa(REC);
  assert.equal(a[1][14], 'Xe chở <gỗ> keo'); assert.equal(a[2][14], '');
  assert.ok(!/ghi chu/.test(/KEYS=\{[^}]*\}/.exec(rd('renderer/PhieuCan.html'))[0]));
});

test('mặc định không in ghi chú riêng: phiếu in y như công cụ gốc; chọn thì in ghi chú chung và ghi chú của phiếu', () => {
  const {nap, els} = congCuNhung(), data = PC.aoa(REC);
  assert.deepEqual(dongGhiChu(nap(data)), ['', '']);                          // không truyền lựa chọn: không in
  const goc = nap(data, {ghiChu: false});
  assert.deepEqual(dongGhiChu(goc), ['', '']);
  assert.ok(!goc.includes('data-hak-ghichu'));
  assert.deepEqual(dongGhiChu(nap(data, {ghiChu: true})), ['Xe chở &lt;gỗ&gt; keo', '']);   // có thoát ký tự HTML
  els.note.value = 'Hàng FSC';
  assert.deepEqual(dongGhiChu(nap(data, {ghiChu: true})), ['Hàng FSC; Xe chở &lt;gỗ&gt; keo', 'Hàng FSC']);
  assert.deepEqual(dongGhiChu(nap(data, {ghiChu: false})), ['Hàng FSC', 'Hàng FSC']);       // bỏ chọn lại: như gốc
  els.note.value = '';
  assert.equal(nap(data, {ghiChu: false}), goc);
  assert.deepEqual(dongGhiChu(nap(data, {ghiChu: 'có'})), ['', '']);          // chỉ true mới bật
});

test('màn In phiếu cân có ô chọn, mặc định bỏ chọn; lựa chọn đi qua preload và kênh phieucan:nhung', () => {
  const ui = rd('ui/app/13-quy-trinh-ho-so.js');
  assert.ok(ui.includes('name="gc" value="1"\' + (pcInGhiChu ? \' checked\' : \'\')'));
  assert.ok(ui.includes("pcInGhiChu = loc.gc === '1';"));
  assert.ok(ui.includes('{ghiChu: pcInGhiChu}'));
  assert.ok(rd('ui/app/18-su-kien.js').includes("pcInLoc = {fid: NAV.curF, hd: el.dataset.hd || ''};"));   // mở màn in: bộ lọc mới, không giữ lựa chọn cũ
  assert.ok(rd('src/preload.js').includes("ipcRenderer.invoke('phieucan:nhung', rows, company, dark, {ghiChu: !!(opts && opts.ghiChu === true)})"));
  assert.ok(rd('src/ipc/print-ipc.js').includes('dark === true, {ghiChu: !!(opts && opts.ghiChu === true)})'));
});

test('3.9.29: ghi chú có ký tự $ (“$&”, “$\'”, “$1”) in đúng nguyên văn, không bị String.replace hiểu là mẫu thay', () => {
  const {nap} = congCuNhung();
  const rec = {info: REC.info, pc: [Object.assign({}, REC.pc[0], {ghiChu: "Giá $& còn $' và $1 $$"})]};
  assert.deepEqual(dongGhiChu(nap(PC.aoa(rec), {ghiChu: true})), ["Giá $&amp; còn $' và $1 $$"]);
});
test('3.9.29: “Nơi lập” trên phiếu thoát ký tự HTML (gõ thẻ vào ô Nơi lập không chèn được vào bản in)', () => {
  const {nap, els} = congCuNhung();
  els.place.value = 'Quế Sơn <b>x</b>';
  const h = nap(PC.aoa(REC));
  assert.ok(h.includes('Quế Sơn &lt;b&gt;x&lt;/b&gt;, ngày'), 'dòng nơi lập đã thoát ký tự');
  assert.ok(!h.includes('<b>x</b>'));
});
