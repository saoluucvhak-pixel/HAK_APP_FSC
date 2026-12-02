'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createPublicKey, randomBytes, verify} = require('node:crypto');

const PURPOSE = 'RESET_ADMIN_PASSWORD';
const PENDING_MS = 24 * 60 * 60 * 1000;
const RESPONSE_MS = 15 * 60 * 1000;
const GRANT_MS = 5 * 60 * 1000;
const SKEW_MS = 60 * 1000;
const identityFields = ['productId','installId','scope','accountId','mst'];
const denied = () => ({ok:false, code:'RECOVERY_DENIED'});

function identity(c) {
  const value = Object.fromEntries(identityFields.map(key=>[key,c?.[key]]));
  for (const key of ['productId','installId','accountId']) {
    if(typeof value[key]!=='string'||!value[key]||value[key].length>256||/[\x00-\x1f]/.test(value[key])) throw Error('Invalid recovery identity');
  }
  if(value.scope==='COMPANY_ADMIN'&&typeof value.mst==='string'&&/^\d{10}(?:\d{3})?$/.test(value.mst))return value;
  if(value.scope==='INSTALL_ADMIN'&&value.mst===null)return value;
  throw Error('Invalid recovery scope');
}

// Workflow semantics. The shared O04 codec must supply the purpose-separated
// signature bytes. This module neither chooses a wire encoding nor trusts a key from the response.
class RecoveryGrant {
  #pending = null;
  #grant = null;

  constructor({publicKey, signedResponse, journalDir, now = Date.now}) {
    this.key = typeof publicKey==='object'&&publicKey?.type==='public' ? publicKey : createPublicKey(publicKey);
    if(this.key.asymmetricKeyType!=='ed25519')throw Error('Recovery requires pinned Ed25519 key');
    this.signedResponse = signedResponse;
    this.journalDir = journalDir;
    this.now = now;
  }

  issue(context) {
    this.cancel();
    const issuedAt = this.now();
    if(!Number.isSafeInteger(issuedAt)||issuedAt<0)throw Error('Invalid clock');
    this.#pending = Object.freeze({...identity(context),purpose:PURPOSE,
      requestId:randomBytes(32).toString('hex'),issuedAt,expiresAt:issuedAt+PENDING_MS});
    return this.#pending;
  }

  cancel() { this.#pending = null; this.#grant = null; }

  authorize(wire, context) {
    const req = this.#pending;
    const now = this.now();
    if(!req||!Number.isSafeInteger(now)||now<req.issuedAt||now>=req.expiresAt)return denied();
    try {
      const current=identity(context);
      const {claims,bytes,signature}=this.signedResponse(wire);
      if(claims.purpose!==PURPOSE||claims.requestId!==req.requestId||identityFields.some(k=>claims[k]!==req[k]||current[k]!==req[k]))return denied();
      if(!Number.isSafeInteger(claims.issuedAt)||!Number.isSafeInteger(claims.expiresAt)||claims.issuedAt<req.issuedAt-SKEW_MS||
         claims.issuedAt>now+SKEW_MS||claims.expiresAt<=claims.issuedAt||claims.expiresAt-claims.issuedAt>RESPONSE_MS||now>=claims.expiresAt+SKEW_MS)return denied();
      if(!Buffer.isBuffer(bytes)||!Buffer.isBuffer(signature)||signature.length!==64||!verify(null,bytes,this.key,signature))return denied();
      this.#pending=null;
      const expiresAt=Math.min(now+GRANT_MS,req.expiresAt,claims.expiresAt+SKEW_MS);
      this.#grant={req,authorizedAt:now,expiresAt};
      return {ok:true,expiresAt};
    } catch (_) { return denied(); }
  }

  async reset(account, resolveContext, credentials, revokeSession) {
    const grant=this.#grant;
    const password=credentials?.password;
    if(typeof password!=='string'||password.length<8||Buffer.byteLength(password)>256||password!==credentials.confirm)
      return {ok:false,code:'RECOVERY_INPUT'};
    if(!grant)return denied();
    this.#grant=null;
    try {
      const now=this.now(), current=identity(resolveContext());
      if(!Number.isSafeInteger(now)||now<grant.authorizedAt||now>=grant.expiresAt||identityFields.some(k=>current[k]!==grant.req[k])||
         account?.mode!=='account'||account.unlocked||account.busy||account.record?.user!==grant.req.accountId)return denied();
      fs.mkdirSync(this.journalDir,{recursive:true,mode:0o700});
      // Exclusive durable intent blocks replay, including if the process dies during the atomic credential write.
      const event={purpose:PURPOSE,requestId:grant.req.requestId,scope:grant.req.scope,spentAt:now};
      fs.writeFileSync(path.join(this.journalDir,event.requestId+'.spent'),JSON.stringify(event),{flag:'wx',mode:0o600,flush:true});
      const result=await account.resetPassword(credentials);
      if(result.ok)revokeSession(grant.req);
      return result;
    } catch (_) { return denied(); }
  }
}

module.exports={RecoveryGrant};
