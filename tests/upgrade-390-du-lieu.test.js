'use strict';
/* RC-59 (phần dữ liệu): bản hiện tại mở đúng dữ liệu do bản production v3.9.0 ghi.
 * Fixture trong tests/fixtures/upgrade-3.9.0 do CHÍNH mã v3.9.0 sinh (xem tao-fixture.js): tài khoản quản trị cục bộ, người dùng công ty, đồng hồ giấy phép,
 * giấy phép .haklic đã ký, danh sách công ty. Khóa bảo vệ AES thử thay safeStorage/DPAPI nên chạy được trên Linux và Windows CI.
 * KHÔNG thay cho ca nâng cấp thật trên Windows (scripts/ci-license-upgrade.js: bộ cài, DPAPI, SQLite). */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {LocalAccount} = require('../src/local-account');
const {CompanyUsers} = require('../src/company-users');
const {LicenseClock} = require('../src/license-clock');
const {GiayPhep} = require('../src/giayphep');
const {RecoveryGrant} = require('../src/recovery-grant');
const DS = require('../src/congty-ds');

const FX = path.join(__dirname, 'fixtures', 'upgrade-3.9.0');
const META = JSON.parse(fs.readFileSync(path.join(FX, 'upgrade-3.9.0.json'), 'utf8'));
const KEY = Buffer.alloc(32, META.protectKeyByte);
const protect = s => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv); const d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]); };
const unprotect = b => { const d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };
const FILES = ['local-account.json', 'company-users.json', 'companies.json', 'license-clock.bin', 'license-' + META.mst + '.haklic'];
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function hoSo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-up390-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  for (const f of FILES) fs.copyFileSync(path.join(FX, f), path.join(dir, f));
  return dir;
}

test('RC-59: tài khoản quản trị v3.9.0 (không có trường lockout) đăng nhập được; sai mật khẩu chỉ thêm lockout, không đổi salt/hash', async t => {
  const dir = hoSo(t);
  const truoc = JSON.parse(fs.readFileSync(path.join(dir, 'local-account.json'), 'utf8'));
  assert.equal(truoc.lockout, undefined, 'fixture phải đúng định dạng 3.9.0 (chưa có lockout)');
  const a = new LocalAccount(dir);
  assert.deepEqual(a.status(), {mode: 'account', unlocked: false});
  assert.equal((await a.request('login', {user: META.admin.user, password: 'sai-mat-khau-000'})).ok, false);
  const sau = JSON.parse(fs.readFileSync(path.join(dir, 'local-account.json'), 'utf8'));
  assert.equal(sau.salt, truoc.salt); assert.equal(sau.hash, truoc.hash); assert.equal(sau.user, truoc.user);
  assert.equal(sau.lockout.failures, 1, 'bản mới ghi bộ đếm sai mật khẩu, giữ nguyên credential');
  const b = new LocalAccount(dir);
  assert.equal((await b.request('login', {user: META.admin.user, password: META.admin.password})).ok, true);
  assert.equal(b.unlocked, true);
  const cuoi = JSON.parse(fs.readFileSync(path.join(dir, 'local-account.json'), 'utf8'));
  assert.equal(cuoi.hash, truoc.hash); assert.equal(cuoi.salt, truoc.salt);
  assert.deepEqual(cuoi.lockout, {failures: 0, retryAt: 0});
});

test('RC-59: người dùng công ty v3.9.0 còn nguyên (tên, vai trò, trạng thái) và đăng nhập được bằng mật khẩu cũ', async t => {
  const dir = hoSo(t);
  const truoc = JSON.parse(fs.readFileSync(path.join(dir, 'company-users.json'), 'utf8'));
  const cu = new CompanyUsers(dir);
  assert.equal(cu.available, true);
  assert.deepEqual(cu.list(), {ok: true, users: [{user: META.nhanVien.user, role: META.nhanVien.role, disabled: false}]});
  assert.equal((await cu.authenticate({user: META.nhanVien.user, password: 'sai-mat-khau-000'})).ok, false);
  const doc = JSON.parse(fs.readFileSync(path.join(dir, 'company-users.json'), 'utf8'));
  assert.equal(doc.users[0].hash, truoc.users[0].hash); assert.equal(doc.users[0].salt, truoc.users[0].salt);
  const r = await new CompanyUsers(dir).authenticate({user: META.nhanVien.user, password: META.nhanVien.password});
  assert.equal(r.ok, true); assert.equal(r.role, META.nhanVien.role);
});

test('RC-59: giấy phép .haklic ký bởi HAK v3.9.0 vẫn hợp lệ với bản hiện tại (cùng khóa công khai, mã máy, cấu hình công ty); không ghi lại file', async t => {
  const dir = hoSo(t), file = path.join(dir, 'license-' + META.mst + '.haklic'), hash = sha(file);
  const clock = new LicenseClock({dir, protect, unprotect});
  const gp = new GiayPhep({dir, product: 'com.hakgroup.hakqn', tenHienThi: 'HAKQN', issuer: META.issuer, protect, unprotect, clock,
    layMaMay: async () => META.machine, fileName: 'license-' + META.mst + '.haklic'});
  const st = await gp.kiemTra();
  assert.equal(st.valid, true, JSON.stringify(st));
  assert.equal(st.expiresAt, META.expiresAt);
  assert.deepEqual(gp.config, META.config);
  assert.equal(sha(file), hash, 'kiểm tra giấy phép không được ghi đè file');
  // máy khác: vẫn bị từ chối
  const may2 = new GiayPhep({dir, product: 'com.hakgroup.hakqn', tenHienThi: 'HAKQN', issuer: META.issuer, protect, unprotect,
    layMaMay: async () => Buffer.alloc(16, 8).toString('base64url'), fileName: 'license-' + META.mst + '.haklic'});
  assert.equal((await may2.kiemTra()).valid, false);
  // khóa công khai khác: bị từ chối
  const khac = new GiayPhep({dir, product: 'com.hakgroup.hakqn', tenHienThi: 'HAKQN', issuer: crypto.generateKeyPairSync('ed25519').publicKey.export({format: 'jwk'}).x,
    protect, unprotect, layMaMay: async () => META.machine, fileName: 'license-' + META.mst + '.haklic'});
  assert.equal((await khac.kiemTra()).valid, false);
});

test('RC-59: đồng hồ giấy phép v3.9.0 được đọc đúng, không bị hạ, và lùi giờ vẫn bị phát hiện', t => {
  const dir = hoSo(t);
  const clock = new LicenseClock({dir, protect, unprotect, now: () => META.clockHigh + 5000});
  const r = clock.check();
  assert.equal(r.ok, true); assert.ok(r.now >= META.clockHigh);
  const lui = new LicenseClock({dir, protect, unprotect, now: () => META.clockHigh - 3600 * 1000});
  assert.equal(lui.check().code, 'CLOCK_ROLLBACK');
});

test('RC-59: danh sách công ty v3.9.0 (companies.json) đọc đúng MST, giấy phép, công ty đang dùng; không ghi đè khi chỉ đọc', t => {
  const dir = hoSo(t), file = path.join(dir, 'companies.json'), hash = sha(file);
  const ds = DS.docDs(dir, {readOnly: true});
  assert.equal(ds.loi, undefined); assert.equal(ds.hong, false);
  assert.equal(ds.active, META.mst);
  assert.equal(ds.items.length, 1);
  assert.equal(ds.items[0].mst, META.mst); assert.equal(ds.items[0].ten, META.config.TenCty);
  assert.equal(ds.items[0].licenseFile, 'license-' + META.mst + '.haklic');
  assert.equal(DS.trangThai(ds.items[0], dir).giayPhep, 'ok');
  assert.equal(sha(file), hash);
});

test('RC-59: dữ liệu Recovery (HAKR1) là mới ở bản này; khởi tạo RecoveryGrant trên hồ sơ 3.9.0 không tạo journal và không đụng credential, giấy phép, danh sách công ty', t => {
  const dir = hoSo(t), truoc = Object.fromEntries(FILES.map(f => [f, sha(path.join(dir, f))]));
  const journalDir = path.join(dir, 'recovery-journal');
  const pub = crypto.generateKeyPairSync('ed25519').publicKey;
  const g = new RecoveryGrant({publicKey: pub, journalDir, protect, unprotect, clock: new LicenseClock({dir: journalDir, protect, unprotect})});
  assert.ok(g);
  assert.equal(fs.existsSync(journalDir), false, 'bản 3.9.0 không có recovery-journal; constructor không được tạo journal');
  for (const f of FILES) assert.equal(sha(path.join(dir, f)), truoc[f], f + ' không được đổi');
});
