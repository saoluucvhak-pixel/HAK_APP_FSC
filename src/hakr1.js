'use strict';

const crypto = require('node:crypto');

const PRODUCT_ID = 'com.hakgroup.hakqn';
const REQUEST_PREFIX = 'HAKR1.';
const RESPONSE_PREFIX = 'HAKRA1.';
const REQUEST_TYPE = 'recovery-request';
const RESPONSE_TYPE = 'recovery-response';
const PURPOSE = 'RESET_ADMIN_PASSWORD';
const RESPONSE_DOMAIN = 'hak-recovery-response-v1\n';

const MAX_REQUEST_WIRE = 2048;
const MAX_RESPONSE_WIRE = 4096;
const PENDING_TTL_SEC = 24 * 60 * 60;
const RESPONSE_TTL_SEC = 15 * 60;
const GRANT_TTL_SEC = 5 * 60;
const CLOCK_SKEW_SEC = 60;

const REQUEST_KEYS = Object.freeze([
  'v', 'type', 'product', 'purpose', 'machine', 'installationId',
  'requestId', 'nonce', 'createdAt', 'expiresAt', 'scope'
]);
const RESPONSE_KEYS = Object.freeze([
  'v', 'type', 'kid', 'responseId', 'requestHash', 'product', 'purpose',
  'machine', 'installationId', 'requestId', 'scope', 'issuedAt', 'expiresAt'
]);
const SCOPE_KEYS = Object.freeze(['kind', 'accountId', 'companyId', 'databaseId', 'mst']);
const SCOPES = new Set(['COMPANY_ADMIN', 'INSTALL_ADMIN']);

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MST_RE = /^\d{10}(?:\d{3})?$/;
const ACCOUNT_ID_RE = /^[^\p{Cc}\p{Cf}\s]{1,64}$/u;

class RecoveryProtocolError extends Error {
  constructor(message, code = 'RECOVERY_INVALID') {
    super(message);
    this.name = 'RecoveryProtocolError';
    this.code = code;
  }
}

const fail = (message, code = 'RECOVERY_INVALID') => {
  throw new RecoveryProtocolError(message, code);
};

function encodeBase64Url(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

function decodeBase64Url(text, expectedLength) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]+$/.test(text)) {
    fail('Mã khôi phục có ký tự Base64URL không hợp lệ.', 'RECOVERY_ENCODING');
  }
  const bytes = Buffer.from(text, 'base64url');
  if ((expectedLength !== undefined && bytes.length !== expectedLength) || encodeBase64Url(bytes) !== text) {
    fail('Độ dài hoặc định dạng Base64URL không hợp lệ.', 'RECOVERY_ENCODING');
  }
  return bytes;
}

function decodeUtf8Fatal(bytes) {
  try {
    return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
  } catch (_) {
    fail('Dữ liệu UTF-8 không hợp lệ.', 'RECOVERY_ENCODING');
  }
}

function canonicalJson(value) {
  if (typeof value === 'string') {
    if (value !== value.normalize('NFC')) {
      fail('Chuỗi JSON chưa chuẩn hóa NFC.', 'RECOVERY_ENCODING');
    }
    return JSON.stringify(value);
  }
  if (Number.isSafeInteger(value)) {
    return String(value);
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const keys = Object.keys(value).sort();
    return '{' + keys.map(k => canonicalJson(k) + ':' + canonicalJson(value[k])).join(',') + '}';
  }
  fail('JSON chuẩn tắc không hợp lệ.', 'RECOVERY_SCHEMA');
}

function assertExactKeys(obj, expectedKeys) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    fail('Cấu trúc đối tượng không hợp lệ.', 'RECOVERY_SCHEMA');
  }
  const actual = Object.keys(obj).sort();
  const expected = expectedKeys.slice().sort();
  if (actual.length !== expected.length || actual.some((k, i) => k !== expected[i])) {
    fail('Trường dữ liệu không khớp đặc tả.', 'RECOVERY_SCHEMA');
  }
}

function parseCanonicalObject(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (_) {
    fail('JSON không hợp lệ.', 'RECOVERY_SCHEMA');
  }
  if (canonicalJson(parsed) !== raw) {
    fail('JSON không đúng dạng chuẩn tắc hoặc có khóa trùng.', 'RECOVERY_SCHEMA');
  }
  return parsed;
}

function normalizeScope(scope) {
  assertExactKeys(scope, SCOPE_KEYS);
  const kind = scope.kind;
  if (!SCOPES.has(kind)) fail('Phạm vi khôi phục không hợp lệ.', 'RECOVERY_SCOPE');
  if (typeof scope.accountId !== 'string' || scope.accountId !== scope.accountId.normalize('NFC') || !ACCOUNT_ID_RE.test(scope.accountId)) {
    fail('Định danh tài khoản khôi phục không hợp lệ.', 'RECOVERY_SCOPE');
  }
  if (kind === 'COMPANY_ADMIN') {
    if (typeof scope.mst !== 'string' || !MST_RE.test(scope.mst)) {
      fail('Mã số thuế khôi phục không hợp lệ.', 'RECOVERY_SCOPE');
    }
    if (typeof scope.companyId !== 'string' || scope.companyId !== scope.mst) {
      fail('Mã công ty khôi phục không khớp MST.', 'RECOVERY_SCOPE');
    }
    if (typeof scope.databaseId !== 'string' || !UUID_V4_RE.test(scope.databaseId)) {
      fail('Định danh cơ sở dữ liệu khôi phục không hợp lệ.', 'RECOVERY_SCOPE');
    }
    return {
      kind,
      accountId: scope.accountId,
      companyId: scope.companyId,
      databaseId: scope.databaseId.toLowerCase(),
      mst: scope.mst
    };
  }
  if (scope.companyId !== '' || scope.databaseId !== '' || scope.mst !== '') {
    fail('Phạm vi INSTALL_ADMIN không được mang thông tin công ty.', 'RECOVERY_SCOPE');
  }
  return {
    kind: 'INSTALL_ADMIN',
    accountId: scope.accountId,
    companyId: '',
    databaseId: '',
    mst: ''
  };
}

function sameScope(a, b) {
  return !!a && !!b &&
    a.kind === b.kind &&
    a.accountId === b.accountId &&
    a.companyId === b.companyId &&
    a.databaseId === b.databaseId &&
    a.mst === b.mst;
}

function toEd25519PublicKey(publicKey) {
  const key = typeof publicKey === 'object' && publicKey?.type === 'public'
    ? publicKey
    : crypto.createPublicKey(publicKey);
  if (key.asymmetricKeyType !== 'ed25519') {
    fail('Khóa xác minh HAKRA1 phải là Ed25519.', 'RECOVERY_KEY');
  }
  return key;
}

function spkiKid(publicKey) {
  const key = toEd25519PublicKey(publicKey);
  const der = key.export({type: 'spki', format: 'der'});
  return encodeBase64Url(crypto.createHash('sha256').update(der).digest()).slice(0, 11);
}

function computeRequestHash(requestOrRaw) {
  const raw = typeof requestOrRaw === 'string' ? requestOrRaw : canonicalJson(requestOrRaw);
  return encodeBase64Url(crypto.createHash('sha256').update(raw, 'utf8').digest());
}

function createRequest(ctx, nowSec) {
  if (!Number.isSafeInteger(nowSec) || nowSec <= 0) {
    fail('Đồng hồ hệ thống không hợp lệ.', 'RECOVERY_CLOCK');
  }
  const product = ctx?.product || PRODUCT_ID;
  if (product !== PRODUCT_ID) fail('Mã sản phẩm không hợp lệ.', 'RECOVERY_PRODUCT');
  decodeBase64Url(ctx?.machine, 16);
  decodeBase64Url(ctx?.installationId, 16);
  const scope = normalizeScope(ctx?.scope);
  const request = {
    v: 1,
    type: REQUEST_TYPE,
    product,
    purpose: PURPOSE,
    machine: ctx.machine,
    installationId: ctx.installationId,
    requestId: encodeBase64Url(crypto.randomBytes(16)),
    nonce: encodeBase64Url(crypto.randomBytes(16)),
    createdAt: nowSec,
    expiresAt: nowSec + PENDING_TTL_SEC,
    scope
  };
  const raw = canonicalJson(request);
  const wire = REQUEST_PREFIX + encodeBase64Url(Buffer.from(raw, 'utf8'));
  if (wire.length > MAX_REQUEST_WIRE) {
    fail('Mã yêu cầu HAKR1 vượt giới hạn kích thước.', 'RECOVERY_SIZE');
  }
  return {
    request,
    raw,
    wire,
    requestHash: computeRequestHash(raw)
  };
}

function parseRequest(wire, nowSec) {
  if (typeof wire !== 'string' || !wire.startsWith(REQUEST_PREFIX) || wire.length > MAX_REQUEST_WIRE) {
    fail('Mã yêu cầu HAKR1 không hợp lệ.', 'RECOVERY_INVALID');
  }
  const raw = decodeUtf8Fatal(decodeBase64Url(wire.slice(REQUEST_PREFIX.length)));
  const r = parseCanonicalObject(raw);
  assertExactKeys(r, REQUEST_KEYS);
  if (r.v !== 1 || r.type !== REQUEST_TYPE || r.purpose !== PURPOSE) {
    fail('Sai phiên bản hoặc mục đích yêu cầu.', 'RECOVERY_PURPOSE');
  }
  if (r.product !== PRODUCT_ID) {
    fail('Yêu cầu không thuộc sản phẩm HAKQN.', 'RECOVERY_PRODUCT');
  }
  for (const field of ['machine', 'installationId', 'requestId', 'nonce']) {
    decodeBase64Url(r[field], 16);
  }
  const scope = normalizeScope(r.scope);
  if (!Number.isSafeInteger(r.createdAt) || r.createdAt <= 0 || r.expiresAt !== r.createdAt + PENDING_TTL_SEC) {
    fail('Thời hạn yêu cầu không hợp lệ.', 'RECOVERY_EXPIRY');
  }
  if (nowSec !== undefined) {
    if (!Number.isSafeInteger(nowSec) || nowSec <= 0) {
      fail('Đồng hồ hệ thống không hợp lệ.', 'RECOVERY_CLOCK');
    }
    if (r.createdAt > nowSec + CLOCK_SKEW_SEC || nowSec >= r.expiresAt + CLOCK_SKEW_SEC) {
      fail('Yêu cầu khôi phục đã hết hạn hoặc đồng hồ lệch.', 'RECOVERY_EXPIRED');
    }
  }
  return {
    request: {...r, scope},
    raw,
    wire,
    requestHash: computeRequestHash(raw)
  };
}

function verifyResponse(wire, {publicKey, expectedRequest, expectedContext, nowSec}) {
  if (!expectedRequest || !expectedContext) {
    fail('Thiếu ngữ cảnh yêu cầu khôi phục.', 'RECOVERY_CONTEXT');
  }
  if (!Number.isSafeInteger(nowSec) || nowSec <= 0) {
    fail('Đồng hồ hệ thống không hợp lệ.', 'RECOVERY_CLOCK');
  }
  if (typeof wire !== 'string') {
    fail('Mã phản hồi HAKRA1 không hợp lệ.', 'RECOVERY_INVALID');
  }
  const clean = wire.trim();
  if (!clean.startsWith(RESPONSE_PREFIX) || clean.length > MAX_RESPONSE_WIRE) {
    fail('Mã phản hồi HAKRA1 không hợp lệ hoặc vượt giới hạn.', 'RECOVERY_INVALID');
  }
  const parts = clean.split('.');
  if (parts.length !== 3 || parts[0] !== 'HAKRA1' || !parts[1] || !parts[2]) {
    fail('Cấu trúc mã phản hồi HAKRA1 không hợp lệ.', 'RECOVERY_INVALID');
  }
  const sig = decodeBase64Url(parts[2], 64);
  const raw = decodeUtf8Fatal(decodeBase64Url(parts[1]));
  const body = parseCanonicalObject(raw);
  assertExactKeys(body, RESPONSE_KEYS);

  if (body.v !== 1 || body.type !== RESPONSE_TYPE || body.purpose !== PURPOSE) {
    fail('Sai loại hoặc mục đích phản hồi khôi phục.', 'RECOVERY_PURPOSE');
  }
  const pinnedKey = toEd25519PublicKey(publicKey);
  if (typeof body.kid !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(body.kid) || body.kid !== spkiKid(pinnedKey)) {
    fail('Mã khóa công khai phản hồi không khớp khóa ghim.', 'RECOVERY_KEY');
  }
  decodeBase64Url(body.responseId, 16);
  decodeBase64Url(body.requestHash, 32);

  const expectedHash = computeRequestHash(expectedRequest);
  if (body.requestHash !== expectedHash) {
    fail('requestHash không khớp yêu cầu đang chờ.', 'RECOVERY_REQUEST_HASH');
  }
  if (body.product !== expectedRequest.product || body.product !== (expectedContext.product || PRODUCT_ID)) {
    fail('Mã sản phẩm trong phản hồi không khớp.', 'RECOVERY_PRODUCT');
  }
  if (body.machine !== expectedRequest.machine || body.machine !== expectedContext.machine) {
    fail('Mã máy trong phản hồi không khớp.', 'RECOVERY_MACHINE');
  }
  if (body.installationId !== expectedRequest.installationId || body.installationId !== expectedContext.installationId) {
    fail('Mã bản cài trong phản hồi không khớp.', 'RECOVERY_INSTALL_ID');
  }
  if (body.requestId !== expectedRequest.requestId) {
    fail('requestId trong phản hồi không khớp.', 'RECOVERY_REQUEST_ID');
  }
  const bodyScope = normalizeScope(body.scope);
  const reqScope = normalizeScope(expectedRequest.scope);
  const ctxScope = normalizeScope(expectedContext.scope);
  if (!sameScope(bodyScope, reqScope) || !sameScope(bodyScope, ctxScope)) {
    fail('Phạm vi hoặc tài khoản khôi phục không khớp.', 'RECOVERY_SCOPE');
  }

  if (!Number.isSafeInteger(body.issuedAt) || !Number.isSafeInteger(body.expiresAt)) {
    fail('Thời gian hiệu lực phản hồi không hợp lệ.', 'RECOVERY_EXPIRY');
  }
  if (body.issuedAt < expectedRequest.createdAt - CLOCK_SKEW_SEC ||
      body.issuedAt > nowSec + CLOCK_SKEW_SEC ||
      body.expiresAt <= body.issuedAt ||
      body.expiresAt - body.issuedAt > RESPONSE_TTL_SEC ||
      nowSec >= body.expiresAt + CLOCK_SKEW_SEC ||
      nowSec < expectedRequest.createdAt - CLOCK_SKEW_SEC ||
      nowSec >= expectedRequest.expiresAt + CLOCK_SKEW_SEC) {
    fail('Phản hồi khôi phục đã hết hạn hoặc đồng hồ lệch.', 'RECOVERY_EXPIRED');
  }

  const signedBytes = Buffer.from(RESPONSE_DOMAIN + raw, 'utf8');
  if (!crypto.verify(null, signedBytes, pinnedKey, sig)) {
    fail('Chữ ký Ed25519 trên phản hồi HAKRA1 không hợp lệ.', 'RECOVERY_SIGNATURE');
  }

  const grantExpiresAt = Math.min(nowSec + GRANT_TTL_SEC, expectedRequest.expiresAt, body.expiresAt + CLOCK_SKEW_SEC);
  return {
    body: {...body, scope: bodyScope},
    raw,
    grantExpiresAt
  };
}

function signResponse(requestWire, privateKey, publicKey, nowSec, overrides = {}) {
  const parsed = parseRequest(requestWire);
  const r = parsed.request;
  const issuedAt = overrides.issuedAt !== undefined ? overrides.issuedAt : nowSec;
  const expiresAt = overrides.expiresAt !== undefined ? overrides.expiresAt : issuedAt + RESPONSE_TTL_SEC;
  const body = {
    v: 1,
    type: RESPONSE_TYPE,
    kid: overrides.kid !== undefined ? overrides.kid : spkiKid(publicKey),
    responseId: overrides.responseId !== undefined ? overrides.responseId : encodeBase64Url(crypto.randomBytes(16)),
    requestHash: overrides.requestHash !== undefined ? overrides.requestHash : parsed.requestHash,
    product: overrides.product !== undefined ? overrides.product : r.product,
    purpose: overrides.purpose !== undefined ? overrides.purpose : r.purpose,
    machine: overrides.machine !== undefined ? overrides.machine : r.machine,
    installationId: overrides.installationId !== undefined ? overrides.installationId : r.installationId,
    requestId: overrides.requestId !== undefined ? overrides.requestId : r.requestId,
    scope: overrides.scope !== undefined ? overrides.scope : r.scope,
    issuedAt,
    expiresAt
  };
  const domain = overrides.domain !== undefined ? overrides.domain : RESPONSE_DOMAIN;
  const raw = canonicalJson(body);
  const sig = crypto.sign(null, Buffer.from(domain + raw, 'utf8'), privateKey);
  return {
    wire: RESPONSE_PREFIX + encodeBase64Url(Buffer.from(raw, 'utf8')) + '.' + encodeBase64Url(sig),
    body,
    raw,
    signature: sig
  };
}

module.exports = {
  PRODUCT_ID,
  REQUEST_PREFIX,
  RESPONSE_PREFIX,
  REQUEST_TYPE,
  RESPONSE_TYPE,
  PURPOSE,
  RESPONSE_DOMAIN,
  MAX_REQUEST_WIRE,
  MAX_RESPONSE_WIRE,
  PENDING_TTL_SEC,
  RESPONSE_TTL_SEC,
  GRANT_TTL_SEC,
  CLOCK_SKEW_SEC,
  RecoveryProtocolError,
  encodeBase64Url,
  decodeBase64Url,
  canonicalJson,
  normalizeScope,
  sameScope,
  spkiKid,
  computeRequestHash,
  createRequest,
  parseRequest,
  verifyResponse,
  signResponse
};
