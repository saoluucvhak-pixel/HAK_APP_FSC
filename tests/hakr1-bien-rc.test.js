'use strict';
/* RC-04, RC-10, RC-14, RC-15, RC-21, RC-22: assertion theo MÃ LỖI và theo BIÊN cho giao thức HAKR1/HAKRA1 (chỉ phạm vi QA, khóa thử sinh tại chỗ;
 * HAKR1 production vẫn TẮT). Bổ sung cho tests/hakr1.test.js, không thay đổi mã sản phẩm. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const HAKR1 = require('../src/hakr1');

const NOW = 1850000000, TTL_REQ = 86400, SKEW = 60, TTL_RESP = 900;
const b64 = n => HAKR1.encodeBase64Url(crypto.randomBytes(n));
const ctx = () => ({product: HAKR1.PRODUCT_ID, machine: b64(16), installationId: b64(16),
  scope: {kind: 'COMPANY_ADMIN', accountId: 'admin-fsc', companyId: '4001234567', databaseId: '11111111-2222-4333-8444-555555555555', mst: '4001234567'}});
const loi = (fn, code) => assert.throws(fn, e => e instanceof HAKR1.RecoveryProtocolError && e.code === code, 'phải ném ' + code);
function cap() {
  const keys = crypto.generateKeyPairSync('ed25519'), c = ctx(), created = HAKR1.createRequest(c, NOW);
  const verify = (wire, over = {}) => HAKR1.verifyResponse(wire, {publicKey: keys.publicKey, expectedRequest: created.request, expectedContext: c, nowSec: NOW + 10, ...over});
  const sign = (o = {}, k = keys) => HAKR1.signResponse(created.wire, k.privateKey, k.publicKey, NOW, o);
  return {keys, c, created, verify, sign};
}

test('RC-04: khóa ghim — khóa công khai khác, phản hồi do cặp khóa lạ ký (kid lạ) hoặc kid sai định dạng đều ném RECOVERY_KEY; kid đúng nhưng chữ ký của khóa lạ ném RECOVERY_SIGNATURE', () => {
  const {keys, created, verify, sign} = cap(), lạ = crypto.generateKeyPairSync('ed25519');
  assert.equal(verify(sign().wire).body.requestId, created.request.requestId, 'đối chứng: khóa ghim đúng thì đạt');
  loi(() => verify(sign().wire, {publicKey: lạ.publicKey}), 'RECOVERY_KEY');                     // app ghim khóa khác với khóa đã ký
  loi(() => verify(sign({}, lạ).wire), 'RECOVERY_KEY');                                        // kẻ lạ ký bằng cặp khóa của mình, kid của chính nó
  for (const kid of ['', 'ngan', 'k'.repeat(65), 'có dấu', 'a b c d e f g h']) loi(() => verify(sign({kid}).wire), 'RECOVERY_KEY');
  loi(() => verify(sign({kid: HAKR1.encodeBase64Url(crypto.randomBytes(32))}).wire), 'RECOVERY_KEY');   // kid đúng định dạng nhưng không phải của khóa ghim
  const giaKid = HAKR1.signResponse(created.wire, lạ.privateKey, keys.publicKey, NOW);              // kid của khóa ghim, chữ ký của khóa lạ
  loi(() => verify(giaKid.wire), 'RECOVERY_SIGNATURE');
  const khongPhaiEd = crypto.generateKeyPairSync('x25519').publicKey;
  assert.throws(() => verify(sign().wire, {publicKey: khongPhaiEd}), 'khóa ghim không phải Ed25519 bị từ chối');
});

test('RC-10: giới hạn kích thước — request 2048/2049 và response 4096/4097 ký tự: vượt biên bị RECOVERY_INVALID (vượt giới hạn), đúng biên đi qua cổng kích thước rồi mới lỗi ở bước sau', () => {
  const {created, verify} = cap();
  const req = n => 'HAKR1.' + 'A'.repeat(n - 6), resp = n => 'HAKRA1.' + 'A'.repeat(n - 7);
  assert.equal(req(2048).length, 2048); assert.equal(resp(4096).length, 4096);
  loi(() => HAKR1.parseRequest(req(2049), NOW), 'RECOVERY_INVALID');
  assert.throws(() => HAKR1.parseRequest(req(2048), NOW), e => e.code !== 'RECOVERY_INVALID', 'đúng biên 2048: qua cổng kích thước, lỗi ở bước giải mã/chuẩn tắc');
  loi(() => verify(resp(4097)), 'RECOVERY_INVALID');
  assert.throws(() => verify(resp(4097)), /vượt giới hạn/);
  assert.throws(() => verify(resp(4096)), e => e.code === 'RECOVERY_INVALID' && /Cấu trúc/.test(e.message), 'đúng biên 4096: qua cổng kích thước, lỗi cấu trúc 3 phần');
  // response hợp lệ bị độn thêm cho vượt 4096 cũng bị từ chối trước khi giải mã
  const hopLe = created.wire; assert.ok(hopLe.length < 2048);
  loi(() => verify(cap().sign().wire + 'A'.repeat(4096)), 'RECOVERY_INVALID');
  // request/response thật luôn nằm trong giới hạn kể cả scope dài nhất
  const dai = ctx(); dai.scope.accountId = 'a'.repeat(64);
  const cr = HAKR1.createRequest(dai, NOW); assert.ok(cr.wire.length <= HAKR1.MAX_REQUEST_WIRE);
  const k = crypto.generateKeyPairSync('ed25519');
  assert.ok(HAKR1.signResponse(cr.wire, k.privateKey, k.publicKey, NOW).wire.length <= HAKR1.MAX_RESPONSE_WIRE);
});

test('RC-14: Company ID — chỉ đổi riêng companyId (ở phản hồi hoặc ở ngữ cảnh máy) bị RECOVERY_SCOPE; đổi cả companyId lẫn MST sang công ty khác cũng RECOVERY_SCOPE', () => {
  const {c, verify, sign} = cap();
  const khac = {...c.scope, companyId: '0309999999'};                                           // mst giữ nguyên
  loi(() => verify(sign({scope: khac}).wire), 'RECOVERY_SCOPE');
  assert.throws(() => verify(sign({scope: khac}).wire), /Mã công ty khôi phục không khớp MST/);
  loi(() => verify(sign().wire, {expectedContext: {...c, scope: khac}}), 'RECOVERY_SCOPE');    // phản hồi đúng, ngữ cảnh máy bị đổi companyId
  loi(() => verify(sign({scope: {...c.scope, companyId: ''}}).wire), 'RECOVERY_SCOPE');
  loi(() => verify(sign({scope: {...c.scope, companyId: '4001234567-001'}}).wire), 'RECOVERY_SCOPE');
  loi(() => verify(sign({scope: {...c.scope, companyId: '0309999999', mst: '0309999999'}}).wire), 'RECOVERY_SCOPE');   // nhất quán nhưng là công ty khác
  assert.equal(verify(sign().wire).body.scope.companyId, '4001234567');
});

test('RC-15: MST — chỉ đổi riêng MST (sai định dạng, 13 số khác, MST khác hợp lệ) bị RECOVERY_SCOPE; INSTALL_ADMIN mang MST bị RECOVERY_SCOPE', () => {
  const {c, verify, sign} = cap();
  for (const mst of ['0309999999', '4001234567001', '123', '40012345AB', '']) {
    loi(() => verify(sign({scope: {...c.scope, mst}}).wire), 'RECOVERY_SCOPE');                 // companyId giữ nguyên = MST gốc
  }
  loi(() => verify(sign().wire, {expectedContext: {...c, scope: {...c.scope, mst: '0309999999'}}}), 'RECOVERY_SCOPE');
  // chiều ngược: phản hồi INSTALL_ADMIN cho yêu cầu công ty và phạm vi cài đặt mang MST
  loi(() => verify(sign({scope: {kind: 'INSTALL_ADMIN', accountId: c.scope.accountId, companyId: '', databaseId: '', mst: c.scope.mst}}).wire), 'RECOVERY_SCOPE');
  loi(() => verify(sign({scope: {kind: 'INSTALL_ADMIN', accountId: c.scope.accountId, companyId: '', databaseId: '', mst: ''}}).wire), 'RECOVERY_SCOPE');
});

test('RC-21: request hết hạn — biên 24 giờ + 60 giây chính xác, mã RECOVERY_EXPIRED; thời hạn bị sửa là RECOVERY_EXPIRY; request ở tương lai quá dung sai bị từ chối; phản hồi tươi cho request quá hạn cũng bị từ chối', () => {
  const {created, c, verify, sign} = cap(), exp = created.request.expiresAt;
  assert.equal(exp, NOW + TTL_REQ);
  assert.ok(HAKR1.parseRequest(created.wire, exp + SKEW - 1), 'còn trong dung sai 60 giây');
  loi(() => HAKR1.parseRequest(created.wire, exp + SKEW), 'RECOVERY_EXPIRED');
  loi(() => HAKR1.parseRequest(created.wire, exp + SKEW + 3600), 'RECOVERY_EXPIRED');
  assert.ok(HAKR1.parseRequest(created.wire, NOW - SKEW), 'đồng hồ chậm đúng dung sai');
  loi(() => HAKR1.parseRequest(created.wire, NOW - SKEW - 1), 'RECOVERY_EXPIRED');
  loi(() => HAKR1.parseRequest(created.wire, 0), 'RECOVERY_CLOCK');
  loi(() => HAKR1.parseRequest(created.wire, NaN), 'RECOVERY_CLOCK');
  // sửa expiresAt (kéo dài hạn) làm sai quy tắc hạn cố định 24 giờ
  const bi = JSON.parse(created.raw); bi.expiresAt += 1;
  loi(() => HAKR1.parseRequest('HAKR1.' + HAKR1.encodeBase64Url(Buffer.from(JSON.stringify(Object.fromEntries(Object.entries(bi).sort(([a], [b]) => a < b ? -1 : 1))), 'utf8')), NOW), 'RECOVERY_EXPIRY');
  // verifyResponse: phản hồi mới ký nhưng request đã quá hạn
  const muon = exp + SKEW;
  loi(() => verify(sign({issuedAt: muon - 5, expiresAt: muon + 600}).wire, {nowSec: muon}), 'RECOVERY_EXPIRED');
  assert.ok(verify(sign({issuedAt: muon - 6, expiresAt: muon + 600}).wire, {nowSec: muon - 1}), 'ngay trước biên vẫn đạt');
  assert.ok(c);
});

test('RC-22: phản hồi hết hạn — biên expiresAt + 60 giây chính xác; TTL > 15 phút, phản hồi ký trước request quá dung sai hoặc ở tương lai, hạn ngược: đều RECOVERY_EXPIRED; trường thời gian không phải số nguyên: RECOVERY_EXPIRY', () => {
  const {created, verify, sign} = cap(), t0 = NOW + 10;
  const hopLe = sign({issuedAt: t0, expiresAt: t0 + TTL_RESP});
  assert.ok(verify(hopLe.wire, {nowSec: t0 + TTL_RESP + SKEW - 1}), 'còn trong dung sai 60 giây sau hạn');
  loi(() => verify(hopLe.wire, {nowSec: t0 + TTL_RESP + SKEW}), 'RECOVERY_EXPIRED');
  loi(() => verify(hopLe.wire, {nowSec: t0 + TTL_RESP + 3600}), 'RECOVERY_EXPIRED');
  loi(() => verify(sign({issuedAt: t0, expiresAt: t0 + TTL_RESP + 1}).wire, {nowSec: t0 + 1}), 'RECOVERY_EXPIRED');   // TTL dài hơn 15 phút
  assert.ok(verify(sign({issuedAt: t0, expiresAt: t0 + TTL_RESP}).wire, {nowSec: t0 + 1}), 'TTL đúng 15 phút đạt');
  loi(() => verify(sign({issuedAt: t0, expiresAt: t0}).wire, {nowSec: t0}), 'RECOVERY_EXPIRED');                       // hạn <= ngày cấp
  loi(() => verify(sign({issuedAt: t0, expiresAt: t0 - 1}).wire, {nowSec: t0}), 'RECOVERY_EXPIRED');
  loi(() => verify(sign({issuedAt: t0 + SKEW + 1, expiresAt: t0 + SKEW + 100}).wire, {nowSec: t0}), 'RECOVERY_EXPIRED');   // cấp ở tương lai
  loi(() => verify(sign({issuedAt: created.request.createdAt - SKEW - 1, expiresAt: created.request.createdAt + 100}).wire, {nowSec: t0}), 'RECOVERY_EXPIRED'); // cấp trước request
  loi(() => verify(sign({issuedAt: String(t0), expiresAt: t0 + 100}).wire), 'RECOVERY_EXPIRY');
  loi(() => verify(sign({issuedAt: t0, expiresAt: '9999999999'}).wire), 'RECOVERY_EXPIRY');
  loi(() => verify(hopLe.wire, {nowSec: 0}), 'RECOVERY_CLOCK');
  // thời hạn grant = min(5 phút, hạn request, hạn phản hồi + dung sai)
  assert.equal(verify(hopLe.wire, {nowSec: t0 + 1}).grantExpiresAt, t0 + 1 + 300);
  assert.equal(verify(sign({issuedAt: t0, expiresAt: t0 + 100}).wire, {nowSec: t0 + 1}).grantExpiresAt, t0 + 100 + SKEW);
});
