'use strict';
/* TC-40 — trường khóa theo giấy phép (công ty gắn bằng ganVaoStore): mọi đường lưu thông thường đồng bộ theo giấy phép + ghi kiểm toán (Store.auditKhoa). */
const test = require('node:test'), assert = require('node:assert/strict');
const CT = require('../src/congtygp'), D = require('../src/delta');
const {Store} = require('../src/store');
const GP = CT.docCauHinh({TenCty: 'CÔNG TY THỬ', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: '0901234567'});
const moi = () => { const s = new Store(':memory:'); CT.ganVaoStore(s, GP); return s; };
const gp = s => s.load().congTy.gp4001234567;

test('TC-40 save toàn bộ: đổi tên/địa chỉ/MST/SĐT/danh sách khóa → giữ giá trị giấy phép; trường không khóa vẫn lưu; có kiểm toán', () => {
  const s = moi(), d = s.load();
  Object.assign(d.congTy.gp4001234567, {ten: 'X', diaChi: 'Y', mst: '0309999999', sdt: '1', giayPhep: [], nguoiDaiDien: 'Ông A'});
  s.save(d);
  const c = gp(s);
  assert.deepEqual([c.ten, c.diaChi, c.mst, c.sdt], ['CÔNG TY THỬ', 'Quảng Nam', '4001234567', '0901234567']);
  assert.deepEqual(c.giayPhep, ['ten', 'diaChi', 'mst', 'sdt']); assert.equal(c.nguoiDaiDien, 'Ông A');
  assert.equal(s.db.prepare('SELECT mst FROM companies WHERE id=?').get('gp4001234567').mst, '4001234567', 'cột mst trong SQL cũng giữ');
  assert.equal(s.auditKhoa.length, 1); assert.deepEqual(s.auditKhoa[0].truong, ['ten', 'diaChi', 'mst', 'sdt', 'giayPhep']);
  assert.equal(JSON.parse(s.db.prepare('SELECT value FROM meta WHERE key=?').get(CT.KEY).value).mst, '4001234567', 'MST gốc không đổi');
});

test('TC-40 saveDelta: sửa trường khóa theo phần thay đổi cũng bị đồng bộ; xóa công ty theo giấy phép (c:del) giữ dòng', () => {
  const s = moi(), a = s.load(), snap = D.snapshot(a);
  a.congTy.gp4001234567.mst = '0309999999'; a.congTy.gp4001234567.email = 'a@b.c';
  const sn2 = D.snapshot(a), d = D.diff(snap, sn2); d.rev = s.rev; d.sideD = D.diffSide(snap.side, sn2.side); d.counts = sn2.counts;
  s.saveDelta(d);
  assert.equal(gp(s).mst, '4001234567'); assert.equal(gp(s).email, 'a@b.c');
  const b = s.load(), sb = D.snapshot(b); delete b.congTy.gp4001234567;
  const sb2 = D.snapshot(b), d2 = D.diff(sb, sb2); d2.rev = s.rev; d2.sideD = D.diffSide(sb.side, sb2.side); d2.counts = sb2.counts;
  s.saveDelta(d2);
  assert.ok(gp(s), 'công ty theo giấy phép vẫn còn');
  assert.ok(s.auditKhoa.some(x => x.hanhDong === 'giu-cong-ty'));
});

test('TC-40 nhập/khôi phục toàn bộ (replace) với công ty sửa tay hoặc thiếu: giữ đúng giấy phép, dữ liệu hồ sơ vẫn nhập', () => {
  const s = moi();
  s.applyImport({v: 2, congTy: {gp4001234567: {id: 'gp4001234567', ten: 'SAI', mst: '4001234567'}}, rs: {o1: {id: 'o1', info: {ten: 'CHỦ'}, forests: {}}}}, 'replace');
  assert.equal(gp(s).ten, 'CÔNG TY THỬ'); assert.equal(gp(s).diaChi, 'Quảng Nam'); assert.ok(s.load().rs.o1);
  s.applyImport({v: 2, rs: {}}, 'replace');
  assert.ok(gp(s), 'bản sao lưu không có công ty: công ty theo giấy phép vẫn giữ');
});

test('TC-40 đối chứng: công ty KHÔNG theo giấy phép (đối tác) sửa/xóa tự do; ganVaoStore vẫn cập nhật được công ty giấy phép', () => {
  const s = moi(), d = s.load(); d.congTy.k2 = {id: 'k2', ten: 'ĐỐI TÁC', mst: '0309999999', diaChi: 'x', diaChiGiao: []}; s.save(d);
  const e = s.load(); e.congTy.k2.ten = 'ĐỐI TÁC SỬA'; s.save(e); assert.equal(s.load().congTy.k2.ten, 'ĐỐI TÁC SỬA');
  const f = s.load(); delete f.congTy.k2; s.save(f); assert.equal(s.load().congTy.k2, undefined);
  assert.equal((s.auditKhoa || []).length, 0);
  CT.ganVaoStore(s, CT.docCauHinh({TenCty: 'TÊN MỚI THEO GIẤY PHÉP', DiaChi: 'Đà Nẵng', MST: '4001234567', SDT: '0901234567'}));
  assert.equal(gp(s).ten, 'TÊN MỚI THEO GIẤY PHÉP');
});
