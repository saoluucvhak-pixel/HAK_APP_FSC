'use strict';
/* Danh sách công ty trên máy (src/congty-ds.js): companies.json, chống trùng MST/thư mục. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const DS = require('../src/congty-ds');

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-ds-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const muc = (mst, dataDir, extra) => ({mst, ten: 'Cty ' + mst, dataDir, licenseFile: DS.tenFileGiayPhep(mst), ...extra});
const loiCode = (fn, code) => assert.throws(fn, e => e.code === code);

test('docDs: thư mục trống → danh sách rỗng, không hỏng', t => {
  const r = DS.docDs(tmp(t));
  assert.deepEqual({items: r.items, active: r.active, hong: r.hong}, {items: [], active: '', hong: false});
});

test('ghiDs rồi docDs trả lại đúng, không để file .tmp', t => {
  const d = tmp(t);
  const ds = DS.datHoatDong(DS.them({v: 1, active: '', items: []}, muc('4001234567', 'D:\\A', {caiDat: {backupDirSql: 'x', backupDirJson: 'y', backupDir2: 'z'}})), '4001234567', '2026-11-30T01:00:00.000Z');
  DS.ghiDs(d, ds);
  const r = DS.docDs(d);
  assert.equal(r.hong, false); assert.equal(r.active, '4001234567'); assert.deepEqual(r.items, ds.items);
  assert.equal(r.items[0].lastUsed, '2026-11-30T01:00:00.000Z'); assert.equal(r.items[0].caiDat.backupDir2, 'z');
  assert.deepEqual(fs.readdirSync(d), [DS.FILE]);
});

test('them: trùng MST (kể cả viết khác), trùng thư mục, thư mục mặc định', () => {
  const rong = {v: 1, active: '', items: []};
  const a = DS.them(rong, muc('4001234567', 'D:\\A'));
  assert.equal(rong.items.length, 0, 'không đổi ds gốc');
  loiCode(() => DS.them(a, muc(' 400 123 4567 ', 'D:\\B')), 'TRUNG_MST');
  loiCode(() => DS.them(a, muc('4009999999', 'D:\\A')), 'TRUNG_THU_MUC');
  const m = DS.them(rong, muc('4001234567', ''));
  loiCode(() => DS.them(m, muc('4009999999', '')), 'TRUNG_THU_MUC');
  assert.throws(() => DS.them(rong, {mst: '12345', ten: 'x', dataDir: 'D:\\C', licenseFile: 'l'}));
});

test('them: MST được chuẩn hóa, caiDat mặc định rỗng; tim theo MST bất kể cách viết', () => {
  const ds = DS.them({v: 1, active: '', items: []}, {mst: '4001234567-001', ten: 'A', dataDir: '', licenseFile: 'l'});
  assert.equal(ds.items[0].mst, '4001234567001');
  assert.deepEqual(ds.items[0].caiDat, {backupDirSql: '', backupDirJson: '', backupDir2: '', lastBackup: ''});
  assert.equal(DS.tim(ds, '4001234567-001').ten, 'A'); assert.equal(DS.tim(ds, '999'), null);
});

test('capNhat: đổi tên; đổi dataDir trùng mục khác bị chặn; không chặn chính nó', () => {
  let ds = DS.them({v: 1, active: '', items: []}, muc('4001234567', 'D:\\A'));
  ds = DS.them(ds, muc('4009999999', 'D:\\B'));
  const moi = DS.capNhat(ds, '4001234567', {ten: 'Mới', dataDir: 'D:\\A'});
  assert.equal(DS.tim(moi, '4001234567').ten, 'Mới'); assert.equal(DS.tim(ds, '4001234567').ten, 'Cty 4001234567');
  loiCode(() => DS.capNhat(ds, '4001234567', {dataDir: 'D:\\B'}), 'TRUNG_THU_MUC');
});

test('tenFileGiayPhep: chuẩn hóa MST; sai thì ném lỗi', () => {
  assert.equal(DS.tenFileGiayPhep('4001234567-001'), 'license-4001234567001.haklic');
  assert.throws(() => DS.tenFileGiayPhep('12345'));
});

test('docDs: JSON hỏng → hong, giữ .bad, lần hai không ghi đè .bad', t => {
  const d = tmp(t), f = path.join(d, DS.FILE);
  fs.writeFileSync(f, '{"v":1,');
  const r = DS.docDs(d);
  assert.equal(r.hong, true); assert.deepEqual(r.items, []);
  assert.equal(fs.readFileSync(f + '.bad', 'utf8'), '{"v":1,');
  fs.writeFileSync(f, '{"v":2,');
  DS.docDs(d);
  assert.equal(fs.readFileSync(f + '.bad', 'utf8'), '{"v":1,');
});

test('trangThai: thiếu thư mục / thiếu file dữ liệu / thiếu giấy phép', t => {
  const d = tmp(t), dl = path.join(d, 'dl');
  const it = muc('4001234567', dl);
  assert.deepEqual(DS.trangThai(it, d), {thuMuc: 'THIEU_THU_MUC', giayPhep: 'THIEU'});
  fs.mkdirSync(dl);
  assert.equal(DS.trangThai(it, d).thuMuc, 'THIEU_FILE');
  fs.writeFileSync(path.join(dl, 'hakqn.sqlite'), '');
  fs.writeFileSync(path.join(d, it.licenseFile), 'x');
  assert.deepEqual(DS.trangThai(it, d), {thuMuc: 'ok', giayPhep: 'ok'});
  assert.equal(DS.trangThai(muc('4009999999', ''), d).thuMuc, 'THIEU_FILE', 'dataDir rỗng = userData');
});

test('datHoatDong: đặt active và lastUsed, không đổi ds đầu vào', () => {
  const ds = DS.them({v: 1, active: '', items: []}, muc('4001234567', 'D:\\A'));
  const truoc = JSON.parse(JSON.stringify(ds));
  const moi = DS.datHoatDong(ds, '4001234567', '2026-11-30T00:00:00.000Z');
  assert.deepEqual(ds, truoc);
  assert.equal(moi.active, '4001234567'); assert.equal(moi.items[0].lastUsed, '2026-11-30T00:00:00.000Z');
});
