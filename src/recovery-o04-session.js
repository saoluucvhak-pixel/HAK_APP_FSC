'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const {createRequest,readRequestWire,verifyGrant,canonicalize}=require('./recovery-o04-qa');

function save(file, bytes) {
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  const tmp=file+'.'+randomBytes(8).toString('hex')+'.tmp';
  try {
    fs.writeFileSync(tmp,bytes,{flag:'wx',mode:0o600,flush:true});
    fs.renameSync(tmp,file);
  } finally { fs.rmSync(tmp,{force:true}); }
}

function installationId(dir,protect,unprotect) {
  const file=path.join(dir,'recovery-qa-install.hak');
  let id;
  try { id=unprotect(fs.readFileSync(file)); }
  catch(e) {
    if(e.code!=='ENOENT')throw e;
    id=randomBytes(16).toString('base64url');
    save(file,protect(id));
  }
  if(!/^[A-Za-z0-9_-]{22}$/.test(id)||Buffer.from(id,'base64url').toString('base64url')!==id)throw Error('Mã bản cài QA không hợp lệ.');
  return id;
}

class RecoverySession {
  constructor({account,context,protect,unprotect,publicKey,now}) {
    this.account=account; this.context=context; this.protect=protect; this.unprotect=unprotect; this.publicKey=publicKey; this.now=now;
    this.file=path.join(path.dirname(account.file),'recovery-o04-qa.hak');
    this.verified=null;
  }
  write(value) { save(this.file,this.protect(JSON.stringify(value))); }
  cancel() { this.verified=null; fs.rmSync(this.file,{force:true}); }
  pending() {
    const info=fs.lstatSync(this.file);
    if(!info.isFile()||info.size>131072)throw Error('Tệp yêu cầu QA không hợp lệ.');
    const data=JSON.parse(this.unprotect(fs.readFileSync(this.file)));
    const {request,canonical}=readRequestWire(data.wire);
    if(!Number.isSafeInteger(data.attempts)||data.attempts<0||data.attempts>5||request.product!==this.context.product||
      request.installationId!==this.context.installationId||request.machine!==this.context.machine||
      canonicalize(request.scope)!==canonicalize(this.context.scope))throw Error('Yêu cầu không còn thuộc phiên QA này.');
    if(data.attempts===5)throw Error('Đã đủ 5 lần xác minh sai. Hãy tạo yêu cầu mới.');
    if(this.account.record.recoveryReceipts?.some(r=>r.id===request.requestId))throw Error('Yêu cầu đã dùng.');
    return {data,request,canonical};
  }
  issue() {
    this.verified=null;
    const {wire}=createRequest({...this.context,now:this.now(),store:{pending:new Map()}});
    this.write({wire,attempts:0});
    return wire;
  }
  verify(wire) {
    this.verified=null;
    const {data,request,canonical}=this.pending(), {product,machine,installationId,scope}=this.context;
    try {
      this.verified=verifyGrant({publicKey:this.publicKey,now:this.now(),store:{pending:new Map([[request.requestId,{canonical,state:'PENDING'}]])},
        env:{product,machine,installationId,companyId:scope.companyId,mst:scope.mst,database:scope.databaseId,accountActive:id=>id===this.account.record.accountId},
        expected:{kinds:[scope.kind]}},wire);
    } catch(e) { this.write({...data,attempts:data.attempts+1}); throw e; }
  }
  async reset(credentials) {
    const verified=this.verified;
    this.verified=null;
    const {request}=this.pending();
    const now=this.now();
    if(!verified||request.requestId!==verified.grant.requestId||now>=verified.grantExpiresAt)throw Error('Quyền đặt lại QA đã hết hạn.');
    // The credential and consumed request ID are replaced by one atomic rename.
    // A restart before rename keeps the old credential; after rename pending can never replay.
    return this.account.resetPassword(credentials,{id:request.requestId,expiresAt:request.expiresAt+60,now});
  }
}

module.exports={RecoverySession,installationId};
