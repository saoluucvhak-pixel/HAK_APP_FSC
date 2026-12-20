'use strict';
/* Gói sửa 3.9.9: nút BM-02 khi một đội lỗi, BM-02 cho đội chỉ có Tổ trưởng, cờ sao lưu phiếu cân Sheets vào bản nháp, bộ lọc in phiếu cân theo lô
 * (không đọc lại DB mỗi lần vẽ), tổng hợp chủ rừng / người ở lô một đội, nơi lập mặc định của bản in trọn bộ, bản chuẩn in ấn. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const K = require('../src/kiemtra');
const T = require('../src/tonghop');

/* bmPham + bmConDuoc lấy NGUYÊN VĂN từ ui/app/10-a-kiem-tra-xuat.js, chạy với HAKKiemTra thật */
function bmConDuocTuNguon(rec) {
  const src = rd('ui/app/10-a-kiem-tra-xuat.js');
  const a = src.indexOf('function bmPham('), b = src.indexOf('\n', src.indexOf('const bmConDuoc ='));
  assert.ok(a >= 0 && b > a, 'tìm được bmPham và bmConDuoc trong 10-a');
  const ctx = {HAKKiemTra: K, trim: s => String(s == null ? '' : s).trim(),
    doiOf: r => ({multi: r.doi.length > 1, doi: r.doi}), groupsDX: () => []};
  vm.runInNewContext(src.slice(a, b) + '\nthis.bmConDuoc = bmConDuoc;', ctx);
  return (kt, code) => ctx.bmConDuoc(rec, kt, code);
}

test('BM-02 (BHLĐ) xuất theo từng đội: một đội lỗi không khóa nút BM-02 của cả lô', () => {
  assert.ok(K.BM_THEO.doi.includes('02'), 'BM_THEO.doi có 02');
  assert.ok(K.BM_THEO.doi.every(c => K.KHAI_THAC.includes(c)), 'BM_THEO.doi chỉ gồm biểu mẫu khai thác');
  const rec = {doi: [{id: 'd1', ten: 'Đội 1'}, {id: 'd2', ten: 'Đội 2'}]};
  const conDuoc = bmConDuocTuNguon(rec);
  const loiDoi2 = {chan: [{muc: K.MUC.CHAN, bieuMau: ['01', '02', '05'], doiTuong: {loai: 'doi', ten: 'Đội 2'}}]};
  assert.equal(conDuoc(loiDoi2, '02'), true, 'Đội 1 còn xuất được BM-02');
  assert.equal(conDuoc(loiDoi2, '01'), true);
  const loiCaHai = {chan: [{muc: K.MUC.CHAN, bieuMau: ['02'], doiTuong: {loai: 'doi', ten: 'Đội 1'}}, {muc: K.MUC.CHAN, bieuMau: ['02'], doiTuong: {loai: 'doi', ten: 'Đội 2'}}]};
  assert.equal(conDuoc(loiCaHai, '02'), false, 'cả hai đội lỗi thì nút BM-02 khóa');
  const loiCaLo = {chan: [{muc: K.MUC.CHAN, bieuMau: ['02'], doiTuong: {loai: 'lo'}}]};
  assert.equal(conDuoc(loiCaLo, '02'), false, 'lỗi của cả lô vẫn khóa BM-02');
  // lô một đội: đối tượng xuất là cả lô, đội lỗi thì khóa như trước
  const motDoi = bmConDuocTuNguon({doi: [{id: 'd1', ten: 'Đội 1'}]});
  assert.equal(motDoi({chan: [{muc: K.MUC.CHAN, bieuMau: ['02'], doiTuong: {loai: 'doi', ten: 'Đội 1'}}]}, '02'), false);
});

test('BM-02: đội chỉ có Tổ trưởng (không có thành viên) vẫn xuất BM-02 như src/bieumau.js (cap: doi)', () => {
  const src = rd('ui/app/07-mau-in-bo-sung-gom-tep.js');
  const dong02 = src.split('\n').filter(l => l.includes("perDoi('02_BHLD'"));
  assert.equal(dong02.length, 1);
  assert.doesNotMatch(dong02[0], /skip|members/, 'BM-02 không còn bỏ qua đội không có thành viên');
  assert.match(dong02[0], /perDoi\('02_BHLD', '02_BHLD', docBHLD\);/);
  const bm = rd('src/bieumau.js');
  assert.match(bm, /'02'[^\n]*cap:\s*'doi'|cap:\s*'doi'[^\n]*'02'/, 'bieumau.js khai BM-02 theo đội');
});

test('nạp phiếu cân Sheets vào bản nháp luôn đặt cờ sao lưu, cờ giữ tới khi lưu bản nháp', () => {
  const src = rd('ui/app/17-e-ghi-vao-ho-so.js');
  assert.match(src, /if \(napPhieu\) \{ stages\[napPhieu\.key\] = napPhieu\.stage; loCanSaoLuuSheets\.add\(f\.id\); \}/);
  assert.match(src, /if \(!napPhieu && !stages\[stKeyOf\(o\.id, f\.id\)\]\) loCanSaoLuuSheets\.delete\(f\.id\)/, 'lưu thẳng chỉ xóa cờ khi không còn bản nháp của lô');
  const luu = rd('ui/app/11-d-luu-ban-nhap.js');
  assert.ok(luu.indexOf('saoLuuTruocKhiLuuLo') >= 0 && luu.indexOf('saoLuuTruocKhiLuuLo') < luu.indexOf('loCanSaoLuuSheets.delete'), 'sao lưu chạy trước khi xóa cờ');
});

test('in phiếu cân: bộ lọc gắn với lô (fid), bản đã lưu chỉ đọc lại khi dữ liệu đã lưu đổi', () => {
  const q = rd('ui/app/13-quy-trinh-ho-so.js'), e = rd('ui/app/18-su-kien.js');
  assert.match(q, /pcInLoc\.fid !== NAV\.curF\) pcInLoc = null/, 'đổi lô thì bỏ bộ lọc cũ');
  assert.match(q, /\[NAV\.cur, NAV\.curF, daLuuLan, dbEpoch\]\.join\('\|'\)/, 'khóa nhớ đệm theo lô, lần lưu và epoch DB');
  assert.equal((q.match(/HB\?\.loadSync\(\)/g) || []).length, 1, 'chỉ một chỗ gọi loadSync, nằm trong hàm nhớ đệm');
  assert.match(e, /pcInLoc = \{fid: NAV\.curF, hd:/);
  assert.match(e, /\{fid: NAV\.curF\}\)/);
  assert.match(rd('ui/app/02-luu-tru-trang-thai.js'), /if \(r && r\.ok\) daLuuLan\+\+;/);
});

/* ---------- tổng hợp ---------- */
const nguoiDm = [{ngayCapNhat: '01/10/2026', cccd: '049085007001', ten: 'AN', diaChi: 'Quế Sơn', viTri: 'Công nhân cưa'}];
const dbLo = forests => ({rs: {o1: {id: 'o1', info: {ten: 'CHỦ A'}, forests}}, dmLaoDong: nguoiDm});
const lo = (id, doi, ncDoi, pc, info) => ({id, info: Object.assign({maRung: id.toUpperCase()}, info || {}), doi, hdvc: [], dx: [], pc,
  nc: [{ten: 'AN', cccd: '049085007001', vaiTro: 'Công nhân', chucDanh: 'Công nhân cưa', doiId: ncDoi}]});

test('tổng hợp người: lô một đội tính cả phiếu chưa gán doiId; lô nhiều đội chỉ phiếu của đúng đội', () => {
  const pc = [{soPhieu: '1', kl: 10}, {soPhieu: '2', kl: 5, doiId: 'd1'}];
  let r = T.nguoi(dbLo({f1: lo('f1', [{id: 'd1', ten: 'Đội 1'}], 'd1', pc)}), '049085007001').muc[2].dong[0];
  assert.equal(r[2], 'Đội 1'); assert.equal(r[7], 2); assert.equal(r[8], 15);
  r = T.nguoi(dbLo({f1: lo('f1', [{id: 'd1', ten: 'Đội 1'}], '', pc)}), '049085007001').muc[2].dong[0];
  assert.equal(r[2], 'Đội 1', 'người chưa gán đội ở lô một đội thuộc đội duy nhất'); assert.equal(r[7], 2); assert.equal(r[8], 15);
  r = T.nguoi(dbLo({f1: lo('f1', [], '', pc)}), '049085007001').muc[2].dong[0];
  assert.equal(r[7], 2, 'lô chưa tách đội: mọi phiếu của lô');
  const pc2 = [{soPhieu: '1', kl: 10}, {soPhieu: '2', kl: 5, doiId: 'd1'}, {soPhieu: '3', kl: 7, doiId: 'd2'}];
  r = T.nguoi(dbLo({f1: lo('f1', [{id: 'd1', ten: 'Đội 1'}, {id: 'd2', ten: 'Đội 2'}], 'd2', pc2)}), '049085007001').muc[2].dong[0];
  assert.equal(r[2], 'Đội 2'); assert.equal(r[7], 1); assert.equal(r[8], 7);
  r = T.nguoi(dbLo({f1: lo('f1', [{id: 'd1', ten: 'Đội 1'}, {id: 'd2', ten: 'Đội 2'}], '', pc2)}), '049085007001').muc[2].dong[0];
  assert.equal(r[7], 0, 'lô nhiều đội, người chưa gán đội: không tính phiếu');
});

test('tổng hợp chủ rừng: thực tế lấy khối lượng nhập tay của hồ sơ cũ (klHoSoCu) nếu có, ghi chú khi khác phiếu cân', () => {
  const c = T.chuRung(dbLo({f1: lo('f1', [], '', [{soPhieu: '1', kl: 10}], {klHoSoCu: 30.25}), f2: lo('f2', [], '', [{soPhieu: '1', kl: 4}], {klHoSoCu: 0})}), 'o1');
  assert.equal(c.muc[0].dong[0][4], 30.25); assert.equal(c.muc[0].dong[0][5], 1);
  assert.equal(c.muc[0].dong[1][4], 4, 'klHoSoCu = 0 → tổng phiếu cân');
  assert.equal(c.ghiChu.length, 1); assert.match(c.ghiChu[0], /F1.*30\.25.*10/);
});

test('in trọn bộ PDF: nơi lập mặc định theo noiLapHienTai(), không còn "Quảng Nam" cố định', () => {
  const src = rd('ui/app/33-in-tron-bo-pdf.js');
  assert.doesNotMatch(src, /'Quảng Nam'/);
  assert.equal((src.match(/noiLapHienTai\(\)\) \|\| 'Đà Nẵng'/g) || []).length, 2);
  assert.match(rd('ui/app/05-docx-che-do-in.js'), /const noiLapHienTai = /);
});

test('bản chuẩn in ấn: mục lục khớp số tệp; lô nhiều đội tách ĐỦ biểu mẫu BM_THEO.doi (có BM-02) thành cùng các tệp đội', () => {
  const chuan = JSON.parse(rd('tests/fixtures/ban-in-chuan.json')), lots = {};
  Object.keys(chuan).forEach(k => { const [l, ...r] = k.split('/'); (lots[l] = lots[l] || []).push(r.join('/')); });
  assert.deepEqual(Object.keys(lots).sort(), ['cu', 'ha', 'hai', 'haiKl', 'moi', 'moi2', 'tan', 'truc']);
  for (const [l, files] of Object.entries(lots)) {
    const ml = chuan[l + '/00_Muc_luc.docx'];
    assert.ok(ml, l + ': có mục lục');
    assert.equal(Number(/^(\d+)x/.exec(ml.bang[0])[1]), files.length, l + ': số dòng mục lục = số tệp');
    assert.match(ml.dau[2], new RegExp('· ' + (files.length - 1) + ' biểu mẫu ·'), l + ': số biểu mẫu trên mục lục');
    const thuMuc = c => files.filter(n => n.startsWith(c + '_') && n.includes('/')).map(n => n.split('/')[1]).sort();
    const doiFiles = thuMuc('06');   // BM-06 (danh sách đội) có ở mọi lô
    assert.equal(files.filter(n => n.startsWith('02_')).length, Math.max(1, doiFiles.length), l + ': BM-02 một tệp cho mỗi đội');
    for (const c of K.BM_THEO.doi) {
      if (doiFiles.length) assert.deepEqual(thuMuc(c), doiFiles, l + ': BM-' + c + ' tách theo đội giống BM-01');
      else assert.ok(files.filter(n => n.startsWith(c + '_')).length <= 1, l + ': lô một đội, BM-' + c + ' nhiều nhất một tệp');
    }
  }
});

/* ---------- bổ sung trước khi phát hành 3.9.9 ---------- */
test('trang tổng hợp hiện ghi chú (ví dụ klHoSoCu khác phiếu cân) dưới các bảng; không có ghi chú thì không thêm khối', () => {
  const src = rd('ui/app/25-tong-hop.js');
  const thVe = src.slice(src.indexOf('function thVe()'), src.indexOf('\n}\n', src.indexOf('function thVe()')) + 3);
  const ve = thOn => {
    const box = {innerHTML: '', querySelector: () => ({addEventListener() {}})};
    const ctx = {thOn, thDong() {}, document: {getElementById: () => box},
      esc: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')};
    vm.runInNewContext(thVe + 'thVe();', ctx);
    return box.innerHTML;
  };
  const c = T.chuRung(dbLo({f1: lo('f1', [], '', [{soPhieu: '1', kl: 10}], {klHoSoCu: 30.25})}), 'o1');
  const html = ve(c);
  assert.match(html, /data-thghichu="1"/);
  assert.match(html, /<li>Lô F1: thực tế lấy khối lượng nhập tay của hồ sơ cũ 30\.25 tấn \(phiếu cân 10 tấn\)\.<\/li>/);
  assert.ok(html.indexOf('data-thghichu') > html.lastIndexOf('</table>'), 'ghi chú nằm dưới bảng');
  assert.doesNotMatch(ve(Object.assign({}, c, {ghiChu: []})), /data-thghichu/);
  assert.doesNotMatch(ve(Object.assign({}, c, {ghiChu: undefined})), /data-thghichu/);
  assert.match(ve(Object.assign({}, c, {ghiChu: ['<img src=x onerror=1>']})), /<li>&lt;img src=x onerror=1&gt;<\/li>/, 'ghi chú được thoát HTML');
});

test('khôi phục riêng từng lô tăng daLuuLan để in phiếu cân đọc lại bản vừa khôi phục; thiếu biến thì không lỗi', () => {
  const ui = rd('ui/app/29-kho-sao-luu.js'), HAKDelta = require('../src/delta');
  const doan = ui.slice(ui.indexOf('function dbCapNhatKhoiPhucRieng'), ui.indexOf('/* 3.0 + phiếu'));
  const lo2 = (id, tenRung) => ({id, info: {tenRung}}), chu = forests => ({v: 2, rs: {o: {id: 'o', forests}}, congTy: {}});
  const chay = extra => {
    const db = chu({a: lo2('a', 'Nháp A'), b: lo2('b', 'Nháp B')}), dbCu = chu({a: lo2('a', 'A cũ'), b: lo2('b', 'B cũ')}), dbMoi = chu({a: lo2('a', 'A khôi phục'), b: lo2('b', 'B khôi phục')});
    const ctx = Object.assign({db, dbMoi, dbCu, dbInfo: {rev: 'cu'}, HAKDelta, stages: {}, loDirty: new Set(), loMoi: new Set(), chuNhap: new Map(), loCanSaoLuuSheets: new Set(),
      loSaveIssue: null, aliasHoan() {}, doiDuLieu() {}, nhapTamGhi() {}, stKeyOf: (o, f) => o + '|' + f}, extra);
    vm.runInNewContext(doan + 'dbCapNhatKhoiPhucRieng({dich: {ownerId: "o", forestIds: ["a", "b"]}, dbMoi, dbCu, rev: "moi"});', ctx);
    return ctx;
  };
  const ctx = chay({daLuuLan: 5});
  assert.ok(ctx.daLuuLan > 5, 'daLuuLan tăng sau khôi phục');
  assert.equal(ctx.db.rs.o.forests.a.info.tenRung, 'A khôi phục');
  assert.doesNotThrow(() => chay({}), 'không có daLuuLan (kiểm thử khác) vẫn chạy');
  assert.match(doan, /if \(typeof daLuuLan === 'number'\) daLuuLan\+\+;/);
  // khóa nhớ đệm của bản đã lưu trong 13 có daLuuLan nên đổi khóa → đọc lại
  assert.match(rd('ui/app/13-quy-trinh-ho-so.js'), /\[NAV\.cur, NAV\.curF, daLuuLan, dbEpoch\]/);
});
