'use strict';
/* Cấp phép offline HAK v4 — giao thức yêu cầu / phản hồi (thuần mật mã, không phụ thuộc Electron nên kiểm thử được bằng Node).
 * Nguồn tham chiếu giao thức: HAK_BAOCAONGAY, desktop-app/licensing/LicenseProtocol.cs (thẻ installer-v2.6.0-16.1).
 *
 *   Mã yêu cầu  : "HAK4." + Base64URL(JSON UTF-8 {product, machine, nonce, key})
 *                 machine, nonce = 16 byte; key = 32 byte khóa công khai X25519 của riêng phiên này.
 *   Mã phản hồi : "HAKA4." + Base64URL(chữ ký Ed25519 64 byte của UTF-8("hak-unlock-v4\n" + mã HAK4. đầy đủ))
 *   File .haksetup: JSON {format: "haksetup-ed25519-v4", body, signature}
 *                 signature = Ed25519 trên UTF-8("hak-setup-v4\n" + body) (body giữ nguyên chuỗi Base64URL gốc)
 *                 body = Base64URL(JSON {request, issuedAt, expiresAt, ephemeral, iv, ciphertext})
 *                 ciphertext = AES-256-GCM(cấu hình JSON), khóa = HKDF-SHA256(X25519(khóa riêng phiên, ephemeral),
 *                 salt = UTF-8(mã HAK4. đầy đủ), info = "hak-company-v4"), AAD = UTF-8(mã HAK4. đầy đủ), thẻ 16 byte ở cuối.
 *
 * Cả mã phản hồi VÀ file .haksetup đều phải hợp lệ mới mở khóa (kiemTraPhanHoi + moFile). Khóa công khai Ed25519 của HAK
 * được truyền vào từng hàm (issuer) — bản phát hành dùng khóa chính thức trong src/license-policy.json, kiểm thử dùng khóa thử. */
(function (root) {
  const crypto = require('node:crypto');

  const FORMAT = 'haksetup-ed25519-v4';
  const REQUEST_PREFIX = 'HAK4.', RESPONSE_PREFIX = 'HAKA4.';
  const SETUP_DOMAIN = 'hak-setup-v4\n', UNLOCK_DOMAIN = 'hak-unlock-v4\n', KDF_INFO = 'hak-company-v4';
  const MAX_WIRE = 1024, MAX_FILE = 32768, MAX_CONFIG = 8192;
  /* Dung sai (giây) cho issuedAt nằm TRONG TƯƠNG LAI so với giờ của app: máy cấp phép (HTML quản trị, issuedAt = giờ trình duyệt) và máy người dùng
   * có đồng hồ lệch vài giây thì giấy phép vừa cấp không bị từ chối "chưa có hiệu lực". Chỉ nới phía issuedAt, có giới hạn (= dung sai đồng hồ lùi của
   * src/license-clock.js). KHÔNG đụng tới hạn dùng: expiresAt vẫn phải > giờ app, issuedAt cũ (âm) luôn được nhận; chữ ký, phiên/máy/app và dùng một lần giữ nguyên. */
  const ISSUED_AT_FUTURE_SKEW_SEC = 120;
  const PRODUCT_RE = /^com\.hakgroup\.[a-z0-9][a-z0-9.-]{0,63}$/;

  class LoiCapPhep extends Error {
    constructor(message, code) { super(message); this.name = 'LoiCapPhep'; this.code = code || 'INVALID'; }
  }
  const fail = (message, code) => { throw new LoiCapPhep(message, code); };

  const encode = bytes => Buffer.from(bytes).toString('base64url');   // Base64URL không đệm
  /* Giải mã nghiêm ngặt như bản tham chiếu: chỉ ký tự Base64URL, đúng độ dài yêu cầu, mã hóa lại phải trùng chuỗi gốc (không nhận dạng "không chuẩn tắc"). */
  function decode(text, length) {
    if (typeof text !== 'string' || !/^[A-Za-z0-9_-]+$/.test(text)) fail('Dữ liệu cấp phép HAK không hợp lệ.');
    const bytes = Buffer.from(text, 'base64url');
    if ((length && bytes.length !== length) || encode(bytes) !== text) fail('Dữ liệu cấp phép HAK không hợp lệ.');
    return bytes;
  }
  const utf8 = text => Buffer.from(text, 'utf8');
  const fromUtf8 = bytes => { try { return new TextDecoder('utf-8', {fatal: true}).decode(bytes); } catch (e) { return fail('Dữ liệu cấp phép HAK không hợp lệ.'); } };
  const parseJson = text => { try { return JSON.parse(text); } catch (e) { return fail('Dữ liệu cấp phép HAK không hợp lệ.'); } };
  const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

  const publicKeyEd25519 = issuer => crypto.createPublicKey({key: {kty: 'OKP', crv: 'Ed25519', x: encode(decode(issuer, 32))}, format: 'jwk'});
  const publicKeyX25519 = raw32 => crypto.createPublicKey({key: {kty: 'OKP', crv: 'X25519', x: encode(raw32)}, format: 'jwk'});

  /* Phiên yêu cầu MỚI: nonce 16 byte (bộ sinh số ngẫu nhiên mật mã) + cặp X25519 mới. Trả {wire, secret}: wire = mã HAK4. đầy đủ,
   * secret = khóa riêng X25519 (32 byte, Base64URL) — chỉ giữ trên chính máy này, không bao giờ gửi đi. */
  function phienMoi(product, machine) {
    if (!PRODUCT_RE.test(product || '')) fail('Mã ứng dụng không thuộc HAK.');
    const machineBytes = decode(machine, 16);
    const {privateKey, publicKey} = crypto.generateKeyPairSync('x25519');
    const jwk = privateKey.export({format: 'jwk'}), pub = publicKey.export({format: 'jwk'});
    const request = {product, machine: encode(machineBytes), nonce: encode(crypto.randomBytes(16)), key: pub.x};
    return {wire: REQUEST_PREFIX + encode(utf8(JSON.stringify(request))), secret: jwk.d};
  }

  function docMaYeuCau(wire) {
    if (typeof wire !== 'string' || wire.length > MAX_WIRE || !wire.startsWith(REQUEST_PREFIX)) fail('Mã yêu cầu HAK không hợp lệ.');
    const r = parseJson(fromUtf8(decode(wire.slice(REQUEST_PREFIX.length))));
    if (!isObject(r) || !PRODUCT_RE.test(r.product || '')) fail('Mã yêu cầu HAK không hợp lệ.');
    decode(r.machine, 16); decode(r.nonce, 16); decode(r.key, 32);
    return r;
  }

  function kiemTraChuKy(issuer, message, signature) {
    let ok = false;
    try { ok = crypto.verify(null, utf8(message), publicKeyEd25519(issuer), signature); } catch (e) { ok = false; }
    if (!ok) fail('Phản hồi thiếu chữ ký hợp lệ của HAK hoặc đã bị sửa.', 'SIGNATURE');
  }

  /* Mã phản hồi HAKA4.: chữ ký Ed25519 trên "hak-unlock-v4\n" + mã yêu cầu của chính phiên này. Khoảng trắng/xuống dòng do dán được bỏ trước. */
  function kiemTraPhanHoi(response, issuer, session) {
    const text = String(response || '').replace(/\s+/g, '');
    if (!text.startsWith(RESPONSE_PREFIX)) fail('Dán mã phản hồi HAKA4 do HAK cấp.');
    kiemTraChuKy(issuer, UNLOCK_DOMAIN + session.wire, decode(text.slice(RESPONSE_PREFIX.length), 64));
  }

  /* Mở file .haksetup: kiểm tra chữ ký, đối chiếu CHÍNH XÁC mã yêu cầu của phiên, mã app, mã máy, hạn dùng rồi giải mã cấu hình.
   * opts: {issuer, session, machine, product, now (giây Unix, mặc định giờ hiện tại)}. Trả {config, issuedAt, expiresAt}. */
  function moFile(file, opts) {
    const {issuer, session, machine, product} = opts;
    const now = opts.now != null ? opts.now : Math.floor(Date.now() / 1000);
    if (!Buffer.isBuffer(file) && !(file instanceof Uint8Array)) fail('Chọn file .haksetup do HAK cấp cho bản này.');
    if (file.length === 0 || file.length > MAX_FILE) fail('File .haksetup không hợp lệ (rỗng hoặc quá 32 KB).');
    const envelope = parseJson(fromUtf8(file));
    if (!isObject(envelope) || envelope.format !== FORMAT || typeof envelope.body !== 'string' || !envelope.body)
      fail('Chọn file .haksetup do HAK cấp cho bản này.');

    kiemTraChuKy(issuer, SETUP_DOMAIN + envelope.body, decode(envelope.signature, 64));
    const setup = parseJson(fromUtf8(decode(envelope.body)));
    if (!isObject(setup) || setup.request !== session.wire) fail('File phản hồi thuộc mã yêu cầu khác.', 'OTHER_REQUEST');

    const request = docMaYeuCau(session.wire);
    if (request.product !== product) fail('Giấy phép thuộc ứng dụng hoặc thiết bị khác.', 'OTHER_PRODUCT');
    if (request.machine !== machine) fail('Giấy phép thuộc ứng dụng hoặc thiết bị khác.', 'OTHER_MACHINE');

    if (!Number.isSafeInteger(setup.issuedAt) || !Number.isSafeInteger(setup.expiresAt) ||
        setup.issuedAt > now + ISSUED_AT_FUTURE_SKEW_SEC || setup.expiresAt <= now || setup.expiresAt <= setup.issuedAt)
      fail('Giấy phép đã hết hạn hoặc chưa có hiệu lực.', 'EXPIRED');

    let privateKey;
    try { privateKey = crypto.createPrivateKey({key: {kty: 'OKP', crv: 'X25519', d: encode(decode(session.secret, 32)), x: request.key}, format: 'jwk'}); }
    catch (e) { return fail('Thông tin kích hoạt trên máy không hợp lệ.'); }
    if (privateKey.export({format: 'jwk'}).x !== request.key) fail('Thông tin kích hoạt trên máy không hợp lệ.');

    let shared, key;
    try {
      shared = crypto.diffieHellman({privateKey, publicKey: publicKeyX25519(decode(setup.ephemeral, 32))});
      const context = utf8(session.wire);
      key = Buffer.from(crypto.hkdfSync('sha256', shared, context, utf8(KDF_INFO), 32));
      const encrypted = decode(setup.ciphertext);
      if (encrypted.length < 16) fail('File phản hồi thiếu cấu hình mã hóa.');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, decode(setup.iv, 12), {authTagLength: 16});
      decipher.setAAD(context);
      decipher.setAuthTag(encrypted.subarray(encrypted.length - 16));
      const plain = Buffer.concat([decipher.update(encrypted.subarray(0, encrypted.length - 16)), decipher.final()]);
      if (plain.length > MAX_CONFIG) fail('Cấu hình trong file phản hồi quá lớn.');
      const config = parseJson(fromUtf8(plain));
      if (!isObject(config)) fail('Cấu hình trong file phản hồi không hợp lệ.');
      return {config, issuedAt: setup.issuedAt, expiresAt: setup.expiresAt};
    } catch (e) {
      if (e instanceof LoiCapPhep) throw e;
      return fail('Không giải mã được file phản hồi (sai khóa hoặc file bị sửa).', 'DECRYPT');
    } finally {
      if (key) key.fill(0);
      if (shared) shared.fill(0);
    }
  }

  const api = {FORMAT, MAX_FILE, ISSUED_AT_FUTURE_SKEW_SEC, CLOCK_SKEW_SEC: ISSUED_AT_FUTURE_SKEW_SEC, PRODUCT_RE, LoiCapPhep, encode, decode, phienMoi, docMaYeuCau, kiemTraPhanHoi, moFile};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HAKCapPhep = api;
})(typeof self !== 'undefined' ? self : this);
