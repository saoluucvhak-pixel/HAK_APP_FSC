'use strict';
/* LC-41, LC-37, LC-38: hành vi HIỆN TẠI (3.9.1) của cấp phép offline khi chuyển thiết bị, thu hồi và đổi khóa.
 * Các test khẳng định cả hành vi lẫn giới hạn "tính năng không hỗ trợ" để KCS/chủ sở hữu quyết định N/A hay đặc tả mới; không thêm tính năng. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const CP = require('../src/capphep');
const {GiayPhep} = require('../src/giayphep');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('./helpers/hak-issuer');

const SRC = path.join(__dirname, '..', 'src');
const PRODUCT = 'com.hakgroup.hakqn', KHOA = taoKhoaThu(), NGAY = 86400;
const MAY_CU = b64(crypto.randomBytes(16)), MAY_MOI = b64(crypto.randomBytes(16));
const protect = s => { const k = Buffer.alloc(32, 7), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv); const d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]); };
const unprotect = b => { const k = Buffer.alloc(32, 7), d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };
const nowS = () => Math.floor(Date.now() / 1000);

function may(t, machine, over = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lc-')); t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  return new GiayPhep({dir, product: PRODUCT, tenHienThi: 'HAKQN thử', issuer: KHOA.publicKey, protect, unprotect, layMaMay: async () => machine, ...over});
}
async function kichHoat(g, opts = {}, khoa = KHOA) {
  const {wire} = await g.taoYeuCau();
  return g.nhan(maPhanHoi(wire, khoa), taoFile(wire, khoa, opts));
}

test('LC-41: máy mới được cấp phép riêng KHÔNG làm máy cũ (offline) mất hiệu lực; máy cũ dùng đến hết hạn rồi mới EXPIRED', async t => {
  let ms = Date.now();
  const hetHan = Math.floor(ms / 1000) + 30 * NGAY;   // theo đồng hồ ảo ms, không theo nowS(): tránh lệch ranh giới giây (như LC-35)
  const cu = may(t, MAY_CU, {now: () => ms});
  assert.equal((await kichHoat(cu, {expiresAt: hetHan})).ok, true);
  assert.equal(cu.valid, true);

  // "chuyển thiết bị": HAK cấp một giấy phép MỚI cho máy mới, cùng công ty, cùng sản phẩm, cùng khóa
  const moi = may(t, MAY_MOI, {now: () => ms});
  assert.equal((await kichHoat(moi, {expiresAt: hetHan + 60 * NGAY})).ok, true);
  assert.equal(moi.valid, true);

  // máy cũ đang offline: kiểm tra lại từ đầu (như mở lại app) vẫn hợp lệ, không có thông báo vô hiệu
  const cuMoMoi = new GiayPhep({dir: cu.dir, product: PRODUCT, tenHienThi: 'HAKQN thử', issuer: KHOA.publicKey, protect, unprotect, layMaMay: async () => MAY_CU, now: () => ms});
  const st = await cuMoMoi.kiemTra();
  assert.equal(st.valid, true, JSON.stringify(st));
  assert.equal(cuMoMoi.status().code, null); assert.equal(cuMoMoi.status().reason, null);
  assert.ok(cuMoMoi.status().daysRemaining >= 29 && cuMoMoi.status().daysRemaining <= 30);

  // vẫn dùng được cho đến sát hạn, kể cả sau nhiều tuần
  ms += 29 * NGAY * 1000; assert.equal(cuMoMoi.valid, true);
  assert.equal(cuMoMoi.status().warningDays, 1, 'cảnh báo sắp hết hạn theo hạn đã ký, không phải thông báo thu hồi');
  // hết hạn đã ký: dừng đúng lý do HẾT HẠN (không phải "bị vô hiệu")
  ms += 2 * NGAY * 1000; assert.equal(cuMoMoi.valid, false);
  assert.equal(cuMoMoi.status().code, 'EXPIRED'); assert.match(cuMoMoi.status().reason, /hết hạn/);

  // chép giấy phép của máy cũ sang máy mới vẫn bị từ chối (mã máy), đúng như LC-41 phần "máy mới"
  const dir3 = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lc3-')); t.after(() => fs.rmSync(dir3, {recursive: true, force: true}));
  fs.copyFileSync(cu.file, path.join(dir3, 'license.haklic'));
  const chep = new GiayPhep({dir: dir3, product: PRODUCT, tenHienThi: 'x', issuer: KHOA.publicKey, protect, unprotect, layMaMay: async () => MAY_MOI});
  assert.equal((await chep.kiemTra()).valid, false); assert.equal(chep.status().code, 'OTHER_MACHINE');
});

test('LC-41: không có kênh mạng nào trong mã xác minh giấy phép nên máy cũ không thể bị "tuyên bố vô hiệu tức thì" từ xa', () => {
  for (const f of ['capphep.js', 'giayphep.js', 'license-clock.js', 'mamay.js']) {
    const code = fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /require\(['"](node:)?(https?|net|tls|dns|dgram|http2)['"]\)|\bfetch\s*\(|XMLHttpRequest|WebSocket/, f + ' không được gọi mạng');
  }
});

test('LC-37: không có thu hồi giấy phép offline — một cấp phép khác (kể cả cờ revoked trong cấu hình) không vô hiệu giấy phép đang dùng', async t => {
  const g = may(t, MAY_CU);
  assert.equal((await kichHoat(g, {config: {TenCty: 'A', MST: '4001234567'}})).ok, true);
  // phản hồi/file hợp lệ nhưng do HAK ký cho phiên khác, hoặc mang cờ "thu hồi", không đụng giấy phép đã lưu
  const khac = may(t, MAY_CU);
  assert.equal((await kichHoat(khac, {config: {revoked: true, revokedAt: nowS(), status: 'REVOKED'}})).ok, true, 'cờ revoked chỉ là dữ liệu cấu hình, verifier không thực thi');
  assert.equal(khac.valid, true, 'cờ revoked trong cấu hình KHÔNG làm giấy phép mất hiệu lực');
  assert.equal(g.valid, true);
  assert.equal((await g.kiemTra()).valid, true);
  // mã nguồn xác minh không có danh sách thu hồi / CRL / OCSP
  for (const f of ['capphep.js', 'giayphep.js', 'license-clock.js']) {
    const code = fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /revok|revocation|\bcrl\b|ocsp|blocklist|denylist|thu\s*hồi/i, f + ' không có cơ chế thu hồi');
  }
});

test('LC-38: verifier ghim MỘT khóa công khai (không có revision/key id); file ký bằng khóa xoay vòng chỉ dùng được khi app mang khóa mới', async t => {
  const policy = JSON.parse(fs.readFileSync(path.join(SRC, 'license-policy.json'), 'utf8'));
  assert.deepEqual(Object.keys(policy).sort(), ['batBuocCongTy', 'publicKey', 'publicKeySha256', 'qa'], 'chính sách chỉ có một publicKey, không có danh sách khóa/revision');
  assert.equal(typeof policy.publicKey, 'string');

  const cu = KHOA, moi = taoKhoaThu();
  const g = may(t, MAY_CU);                                   // app ghim khóa cũ
  const {wire} = await g.taoYeuCau();
  const r = await g.nhan(maPhanHoi(wire, moi), taoFile(wire, moi));
  assert.equal(r.ok, false); assert.equal(r.code, 'SIGNATURE'); assert.equal(g.valid, false);
  assert.equal(fs.existsSync(g.file), false, 'từ chối thì không ghi file giấy phép');

  // app phát hành với khóa mới (cách duy nhất để xoay khóa trong 3.9.1: phát hành bản app mới) chấp nhận file ký bằng khóa mới
  const g2 = may(t, MAY_CU, {issuer: moi.publicKey});
  assert.equal((await kichHoat(g2, {}, moi)).ok, true);
  // và không còn chấp nhận khóa cũ
  const g3 = may(t, MAY_CU, {issuer: moi.publicKey});
  const s3 = await g3.taoYeuCau();
  assert.equal((await g3.nhan(maPhanHoi(s3.wire, cu), taoFile(s3.wire, cu))).code, 'SIGNATURE');

  // trường revision/kid trong phong bì hoặc cấu hình không được thực thi (bỏ qua, không đổi kết quả xác minh)
  const g4 = may(t, MAY_CU), s4 = await g4.taoYeuCau();
  const file = taoFile(s4.wire, cu, {config: {revision: 99, kid: 'khoa-2027'}});
  assert.equal((await g4.nhan(maPhanHoi(s4.wire, cu), file)).ok, true);
  assert.deepEqual(g4.config, {revision: 99, kid: 'khoa-2027'}, 'chỉ là dữ liệu cấu hình');
  assert.doesNotMatch(fs.readFileSync(path.join(SRC, 'capphep.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), /\brevision\b|\bkid\b|keyId/i);
});

test('LC-35: giấy phép công ty A hết hạn không làm công ty B mất hiệu lực (file riêng, đồng hồ dùng chung); B vẫn mở lại được và file B không đổi', async t => {
  const {LicenseClock} = require('../src/license-clock');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lc35-')); t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  let ms = Date.now();
  const clock = new LicenseClock({dir, protect, unprotect, now: () => ms});
  const tao = mst => new GiayPhep({dir, product: PRODUCT, tenHienThi: 'HAKQN', issuer: KHOA.publicKey, protect, unprotect, clock, now: () => ms,
    layMaMay: async () => MAY_CU, fileName: 'license-' + mst + '.haklic'});
  const A = tao('4001234567'), B = tao('0401447476');
  assert.equal((await kichHoat(A, {expiresAt: nowS() + 10 * NGAY, config: {TenCty: 'A', MST: '4001234567'}})).ok, true);
  assert.equal((await kichHoat(B, {expiresAt: Math.floor(ms / 1000) + 60 * NGAY, config: {TenCty: 'B', MST: '0401447476'}})).ok, true);   // hạn tính theo đồng hồ ảo ms (không theo nowS()): tránh lệch 1 ngày khi kích hoạt vắt qua ranh giới giây (CI run 47887925952)
  const bytesB = fs.readFileSync(B.file), bytesA = fs.readFileSync(A.file);
  assert.notDeepEqual(bytesA, bytesB); assert.notEqual(A.file, B.file);

  ms += 20 * NGAY * 1000;   // quá hạn của A, còn hạn của B
  assert.equal(A.valid, false); assert.equal(A.status().code, 'EXPIRED');
  assert.equal(B.valid, true); assert.equal(B.status().code, null); assert.deepEqual(B.config, {TenCty: 'B', MST: '0401447476'});
  // mở lại (như chuyển công ty rồi khởi động lại): B hợp lệ, A vẫn hết hạn, không file nào bị ghi đè
  const A2 = tao('4001234567'), B2 = tao('0401447476');
  assert.equal((await B2.kiemTra()).valid, true);
  assert.equal((await A2.kiemTra()).valid, false); assert.equal(A2.status().code, 'EXPIRED');
  assert.deepEqual(fs.readFileSync(B.file), bytesB); assert.deepEqual(fs.readFileSync(A.file), bytesA);
  assert.equal(B2.status().daysRemaining >= 39 && B2.status().daysRemaining <= 40, true);
});
