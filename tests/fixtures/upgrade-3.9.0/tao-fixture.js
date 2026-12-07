'use strict';
/* Sinh lại dữ liệu mẫu "hồ sơ do bản production 3.9.0 ghi" (RC-59). KHÔNG chạy trong npm test.
 *   git archive v3.9.0 src | tar -x -C <thư mục tạm>      (mã nguồn production 3.9.0, không sửa)
 *   node tests/fixtures/upgrade-3.9.0/tao-fixture.js <thư mục tạm>/src
 * Mọi thông tin là dữ liệu thử: khóa Ed25519 thử sinh mới mỗi lần chạy (khóa riêng không được lưu), mật khẩu thử ghi trong upgrade-3.9.0.json,
 * khóa bảo vệ AES thử là hằng số (Buffer.alloc(32, 9)) thay cho DPAPI/safeStorage. Không có mã kích hoạt hay khóa thật. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const src = path.resolve(process.argv[2] || '');
if (!src || !fs.existsSync(path.join(src, 'local-account.js'))) { console.error('Dùng: node tao-fixture.js <đường dẫn src của v3.9.0>'); process.exit(2); }
const {LocalAccount} = require(path.join(src, 'local-account.js'));
const {CompanyUsers} = require(path.join(src, 'company-users.js'));
const {LicenseClock} = require(path.join(src, 'license-clock.js'));
const {GiayPhep} = require(path.join(src, 'giayphep.js'));
const DS = require(path.join(src, 'congty-ds.js'));
const {taoKhoaThu, maPhanHoi, taoFile} = require('../../helpers/hak-issuer');
const out = __dirname, b64 = b => Buffer.from(b).toString('base64url');
const KEY = Buffer.alloc(32, 9);
const protect = s => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv); const d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]); };
const unprotect = b => { const d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };
const MST = '4001234567', MAY = b64(Buffer.alloc(16, 7)), ADMIN = {user: 'admin', password: 'Mat-Khau-QA-390-A'}, NV = {user: 'nhanvien1', password: 'Mat-Khau-QA-390-B', role: 'view'};
(async () => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'hak-fx390-'));
  try {
    const acc = new LocalAccount(tmp, {requireSetup: true});
    if (!(await acc.request('create', {...ADMIN, confirm: ADMIN.password})).ok) throw Error('create admin');
    const cu = new CompanyUsers(tmp);
    if (!(await cu.add('admin', {...NV, confirm: NV.password})).ok) throw Error('add user');
    const issuer = taoKhoaThu(), now = Math.floor(Date.now() / 1000);
    const gp = new GiayPhep({dir: tmp, product: 'com.hakgroup.hakqn', tenHienThi: 'HAKQN', issuer: issuer.publicKey, protect, unprotect, layMaMay: async () => MAY, fileName: 'license-' + MST + '.haklic'});
    const {wire} = await gp.taoYeuCau();
    const cfg = {TenCty: 'CÔNG TY THỬ NÂNG CẤP', DiaChi: 'Địa chỉ thử', MST, SDT: '0901234567'};
    const r = await gp.nhan(maPhanHoi(wire, issuer), taoFile(wire, issuer, {config: cfg, issuedAt: now - 60, expiresAt: Math.floor(Date.UTC(2099, 0, 1) / 1000)}));
    if (!r.ok) throw Error('license ' + r.error);
    const clock = new LicenseClock({dir: tmp, protect, unprotect}); if (!clock.check({force: true}).ok) throw Error('clock');
    let ds = DS.docDs(tmp); ds = DS.them(ds, {mst: MST, ten: cfg.TenCty, dataDir: '/hak-fixture-390/du-lieu', licenseFile: 'license-' + MST + '.haklic'}); ds = DS.datHoatDong(ds, MST); DS.ghiDs(tmp, ds);
    fs.mkdirSync(out, {recursive: true});
    for (const f of ['local-account.json', 'company-users.json', 'companies.json', 'license-clock.bin', 'license-' + MST + '.haklic']) fs.copyFileSync(path.join(tmp, f), path.join(out, f));
    fs.writeFileSync(path.join(out, 'upgrade-3.9.0.json'), JSON.stringify({
      nguon: 'mã production v3.9.0 (47f3314699f0b133ddee3f78c93b21af2bf778e7)', issuer: issuer.publicKey, mst: MST, machine: MAY, config: cfg,
      expiresAt: Math.floor(Date.UTC(2099, 0, 1) / 1000), issuedAt: now - 60, admin: ADMIN, nhanVien: NV, protectKeyByte: 9, clockHigh: clock.high}, null, 1) + '\n');
    console.log('Đã ghi fixture vào', out);
  } finally { fs.rmSync(tmp, {recursive: true, force: true}); }
})().catch(e => { console.error(e); process.exit(1); });
