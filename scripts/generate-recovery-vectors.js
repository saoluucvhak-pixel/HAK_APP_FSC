'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const HAKR1 = require('../src/hakr1');

const keys = crypto.generateKeyPairSync('ed25519');
const pubJwk = keys.publicKey.export({format: 'jwk'});
const wrongKeys = crypto.generateKeyPairSync('ed25519');
const nowSec = 1850000000;
const machine = HAKR1.encodeBase64Url(Buffer.alloc(16, 0x11));
const installationId = HAKR1.encodeBase64Url(Buffer.alloc(16, 0x22));

const ctxCompany = {
  product: 'com.hakgroup.hakqn',
  machine,
  installationId,
  scope: {kind: 'COMPANY_ADMIN', accountId: 'admin-fsc', companyId: '4001234567', databaseId: '11111111-2222-4333-8444-555555555555', mst: '4001234567'}
};
const ctxInstall = {
  product: 'com.hakgroup.hakqn',
  machine,
  installationId,
  scope: {kind: 'INSTALL_ADMIN', accountId: 'install-admin', companyId: '', databaseId: '', mst: ''}
};

const reqC = HAKR1.createRequest(ctxCompany, nowSec);
const respC = HAKR1.signResponse(reqC.wire, keys.privateKey, keys.publicKey, nowSec + 10);
const reqI = HAKR1.createRequest(ctxInstall, nowSec);
const respI = HAKR1.signResponse(reqI.wire, keys.privateKey, keys.publicKey, nowSec + 10);

const out = {
  schemaVersion: 1,
  note: 'QA test keypair ONLY. Never use in production.',
  qaPublicKeyJwk: pubJwk,
  nowSec,
  vectors: [
    {id: 'GV-01', description: 'Valid COMPANY_ADMIN HAKR1/HAKRA1', context: ctxCompany, requestWire: reqC.wire, responseWire: respC.wire, expectedValid: true},
    {id: 'GV-02', description: 'Valid INSTALL_ADMIN HAKR1/HAKRA1', context: ctxInstall, requestWire: reqI.wire, responseWire: respI.wire, expectedValid: true},
    {id: 'GV-03', description: 'Invalid signature (foreign key)', context: ctxCompany, requestWire: reqC.wire, responseWire: HAKR1.signResponse(reqC.wire, wrongKeys.privateKey, keys.publicKey, nowSec + 10).wire, expectedValid: false, expectedCode: 'RECOVERY_SIGNATURE'},
    {id: 'GV-04', description: 'Invalid domain (hak-unlock-v4)', context: ctxCompany, requestWire: reqC.wire, responseWire: HAKR1.signResponse(reqC.wire, keys.privateKey, keys.publicKey, nowSec + 10, {domain: 'hak-unlock-v4\n'}).wire, expectedValid: false, expectedCode: 'RECOVERY_SIGNATURE'},
    {id: 'GV-05', description: 'Tampered purpose', context: ctxCompany, requestWire: reqC.wire, responseWire: HAKR1.signResponse(reqC.wire, keys.privateKey, keys.publicKey, nowSec + 10, {purpose: 'ACTIVATE'}).wire, expectedValid: false, expectedCode: 'RECOVERY_PURPOSE'},
    {id: 'GV-06', description: 'Scope mismatch (INSTALL_ADMIN for COMPANY_ADMIN)', context: ctxCompany, requestWire: reqC.wire, responseWire: HAKR1.signResponse(reqC.wire, keys.privateKey, keys.publicKey, nowSec + 10, {scope: ctxInstall.scope}).wire, expectedValid: false, expectedCode: 'RECOVERY_SCOPE'}
  ]
};

const dest = path.join(__dirname, '..', 'docs', 'recovery', 'HAK_RECOVERY_TEST_VECTORS.json');
fs.mkdirSync(path.dirname(dest), {recursive: true});
fs.writeFileSync(dest, JSON.stringify(out, null, 2) + '\n');
console.log('Wrote', dest);
