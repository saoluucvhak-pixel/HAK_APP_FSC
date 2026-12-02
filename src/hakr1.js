'use strict';
const crypto=require('node:crypto');
const fields=['productId','installId','scope','companyId','databaseId','accountId'];
const MAX_AGE=15*60*1000;
function context(c){
 const out={};
 for(const k of fields){
  if(typeof c?.[k]!=='string'||!c[k].length||c[k].length>256||/[\x00-\x1f]/.test(c[k]))throw Error('Invalid recovery context');
  out[k]=c[k];
 }
 if(!['company','installation'].includes(out.scope))throw Error('Invalid recovery scope');
 return out;
}
function challenge(c,now=Date.now()){
 if(!Number.isSafeInteger(now)||now<0)throw Error('Invalid clock');
 return Object.freeze({...context(c),nonce:crypto.randomBytes(32).toString('hex'),issuedAt:now,expiresAt:now+MAX_AGE});
}
function payload(req){
 return Buffer.from(JSON.stringify(['HAKR1','password-reset',...fields.map(k=>req[k]),req.nonce,req.issuedAt,req.expiresAt]));
}
// The caller supplies a trusted pinned public key, never a key from the response.
// Pending challenges are process-local and consumed before a password write.
class RecoveryGate{
 constructor(publicKey,now=Date.now){
  this.key=crypto.createPublicKey(publicKey);
  if(this.key.asymmetricKeyType!=='ed25519')throw Error('HAKR1 requires Ed25519');
  this.now=now;this.pending=null;
 }
 issue(c){this.pending=challenge(c,this.now());return this.pending;}
 cancel(){this.pending=null;}
 consume(wire,c){
  const req=this.pending;
  if(!req)return false;
  try{
   const current=context(c),now=this.now();
   if(fields.some(k=>current[k]!==req[k])||now<req.issuedAt||now>=req.expiresAt){this.cancel();return false;}
   if(typeof wire!=='string'||!/^HAKR1\.[A-Za-z0-9_-]{86}$/.test(wire))return false;
   const encoded=wire.slice(6),sig=Buffer.from(encoded,'base64url');
   if(sig.length!==64||sig.toString('base64url')!==encoded||!crypto.verify(null,payload(req),this.key,sig))return false;
   this.cancel();return true;
  }catch(_){return false;}
 }
}
// No authorization survives a failed write, restart or changed context.
// The caller must supply the actual locked account and a trusted context resolver.
async function resetWithRecovery(gate,wire,account,resolveContext,credentials){
 if(!account||account.mode!=='account'||account.unlocked||account.busy)return {ok:false,code:'RECOVERY_STATE'};
 const password=credentials?.password;
 if(typeof password!=='string'||password.length<8||Buffer.byteLength(password)>256||password!==credentials.confirm)return {ok:false,code:'RECOVERY_INPUT'};
 let c;
 try { c=resolveContext(); } catch (_) { gate.cancel(); return {ok:false,code:'RECOVERY_DENIED'}; }
 if(c?.accountId!==account.record?.user){gate.cancel();return {ok:false,code:'RECOVERY_DENIED'};}
 if(!gate.consume(wire,c))return {ok:false,code:'RECOVERY_DENIED'};
 return account.resetPassword(credentials);
}
module.exports={RecoveryGate,payload,resetWithRecovery};
