'use strict';
/* FSC-05 — truy vấn BẢN GHI MỒ CÔI tổng quát trên CSDL SQLite thật sau MỌI thao tác ghi của Store
 * (save, saveDelta, chốt lô, xoaLoRung, xoaChuRong, donDepChuRong, applyImport skip/overwrite/both/replace, applyLot, đóng/mở lại, nâng cấp CSDL cũ v1.4).
 * Mồ côi = (1) PRAGMA foreign_key_check có dòng; (2) lô trỏ chủ rừng không có; (3) gói chốt (chot_goi) của lô không còn;
 * (4) dòng tra cứu trỏ bộ tra cứu không có; (5) liên kết trong lô sai (src/quanhe.js: thành viên-đội, xe-hợp đồng, phiếu-xe-hợp đồng);
 * (6) số chủ/lô đọc qua Store.load() khác số dòng SQL. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const {Store} = require('../src/store');
const M = require('../src/model'), V = require('../src/vongdoi'), D = require('../src/delta'), LK = require('../src/lienket'), QH = require('../src/quanhe'), LoRung = require('../src/lorung');

const thuMuc = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hak-fsc05-'));
const lo = (id, ma) => { const f = M.ensureForest({id, info: {maRung: ma, tenRung: 'Rừng ' + ma},
  nc: [{ten: 'A ' + ma, cccd: '049000000001', vaiTro: 'Tổ trưởng'}, {ten: 'B ' + ma, cccd: '049000000002'}],
  dx: [{bienSo: '92C-1' + ma, cccd: '049000000077', chuXe: 'X', nguoiKy: 'Chủ xe'}],
  pc: [{soPhieu: ma + '-1', ngay: '01/11/2026', bienSo: '92C-1' + ma, kl: 10}, {soPhieu: ma + '-2', ngay: '02/11/2026', bienSo: '92C-1' + ma, kl: 12}]}); LK.chuanLo(f); return f; };
const chu = (id, ten, cccd, forests) => ({id, info: {ma: id.toUpperCase(), ten, cccd}, forests});

function moCoi(s) {
  const q = sql => s.db.prepare(sql).all(), co = t => !!s.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t), loi = [];
  q('PRAGMA foreign_key_check').forEach(r => loi.push('FK ' + JSON.stringify(r)));
  q('SELECT id, owner_id FROM forests WHERE owner_id NOT IN (SELECT id FROM owners)').forEach(r => loi.push('lô ' + r.id + ' trỏ chủ ' + r.owner_id + ' không có'));
  if (co('chot_goi')) q('SELECT DISTINCT forest_id FROM chot_goi WHERE forest_id NOT IN (SELECT id FROM forests)').forEach(r => loi.push('gói chốt của lô ' + r.forest_id + ' không còn'));
  if (co('lookup_rows')) q('SELECT DISTINCT set_id FROM lookup_rows WHERE set_id NOT IN (SELECT id FROM lookup_sets)').forEach(r => loi.push('dòng tra cứu trỏ bộ ' + r.set_id + ' không có'));
  const db = s.load(); let nO = 0, nF = 0;
  Object.values(db.rs || {}).forEach(o => { nO++; Object.values(o.forests || {}).forEach(f => { nF++; QH.kiem(f).forEach(x => loi.push('quan hệ: ' + x)); }); });
  const sqlO = s.db.prepare('SELECT COUNT(*) c FROM owners').get().c, sqlF = s.db.prepare('SELECT COUNT(*) c FROM forests').get().c;
  if (nO !== sqlO || nF !== sqlF) loi.push('đếm lệch: load ' + nO + '/' + nF + ' — SQL ' + sqlO + '/' + sqlF);
  return loi;
}
const sach = (s, buoc) => assert.deepEqual(moCoi(s), [], 'sau bước: ' + buoc);

test('FSC-05: chuỗi thao tác ghi đầy đủ trên CSDL tệp thật — sau từng bước không có bản ghi mồ côi, số đếm khớp, quan hệ trong lô đúng', () => {
  const dir = thuMuc(), file = path.join(dir, 'd.sqlite');
  let s = new Store(file);
  s.save({v: 2, rs: {o1: chu('o1', 'CHỦ 1', '049067000001', {f1: lo('f1', 'R1'), f2: lo('f2', 'R2')}), o2: chu('o2', 'CHỦ 2', '049067000002', {f3: lo('f3', 'R3')}),
    o3: chu('o3', 'CHỦ 3', '049067000003', {f4: lo('f4', 'R4')}), o4: chu('o4', 'CHỦ 4', '049067000004', {})}});
  sach(s, 'save ban đầu');

  // chốt f1 (sinh chot_goi), lưu lại
  let db = s.load(); assert.ok(V.chot(db.rs.o1.forests.f1, 'KT', '2026-11-01T00:00:00Z', []).ok); s.save(db); sach(s, 'chốt f1');
  assert.equal(s.db.prepare('SELECT COUNT(*) c FROM chot_goi').get().c, 1);

  // saveDelta: thêm phiếu, sửa thành viên ở f2
  db = s.load(); const snap = D.snapshot(db);
  db.rs.o1.forests.f2.pc.push({soPhieu: 'R2-3', ngay: '03/11/2026', bienSo: '92C-1R2', kl: 7}); LK.chuanLo(db.rs.o1.forests.f2); db.rs.o1.forests.f2.nc[1].ten = 'B sửa';
  const sn2 = D.snapshot(db), d = D.diff(snap, sn2); d.rev = s.rev; d.sideD = D.diffSide(snap.side, sn2.side); d.counts = sn2.counts;
  s.saveDelta(d); sach(s, 'saveDelta');

  // lưu toàn bộ bỏ lô f2 (không chốt) → dòng lô bị xóa, không để lại gì
  db = s.load(); delete db.rs.o1.forests.f2; s.save(db); sach(s, 'save bỏ lô f2');

  // xóa lô đang chốt phải bị chặn và không để lại mồ côi
  assert.throws(() => s.xoaLoRung('o1', 'f1')); sach(s, 'xoaLoRung lô chốt (bị chặn)');
  // mở chốt? không — xóa lô thường
  s.xoaLoRung('o2', 'f3'); sach(s, 'xoaLoRung f3');
  s.xoaChuRong('o3'); sach(s, 'xoaChuRong o3 (kèm lô f4)');
  assert.equal(s.db.prepare("SELECT COUNT(*) c FROM forests WHERE id='f4'").get().c, 0);
  s.donDepChuRong(['o4', 'o2']); sach(s, 'donDepChuRong o4,o2');

  // nhập bản sao lưu: skip / overwrite / both / replace
  const inc = {v: 2, rs: {o1: chu('o1', 'CHỦ 1 (file)', '049067000001', {f5: lo('f5', 'R5')}), o9: chu('o9', 'CHỦ 9', '049067000009', {f9: lo('f9', 'R9')})}};
  s.applyImport(JSON.parse(JSON.stringify(inc)), 'skip'); sach(s, 'applyImport skip');
  s.applyImport(JSON.parse(JSON.stringify(inc)), 'overwrite'); sach(s, 'applyImport overwrite');
  s.applyImport(JSON.parse(JSON.stringify(inc)), 'both', {maMoi: {f5: 'R5-B', f9: 'R9-B'}}); sach(s, 'applyImport both');

  // khôi phục một lô từ gói (applyLot), cả thêm mới lẫn thay
  const cur = s.load(), oid = Object.keys(cur.rs).find(k => Object.keys(cur.rs[k].forests || {}).length && !Object.values(cur.rs[k].forests).some(f => f.chot));
  const fid = Object.keys(cur.rs[oid].forests)[0];
  const pkg = () => { const r = LoRung.parsePackage(JSON.stringify(LoRung.exportLot(cur, oid, fid, {}))); assert.ok(r.ok, r.error); return r.pkg; };
  const thay = s.applyLot(pkg(), 'thay'); assert.ok(thay.doi !== undefined); sach(s, 'applyLot thay');
  // gói tới máy chưa có chủ/lô đó: xóa chủ rồi khôi phục lô → chủ được dựng lại, lô gắn đúng chủ
  s.xoaChuRong(oid); sach(s, 'xóa chủ trước khôi phục lô');
  const moi = s.applyLot(pkg()); assert.equal(moi.doi, true); sach(s, 'applyLot vào máy chưa có chủ');
  assert.ok(s.db.prepare('SELECT 1 FROM forests f JOIN owners o ON o.id=f.owner_id WHERE f.id=?').get(moi.forestId), 'lô khôi phục gắn với chủ có thật');

  // đóng / mở lại tệp
  s.close(); s = new Store(file); sach(s, 'mở lại');
  s.applyImport({v: 2, rs: {}}, 'replace'); sach(s, 'applyImport replace rỗng');
  assert.equal(s.db.prepare('SELECT COUNT(*) c FROM chot_goi').get().c, 0, 'thay toàn bộ bằng rỗng: không còn gói chốt mồ côi');
  s.close(); fs.rmSync(dir, {recursive: true, force: true});
});

test('FSC-05: CSDL thật đời cũ (v1.4, schema 3) nâng cấp lên bản hiện hành rồi lưu/xóa — không mồ côi, số chủ/lô giữ nguyên qua nâng cấp', () => {
  const dir = thuMuc(), file = path.join(dir, 'cu.sqlite');
  fs.copyFileSync(path.join(__dirname, 'fixtures', 'hakqn_v1_4.sqlite'), file);
  const Database = require('better-sqlite3'), raw = new Database(file, {readonly: true});
  const truocO = raw.prepare('SELECT COUNT(*) c FROM owners').get().c, truocF = raw.prepare('SELECT COUNT(*) c FROM forests').get().c; raw.close();
  let s = new Store(file); sach(s, 'nâng cấp v1.4');
  assert.equal(s.db.prepare('SELECT COUNT(*) c FROM owners').get().c, truocO);
  assert.equal(s.db.prepare('SELECT COUNT(*) c FROM forests').get().c, truocF);
  s.save(s.load()); sach(s, 'lưu lại sau nâng cấp');
  const ids = s.danhSachChuRong().map(r => r.id);
  if (ids.length) { s.xoaChuRong(ids[0]); sach(s, 'xóa chủ rừng đầu tiên'); }
  s.close(); s = new Store(file); sach(s, 'mở lại'); s.close();
  fs.rmSync(dir, {recursive: true, force: true});
});

test('FSC-05 (đối chứng): bộ truy vấn mồ côi BẮT được lô mồ côi và gói chốt mồ côi do ghi SQL trực tiếp', () => {
  const s = new Store(':memory:');
  s.save({v: 2, rs: {o1: chu('o1', 'CHỦ 1', '049067000001', {f1: lo('f1', 'R1')})}});
  let db = s.load(); V.chot(db.rs.o1.forests.f1, 'KT', '2026-11-01T00:00:00Z', []); s.save(db);
  assert.deepEqual(moCoi(s), []);
  s.db.pragma('foreign_keys = OFF');
  s.db.prepare("UPDATE forests SET owner_id='khong-co' WHERE id='f1'").run();
  const loi = moCoi(s).join(' | ');
  assert.match(loi, /lô f1 trỏ chủ khong-co/); assert.match(loi, /đếm lệch/);
  s.db.prepare("DELETE FROM forests WHERE id='f1'").run();
  assert.match(moCoi(s).join(' | '), /gói chốt của lô f1 không còn/);
  s.close();
});
