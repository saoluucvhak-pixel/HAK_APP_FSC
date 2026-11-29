'use strict';
/* Bộ phát hành HAK GIẢ LẬP cho kiểm thử: làm đúng như HTML quản trị (HAK-CapPhep.html, createSetup) nhưng bằng khóa THỬ.
 * Không bao giờ chứa khóa riêng chính thức của HAK. Dùng chung cho tests/*.test.js và scripts/e2e-capphep*.js. */
const crypto = require('node:crypto');

const b64 = b => Buffer.from(b).toString('base64url');
const utf8 = s => Buffer.from(s, 'utf8');

/* Cặp khóa Ed25519 thử: {publicKey: x (Base64URL), privateKey: KeyObject} */
function taoKhoaThu() {
  const {privateKey, publicKey} = crypto.generateKeyPairSync('ed25519');
  return {privateKey, publicKey: publicKey.export({format: 'jwk'}).x};
}

/* Mã phản hồi HAKA4. cho mã yêu cầu `wire`. */
function maPhanHoi(wire, khoa) {
  return 'HAKA4.' + b64(crypto.sign(null, utf8('hak-unlock-v4\n' + wire), khoa.privateKey));
}

/* File .haksetup (Buffer). opts: {config (mặc định {}), issuedAt, expiresAt (giây Unix), format, mutate(setup), mutateBody(bodyString)} */
function taoFile(wire, khoa, opts = {}) {
  const request = JSON.parse(Buffer.from(wire.slice(5), 'base64url').toString('utf8'));
  const now = Math.floor(Date.now() / 1000);
  const issuedAt = opts.issuedAt != null ? opts.issuedAt : now - 5, expiresAt = opts.expiresAt != null ? opts.expiresAt : now + 90 * 86400;
  const eph = crypto.generateKeyPairSync('x25519');
  const recipient = crypto.createPublicKey({key: {kty: 'OKP', crv: 'X25519', x: request.key}, format: 'jwk'});
  const shared = crypto.diffieHellman({privateKey: eph.privateKey, publicKey: recipient});
  const context = utf8(wire);
  const key = Buffer.from(crypto.hkdfSync('sha256', shared, context, utf8('hak-company-v4'), 32));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, {authTagLength: 16});
  cipher.setAAD(context);
  const plain = opts.plaintext != null ? opts.plaintext : JSON.stringify(opts.config || {});
  const ciphertext = Buffer.concat([cipher.update(utf8(plain)), cipher.final(), cipher.getAuthTag()]);
  let setup = {request: wire, issuedAt, expiresAt, ephemeral: eph.publicKey.export({format: 'jwk'}).x, iv: b64(iv), ciphertext: b64(ciphertext)};
  if (opts.mutate) setup = opts.mutate(setup) || setup;
  let body = b64(utf8(JSON.stringify(setup)));
  if (opts.mutateBody) body = opts.mutateBody(body);
  const signature = b64(crypto.sign(null, utf8('hak-setup-v4\n' + body), khoa.privateKey));
  return utf8(JSON.stringify({format: opts.format || 'haksetup-ed25519-v4', body, signature}));
}

module.exports = {taoKhoaThu, maPhanHoi, taoFile, b64};
