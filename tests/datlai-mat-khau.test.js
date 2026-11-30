'use strict';
/* Đặt lại mật khẩu quản trị bằng giấy phép HAK: LocalAccount.resetPassword + GiayPhep.taoYeuCauDatLai / xacMinhDatLai.
 * Khóa HAK là khóa THỬ do tests/helpers/hak-issuer.js tạo. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {LocalAccount} = require('../src/local-account');
const {GiayPhep} = require('../src/giayphep');
const CP = require('../src/capphep');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('./helpers/hak-issuer');

const PRODUCT = 'com.hakgroup.hakqn', MAY = b64(crypto.randomBytes(16)), KHOA = taoKhoaThu();
const nowS = () => Math.floor(Date.now() / 1000);
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-datlai-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const protect = s => Buffer.from(s, 'utf8'), unprotect = b => Buffer.from(b).toString('utf8');
const gp = (t, over = {}) => new GiayPhep({dir: over.dir || tmp(t), product: PRODUCT, tenHienThi: 'HAKQN thử', issuer: KHOA.publicKey, protect, unprotect, layMaMay: async () => MAY, ...over});

/* Tạo tài khoản rồi mở lại như lần chạy sau (đang khóa, chờ đăng nhập). */
async function taiKhoanDaKhoa(t, user = 'quantri', pass = 'MatKhauCu-123') {
  const dir = tmp(t), a = new LocalAccount(dir, {requireSetup: true});
  const r = await a.request('create', {user, password: pass, confirm: pass});
  assert.equal(r.ok, true);
  return {dir, acc: new LocalAccount(dir)};
}

test('LocalAccount.resetPassword: đổi mật khẩu, giữ tên đăng nhập, KHÔNG tự đăng nhập; mật khẩu cũ hết dùng, mới dùng được', async t => {
  const {dir, acc} = await taiKhoanDaKhoa(t);
  assert.equal(acc.mode, 'account'); assert.equal(acc.unlocked, false);
  const truoc = JSON.parse(fs.readFileSync(path.join(dir, 'local-account.json'), 'utf8'));
  const r = await acc.resetPassword({password: 'MatKhauMoi-456', confirm: 'MatKhauMoi-456'});
  assert.deepEqual(r, {ok: true, user: 'quantri'});
  assert.equal(acc.unlocked, false, 'đặt lại xong vẫn phải đăng nhập');
  const sau = JSON.parse(fs.readFileSync(path.join(dir, 'local-account.json'), 'utf8'));
  assert.equal(sau.user, 'quantri'); assert.equal(sau.mode, 'account'); assert.equal(sau.version, 1);
  assert.notEqual(sau.salt, truoc.salt); assert.notEqual(sau.hash, truoc.hash);
  const m = new LocalAccount(dir);
  assert.equal((await m.request('login', {user: 'quantri', password: 'MatKhauCu-123'})).ok, false);
  assert.equal((await m.request('login', {user: 'quantri', password: 'MatKhauMoi-456'})).ok, true);
  assert.equal(m.unlocked, true);
  assert.deepEqual(fs.readdirSync(dir).filter(f => /\.tmp$/.test(f)), [], 'không để lại file tạm');
});

test('LocalAccount.resetPassword: từ chối mật khẩu ngắn/không khớp, sai chế độ, đang mở khóa; lỗi không đổi gì', async t => {
  const {dir, acc} = await taiKhoanDaKhoa(t);
  const goc = fs.readFileSync(path.join(dir, 'local-account.json'), 'utf8');
  assert.equal((await acc.resetPassword({password: 'ngan', confirm: 'ngan'})).ok, false);
  assert.equal((await acc.resetPassword({password: 'MatKhauMoi-456', confirm: 'khac-nhau-123'})).ok, false);
  assert.equal((await acc.resetPassword({password: 'x'.repeat(300), confirm: 'x'.repeat(300)})).ok, false);
  assert.equal((await acc.resetPassword(null)).ok, false);
  assert.equal(fs.readFileSync(path.join(dir, 'local-account.json'), 'utf8'), goc, 'lỗi không đổi file');
  // đang đăng nhập: không đặt lại bằng đường này
  assert.equal((await acc.request('login', {user: 'quantri', password: 'MatKhauCu-123'})).ok, true);
  assert.equal((await acc.resetPassword({password: 'MatKhauMoi-456', confirm: 'MatKhauMoi-456'})).ok, false);
  // chế độ một người dùng / chưa thiết lập: không có tài khoản để đặt lại
  const single = new LocalAccount(tmp(t)), setup = new LocalAccount(tmp(t), {requireSetup: true});
  assert.equal((await single.resetPassword({password: 'MatKhauMoi-456', confirm: 'MatKhauMoi-456'})).ok, false);
  assert.equal((await setup.resetPassword({password: 'MatKhauMoi-456', confirm: 'MatKhauMoi-456'})).ok, false);
  assert.equal(single.unlocked, true, 'không đổi trạng thái chế độ một người dùng');
});

test('LocalAccount.resetPassword: xóa bộ đếm sai mật khẩu (đang bị khóa 30 giây thì đăng nhập được ngay bằng mật khẩu mới)', async t => {
  const {dir} = await taiKhoanDaKhoa(t);
  let now = 1000000; const acc = new LocalAccount(dir, {now: () => now});
  for (let i = 0; i < 5; i++) await acc.request('login', {user: 'quantri', password: 'sai-mat-khau-' + i});
  assert.match((await acc.request('login', {user: 'quantri', password: 'MatKhauCu-123'})).error, /sai nhiều lần/);
  assert.equal((await acc.resetPassword({password: 'MatKhauMoi-456', confirm: 'MatKhauMoi-456'})).ok, true);
  assert.equal((await acc.request('login', {user: 'quantri', password: 'MatKhauMoi-456'})).ok, true);
});

test('GiayPhep.xacMinhDatLai: HAK cấp đúng (mã HAKA4 + file) → đạt; chỉ dùng được MỘT lần', async t => {
  const g = gp(t), {wire, tenApp} = await g.taoYeuCauDatLai();
  assert.match(wire, /^HAK4\./); assert.equal(tenApp, 'HAKQN thử');
  const r = CP.docMaYeuCau(wire);
  assert.equal(r.product, PRODUCT); assert.equal(r.machine, MAY);
  const reply = maPhanHoi(wire, KHOA), file = taoFile(wire, KHOA);
  const ok = await g.xacMinhDatLai(reply, file);
  assert.equal(ok.ok, true); assert.ok(ok.expiresAt > nowS());
  assert.equal(g.pendingReset, null);
  assert.equal((await g.xacMinhDatLai(reply, file)).ok, false, 'cùng phản hồi không dùng lần hai');
});

test('GiayPhep.xacMinhDatLai: từ chối thiếu một trong hai, khóa lạ, sửa chữ ký, yêu cầu cũ, hết hạn, máy khác, chưa có yêu cầu', async t => {
  const g = gp(t);
  assert.equal((await g.xacMinhDatLai('x', Buffer.from('y'))).ok, false, 'chưa tạo yêu cầu');
  const cu = await g.taoYeuCauDatLai(), moi = await g.taoYeuCauDatLai();
  assert.notEqual(cu.wire, moi.wire);
  const w = moi.wire, khac = taoKhoaThu(), file = taoFile(w, KHOA), reply = maPhanHoi(w, KHOA);
  assert.equal((await g.xacMinhDatLai('', file)).ok, false);
  assert.equal((await g.xacMinhDatLai(reply, Buffer.alloc(0))).ok, false);
  assert.equal((await g.xacMinhDatLai(maPhanHoi(w, khac), file)).ok, false, 'mã phản hồi do khóa lạ ký');
  assert.equal((await g.xacMinhDatLai(reply, taoFile(w, khac))).ok, false, 'file do khóa lạ ký');
  const env = JSON.parse(file.toString('utf8')), sig = Buffer.from(env.signature, 'base64url'); sig[3] ^= 1;
  assert.equal((await g.xacMinhDatLai(reply, Buffer.from(JSON.stringify({...env, signature: b64(sig)})))).ok, false);
  assert.equal((await g.xacMinhDatLai(maPhanHoi(cu.wire, KHOA), taoFile(cu.wire, KHOA))).ok, false, 'phản hồi của yêu cầu CŨ');
  assert.equal((await g.xacMinhDatLai(reply, taoFile(w, KHOA, {issuedAt: nowS() - 100, expiresAt: nowS() - 5}))).code, 'EXPIRED');
  // máy khác: mã máy lúc xác minh khác mã máy trong yêu cầu (yêu cầu tạo ở máy A, phản hồi mang sang máy B)
  let lan = 0; const khacMay = b64(crypto.randomBytes(16));
  const g2 = gp(t, {layMaMay: async () => (lan++ === 0 ? MAY : khacMay)});
  const y2 = await g2.taoYeuCauDatLai();
  assert.equal((await g2.xacMinhDatLai(maPhanHoi(y2.wire, KHOA), taoFile(y2.wire, KHOA))).code, 'OTHER_MACHINE');
  assert.equal(g.pendingReset.wire, w, 'các lần thử sai không làm mất yêu cầu đang chờ');
  assert.equal((await g.xacMinhDatLai(reply, file)).ok, true, 'cặp đúng vẫn nhận sau các lần sai');
});

test('GiayPhep.xacMinhDatLai: kiểm tra thêm (công ty) từ chối thì KHÔNG dùng hết yêu cầu; trả cấu hình cho nơi gọi', async t => {
  const g = gp(t), {wire} = await g.taoYeuCauDatLai(), reply = maPhanHoi(wire, KHOA), cfg = {TenCty: 'A', DiaChi: 'B', MST: '4001234567'};
  const file = taoFile(wire, KHOA, {config: cfg});
  const tu = await g.xacMinhDatLai(reply, file, () => ({ok: false, error: 'lệch MST', code: 'GP_LECH_MST'}));
  assert.deepEqual([tu.ok, tu.code, tu.error], [false, 'GP_LECH_MST', 'lệch MST']);
  assert.equal(g.pendingReset.wire, wire, 'yêu cầu vẫn còn');
  let thay; const ok = await g.xacMinhDatLai(reply, file, c => { thay = c; return {ok: true}; });
  assert.equal(ok.ok, true); assert.deepEqual(thay, cfg); assert.deepEqual(ok.config, cfg);
  assert.equal(g.pendingReset, null);
});

test('GiayPhep.xacMinhDatLai: giấy phép kích hoạt đã lưu / phản hồi của phiên kích hoạt KHÔNG dùng lại để đặt lại mật khẩu', async t => {
  const dir = tmp(t), g = gp(t, {dir});
  const k = await g.taoYeuCau(), fileKichHoat = taoFile(k.wire, KHOA), replyKichHoat = maPhanHoi(k.wire, KHOA);
  assert.equal((await g.nhan(replyKichHoat, fileKichHoat)).ok, true);
  const truoc = fs.readFileSync(g.file);
  await g.taoYeuCauDatLai();
  assert.equal((await g.xacMinhDatLai(replyKichHoat, fileKichHoat)).ok, false, 'phản hồi của phiên kích hoạt');
  const luu = JSON.parse(unprotect(truoc)); // file kích hoạt đã lưu trên máy
  assert.equal((await g.xacMinhDatLai(replyKichHoat, Buffer.from(luu.authorization, 'base64'))).ok, false, 'giấy phép đã lưu');
  assert.deepEqual(fs.readFileSync(g.file), truoc, 'không đụng tới giấy phép đang dùng');
  assert.equal((await g.kiemTra()).valid, true);
  assert.equal(g.pending, null, 'phiên kích hoạt không bị ảnh hưởng');
});

test('GiayPhep.xacMinhDatLai: không lưu gì xuống đĩa và không đổi trạng thái giấy phép', async t => {
  const dir = tmp(t), g = gp(t, {dir});
  const {wire} = await g.taoYeuCauDatLai();
  assert.equal((await g.xacMinhDatLai(maPhanHoi(wire, KHOA), taoFile(wire, KHOA))).ok, true);
  assert.deepEqual(fs.readdirSync(dir), [], 'không tạo file nào');
  assert.equal(g.valid, false); assert.equal(g.status().code, 'MISSING');
});
