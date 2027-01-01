'use strict';
/* Rà mã 01/01/2027: xóa chủ rừng (xoaChuRong) và dọn dẹp chủ rừng (donDepChuRong) phải tôn trọng khóa chỉ đọc ở tầng lưu
 * như xoaLoRung: chủ rừng còn lô đã chốt thì bị chặn với mã LOCKED, không xóa lô, không xóa gói chốt. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const {Store} = require('../src/store');
const M = require('../src/model'), V = require('../src/vongdoi'), LK = require('../src/lienket');

const lo = (id, ma) => { const f = M.ensureForest({id, info: {maRung: ma, tenRung: 'Rừng ' + ma},
  nc: [{ten: 'A ' + ma, cccd: '049000000001', vaiTro: 'Tổ trưởng'}],
  dx: [{bienSo: '92C-1' + ma, cccd: '049000000077', chuXe: 'X', nguoiKy: 'Chủ xe'}],
  pc: [{soPhieu: ma + '-1', ngay: '01/11/2026', bienSo: '92C-1' + ma, kl: 10}]}); LK.chuanLo(f); return f; };
const chu = (id, ten, cccd, forests) => ({id, info: {ma: id.toUpperCase(), ten, cccd}, forests});

function moKho() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-xoa-chu-khoa-'));
  const s = new Store(path.join(dir, 'd.sqlite'));
  s.save({v: 2, rs: {o1: chu('o1', 'CHỦ 1', '049067000001', {f1: lo('f1', 'R1')}), o2: chu('o2', 'CHỦ 2', '049067000002', {f2: lo('f2', 'R2')})}});
  const db = s.load(); assert.ok(V.chot(db.rs.o1.forests.f1, 'KT', '2026-11-01T00:00:00Z', []).ok); s.save(db);
  return s;
}
const dem = (s, sql, ...a) => s.db.prepare(sql).get(...a).c;

test('xoaChuRong: chủ rừng có lô đã chốt bị chặn (LOCKED), lô và gói chốt còn nguyên', () => {
  const s = moKho();
  assert.equal(dem(s, 'SELECT COUNT(*) c FROM chot_goi'), 1);
  assert.throws(() => s.xoaChuRong('o1'), e => e.code === 'LOCKED');
  assert.equal(dem(s, "SELECT COUNT(*) c FROM forests WHERE id='f1'"), 1);
  assert.equal(dem(s, "SELECT COUNT(*) c FROM owners WHERE id='o1'"), 1);
  assert.equal(dem(s, 'SELECT COUNT(*) c FROM chot_goi'), 1);
  s.xoaChuRong('o2');   // chủ rừng không có lô chốt vẫn xóa được
  assert.equal(dem(s, "SELECT COUNT(*) c FROM owners WHERE id='o2'"), 0);
  s.close();
});

test('donDepChuRong: có một chủ rừng còn lô đã chốt thì không dọn gì cả (LOCKED)', () => {
  const s = moKho();
  assert.throws(() => s.donDepChuRong(['o2', 'o1']), e => e.code === 'LOCKED');
  assert.equal(dem(s, 'SELECT COUNT(*) c FROM owners'), 2);
  assert.equal(dem(s, 'SELECT COUNT(*) c FROM forests'), 2);
  assert.equal(dem(s, 'SELECT COUNT(*) c FROM chot_goi'), 1);
  assert.equal(s.donDepChuRong(['o2']).deleted, 1);
  s.close();
});
