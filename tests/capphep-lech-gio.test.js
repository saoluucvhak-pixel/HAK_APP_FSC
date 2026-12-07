'use strict';
/* Lệch đồng hồ giữa máy cấp phép (HTML quản trị, issuedAt = giây hiện tại của trình duyệt) và máy người dùng (app):
 * issuedAt trong tương lai tới ISSUED_AT_FUTURE_SKEW_SEC được chấp nhận; xa hơn bị từ chối. Hạn dùng (expiresAt), chữ ký, ràng buộc phiên/máy/sản phẩm,
 * dùng một lần và phát hiện đồng hồ lùi (license-clock) KHÔNG đổi. Phủ cả các đường: moFile, kích hoạt (nhan), đặt lại mật khẩu (xacMinhDatLai),
 * nạp giấy phép đã lưu lúc khởi động (kiemTra), valid (kiểm tra hạn mỗi lần quyết định) và license-clock. Khóa HAK là khóa THỬ (tests/helpers/hak-issuer.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const CP = require('../src/capphep');
const {GiayPhep} = require('../src/giayphep');
const {LicenseClock} = require('../src/license-clock');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('./helpers/hak-issuer');

const PRODUCT = 'com.hakgroup.hakqn', MAY = b64(crypto.randomBytes(16)), KHOA = taoKhoaThu();
const SKEW = 120;                       // chính sách dung sai issuedAt tương lai (giây); đổi giá trị này phải đổi cả tài liệu và bằng chứng
const T = 1800000000;                   // "giờ app" cố định (giây Unix)
const NGAY = 86400;
const loi = (fn, code) => assert.throws(fn, e => e instanceof CP.LoiCapPhep && (!code || e.code === code), 'phải báo LoiCapPhep' + (code ? ' ' + code : ''));
const open = (file, session, over = {}) => CP.moFile(file, {issuer: KHOA.publicKey, session, machine: MAY, product: PRODUCT, now: T, ...over});
const file = (wire, d, over = {}) => taoFile(wire, KHOA, {issuedAt: T + d, expiresAt: T + NGAY, ...over});   // d = issuedAt - giờ app (giây)
const khacMay = async () => b64(crypto.randomBytes(16));

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lechgio-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const protect = s => Buffer.from(s, 'utf8'), unprotect = b => Buffer.from(b).toString('utf8');
/* Đồng hồ giả: wall (ms) điều khiển được; GiayPhep dùng LicenseClock như app thật. */
function may(t) {
  const st = {wall: T * 1000, dir: tmp(t)};
  st.moiClock = () => new LicenseClock({dir: st.dir, protect, unprotect, now: () => st.wall});   // như một lần khởi động mới của app
  st.clock = st.moiClock();
  st.gp = (over = {}) => new GiayPhep({dir: st.dir, product: PRODUCT, tenHienThi: 'HAKQN thử', issuer: KHOA.publicKey, protect, unprotect, layMaMay: async () => MAY, now: () => st.wall, clock: st.clock, ...over});
  return st;
}

test('hằng số: dung sai issuedAt tương lai là 120 s (hữu hạn, không lớn hơn dung sai đồng hồ lùi của license-clock)', () => {
  assert.equal(CP.ISSUED_AT_FUTURE_SKEW_SEC, SKEW);
  assert.equal(new LicenseClock({dir: os.tmpdir(), protect, unprotect}).tolerance / 1000, SKEW);
});

test('moFile: issuedAt lệch DƯƠNG trong ngưỡng được chấp nhận (0, +1, +60, đúng +120); vượt ngưỡng (+121, +300, +1 giờ, +1 ngày) bị từ chối EXPIRED', () => {
  for (const d of [0, 1, 5, 60, SKEW]) { const s = CP.phienMoi(PRODUCT, MAY); assert.equal(open(file(s.wire, d), s).issuedAt, T + d, 'd=' + d); }
  for (const d of [SKEW + 1, 300, 3600, NGAY]) { const s = CP.phienMoi(PRODUCT, MAY); loi(() => open(file(s.wire, d), s), 'EXPIRED'); }
});

test('moFile: issuedAt lệch ÂM (cũ) luôn được chấp nhận miễn còn hạn: -1, -5, -1 giờ, -30 ngày', () => {
  for (const d of [-1, -5, -3600, -30 * NGAY]) { const s = CP.phienMoi(PRODUCT, MAY); assert.equal(open(file(s.wire, d), s).expiresAt, T + NGAY, 'd=' + d); }
});

test('moFile: hạn dùng KHÔNG nới theo dung sai — expiresAt đã qua, bằng giờ app, sát ngưỡng, hết hạn sau khi mở', () => {
  const kq = (d, exp) => { const s = CP.phienMoi(PRODUCT, MAY); return () => open(taoFile(s.wire, KHOA, {issuedAt: T + d, expiresAt: exp}), s); };
  loi(kq(-100, T - 10), 'EXPIRED');            // đã qua
  loi(kq(-100, T - 1), 'EXPIRED');             // vừa qua 1 s
  loi(kq(-100, T), 'EXPIRED');                 // đúng giờ app: hết hạn (expiresAt <= now)
  assert.equal(kq(-100, T + 1)().expiresAt, T + 1);   // còn 1 s: chấp nhận
  loi(kq(SKEW, T), 'EXPIRED');                 // issuedAt trong ngưỡng nhưng hạn không còn: vẫn từ chối
  loi(kq(SKEW, T + SKEW), 'EXPIRED');          // expiresAt = issuedAt
  loi(kq(SKEW, T + SKEW - 1), 'EXPIRED');      // expiresAt < issuedAt
  loi(kq(0, T), 'EXPIRED');
  assert.equal(kq(SKEW, T + SKEW + 1)().expiresAt, T + SKEW + 1);   // hạn ngắn nhất hợp lệ
  // dung sai không kéo dài hạn: cùng file, giờ app tới hạn hoặc sau hạn → từ chối
  const s = CP.phienMoi(PRODUCT, MAY), f = file(s.wire, SKEW, {expiresAt: T + 600});
  open(f, s); loi(() => open(f, s, {now: T + 599 + 1}), 'EXPIRED'); loi(() => open(f, s, {now: T + 5000}), 'EXPIRED');
  assert.equal(open(f, s, {now: T + 599}).expiresAt, T + 600);
});

test('moFile: issuedAt/expiresAt không phải số nguyên an toàn bị từ chối (chuỗi, số thực, null, quá lớn, boolean)', () => {
  for (const bad of ['1', T + 0.5, null, Number.MAX_SAFE_INTEGER + 2, true]) {
    const s = CP.phienMoi(PRODUCT, MAY);
    loi(() => open(taoFile(s.wire, KHOA, {mutate: st => { st.issuedAt = bad; return st; }}), s), 'EXPIRED');
    const s2 = CP.phienMoi(PRODUCT, MAY);
    loi(() => open(taoFile(s2.wire, KHOA, {issuedAt: T, mutate: st => { st.expiresAt = bad; return st; }}), s2), 'EXPIRED');
  }
});

test('moFile: dung sai không làm yếu ràng buộc khác — file trong ngưỡng vẫn bị từ chối khi sai chữ ký, bị sửa, phiên/máy/sản phẩm khác, định dạng', () => {
  const s = CP.phienMoi(PRODUCT, MAY), khac = CP.phienMoi(PRODUCT, MAY), f = file(s.wire, 90);
  open(f, s);                                                                           // đối chứng: đúng thì mở được
  loi(() => open(f, s, {machine: b64(crypto.randomBytes(16))}), 'OTHER_MACHINE');
  loi(() => open(f, s, {product: 'com.hakgroup.baocaongay'}), 'OTHER_PRODUCT');
  loi(() => open(f, khac), 'OTHER_REQUEST');                                            // phát lại cho phiên khác
  loi(() => open(file(khac.wire, 90), s), 'OTHER_REQUEST');
  loi(() => open(taoFile(s.wire, taoKhoaThu(), {issuedAt: T + 90, expiresAt: T + NGAY}), s), 'SIGNATURE');   // khóa lạ
  const env = JSON.parse(f.toString('utf8'));
  loi(() => open(Buffer.from(JSON.stringify({...env, body: env.body.slice(0, -2) + 'AA'})), s), 'SIGNATURE');   // body sửa
  const sig = Buffer.from(env.signature, 'base64url'); sig[0] ^= 0xff;
  loi(() => open(Buffer.from(JSON.stringify({...env, signature: b64(sig)})), s), 'SIGNATURE');
  // sửa expiresAt trong body rồi KHÔNG ký lại: chữ ký sai → từ chối trước khi xét thời gian
  const body = JSON.parse(Buffer.from(env.body, 'base64url').toString('utf8')); body.expiresAt = T + 10 * 365 * NGAY;
  loi(() => open(Buffer.from(JSON.stringify({...env, body: b64(JSON.stringify(body))})), s), 'SIGNATURE');
  loi(() => open(file(s.wire, 90, {format: 'haksetup-ed25519-v3'}), s));
  loi(() => open(file(s.wire, 90, {mutate: st => { st.ciphertext = b64(crypto.randomBytes(40)); return st; }}), s), 'DECRYPT');
});

/* ---- Đường KÍCH HOẠT (GiayPhep.nhan) ---- */
test('kích hoạt: máy cấp phép chạy NHANH hơn app (+1, +100, +120 s) được nhận và lưu; +121 s và +1 giờ bị từ chối, không ghi gì, còn thử lại được', async t => {
  for (const d of [1, 100, SKEW]) {
    const m = may(t), a = m.gp(), {wire} = await a.taoYeuCau();
    const r = await a.nhan(maPhanHoi(wire, KHOA), file(wire, d));
    assert.equal(r.ok, true, 'd=' + d + ' ' + JSON.stringify(r)); assert.equal(a.valid, true); assert.ok(fs.existsSync(a.file));
  }
  for (const d of [SKEW + 1, 3600]) {
    const m = may(t), a = m.gp(), {wire} = await a.taoYeuCau();
    const r = await a.nhan(maPhanHoi(wire, KHOA), file(wire, d));
    assert.equal(r.ok, false, 'd=' + d); assert.equal(r.code, 'EXPIRED'); assert.equal(a.valid, false); assert.equal(fs.existsSync(a.file), false);
    assert.notEqual(a.pending, null, 'từ chối vì giờ không dùng hết phiên yêu cầu');
    assert.equal((await a.nhan(maPhanHoi(wire, KHOA), file(wire, 0))).ok, true, 'file đúng giờ sau đó được nhận');
  }
});

test('kích hoạt: máy cấp phép chạy CHẬM hơn app (issuedAt cũ -5 s, -1 giờ) được nhận; giấy phép đã hết hạn thì không', async t => {
  for (const d of [-5, -3600]) {
    const m = may(t), a = m.gp(), {wire} = await a.taoYeuCau();
    assert.equal((await a.nhan(maPhanHoi(wire, KHOA), file(wire, d))).ok, true, 'd=' + d);
  }
  const m = may(t), a = m.gp(), {wire} = await a.taoYeuCau();
  const r = await a.nhan(maPhanHoi(wire, KHOA), taoFile(wire, KHOA, {issuedAt: T - 100, expiresAt: T - 1}));
  assert.equal(r.ok, false); assert.equal(r.code, 'EXPIRED'); assert.equal(fs.existsSync(a.file), false);
});

test('kích hoạt: file trong ngưỡng vẫn bị từ chối khi phát lại cho phiên/máy/sản phẩm khác, sai mã phản hồi, file bị sửa; dùng lại sau khi nhận không được', async t => {
  const m = may(t), a = m.gp(), {wire} = await a.taoYeuCau(), f = file(wire, 100), reply = maPhanHoi(wire, KHOA);
  const khac = m.gp({layMaMay: khacMay}); await khac.taoYeuCau();
  assert.equal((await khac.nhan(reply, f)).ok, false, 'máy khác (phiên khác)');
  const kmay = m.gp({layMaMay: khacMay}); kmay.pending = a.pending;
  assert.equal((await kmay.nhan(reply, f)).code, 'OTHER_MACHINE');
  const kapp = m.gp({product: 'com.hakgroup.khac'}); kapp.pending = a.pending;
  assert.equal((await kapp.nhan(reply, f)).ok, false);
  assert.equal((await a.nhan(maPhanHoi(wire, taoKhoaThu()), f)).ok, false, 'mã phản hồi do khóa lạ ký');
  const env = JSON.parse(f.toString('utf8'));
  assert.equal((await a.nhan(reply, Buffer.from(JSON.stringify({...env, body: env.body.slice(0, -2) + 'AA'})))).ok, false, 'file bị sửa');
  assert.equal(fs.existsSync(a.file), false);
  assert.equal((await a.nhan(reply, f)).ok, true);
  assert.equal((await a.nhan(reply, f)).ok, false, 'phiên đã dùng: không nhận lần hai (phát lại)');
  const moi = m.gp(); await moi.taoYeuCau();
  assert.equal((await moi.nhan(reply, f)).ok, false, 'phản hồi cũ cho yêu cầu mới');
});

/* ---- Đường ĐẶT LẠI MẬT KHẨU (GiayPhep.xacMinhDatLai) ---- */
test('đặt lại mật khẩu: issuedAt +1/+100/+120 s và âm được chấp nhận; +121 s bị từ chối nhưng KHÔNG dùng hết yêu cầu', async t => {
  for (const d of [1, 100, SKEW, -5, -3600]) {
    const m = may(t), a = m.gp(), {wire} = await a.taoYeuCauDatLai();
    const r = await a.xacMinhDatLai(maPhanHoi(wire, KHOA), file(wire, d));
    assert.equal(r.ok, true, 'd=' + d + ' ' + JSON.stringify(r)); assert.equal(a.pendingReset, null, 'dùng một lần');
  }
  const m = may(t), a = m.gp(), {wire} = await a.taoYeuCauDatLai(), reply = maPhanHoi(wire, KHOA);
  const r = await a.xacMinhDatLai(reply, file(wire, SKEW + 1));
  assert.equal(r.ok, false); assert.equal(r.code, 'EXPIRED'); assert.notEqual(a.pendingReset, null);
  assert.equal((await a.xacMinhDatLai(reply, file(wire, 0))).ok, true, 'thử lại với file đúng giờ vẫn được');
});

test('đặt lại mật khẩu: hết hạn bị từ chối; file trong ngưỡng nhưng sai khóa/bị sửa/phiên khác/dùng lại/của phiên kích hoạt/máy khác đều bị từ chối', async t => {
  const m = may(t), a = m.gp(), {wire} = await a.taoYeuCauDatLai(), reply = maPhanHoi(wire, KHOA);
  assert.equal((await a.xacMinhDatLai(reply, taoFile(wire, KHOA, {issuedAt: T - 100, expiresAt: T}))).code, 'EXPIRED');
  assert.equal((await a.xacMinhDatLai(maPhanHoi(wire, taoKhoaThu()), file(wire, 100))).ok, false);
  assert.equal((await a.xacMinhDatLai(reply, taoFile(wire, taoKhoaThu(), {issuedAt: T + 100, expiresAt: T + NGAY}))).ok, false);
  const f = file(wire, 100), env = JSON.parse(f.toString('utf8'));
  assert.equal((await a.xacMinhDatLai(reply, Buffer.from(JSON.stringify({...env, signature: b64(Buffer.alloc(64))})))).ok, false);
  const kh = await a.taoYeuCau();                       // phiên kích hoạt (mã yêu cầu khác) không dùng để đặt lại
  assert.equal((await a.xacMinhDatLai(reply, file(kh.wire, 100))).code, 'OTHER_REQUEST');
  assert.equal((await a.xacMinhDatLai(maPhanHoi(kh.wire, KHOA), file(kh.wire, 100))).ok, false);
  assert.equal((await a.xacMinhDatLai(reply, f)).ok, true);
  assert.equal((await a.xacMinhDatLai(reply, f)).ok, false, 'dùng một lần: phát lại bị từ chối');
  const b = m.gp(), moi = await b.taoYeuCauDatLai();
  assert.notEqual(moi.wire, wire);
  assert.equal((await b.xacMinhDatLai(reply, f)).ok, false, 'phản hồi của yêu cầu cũ không dùng cho yêu cầu mới');
  const c = m.gp({layMaMay: khacMay}), w3 = (await c.taoYeuCauDatLai()).wire;   // yêu cầu lập cho máy lạ, người dùng ở máy MAY
  c.layMaMay = async () => MAY;
  assert.equal((await c.xacMinhDatLai(maPhanHoi(w3, KHOA), file(w3, 100))).code, 'OTHER_MACHINE');
});

/* ---- Đường NẠP giấy phép đã lưu lúc khởi động (GiayPhep.kiemTra) + valid + license-clock ---- */
test('khởi động lại: giấy phép nhận với issuedAt +100 s vẫn nạp được khi app mở lại sớm (giờ chưa tới issuedAt) — cùng dung sai', async t => {
  const m = may(t), a = m.gp(), {wire} = await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), file(wire, 100))).ok, true);
  m.wall += 5000;
  const b = m.gp({clock: m.moiClock()});
  assert.equal((await b.kiemTra()).valid, true);
  assert.equal(b.status().code, null);
});

test('khởi động lại: hết hạn thì khóa đúng sát hạn; dung sai KHÔNG kéo dài hạn', async t => {
  const m = may(t), a = m.gp(), {wire} = await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), file(wire, 100, {expiresAt: T + 600}))).ok, true);
  m.wall = (T + 599) * 1000; assert.equal(a.valid, true);                                     // còn 1 s
  assert.equal((await m.gp({clock: m.moiClock()}).kiemTra()).valid, true);
  m.wall = (T + 600) * 1000; assert.equal(a.valid, false); assert.equal(a.status().code, 'EXPIRED');   // đúng hạn: hết
  const r = await m.gp({clock: m.moiClock()}).kiemTra(); assert.equal(r.valid, false); assert.equal(r.code, 'EXPIRED');
});

test('khởi động lại: file lưu bị sửa/khác máy/khác khóa/khác sản phẩm vẫn bị khóa dù issuedAt trong ngưỡng', async t => {
  const m = may(t), a = m.gp(), {wire} = await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), file(wire, 100))).ok, true);
  assert.equal((await m.gp({layMaMay: khacMay}).kiemTra()).code, 'OTHER_MACHINE');
  assert.equal((await m.gp({issuer: taoKhoaThu().publicKey}).kiemTra()).code, 'SIGNATURE');
  assert.equal((await m.gp({product: 'com.hakgroup.khac'}).kiemTra()).valid, false);
  const obj = JSON.parse(fs.readFileSync(a.file, 'utf8')), env = JSON.parse(Buffer.from(obj.authorization, 'base64').toString('utf8'));
  obj.authorization = Buffer.from(JSON.stringify({...env, body: env.body.slice(0, -2) + 'AA'})).toString('base64');
  fs.writeFileSync(a.file, JSON.stringify(obj));
  assert.equal((await m.gp().kiemTra()).code, 'SIGNATURE');
});

test('license-clock: đồng hồ hệ thống lùi quá 120 s → mọi đường (valid, khởi động, kích hoạt, đặt lại) bị chặn dù file có issuedAt hợp lệ; lùi đúng 120 s còn trong dung sai', async t => {
  const m = may(t), a = m.gp(), {wire} = await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), file(wire, 0))).ok, true);
  m.wall += 10 * 60 * 1000;                                                    // app chạy tiếp: mốc cao nhất = T + 600
  assert.equal(a.valid, true);
  m.wall -= 120 * 1000;                                                        // lùi đúng 120 s: còn trong dung sai của đồng hồ
  assert.equal(a.valid, true);
  m.wall -= 1000;                                                              // lùi 121 s so với mốc cao nhất
  assert.equal(a.valid, false); assert.equal(a.status().code, 'CLOCK_ROLLBACK');
  assert.equal((await m.gp({clock: m.moiClock()}).kiemTra()).code, 'CLOCK_ROLLBACK');
  const k = m.gp(), y = await k.taoYeuCau();
  const r = await k.nhan(maPhanHoi(y.wire, KHOA), file(y.wire, -5));
  assert.equal(r.ok, false); assert.match(r.error, /Đồng hồ hệ thống đã bị lùi/); assert.equal(fs.existsSync(k.file) && k.valid, false);
  const g = m.gp(), d = await g.taoYeuCauDatLai();
  assert.equal((await g.xacMinhDatLai(maPhanHoi(d.wire, KHOA), file(d.wire, -5))).ok, false);
  assert.notEqual(g.pendingReset, null);
});

test('license-clock: lùi giờ hệ thống để kéo dài giấy phép đã hết hạn không có tác dụng (dung sai issuedAt không liên quan tới hạn)', async t => {
  const m = may(t), a = m.gp(), {wire} = await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), file(wire, -10, {expiresAt: T + 3600}))).ok, true);
  m.wall = (T + 7200) * 1000; assert.equal(a.valid, false);                    // hết hạn
  m.wall = T * 1000;                                                           // chỉnh giờ lùi lại để kéo dài hạn
  assert.equal(a.valid, false); assert.equal(a.status().code, 'EXPIRED');
  const b = m.gp({clock: m.moiClock()});
  assert.equal((await b.kiemTra()).valid, false); assert.equal(b.status().code, 'CLOCK_ROLLBACK');
});
