'use strict';
/* Đợt 8 (phạm vi QA — HAKR1/HAKRA1 production vẫn TẮT, khóa QA tạo riêng mỗi lần chạy): RC-45, RC-48, RC-50, RC-28 (+ phần dùng chung RC-41).
 * Assertion trực tiếp trên BYTE tệp tài khoản (local-account.json, gồm lockout), từng trường (user, version, mode, lockout), băm toàn bộ SQLite và mọi tệp ngoài tệp đích. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {LocalAccount} = require('../src/local-account');
const HAKR1 = require('../src/hakr1');
const {RecoveryGrant} = require('../src/recovery-grant');
const {Store} = require('../src/store');

const OLD = 'Fixture-Initial-Password', NEW = 'Fixture-Renewed-Password';
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function protectPair() {
  const key = crypto.randomBytes(32);
  return {protect: s => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); const b = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]); },
    unprotect: b => { const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); }};
}
const scopeCty = (accountId = 'qa-admin') => ({kind: 'COMPANY_ADMIN', accountId, companyId: '4001234567', databaseId: '11111111-2222-4333-8444-555555555555', mst: '4001234567'});
function hienTruong(t, {audit} = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-d8-rc-')); t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const ctx = {product: HAKR1.PRODUCT_ID, machine: HAKR1.encodeBase64Url(crypto.randomBytes(16)), installationId: HAKR1.encodeBase64Url(crypto.randomBytes(16)), scope: scopeCty()};
  const key = crypto.generateKeyPairSync('ed25519'), pp = protectPair(); let clockMs = 1850000000 * 1000;
  const journalDir = path.join(dir, 'recovery-journal');
  const mk = () => new RecoveryGrant({publicKey: key.publicKey, now: () => clockMs, ...pp, journalDir, audit});
  const sign = wire => HAKR1.signResponse(wire, key.privateKey, key.publicKey, Math.floor(clockMs / 1000), {}).wire;
  return {dir, ctx, mk, gate: mk(), journalDir, sign, pp, advance: s => { clockMs += s * 1000; }, now: () => clockMs};
}
/* Tạo tài khoản rồi gây khóa: 5 lần sai → {failures:0, retryAt>0}; hoặc 3 lần sai → {failures:3} */
async function taoTaiKhoan(dir, name, user, sai, now) {
  const d = path.join(dir, name);
  assert.ok((await new LocalAccount(d, {requireSetup: true, now}).request('create', {user, password: OLD, confirm: OLD})).ok);
  const a = new LocalAccount(d, {now});
  for (let i = 0; i < sai; i++) assert.equal((await a.request('login', {user, password: 'sai-' + i})).ok, false);
  return {dir: d, file: path.join(d, 'local-account.json'), acc: new LocalAccount(d, {now})};
}
const doc = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const lock = f => doc(f).lockout;

test('RC-45 reset THẤT BẠI (sập ở STAGED/COMMITTING, lỗi audit bắt buộc, mật khẩu sai chính sách, ngữ cảnh lệch, phản hồi đã dùng): lockout và toàn bộ tệp tài khoản nguyên byte; chỉ reset thành công mới xóa lockout và chỉ của tài khoản đích', async t => {
  const h = hienTruong(t);
  const now = () => h.now();
  const tgt = await taoTaiKhoan(h.dir, 'target', 'qa-admin', 5, now);
  const other = await taoTaiKhoan(h.dir, 'other', 'qa-other', 5, now);
  const tgtBytes = fs.readFileSync(tgt.file), otherBytes = fs.readFileSync(other.file);
  assert.ok(lock(tgt.file).retryAt > 0, 'tiền điều kiện: tài khoản đích đang bị khóa'); assert.ok(lock(other.file).retryAt > 0);
  const phat = () => { const r = h.gate.issue(h.ctx); const resp = h.sign(r.wire); assert.ok(h.gate.authorize(resp, h.ctx).ok); return {r, resp}; };
  // 1. sập ở STAGED
  phat();
  let kq = await h.gate.reset(tgt.acc, () => h.ctx, {password: NEW, confirm: NEW}, () => {}, {onPhase: p => { if (p === 'STAGED') throw new Error('sập STAGED'); }});
  assert.equal(kq.ok, false); h.gate.recover();
  assert.deepEqual(fs.readFileSync(tgt.file), tgtBytes, 'sập ở STAGED: tệp đích (gồm lockout) nguyên byte');
  // 2. sập ở COMMITTING (trước khi ghi mật khẩu)
  phat();
  kq = await h.gate.reset(tgt.acc, () => h.ctx, {password: NEW, confirm: NEW}, () => {}, {onPhase: p => { if (p === 'COMMITTING') throw new Error('sập COMMITTING'); }});
  assert.equal(kq.ok, false); h.gate.recover();
  assert.deepEqual(fs.readFileSync(tgt.file), tgtBytes, 'sập ở COMMITTING: nguyên byte');
  // 3. mật khẩu sai chính sách / không khớp (không tiêu thụ phản hồi)
  phat();
  assert.equal((await h.gate.reset(tgt.acc, () => h.ctx, {password: 'ngan', confirm: 'ngan'})).code, 'RECOVERY_INPUT');
  assert.equal((await h.gate.reset(tgt.acc, () => h.ctx, {password: NEW, confirm: NEW + 'x'})).code, 'RECOVERY_INPUT');
  assert.deepEqual(fs.readFileSync(tgt.file), tgtBytes, 'lỗi nhập: nguyên byte');
  // 4. ngữ cảnh lệch (công ty/installation khác tại thời điểm ghi)
  const lech = {...h.ctx, scope: {...h.ctx.scope, companyId: '0309999999', mst: '0309999999'}};
  const kLech = await h.gate.reset(tgt.acc, () => lech, {password: NEW, confirm: NEW}, () => {});
  assert.equal(kLech.ok, false); assert.deepEqual(fs.readFileSync(tgt.file), tgtBytes, 'ngữ cảnh lệch: nguyên byte');
  // 5. lỗi audit bắt buộc
  const h2 = hienTruong(t, {audit: () => { throw new Error('đĩa đầy'); }}), t2 = await taoTaiKhoan(h2.dir, 'target', 'qa-admin', 5, () => h2.now());
  const b2 = fs.readFileSync(t2.file), r2 = h2.gate.issue(h2.ctx); assert.ok(h2.gate.authorize(h2.sign(r2.wire), h2.ctx).ok);
  assert.equal((await h2.gate.reset(t2.acc, () => h2.ctx, {password: NEW, confirm: NEW})).ok, false);
  assert.deepEqual(fs.readFileSync(t2.file), b2, 'lỗi audit: nguyên byte (lockout còn)');
  // 6. thất bại mọi kiểu: tài khoản KHÁC không bị đụng
  assert.deepEqual(fs.readFileSync(other.file), otherBytes);
  // 7. thành công: chỉ lockout của tài khoản đích bị xóa, các trường khác giữ, tài khoản khác nguyên byte
  phat();
  const ok = await h.gate.reset(tgt.acc, () => h.ctx, {password: NEW, confirm: NEW}, () => {});
  assert.equal(ok.ok, true, JSON.stringify(ok));
  const truoc = JSON.parse(tgtBytes.toString('utf8')), sau = doc(tgt.file);
  assert.deepEqual(sau.lockout, {failures: 0, retryAt: 0}, 'lockout của tài khoản đích bị xóa');
  assert.deepEqual({v: sau.version, mode: sau.mode, user: sau.user}, {v: truoc.version, mode: truoc.mode, user: truoc.user}, 'RC-48: user/version/mode không đổi sau reset');
  assert.notEqual(sau.hash, truoc.hash); assert.notEqual(sau.salt, truoc.salt);
  assert.deepEqual(Object.keys(sau).sort(), Object.keys(truoc).sort(), 'RC-48: không thêm/bớt trường nào');
  assert.deepEqual(fs.readFileSync(other.file), otherBytes, 'tài khoản khác: lockout và byte nguyên vẹn');
  assert.ok(lock(other.file).retryAt > 0);
  assert.equal((await new LocalAccount(other.dir, {now}).request('login', {user: 'qa-other', password: OLD})).ok, false, 'tài khoản khác vẫn bị khóa');
});

test('RC-50 reset thành công chỉ ghi tệp tài khoản đích + nhật ký recovery: SHA-256 toàn bộ SQLite, mọi tệp dữ liệu khác và danh sách tệp không đổi', async t => {
  const h = hienTruong(t);
  const data = path.join(h.dir, 'data'); fs.mkdirSync(data);
  const s = new Store(path.join(data, 'hakqn.sqlite')); s.save({v: 2, rs: {A: {id: 'A', info: {ma: 'CR1', ten: 'CHỦ A', cccd: '049000000001'}, forests: {}}}}); s.db.pragma('wal_checkpoint(TRUNCATE)'); s.close();
  fs.writeFileSync(path.join(data, 'settings.json'), '{"x":1}'); fs.writeFileSync(path.join(h.dir, 'license-4001234567.haklic'), 'LIC'); fs.writeFileSync(path.join(h.dir, 'license-clock.bin'), 'CLK'); fs.writeFileSync(path.join(h.dir, 'companies.json'), '{"items":[]}');
  const tgt = await taoTaiKhoan(h.dir, 'target', 'qa-admin', 5, () => h.now());
  const lietKe = d => { const out = {}; (function walk(p) { for (const n of fs.readdirSync(p).sort()) { const f = path.join(p, n); if (fs.statSync(f).isDirectory()) { if (f !== h.journalDir) walk(f); } else out[path.relative(h.dir, f)] = sha(f); } })(d); return out; };
  const truoc = lietKe(h.dir);
  const r = h.gate.issue(h.ctx); assert.ok(h.gate.authorize(h.sign(r.wire), h.ctx).ok);
  assert.equal((await h.gate.reset(tgt.acc, () => h.ctx, {password: NEW, confirm: NEW}, () => {})).ok, true);
  const sau = lietKe(h.dir);
  const doi = Object.keys({...truoc, ...sau}).filter(k => truoc[k] !== sau[k]);
  assert.deepEqual(doi, [path.join('target', 'local-account.json')], 'chỉ tệp tài khoản đích đổi; SQLite, settings, giấy phép, đồng hồ, registry nguyên byte');
  assert.equal(sau[path.join('data', 'hakqn.sqlite')], truoc[path.join('data', 'hakqn.sqlite')], 'SHA-256 toàn bộ SQLite không đổi');
});

test('RC-28 khởi động lại trong phiên recovery: grant đã cấp (chỉ trong RAM) mất, reset bị từ chối và tệp nguyên byte; phản hồi cũ không dùng lại được, phải xin yêu cầu và phản hồi mới', async t => {
  const h = hienTruong(t);
  const tgt = await taoTaiKhoan(h.dir, 'target', 'qa-admin', 5, () => h.now());
  const bytes = fs.readFileSync(tgt.file);
  const r = h.gate.issue(h.ctx), resp = h.sign(r.wire);
  assert.ok(h.gate.authorize(resp, h.ctx).ok, 'đã xác thực phản hồi, chưa đặt mật khẩu');
  h.advance(30);
  const moi = h.mk();                                         // khởi động lại tiến trình: cùng thư mục journal
  const kq = await moi.reset(tgt.acc, () => h.ctx, {password: NEW, confirm: NEW}, () => assert.fail('không được thu hồi phiên: không có thay đổi nào'));
  assert.equal(kq.ok, false, 'grant cũ không dùng được sau khi khởi động lại'); assert.deepEqual(fs.readFileSync(tgt.file), bytes);
  assert.equal(moi.getPending(h.ctx), null, 'yêu cầu đã dùng để xác thực không còn chờ: không thể tái dùng sau restart');
  assert.equal((await moi.reset(tgt.acc, () => h.ctx, {password: NEW, confirm: NEW})).ok, false, 'vẫn từ chối khi chưa xác thực lại');
  assert.deepEqual(fs.readFileSync(tgt.file), bytes);
  assert.equal(moi.authorize(resp, h.ctx).code, 'RECOVERY_NO_PENDING', 'phản hồi cũ không xác thực lại được: phải xin yêu cầu và phản hồi MỚI');
  const r2 = moi.issue(h.ctx); assert.notEqual(r2.request.requestId, r.request.requestId);
  assert.equal(moi.authorize(resp, h.ctx).ok, false, 'phản hồi của yêu cầu cũ vẫn không dùng được với yêu cầu mới');
  assert.ok(moi.authorize(h.sign(r2.wire), h.ctx).ok);
  assert.equal((await moi.reset(tgt.acc, () => h.ctx, {password: NEW, confirm: NEW}, () => {})).ok, true);
  assert.equal((await new LocalAccount(tgt.dir, {now: () => h.now()}).request('login', {user: 'qa-admin', password: NEW})).ok, true);
});

test('RC-41 sau khi xác thực phản hồi thành công nhưng CHƯA đặt mật khẩu: tài khoản vẫn khóa (unlocked=false), không đăng nhập bằng mật khẩu cũ, tệp nguyên byte, và việc hủy/đổi ngữ cảnh làm mất grant', async t => {
  const h = hienTruong(t);
  const tgt = await taoTaiKhoan(h.dir, 'target', 'qa-admin', 0, () => h.now());
  const bytes = fs.readFileSync(tgt.file);
  const r = h.gate.issue(h.ctx); assert.ok(h.gate.authorize(h.sign(r.wire), h.ctx).ok);
  assert.equal(tgt.acc.unlocked, false, 'xác thực phản hồi không mở khóa tài khoản'); assert.equal(tgt.acc.status().unlocked, false);
  assert.deepEqual(fs.readFileSync(tgt.file), bytes, 'chưa ghi gì');
  // đổi ngữ cảnh (người dùng chuyển sang công ty khác) trước khi đặt mật khẩu: grant không dùng được
  const lech = {...h.ctx, scope: scopeCty('qa-khac')};
  assert.equal((await h.gate.reset(tgt.acc, () => lech, {password: NEW, confirm: NEW})).ok, false);
  assert.deepEqual(fs.readFileSync(tgt.file), bytes);
  // grant đã bị tiêu hao bởi lần thử lệch: phải xác thực lại
  assert.equal((await h.gate.reset(tgt.acc, () => h.ctx, {password: NEW, confirm: NEW})).ok, false, 'không còn grant sau khi lệch ngữ cảnh');
  assert.equal((await tgt.acc.request('login', {user: 'qa-admin', password: 'sai'})).ok, false);
});
