'use strict';
/* Chuyển đổi máy cũ sang danh sách công ty và áp cài đặt theo công ty (src/congty-chuyen.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const DS = require('../src/congty-ds');
const Settings = require('../src/settings');
const CC = require('../src/congty-chuyen');

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-cc-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const NOW = '2026-11-30T01:00:00.000Z';
const ghiCaiDat = (dir, s) => Settings.save(dir, {...Settings.load(dir), ...s});
const mayCu = (t, s) => { const d = tmp(t); fs.writeFileSync(path.join(d, 'license.haklic'), 'gp'); if (s) ghiCaiDat(d, s); return d; };
const CT = {mst: '4001234567', ten: 'CÔNG TY A'};

test('chuyenMayCu: máy cũ (license.haklic + settings dataDir, backupDirSql) → một mục đúng thư mục, active = MST', t => {
  const D = path.join(os.tmpdir(), 'du-lieu-A'), B = path.join(os.tmpdir(), 'sao-luu-A');
  const d = mayCu(t, {dataDir: D, backupDirSql: B});
  const r = CC.chuyenMayCu(d, CT, NOW);
  assert.equal(r.da, true);
  const ds = DS.docDs(d);
  assert.equal(ds.hong, false); assert.equal(ds.active, '4001234567'); assert.equal(ds.items.length, 1);
  const it = ds.items[0];
  assert.equal(it.dataDir, D); assert.equal(it.caiDat.backupDirSql, B); assert.equal(it.ten, 'CÔNG TY A');
  assert.equal(it.licenseFile, 'license-4001234567.haklic'); assert.equal(it.lastUsed, NOW);
  assert.ok(fs.existsSync(path.join(d, 'license.haklic')), 'không đổi tên file giấy phép ở đây');
});

test('chuyenMayCu: gọi lần hai → {da: false}, không đổi companies.json', t => {
  const d = mayCu(t, {dataDir: '/x/a'});
  CC.chuyenMayCu(d, CT, NOW);
  const truoc = fs.readFileSync(path.join(d, DS.FILE), 'utf8');
  ghiCaiDat(d, {dataDir: '/x/khac'});
  assert.deepEqual(CC.chuyenMayCu(d, {mst: '0309999999', ten: 'B'}, '2027-01-01T00:00:00.000Z'), {da: false});
  assert.equal(fs.readFileSync(path.join(d, DS.FILE), 'utf8'), truoc);
});

test('chuyenMayCu: không có license.haklic → {da: false}, không tạo danh sách', t => {
  const d = tmp(t);
  assert.deepEqual(CC.chuyenMayCu(d, CT, NOW), {da: false});
  assert.equal(fs.existsSync(path.join(d, DS.FILE)), false);
});

test('chuyenMayCu: dataDir trống hoặc bằng chính userData → mặc định (chuỗi rỗng)', t => {
  const d1 = mayCu(t); CC.chuyenMayCu(d1, CT, NOW);
  assert.equal(DS.docDs(d1).items[0].dataDir, '');
  const d2 = mayCu(t); ghiCaiDat(d2, {dataDir: d2 + path.sep}); CC.chuyenMayCu(d2, CT, NOW);
  assert.equal(DS.docDs(d2).items[0].dataDir, '');
});

test('chuanThuMuc: thư mục userData → rỗng; thư mục khác giữ nguyên', () => {
  const u = path.join(os.tmpdir(), 'ud-x');
  assert.equal(CC.chuanThuMuc(u, u), ''); assert.equal(CC.chuanThuMuc(u, ''), ''); assert.equal(CC.chuanThuMuc(u, null), '');
  assert.equal(CC.chuanThuMuc(u, path.join(u, 'con')), path.join(u, 'con'));
});

test('ganCaiDat: ghi dataDir và ba thư mục sao lưu của công ty đích, giữ remindDays', t => {
  const d = tmp(t); ghiCaiDat(d, {dataDir: '/cu', backupDirSql: '/bk-cu', remindDays: 21, lastBackup: '2026-01-01T00:00:00.000Z'});
  CC.ganCaiDat(d, {mst: '0309999999', dataDir: '/moi', caiDat: {backupDirSql: '/s', backupDirJson: '/j', backupDir2: '/2', lastBackup: '2026-05-05T00:00:00.000Z'}});
  const s = Settings.load(d);
  assert.equal(s.dataDir, '/moi'); assert.equal(s.backupDirSql, '/s'); assert.equal(s.backupDirJson, '/j'); assert.equal(s.backupDir2, '/2');
  assert.equal(s.remindDays, 21); assert.equal(s.lastBackup, '2026-05-05T00:00:00.000Z', 'lastBackup theo công ty đích');
});

test('luuCaiDatHienTai + ganCaiDat: đổi qua lại hai công ty, thư mục sao lưu không lẫn', t => {
  const d = tmp(t);
  let ds = {v: 1, active: '', items: []};
  ds = DS.them(ds, {mst: '4001234567', ten: 'A', dataDir: '', licenseFile: DS.tenFileGiayPhep('4001234567')});
  ds = DS.them(ds, {mst: '0309999999', ten: 'B', dataDir: '/du-lieu-b', licenseFile: DS.tenFileGiayPhep('0309999999')});
  CC.ganCaiDat(d, DS.tim(ds, '4001234567'));
  ghiCaiDat(d, {backupDirSql: '/bk-A'});                       // người dùng đặt thư mục sao lưu khi đang ở công ty A
  ds = CC.luuCaiDatHienTai(ds, d, '4001234567');
  assert.equal(DS.tim(ds, '4001234567').caiDat.backupDirSql, '/bk-A');
  CC.ganCaiDat(d, DS.tim(ds, '0309999999'));
  let s = Settings.load(d);
  assert.equal(s.dataDir, '/du-lieu-b'); assert.notEqual(s.backupDirSql, '/bk-A'); assert.equal(s.backupDirSql, '');
  ds = CC.luuCaiDatHienTai(ds, d, '0309999999');
  CC.ganCaiDat(d, DS.tim(ds, '4001234567'));
  s = Settings.load(d);
  assert.equal(s.dataDir, ''); assert.equal(s.backupDirSql, '/bk-A');
  assert.equal(DS.tim(ds, '0309999999').caiDat.backupDirSql, '');
});

test('lastBackup đi theo công ty: luuCaiDatHienTai lưu, ganCaiDat áp lại; công ty chưa từng sao lưu → rỗng', t => {
  const d = tmp(t);
  ghiCaiDat(d, {lastBackup: '2026-11-01T00:00:00.000Z'});
  let ds = DS.them({v: 1, active: '', items: []}, {mst: '4001234567', ten: 'A', dataDir: ''});
  ds = DS.them(ds, {mst: '0309999999', ten: 'B', dataDir: '/x/b'});
  ds = CC.luuCaiDatHienTai(ds, d, '4001234567');
  assert.equal(DS.tim(ds, '4001234567').caiDat.lastBackup, '2026-11-01T00:00:00.000Z');
  DS.ghiDs(d, ds);
  assert.equal(DS.tim(DS.docDs(d), '4001234567').caiDat.lastBackup, '2026-11-01T00:00:00.000Z', 'qua ghi/đọc companies.json');
  CC.ganCaiDat(d, DS.tim(ds, '0309999999'));
  assert.equal(Settings.load(d).lastBackup, '', 'B chưa sao lưu: không dùng thời điểm của A');
  CC.ganCaiDat(d, DS.tim(ds, '4001234567'));
  assert.equal(Settings.load(d).lastBackup, '2026-11-01T00:00:00.000Z');
});

test('chuyenMayCu mang lastBackup của settings.json sang mục công ty', t => {
  const d = mayCu(t, {dataDir: '/x/a', lastBackup: '2026-10-05T00:00:00.000Z'});
  CC.chuyenMayCu(d, CT, NOW);
  assert.equal(DS.docDs(d).items[0].caiDat.lastBackup, '2026-10-05T00:00:00.000Z');
});
