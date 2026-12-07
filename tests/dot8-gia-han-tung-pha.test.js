'use strict';
/* Đợt 8: TC-14, LC-46, TC-06, TC-07 — gia hạn giấy phép (GiayPhep.nhan với kiemTraThem) theo TỪNG PHA GHI.
 * Gia hạn ghi nguyên tử một tệp (theo thiết kế, không có journal gia hạn riêng): protect → mkdir → ghi tệp tạm (wx) → đổi tên đè. Mỗi pha được chèn lỗi
 * (và một ca "sập" để lại tệp tạm mồ côi). Assertion: byte giấy phép cũ, trạng thái đang dùng (hạn cũ), phiên chờ còn nguyên, không tệp tạm, mở lại bằng
 * tiến trình/đối tượng mới vẫn hợp lệ với hạn cũ, thử lại cùng phản hồi thì thành công. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const CP = require('../src/capphep');
const {GiayPhep} = require('../src/giayphep');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('./helpers/hak-issuer');

const PRODUCT = 'com.hakgroup.hakqn', MAY = b64(crypto.randomBytes(16)), KHOA = taoKhoaThu(), MST = '4001234567';
const nowS = () => Math.floor(Date.now() / 1000);
const protectGia = s => { const k = Buffer.alloc(32, 7), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv); const d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]); };
const unprotectGia = b => { const k = Buffer.alloc(32, 7), d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };
function gp(dir, over = {}) { return new GiayPhep({dir, product: PRODUCT, tenHienThi: 'HAKQN thử', issuer: KHOA.publicKey, protect: protectGia, unprotect: unprotectGia, layMaMay: async () => MAY, fileName: 'license-' + MST + '.haklic', ...over}); }
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const ganFs = (name, fn) => { const real = fs[name]; fs[name] = fn(real); return () => { fs[name] = real; }; };

/* Giấy phép đang dùng hết hạn sau 1 ngày; gia hạn kéo tới 2 ngày. Trả {a, dir, oldBytes, oldEnd, newEnd, reply, signed(cfg,end), check} */
async function hienTruong(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-d8-gh-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const a = gp(dir), oldEnd = nowS() + 86400, newEnd = oldEnd + 86400;
  const first = await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(first.wire, KHOA), taoFile(first.wire, KHOA, {config: {mst: MST}, expiresAt: oldEnd}))).ok, true);
  const next = await a.taoYeuCau();
  const check = (cfg, expiry) => cfg.mst !== MST ? {ok: false, code: 'GP_LECH_MST'} : expiry < oldEnd ? {ok: false, code: 'GP_NGAN_HON'} : {ok: true};
  return {a, dir, oldEnd, newEnd, oldBytes: fs.readFileSync(a.file), next, sess: a.pending, reply: maPhanHoi(next.wire, KHOA), check,
    signed: (cfg, end) => taoFile(next.wire, KHOA, {config: cfg, expiresAt: end})};
}
const dsDir = dir => fs.readdirSync(dir).sort();
/* Sau lỗi: giấy phép cũ nguyên byte, đối tượng và đối tượng mở lại đều thấy hạn cũ, phiên chờ còn, không tệp tạm */
async function khangDinhGiuCu(h, tenFile0) {
  assert.deepEqual(fs.readFileSync(h.a.file), h.oldBytes, 'byte giấy phép cũ không đổi');
  assert.equal(h.a.trangThai.valid, true); assert.equal(h.a.trangThai.expiresAt, h.oldEnd, 'trạng thái đang dùng vẫn là hạn cũ');
  assert.ok(h.a.pending, 'phiên yêu cầu gia hạn còn nguyên để thử lại');
  assert.deepEqual(dsDir(h.dir), tenFile0, 'thư mục chỉ còn đúng tệp giấy phép (không .tmp mồ côi)');
  const mo = gp(h.dir); assert.equal((await mo.kiemTra()).valid, true); assert.equal(mo.trangThai.expiresAt, h.oldEnd, 'tiến trình mới đọc lại thấy hạn cũ');
}
async function thuLaiThanhCong(h) {
  const r = await h.a.nhan(h.reply, h.signed({mst: MST}, h.newEnd), h.check);
  assert.equal(r.ok, true, JSON.stringify(r));
  const mo = gp(h.dir); assert.equal((await mo.kiemTra()).valid, true); assert.equal(mo.trangThai.expiresAt, h.newEnd);
  assert.deepEqual(dsDir(h.dir), ['license-' + MST + '.haklic']);
  assert.equal(h.a.pending, null, 'phiên dùng một lần sau khi thành công');
}

const PHA = [
  ['protect (mã hóa bản ghi)', t => ({protect: () => { throw new Error('DPAPI lỗi'); }})],
  ['mkdir', null],
  ['ghi tệp tạm (hết dung lượng giữa chừng, đã ghi dở)', null],
  ['đổi tên tệp tạm đè giấy phép (EBUSY/EPERM)', null]
];
for (const [ten] of PHA) {
  test('TC-14/LC-46 gia hạn lỗi ở pha ' + ten + ': giữ giấy phép cũ, phiên chờ còn, không tệp tạm; thử lại cùng phản hồi thành công', async t => {
    const h = await hienTruong(t), ten0 = dsDir(h.dir);
    assert.deepEqual(ten0, ['license-' + MST + '.haklic']);
    let undo = () => {}, orig = h.a.protect;
    if (ten.startsWith('protect')) h.a.protect = () => { throw new Error('DPAPI lỗi'); };
    else if (ten === 'mkdir') undo = ganFs('mkdirSync', real => function (p, ...r) { if (String(p) === h.dir) throw Object.assign(new Error('EACCES: permission denied, mkdir'), {code: 'EACCES'}); return real.call(this, p, ...r); });
    else if (ten.startsWith('ghi tệp tạm')) undo = ganFs('writeFileSync', real => function (p, d, ...r) { if (/\.tmp$/.test(String(p))) { real.call(this, p, Buffer.from(d).subarray(0, 7), ...r); throw Object.assign(new Error('ENOSPC: no space left on device, write'), {code: 'ENOSPC'}); } return real.call(this, p, d, ...r); });
    else undo = ganFs('renameSync', real => function (from, to, ...r) { if (/\.tmp$/.test(String(from))) throw Object.assign(new Error('EBUSY: resource busy or locked, rename'), {code: 'EBUSY'}); return real.call(this, from, to, ...r); });
    let r;
    try { r = await h.a.nhan(h.reply, h.signed({mst: MST}, h.newEnd), h.check); } finally { undo(); h.a.protect = orig; }
    assert.equal(r.ok, false, 'lỗi pha ' + ten + ' phải báo thất bại');
    assert.match(r.error, /Không lưu được giấy phép/);
    await khangDinhGiuCu(h, ten0);
    await thuLaiThanhCong(h);
  });
}

test('TC-14/LC-46 sập tiến trình sau khi ghi xong tệp tạm, trước khi đổi tên: tệp tạm mồ côi không làm hỏng giấy phép cũ; mở lại và gia hạn lại thành công', async t => {
  const h = await hienTruong(t);
  // mô phỏng sập thật: đổi tên không xảy ra VÀ không có cơ hội dọn tệp tạm (finally không chạy)
  const undoR = ganFs('renameSync', real => function (from, to, ...r) { if (/\.tmp$/.test(String(from))) { const e = new Error('SIGKILL'); e.code = 'EIO'; throw e; } return real.call(this, from, to, ...r); });
  const undoM = ganFs('rmSync', real => function (p, ...r) { if (/\.tmp$/.test(String(p))) return; return real.call(this, p, ...r); });
  try { const r = await h.a.nhan(h.reply, h.signed({mst: MST}, h.newEnd), h.check); assert.equal(r.ok, false); } finally { undoR(); undoM(); }
  const orphans = dsDir(h.dir).filter(n => /\.tmp$/.test(n));
  assert.equal(orphans.length, 1, 'tiến trình sập để lại đúng một tệp tạm');
  assert.deepEqual(fs.readFileSync(h.a.file), h.oldBytes, 'giấy phép cũ nguyên byte dù có tệp tạm mồ côi');
  const mo = gp(h.dir); assert.equal((await mo.kiemTra()).valid, true); assert.equal(mo.trangThai.expiresAt, h.oldEnd);
  // khởi động lại: phải xin yêu cầu mới (phiên RAM đã mất), gia hạn thành công dù còn tệp tạm cũ
  const next2 = await mo.taoYeuCau();
  const r2 = await mo.nhan(maPhanHoi(next2.wire, KHOA), taoFile(next2.wire, KHOA, {config: {mst: MST}, expiresAt: h.newEnd}), h.check);
  assert.equal(r2.ok, true); const mo2 = gp(h.dir); await mo2.kiemTra(); assert.equal(mo2.trangThai.expiresAt, h.newEnd);
});

test('TC-06 gia hạn bằng giấy phép hợp lệ về chữ ký nhưng cho ỨNG DỤNG KHÁC (product khác) hoặc MÁY KHÁC: từ chối trước khi ghi, giấy phép cũ nguyên byte', async t => {
  const h = await hienTruong(t), ten0 = dsDir(h.dir);
  // phiên chờ do app khác (com.hakgroup.luong) tạo: phản hồi + tệp .haksetup hoàn toàn hợp lệ cho phiên đó
  const khac = CP.phienMoi('com.hakgroup.luong', MAY);
  const fileKhac = taoFile(khac.wire, KHOA, {config: {mst: MST}, expiresAt: h.newEnd});
  h.a.pending = khac;
  let goiKiemThem = 0;
  const r = await h.a.nhan(maPhanHoi(khac.wire, KHOA), fileKhac, (c, e) => { goiKiemThem++; return h.check(c, e); });
  assert.equal(r.ok, false); assert.equal(r.code, 'OTHER_PRODUCT');
  assert.equal(goiKiemThem, 0, 'từ chối trước cả bước kiểm tra thay thế/ghi');
  assert.deepEqual(fs.readFileSync(h.a.file), h.oldBytes); assert.deepEqual(dsDir(h.dir), ten0); assert.equal(h.a.trangThai.expiresAt, h.oldEnd);
  // máy khác: cùng product nhưng phiên được tạo cho mã máy khác
  const may2 = b64(crypto.randomBytes(16)), s2 = CP.phienMoi(PRODUCT, may2);
  h.a.pending = s2;
  const r2 = await h.a.nhan(maPhanHoi(s2.wire, KHOA), taoFile(s2.wire, KHOA, {config: {mst: MST}, expiresAt: h.newEnd}), h.check);
  assert.equal(r2.ok, false); assert.equal(r2.code, 'OTHER_MACHINE');
  assert.deepEqual(fs.readFileSync(h.a.file), h.oldBytes); assert.deepEqual(dsDir(h.dir), ten0);
  // khác MST / hạn ngắn hơn: bước kiểm tra thay thế từ chối, không ghi gì
  h.a.pending = h.sess;
  assert.equal((await h.a.nhan(h.reply, h.signed({mst: '0309999999'}, h.newEnd), h.check)).code, 'GP_LECH_MST');
  assert.equal((await h.a.nhan(h.reply, h.signed({mst: MST}, h.oldEnd - 60), h.check)).code, 'GP_NGAN_HON');
  assert.deepEqual(fs.readFileSync(h.a.file), h.oldBytes); assert.deepEqual(dsDir(h.dir), ten0); assert.ok(h.a.pending, 'phiên chờ còn để thử lại với giấy phép đúng');
  // ví dụ đối chứng: phiên đúng product + máy thì gia hạn được
  h.a.pending = h.sess;
  assert.equal((await h.a.nhan(h.reply, h.signed({mst: MST}, h.newEnd), h.check)).ok, true);
});

test('TC-07 hủy gia hạn (bỏ phiên yêu cầu) rồi gửi phản hồi cũ: không ghi gì; lỗi gia hạn không làm đổi tệp nào khác trong thư mục; ứng viên hợp lệ chỉ dùng được một lần', async t => {
  const h = await hienTruong(t), ten0 = dsDir(h.dir);
  const dau = Object.fromEntries(ten0.map(n => [n, sha(fs.readFileSync(path.join(h.dir, n)))]));
  h.a.pending = null;   // tương đương renew:cancel (main.js đặt renewal=null và phiên bị bỏ)
  const r = await h.a.nhan(h.reply, h.signed({mst: MST}, h.newEnd), h.check);
  assert.equal(r.ok, false); assert.match(r.error, /Chưa có mã yêu cầu/);
  assert.deepEqual(fs.readFileSync(h.a.file), h.oldBytes); assert.equal(h.a.trangThai.expiresAt, h.oldEnd);
  // phiên thay đổi giữa lúc xác minh (hủy + tạo mới): SESSION_CHANGED, không ghi
  h.a.pending = h.sess;
  const lay = h.a.layMaMay; let xong; h.a.layMaMay = () => new Promise(res => { xong = () => res(MAY); });
  const dangGui = h.a.nhan(h.reply, h.signed({mst: MST}, h.newEnd), h.check);
  await new Promise(r2 => setImmediate(r2)); h.a.pending = null; xong(); h.a.layMaMay = lay;
  const r2 = await dangGui; assert.equal(r2.ok, false); assert.equal(r2.code, 'SESSION_CHANGED');
  const sau = Object.fromEntries(dsDir(h.dir).map(n => [n, sha(fs.readFileSync(path.join(h.dir, n)))]));
  assert.deepEqual(sau, dau, 'mọi tệp trong thư mục giấy phép nguyên byte sau hủy/lỗi');
});
