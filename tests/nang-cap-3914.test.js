'use strict';
/* Bản 3.9.14: năm nâng cấp theo checklist FSC (QT-FSC-01) và nhu cầu dùng hằng ngày.
 *  - Mục đích sử dụng đất trên giấy tờ đất: rừng phòng hộ, tự nhiên, đặc dụng, khoanh nuôi → chặn mọi biểu mẫu; rừng phòng hộ là rừng trồng → đối chiếu;
 *  - Chủ rừng khai CMND 9 số: đối chiếu (vẫn hợp lệ khi nhập, quy tắc 18/11);
 *  - Checklist “Giấy tờ pháp lý đất/rừng” cần giấy chứng nhận QSDĐ hoặc giấy xác nhận, giấy “Khác” không thay được;
 *  - Việc cần làm: “Xem tất cả” và lọc theo mức thay cho dòng “… và N việc khác”;
 *  - Tải hồ sơ nhiều lô trong một file ZIP. */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const N = require('../src/nhaplieu'), K = require('../src/kiemtra');
const fnSrc = (src, name) => { const i = src.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };
const ma = v => N.rungCam(v).map(x => x.ma);

test('mục đích sử dụng đất: nhận ra rừng phòng hộ, tự nhiên, đặc dụng, khoanh nuôi, cả tên đầy đủ và ký hiệu viết tắt', () => {
  assert.deepStrictEqual(ma('Đất rừng phòng hộ'), ['phong-ho']);
  assert.deepStrictEqual(ma('RPH'), ['phong-ho']);
  assert.deepStrictEqual(ma('đất rừng đặc dụng (RDD)'), ['dac-dung']);
  assert.deepStrictEqual(ma('Rừng tự nhiên'), ['tu-nhien']);
  assert.deepStrictEqual(ma('RSN'), ['tu-nhien']);
  assert.deepStrictEqual(ma('R.Tn.P'), ['phong-ho', 'tu-nhien']);
  assert.deepStrictEqual(ma('khoanh nuôi bảo vệ'), ['khoanh-nuoi']);
});

test('mục đích sử dụng đất: rừng sản xuất, rừng trồng và chữ trùng một phần không bị coi là loại rừng bị loại', () => {
  ['Đất rừng sản xuất (RSX)', 'Rừng trồng sản xuất', 'Đất trồng rừng sản xuất', 'Thôn Phú Hộ', 'TN', '', null].forEach(v => assert.deepStrictEqual(N.rungCam(v), [], String(v)));
  assert.strictEqual(N.rungCam('Đất rừng phòng hộ là rừng trồng')[0].trong, true);
  assert.strictEqual(N.rungCam('RPH')[0].trong, false);
});

test('giấy tờ đất của lô: dòng ghi loại rừng bị loại, có giấy chứng nhận hoặc giấy xác nhận chưa, giấy chưa ghi mục đích', () => {
  const G = N.giayToDat([{loai: 'Khác', ten: 'Bản đồ'}, {loai: 'Giấy chứng nhận QSDĐ', so: 'BX 1', mucDich: 'RPH'}, {loai: 'Giấy xác nhận'}]);
  assert.strictEqual(G.coGiay, true);
  assert.deepStrictEqual(G.cam.map(x => [x.dong, x.giay, x.loai[0].ma]), [[2, 'Giấy chứng nhận QSDĐ số BX 1', 'phong-ho']]);
  assert.strictEqual(G.chuaGhiMucDich, 1);
  assert.strictEqual(N.giayToDat([{loai: 'Khác', ten: 'Hợp đồng giao khoán'}]).coGiay, false, 'giấy “Khác” không thay sổ đỏ');
  assert.strictEqual(N.giayToDat(null).coGiay, false);
  assert.strictEqual(N.giayToDat([{loai: 'Khác', ten: 'Quyết định giao đất rừng phòng hộ'}]).cam.length, 1, 'tên giấy cũng được đọc');
});

test('CMND 9 số: vẫn hợp lệ khi nhập, chỉ được nhận ra để đối chiếu', () => {
  assert.strictEqual(N.cccdHopLe('049067005'), true);
  assert.strictEqual(N.laCmnd('049 067 005'), true);
  assert.strictEqual(N.laCmnd('000049067005'), false);
  assert.strictEqual(N.laCmnd('12345'), false);
  assert.strictEqual(N.laCmnd(''), false);
});

test('nhóm mới: loại rừng bị loại chặn mọi biểu mẫu; phòng hộ trồng, giấy tờ đất, CMND chỉ đối chiếu', () => {
  assert.deepStrictEqual(K.bieuMauCuaNhom('Nguồn gốc đất: loại rừng không được khai thác'), K.TAT_CA);
  ['Rừng phòng hộ là rừng trồng', 'Giấy tờ đất', 'CMND chủ rừng'].forEach(t => { assert.ok(K.maNhom(t), t); assert.deepStrictEqual(K.bieuMauCuaNhom(t), [], t); });
  const kt = rd('ui/app/10-a-kiem-tra-xuat.js');
  assert.match(kt, /HAKNhapLieu\.giayToDat\(i\.giayTo\)/);
  assert.match(kt, /add\('chan', 'Nguồn gốc đất: loại rừng không được khai thác'/);
  assert.match(kt, /HAKNhapLieu\.laCmnd\(i\.cccd\)\) add\('doi', 'CMND chủ rừng'/);
});

test('ô mục đích sử dụng đất được vẽ và được lưu; phiếu thẩm định không in vào cột ghi chú (3.9.23)', () => {
  const ctx = {GIAY_LOAI: ['Giấy chứng nhận QSDĐ', 'Giấy xác nhận', 'Khác'], esc: s => String(s)};
  vm.createContext(ctx); vm.runInContext(fnSrc(rd('ui/app/10-c-o-thong-tin-rung.js'), 'giayRowHtml') + ';this.giayRowHtml = giayRowHtml;', ctx);
  assert.match(ctx.giayRowHtml({mucDich: 'RSX'}), /name="g_mucDich" value="RSX"/);
  assert.match(rd('ui/app/14-thao-tac.js'), /mucDich: v\('g_mucDich'\)/);
  assert.doesNotMatch(rd('src/noidunghopdong.js'), /Ghi trên giấy|DỮ LIỆU TRONG APP/);
});

test('checklist “Giấy tờ pháp lý đất/rừng” dùng giayToDat().coGiay', () => {
  assert.match(fnSrc(rd('ui/app/09-tong-quan-giao-dien.js'), 'checklistRung'), /add\(HAKNhapLieu\.giayToDat\(i\.giayTo\)\.coGiay, 'Giấy tờ pháp lý đất\/rừng'/);
});

const vclCtx = n => {
  const ds = Array.from({length: n}, (_, i) => ({muc: i % 3 === 0 ? 'chan' : i % 3 === 1 ? 'canh' : 'nhac', oid: 'o', fid: 'f' + i, ftab: 'dx', ma: 'R-' + i, text: 'việc ' + i}));
  const ctx = {HAKViecCanLam: {viecCanLam: () => ds}, db: {}, dmCu: () => ({}), esc: s => String(s)};
  vm.createContext(ctx);
  const src = rd('ui/app/26-viec-can-lam.js');
  vm.runInContext(src.replace('const VCL_TOI_DA', 'var VCL_TOI_DA').replace(', VCL = {', ';\nvar VCL = {') + ';this.viecCanLamBox = viecCanLamBox; this.VCL = VCL;', ctx);
  return ctx;
};
const dong = h => (h.match(/data-act="vclMo"/g) || []).length;

test('Việc cần làm: 12 dòng đầu và nút “Xem tất cả”, bấm thì hiện đủ, lọc theo mức', () => {
  const c = vclCtx(30);
  let h = c.viecCanLamBox([]);
  assert.strictEqual(dong(h), 12); assert.match(h, /data-act="vclHet">Xem tất cả \(30 việc\)/); assert.doesNotMatch(h, /việc khác/);
  c.VCL.het = true; h = c.viecCanLamBox([]);
  assert.strictEqual(dong(h), 30); assert.match(h, />Thu gọn</);
  c.VCL.het = false; c.VCL.muc = 'chan'; h = c.viecCanLamBox([]);
  assert.strictEqual(dong(h), 10); assert.doesNotMatch(h, /Xem tất cả/); assert.match(h, /data-muc="chan" aria-pressed="true"/); assert.match(h, /Bỏ lọc/);
  const c2 = vclCtx(5), h2 = c2.viecCanLamBox([]);
  assert.strictEqual(dong(h2), 5); assert.doesNotMatch(h2, /vclHet/);
  const ev = rd('ui/app/18-su-kien.js');
  assert.match(ev, /act === 'vclHet'\) \{ VCL\.het = !VCL\.het;/); assert.match(ev, /act === 'vclLoc'\)/);
});

test('tải hồ sơ nhiều lô: nút ở Tổng quan và ở kết quả cập nhật hợp đồng, mỗi lô một thư mục, bỏ lô chưa xuất được', () => {
  const src = rd('ui/app/08-in-ho-so-dot-2.js'), tai = fnSrc(src, 'taiNhieuLo');
  assert.match(rd('ui/app/09-tong-quan-giao-dien.js'), /data-act="tnlMo">Tải hồ sơ nhiều lô</);
  assert.match(rd('ui/app/18-su-kien.js'), /act === 'tnlMo'\) return tnlMo\(/);
  assert.match(rd('ui/app/17-g-hop-dong-hop-thoai.js'), /data-act="gsTaiLo">Tải hồ sơ ' \+ m\.daLuuKhoa\.length \+ ' lô vừa lưu/);
  assert.match(rd('ui/app/17-h-hop-dong-cap-nhat.js'), /m\.daLuuKhoa\.push\(x\.o \+ '\|' \+ x\.f\)/);
  assert.match(tai, /buildFiles\(rec, 'all'\)/); assert.match(tai, /filter\(y => !y\.biChan\)/);
  assert.match(tai, /if \(!x\.san\) \{ boQua\.push/);
  assert.match(tai, /finally \{\s*NAV\.cur = nav\.cur; NAV\.curF = nav\.curF;/, 'luôn trả lại lô đang mở');
  const tt = fnSrc(src, 'tnlTinhTrang');
  assert.match(tt, /stDirtyOf\(k\)/); assert.match(tt, /kindOk\(gate\(rec\)\)\.all/);
});
