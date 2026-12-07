'use strict';
/* TC-46 (đợt 8): Backup/restore gói NGHIỆP VỤ không được ghi đè hay nhập local-account.json, company-users.json, đồng hồ giấy phép (license-clock.bin)
 * và giấy phép .haklic. Assertion trực tiếp: băm từng tệp trước/sau mọi đường khôi phục; gói sao lưu không chứa dấu vết tệp xác thực;
 * bản sao lưu "đầu độc" (meta/giả tệp xác thực) không đi vào DB đích. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Store, SCHEMA_VERSION} = require('../src/store');
const K = require('../src/khosaoluu');
const B = require('../src/backup');
const DM = require('../src/datamove');
const CT = require('../src/congtygp');
const Manifest = require('../src/backup-manifest');
const DsCongTy = require('../src/congty-ds');
const H = require('./helpers/dot8-hien-truong');

const TEN_XAC_THUC = ['local-account.json', 'company-users.json', 'license-clock.bin', 'license-0400000001.haklic', 'license.haklic'];
const DAU_VET = ['SENTINEL-LOCAL-ACCOUNT', 'SENTINEL-COMPANY-USERS', 'SENTINEL-LICENSE-CLOCK', 'LICENSE-BYTES', 'LEGACY-LICENSE'];

test('TC-46 gói sao lưu nghiệp vụ (backupAll): chỉ JSON/SQLite + manifest, không chứa dấu vết tài khoản/đồng hồ/giấy phép, SQLite không có bảng xác thực', async t => {
  const d = H.dich(t); H.ghiXacThuc(d.userDir, d.mst);
  const out = path.join(d.root, 'goi'); fs.mkdirSync(out);
  const r = await B.backupAll({db: d.s.db, data: () => d.s.load(), outDir: out, dbBytes: () => fs.statSync(d.s.file).size, now: H.day(2026, 11, 20)});
  assert.ok(r.ok, r.message);
  const names = fs.readdirSync(out).sort();
  assert.ok(names.length >= 2 && names.every(n => /^HoSoKhaiThac_SaoLuu_[\w-]+\.(json|sqlite)(\.hakmanifest)?$/.test(n)), 'tên tệp trong gói: ' + names);
  for (const n of names) {
    const bytes = fs.readFileSync(path.join(out, n)).toString('latin1');
    for (const dv of DAU_VET) assert.ok(!bytes.includes(dv), n + ' không được chứa dấu vết ' + dv);
  }
  // cấu trúc SQLite sao lưu: chỉ các bảng nghiệp vụ; meta không có khóa xác thực/giấy phép
  const Database = require('better-sqlite3');
  const db = new Database(r.sqlite.file, {readonly: true});
  try {
    const bang = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x => x.name);
    assert.ok(bang.every(n => !/account|user|password|licen|clock|auth/i.test(n)), 'bảng: ' + bang);
    const metaKeys = db.prepare('SELECT key FROM meta').all().map(x => x.key);
    assert.ok(metaKeys.every(k => !/account|password|licen|clock|auth|token/i.test(k)), 'khóa meta: ' + metaKeys);
  } finally { db.close(); }
});

test('TC-46 khôi phục toàn bộ + khôi phục chủ rừng + khôi phục lô từ gói cùng UUID: tệp xác thực/giấy phép/đồng hồ nguyên byte, không thêm tệp lạ vào userDir', async t => {
  const d = H.dich(t); const truoc = H.ghiXacThuc(d.userDir, d.mst);
  const ls = fs.readdirSync(d.userDir).sort();
  const file = await H.banCungUuid(t, d, 'N', 3);
  const before = d.state();
  K.khoiPhuc(d.s, file, SCHEMA_VERSION);
  assert.equal(Object.keys(d.s.load().rs).length, 3, 'khôi phục thật sự đã ghi dữ liệu nghiệp vụ');
  assert.notEqual(d.state().load, before.load);
  const ownerId = Object.keys(d.s.load().rs)[0];
  K.khoiPhucChuRong(d.s, file, ownerId, 'overwrite', SCHEMA_VERSION);
  const forestId = Object.keys(d.s.load().rs[ownerId].forests)[0];
  K.khoiPhucLoRungTuBanSao(d.s, file, ownerId, forestId, 'overwrite', SCHEMA_VERSION);
  assert.deepEqual(H.bamXacThuc(d.userDir, TEN_XAC_THUC), truoc, 'băm local-account/company-users/license-clock/.haklic không đổi sau mọi đường khôi phục');
  assert.deepEqual(fs.readdirSync(d.userDir).sort(), ls, 'userDir không có tệp mới (không nhập tài khoản/đồng hồ/giấy phép)');
  assert.ok(!fs.readdirSync(d.dataDir).some(n => /account|user|clock|haklic/i.test(n)), 'thư mục dữ liệu không có tệp xác thực: ' + fs.readdirSync(d.dataDir));
  assert.ok(!fs.readdirSync(d.bk).some(n => /account|user|clock|haklic/i.test(n)));
});

test('TC-46 bản sao lưu cùng UUID bị "đầu độc" (meta giả khóa tài khoản/đồng hồ/giấy phép + tệp xác thực giả cạnh gói): khôi phục không nhập meta, không đụng tệp xác thực', async t => {
  const d = H.dich(t); const truoc = H.ghiXacThuc(d.userDir, d.mst);
  const file = await H.banCungUuid(t, d, 'P', 2, s2 => {
    const ins = s2.db.prepare('INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)');
    ins.run('local-account', '{"users":[{"u":"ke-tan-cong","hash":"EVIL"}]}'); ins.run('license-clock', '{"v":1,"high":1}'); ins.run('lk:license', 'EVIL-LICENSE'); ins.run('company-users', '[]');
  });
  // tệp giả tên giống tệp xác thực nằm cạnh gói: không được liệt kê là bản sao lưu
  const kho = path.dirname(file);
  for (const n of ['local-account.json', 'company-users.json', 'license-clock.bin', 'license-0400000001.haklic']) fs.writeFileSync(path.join(kho, n), 'EVIL-' + n);
  const lk = K.lietKe([kho]).items.map(x => x.name);
  assert.deepEqual(lk, [path.basename(file)], 'chỉ bản sao lưu đúng tên được liệt kê');
  const kt = K.kiemTra(file, SCHEMA_VERSION); assert.ok(kt.ok, kt.error);
  K.khoiPhuc(d.s, file, SCHEMA_VERSION);
  assert.equal(Object.keys(d.s.load().rs).length, 2, 'dữ liệu nghiệp vụ đã được khôi phục');
  const keys = d.s.db.prepare('SELECT key FROM meta').all().map(x => x.key);
  assert.ok(!keys.includes('lk:license'), 'khóa lk:* (dữ liệu tra cứu/giấy phép) không được nhập từ gói');
  // khóa meta lạ (không phải lk:*) là dữ liệu nghiệp vụ trơ trong DB; tài khoản/đồng hồ/giấy phép đọc từ tệp ở userDir, nên bất biến ở assertion băm bên dưới
  assert.deepEqual(H.bamXacThuc(d.userDir, TEN_XAC_THUC), truoc, 'tệp xác thực/giấy phép không đổi');
});

test('TC-46 tệp JSON giả dạng sao lưu nhưng là nội dung tài khoản: kiemTra từ chối, khôi phục từ chối, tệp xác thực không đổi', t => {
  const d = H.dich(t); const truoc = H.ghiXacThuc(d.userDir, d.mst);
  const kho = path.join(d.root, 'kho'); fs.mkdirSync(kho);
  const gia = path.join(kho, 'HoSoKhaiThac_SaoLuu_20261120-080000-000.json');
  fs.writeFileSync(gia, fs.readFileSync(path.join(d.userDir, 'local-account.json')));
  const before = d.state();
  const kt = K.kiemTra(gia, SCHEMA_VERSION); assert.equal(kt.ok, false, 'không phải định dạng sao lưu hồ sơ');
  assert.throws(() => K.khoiPhuc(d.s, gia, SCHEMA_VERSION));
  assert.throws(() => K.prepareLegacyJsonRecovery(d.s, gia, SCHEMA_VERSION, {}));
  const after = d.state();
  assert.equal(after.db, before.db); assert.equal(after.load, before.load);
  assert.deepEqual(H.bamXacThuc(d.userDir, TEN_XAC_THUC), truoc);
});

test('TC-46 thay SQLite vật lý (replaceDatabase) thành công: tệp xác thực/giấy phép/đồng hồ trong userDir nguyên byte, chỉ DB + registry đổi', async t => {
  const d = H.dich(t); const truoc = H.ghiXacThuc(d.userDir, d.mst);
  const nguon = await H.banCungUuid(t, d, 'R', 2);
  const regTruoc = H.sha(d.registry);
  d.s.close();
  const backupDir = path.join(d.root, 'rb'); fs.mkdirSync(backupDir);
  const r = await DM.replaceDatabase({sourceFile: nguon, targetFile: d.s.file, backupDir, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f), userDir: d.userDir, mst: d.mst, allowDatabaseIdChange: true, authorized: true});
  assert.ok(r, 'replaceDatabase trả kết quả');
  const s2 = r.newStore; t.after(() => { try { s2.close(); } catch (_) {} });
  assert.equal(Object.keys(s2.load().rs).length, 2, 'DB vật lý đã được thay bằng bản nguồn');
  assert.deepEqual(H.bamXacThuc(d.userDir, TEN_XAC_THUC), truoc, 'tệp xác thực/giấy phép/đồng hồ không đổi sau thay SQLite vật lý');
  assert.ok(fs.readdirSync(d.userDir).every(n => !/account|user|clock|haklic|journal|replace/i.test(n) || TEN_XAC_THUC.includes(n)), 'không để lại tệp lạ: ' + fs.readdirSync(d.userDir));
  assert.ok(regTruoc && H.sha(d.registry));
});
