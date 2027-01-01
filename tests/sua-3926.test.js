'use strict';
/* 3.9.26: ba lỗi còn sót sau đợt rà mã 01/01/2027.
 *  1. Sửa phiếu cân: xóa trống ô Khối lượng (tấn) mà không đổi ô kg thì giữ kg (normPC tự tính tấn = kg ÷ 1000); chỉ tính lại kg khi ô tấn có giá trị mới.
 *  2. Lô đã chốt/dừng: nút “Điền điểm tâm từ ranh giới” (gisTam) bị khóa như các nút ghi lô khác.
 *  3. Thẻ Bảng kê: ô chọn khổ giấy phiếu nhập kho nhận cả sự kiện change; ô nhập không tràn khung khi hẹp. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const HAKSo = require('../src/so'), K = require('../src/docphieucan'), Money = require('../src/money');
const app = f => fs.readFileSync(path.join(__dirname, '..', 'ui', 'app', f), 'utf8');
const trim = v => String(v == null ? '' : v).trim();
const cut = (file, from, end) => { const s = app(file), i = s.indexOf(from); assert.ok(i >= 0, 'không thấy ' + from); const j = s.indexOf(end, i + from.length); assert.ok(j > i, 'không thấy mốc sau ' + from); return s.slice(i, j); };
const pc = K.create({trim, pad2: n => (n < 10 ? '0' : '') + n, numSwap: s => s, fmtRaw: n => String(n), toDec: HAKSo.toDec, normDate: s => trim(s), HAKMoney: Money});

/* chạy đúng khối kg/tấn của stFinishRow (chép nguyên văn từ ui/app/11) rồi chuẩn hóa như khi lưu */
const khoi = cut('11-c-hop-thoai-dong.js', "  if (kind === 'pc' && stm.goc) {", '  const row = ST_NORM[kind](o);');
const sua = (goc, moi) => { const o = Object.assign({}, goc, moi); vm.runInNewContext(khoi, {kind: 'pc', stm: {goc}, o, trim, HAKSo}); return {o, r: pc.normPC(o)}; };
const goc = {soPhieu: 'P1', ngay: '05/10/2026', klKg: '25345', kl: '25.345'};

test('xóa trống ô tấn, giữ ô kg: giữ nguyên kg, tấn tự tính lại = kg ÷ 1000', () => {
  const {o, r} = sua(goc, {kl: ''});
  assert.equal(o.klKg, '25345', 'kg không bị xóa'); assert.equal(r.klKg, 25345); assert.equal(r.kl, 25.345);
  const x = sua(goc, {kl: '   '}); assert.equal(x.o.klKg, '25345'); assert.equal(x.r.kl, 25.345);
});
test('ô tấn có giá trị mới, kg giữ nguyên: kg tính lại theo tấn; chỉ đổi kg: tấn theo kg; không đổi gì: giữ cả hai', () => {
  let x = sua(goc, {kl: '26.5'}); assert.equal(x.o.klKg, '26500'); assert.deepEqual([x.r.klKg, x.r.kl], [26500, 26.5]);
  x = sua(goc, {klKg: '24000'}); assert.equal(x.o.kl, ''); assert.deepEqual([x.r.klKg, x.r.kl], [24000, 24]);
  x = sua(goc, {}); assert.deepEqual([x.o.klKg, x.o.kl], ['25345', '25.345']);
  x = sua(goc, {klKg: '24000', kl: '24'}); assert.deepEqual([x.o.klKg, x.o.kl], ['24000', '24'], 'sửa cả hai ô: giữ đúng hai số người dùng gõ');
});
test('lô đã chốt/dừng: gisTam nằm trong danh sách thao tác ghi bị khóa, trình xử lý kiểm khóa trước khi điền', () => {
  const k = app('24-chot-ho-so.js'), re = vm.runInNewContext(k.match(/^const ACT_GHI_LO = (\/.+\/);/m)[1]);
  assert.ok(re.test('gisTam'), 'gisTam bị chặn khi lô khóa'); assert.ok(!re.test('gisGeoLo') && !re.test('gisGeoAll'), 'tải GeoJSON chỉ đọc, vẫn dùng được');
  assert.match(app('34-mini-gis-ban-do.js'), /if \(act === 'gisTam'\) \{ if \(kiemKhoa\(\)\) return;/);
});
test('thẻ Bảng kê: ô chọn khổ giấy nhận cả input và change; ô tên hàng, kho nhập không tràn khung', () => {
  const s = app('36-bang-ke.js');
  const nghe = {}, doc = {addEventListener: (ev, fn) => { nghe[ev] = fn; }};
  const ctx = {document: doc, trim, bangKe: {pnkGiay: '240x279'}};
  vm.runInNewContext(s.slice(s.indexOf('const BK_O'), s.indexOf('async function bangKeTai')).replace(/^const /gm, 'var '), ctx);
  assert.ok(nghe.input && nghe.change, 'có cả input và change');
  nghe.change({target: {id: 'pnkGiay', value: '210x297'}}); assert.equal(ctx.bangKe.pnkGiay, '210x297');
  nghe.input({target: {id: 'pnkKho', value: ' Kho A '}}); assert.equal(ctx.bangKe.pnkKho, 'Kho A');
  assert.match(s, /style="width:' \+ rong \+ ';max-width:100%;box-sizing:border-box"/);
  for (const id of ['bkTenHang', 'pnkKho']) assert.match(s, new RegExp("o\\('" + id + "'"), id + ' dùng ô nhập có max-width');
});
