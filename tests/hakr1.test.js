'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const HAKR1 = require('../src/hakr1');

function baseCtx(scopeKind = 'COMPANY_ADMIN') {
  const machine = HAKR1.encodeBase64Url(crypto.randomBytes(16));
  const installationId = HAKR1.encodeBase64Url(crypto.randomBytes(16));
  return {
    product: HAKR1.PRODUCT_ID,
    machine,
    installationId,
    scope: scopeKind === 'COMPANY_ADMIN'
      ? {
          kind: 'COMPANY_ADMIN',
          accountId: 'admin-fsc',
          companyId: '4001234567',
          databaseId: '11111111-2222-4333-8444-555555555555',
          mst: '4001234567'
        }
      : {
          kind: 'INSTALL_ADMIN',
          accountId: 'install-admin',
          companyId: '',
          databaseId: '',
          mst: ''
        }
  };
}

test('HAKR1 createRequest / parseRequest / verifyResponse roundtrip for COMPANY_ADMIN and INSTALL_ADMIN', () => {
  const keys = crypto.generateKeyPairSync('ed25519');
  const nowSec = 1850000000;
  for (const kind of ['COMPANY_ADMIN', 'INSTALL_ADMIN']) {
    const ctx = baseCtx(kind);
    const created = HAKR1.createRequest(ctx, nowSec);
    assert.ok(created.wire.startsWith('HAKR1.'));
    assert.ok(created.wire.length <= HAKR1.MAX_REQUEST_WIRE);
    assert.equal(created.request.expiresAt, nowSec + 86400);
    const parsed = HAKR1.parseRequest(created.wire, nowSec);
    assert.equal(parsed.requestHash, created.requestHash);

    const signed = HAKR1.signResponse(created.wire, keys.privateKey, keys.publicKey, nowSec + 10);
    assert.ok(signed.wire.startsWith('HAKRA1.'));
    assert.ok(signed.wire.length <= HAKR1.MAX_RESPONSE_WIRE);
    const verified = HAKR1.verifyResponse(signed.wire, {
      publicKey: keys.publicKey,
      expectedRequest: created.request,
      expectedContext: ctx,
      nowSec: nowSec + 15
    });
    assert.equal(verified.body.requestId, created.request.requestId);
    assert.equal(verified.grantExpiresAt, nowSec + 15 + 300);
  }
});

test('HAKR1 rejects wrong signature, wrong key, wrong domain, wrong encoding, duplicate/unknown keys, and size limits', () => {
  const keys = crypto.generateKeyPairSync('ed25519');
  const wrongKeys = crypto.generateKeyPairSync('ed25519');
  const nowSec = 1850000000;
  const ctx = baseCtx('COMPANY_ADMIN');
  const created = HAKR1.createRequest(ctx, nowSec);

  // Wrong key
  const badKeyResp = HAKR1.signResponse(created.wire, wrongKeys.privateKey, keys.publicKey, nowSec);
  assert.throws(() => HAKR1.verifyResponse(badKeyResp.wire, {
    publicKey: keys.publicKey, expectedRequest: created.request, expectedContext: ctx, nowSec
  }), /Chữ ký Ed25519/);

  // Wrong domain
  const badDomainResp = HAKR1.signResponse(created.wire, keys.privateKey, keys.publicKey, nowSec, {domain: 'hak-unlock-v4\n'});
  assert.throws(() => HAKR1.verifyResponse(badDomainResp.wire, {
    publicKey: keys.publicKey, expectedRequest: created.request, expectedContext: ctx, nowSec
  }), /Chữ ký Ed25519/);

  // Non-canonical JSON (extra whitespace / unsorted keys / duplicate keys)
  const nonCanonWire = 'HAKR1.' + HAKR1.encodeBase64Url(Buffer.from(' ' + created.raw, 'utf8'));
  assert.throws(() => HAKR1.parseRequest(nonCanonWire, nowSec), /chuẩn tắc/);

  // Duplicate key in JSON
  const dupRaw = created.raw.replace('"v":1', '"v":1,"v":1');
  const dupWire = 'HAKR1.' + HAKR1.encodeBase64Url(Buffer.from(dupRaw, 'utf8'));
  assert.throws(() => HAKR1.parseRequest(dupWire, nowSec), /chuẩn tắc/);

  // Unknown field
  const extraRaw = created.raw.slice(0, -1) + ',"zExtra":1}';
  assert.throws(() => HAKR1.parseRequest('HAKR1.' + HAKR1.encodeBase64Url(Buffer.from(extraRaw, 'utf8')), nowSec), /đặc tả/);

  // Base64url padding rejected
  assert.throws(() => HAKR1.parseRequest(created.wire + '=', nowSec), /Base64URL/);

  // Size limit rejected
  assert.throws(() => HAKR1.parseRequest('HAKR1.' + 'A'.repeat(2050), nowSec), /không hợp lệ/);

  // Tampered purpose, scope, requestId, product, machine, installationId, mst, companyId, databaseId, accountId, requestHash
  for (const overrides of [
    {purpose: 'ACTIVATE'},
    {product: 'com.hakgroup.baocaongay'},
    {machine: HAKR1.encodeBase64Url(crypto.randomBytes(16))},
    {installationId: HAKR1.encodeBase64Url(crypto.randomBytes(16))},
    {requestId: HAKR1.encodeBase64Url(crypto.randomBytes(16))},
    {requestHash: HAKR1.encodeBase64Url(crypto.randomBytes(32))},
    {scope: {...ctx.scope, kind: 'INSTALL_ADMIN', companyId: '', databaseId: '', mst: ''}},
    {scope: {...ctx.scope, mst: '0309999999', companyId: '0309999999'}},
    {scope: {...ctx.scope, databaseId: '99999999-2222-4333-8444-555555555555'}},
    {scope: {...ctx.scope, accountId: 'other-user'}}
  ]) {
    const tampered = HAKR1.signResponse(created.wire, keys.privateKey, keys.publicKey, nowSec, overrides);
    assert.throws(() => HAKR1.verifyResponse(tampered.wire, {
      publicKey: keys.publicKey, expectedRequest: created.request, expectedContext: ctx, nowSec
    }));
  }
});

test('HAKR1 golden test vectors from docs/recovery/HAK_RECOVERY_TEST_VECTORS.json verify as expected', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const doc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'recovery', 'HAK_RECOVERY_TEST_VECTORS.json'), 'utf8'));
  const pubKey = crypto.createPublicKey({key: doc.qaPublicKeyJwk, format: 'jwk'});
  for (const vec of doc.vectors) {
    const parsed = HAKR1.parseRequest(vec.requestWire, doc.nowSec);
    if (vec.expectedValid) {
      const res = HAKR1.verifyResponse(vec.responseWire, {
        publicKey: pubKey,
        expectedRequest: parsed.request,
        expectedContext: vec.context,
        nowSec: doc.nowSec + 15
      });
      assert.equal(res.body.requestId, parsed.request.requestId, vec.id);
    } else {
      assert.throws(() => HAKR1.verifyResponse(vec.responseWire, {
        publicKey: pubKey,
        expectedRequest: parsed.request,
        expectedContext: vec.context,
        nowSec: doc.nowSec + 15
      }), err => err.code === vec.expectedCode, vec.id);
    }
  }
});
