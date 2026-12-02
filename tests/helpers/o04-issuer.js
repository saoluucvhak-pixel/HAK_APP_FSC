'use strict';
const {createHash,createPublicKey,randomBytes,sign}=require('node:crypto');
const {DOMAIN,canonicalize,keyId,readRequestWire}=require('../../src/recovery-o04-qa');

// Independent QA issuer key. The test never reads an official signing key.
function issue(requestWire,key,now=Math.floor(Date.now()/1000)) {
  const {request,canonical}=readRequestWire(requestWire);
  const {scope,product,purpose,machine,installationId,requestId}=request;
  const response={v:1,type:'recovery-response',kid:keyId(createPublicKey(key)),responseId:randomBytes(16).toString('base64url'),
    requestHash:createHash('sha256').update(canonical).digest('base64url'),scope,product,purpose,machine,installationId,requestId,
    issuedAt:now,expiresAt:now+900};
  const payload=canonicalize(response);
  return 'HAKRA1.'+Buffer.from(payload).toString('base64url')+'.'+sign(null,Buffer.from(DOMAIN+payload),key).toString('base64url');
}

module.exports={issue};
