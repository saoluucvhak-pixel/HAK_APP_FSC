'use strict';
/* Chọn / kiểm tra thư mục dữ liệu cho công ty mới (src/congty-tao.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Store, SCHEMA_VERSION} = require('../src/store');
const CongTyGp = require('../src/congtygp');
const DS = require('../src/congty-ds');
const T = require('../src/congty-tao');

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-ctt-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const GP1 = CongTyGp.docCauHinh({TenCty: 'CÔNG TY A', DiaChi: 'QN', MST: '4001234567'});
const GP2 = CongTyGp.docCauHinh({TenCty: 'CÔNG TY B', DiaChi: 'ĐN', MST: '0309999999'});
const rong = () => ({v: 1, active: '', items: []});
const duLieu = (dir, gp) => { fs.mkdirSync(dir, {recursive: true}); const st = new Store(path.join(dir, 'hakqn.sqlite')); st.save({v: 2, rs: {}}); if (gp) CongTyGp.ganVaoStore(st, gp); st.close(); };
const kt = (o) => T.kiemTraDich({supportedVersion: SCHEMA_VERSION, ds: rong(), ...o});

test('thuMucDich: thư mục trống → thư mục con <MST>; đã có hakqn.sqlite hoặc tên là MST → chính nó', t => {
  const d = tmp(t), ud = path.join(d, 'ud');
  assert.equal(T.thuMucDich(d, '4001234567', ud, rong()), path.join(d, '4001234567'));
  assert.equal(T.thuMucDich(path.join(d, '4001234567'), '4001234567', ud, rong()), path.join(d, '4001234567'));
  duLieu(path.join(d, 'cu'));
  assert.equal(T.thuMucDich(path.join(d, 'cu'), '4001234567', ud, rong()), path.join(d, 'cu'));
});

test('thuMucDich / macDinh: thư mục mặc định dùng trực tiếp khi chưa công ty nào dùng, không thì userData/<MST>', t => {
  const ud = tmp(t);
  assert.equal(T.thuMucDich(ud, '4001234567', ud, rong()), path.resolve(ud));
  assert.equal(T.macDinh(ud, GP1, rong()), path.resolve(ud));
  const ds = DS.them(rong(), {mst: '0309999999', ten: 'B', dataDir: '', licenseFile: 'license-0309999999.haklic'});
  assert.equal(T.thuMucDich(ud, '4001234567', ud, ds), path.join(ud, '4001234567'));
  assert.equal(T.macDinh(ud, GP1, ds), path.join(ud, '4001234567'));
  duLieu(ud, GP2);
  assert.equal(T.macDinh(ud, GP1, rong()), path.join(ud, '4001234567'), 'mặc định có dữ liệu công ty khác: không đề xuất');
  assert.equal(T.macDinh(ud, GP2, rong()), path.resolve(ud), 'mặc định có dữ liệu cùng công ty: đề xuất dùng');
});

test('kiemTraDich: thư mục mới → ok, chưa có sẵn; thư mục mặc định chuẩn hóa dataDir = ""', t => {
  const d = tmp(t), ud = path.join(d, 'ud');
  const r = kt({dich: path.join(d, '4001234567'), gp: GP1, userDir: ud});
  assert.equal(r.ok, true); assert.equal(r.coSan, false); assert.equal(r.dataDir, path.join(d, '4001234567'));
  assert.equal(fs.existsSync(path.join(d, '4001234567')), false, 'không tạo gì');
  assert.equal(kt({dich: ud, gp: GP1, userDir: ud}).dataDir, '');
});

test('kiemTraDich: đã có dữ liệu cùng MST → dùng dữ liệu có sẵn; khác MST → từ chối nêu công ty đang có và đường dẫn', t => {
  const d = tmp(t), D = path.join(d, '4001234567');
  duLieu(D, GP1);
  const a = kt({dich: D, gp: GP1, userDir: path.join(d, 'ud')});
  assert.equal(a.ok, true); assert.equal(a.coSan, true);
  const b = kt({dich: D, gp: GP2, userDir: path.join(d, 'ud')});
  assert.equal(b.ok, false); assert.equal(b.code, 'DICH_CONG_TY_KHAC');
  assert.match(b.error, /CÔNG TY A/); assert.ok(b.error.includes(D)); assert.match(b.error, /4001234567/);
});

test('kiemTraDich: file hakqn.sqlite không phải dữ liệu HAKQN → từ chối, không ghi đè', t => {
  const d = tmp(t);
  fs.writeFileSync(path.join(d, 'hakqn.sqlite'), 'không phải sqlite');
  const r = kt({dich: d, gp: GP1, userDir: path.join(d, 'ud')});
  assert.equal(r.ok, false); assert.equal(r.code, 'DICH_HONG');
  assert.equal(fs.readFileSync(path.join(d, 'hakqn.sqlite'), 'utf8'), 'không phải sqlite');
});

test('kiemTraDich: thư mục đã thuộc công ty khác trong danh sách → TRUNG_THU_MUC', t => {
  const d = tmp(t), D = path.join(d, 'X');
  const ds = DS.them(rong(), {mst: '0309999999', ten: 'CÔNG TY B', dataDir: D, licenseFile: 'license-0309999999.haklic'});
  const r = kt({dich: D, gp: GP1, ds, userDir: path.join(d, 'ud')});
  assert.equal(r.ok, false); assert.equal(r.code, 'TRUNG_THU_MUC'); assert.match(r.error, /CÔNG TY B/);
});
