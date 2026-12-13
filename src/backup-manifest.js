'use strict';
// Integrity metadata is not a signature. Never trust a sidecar as proof of ownership.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {canhBao}=require('./canh-bao');
const PRODUCT='com.hakgroup.hakqn';
const VERSION=2;
const ORIGINS=new Set(['manual','scheduled','safety']);
const sidecar=file=>file+'.hakmanifest';
function digest(file) {
  const st=fs.lstatSync(file);
  if(!st.isFile() || st.isSymbolicLink()) throw Error('Bản sao lưu phải là file thường.');
  const fd=fs.openSync(file,'r'), hash=crypto.createHash('sha256'), buf=Buffer.alloc(1024*1024);
  let size=0;
  try { for(let n;(n=fs.readSync(fd,buf,0,buf.length,null))>0;) {hash.update(buf.subarray(0,n));size+=n;} } finally {fs.closeSync(fd);}
  if(size!==st.size) throw Error('Kích thước bản sao lưu thay đổi khi kiểm tra.');
  return {size,sha256:hash.digest('hex')};
}
function create(file,binding,schemaVersion,createdAt,appVersion,origin='manual') {
  if(binding.productId!==PRODUCT || !binding.marker || !binding.databaseId) throw Error('Thiếu định danh bản sao lưu.');
  const doc={backupFormatVersion:VERSION,productId:PRODUCT,companyId:binding.marker,mst:binding.marker,databaseId:binding.databaseId,schemaVersion,appVersion,createdAt,backupType:'full',scope:'business',origin,files:[{path:path.basename(file),...digest(file)}]};
  validate(doc,file);
  return doc;
}
function write(file,binding,schemaVersion,createdAt,appVersion,origin) {
  const doc=create(file,binding,schemaVersion,createdAt,appVersion,origin);
  const dest=sidecar(file), tmp=dest+'.'+crypto.randomBytes(8).toString('hex')+'.tmp';
  try {fs.writeFileSync(tmp,JSON.stringify(doc,null,2)+'\n',{flag:'wx',mode:0o600}); fs.copyFileSync(tmp,dest,fs.constants.COPYFILE_EXCL);} finally {fs.rmSync(tmp,{force:true});}
  return dest;
}
function validate(m,file) {
  const entry=m?.files?.[0];
  if(![1,VERSION].includes(m?.backupFormatVersion)||m.productId!==PRODUCT||typeof m.mst!=='string'||!/^\d{10}(\d{3})?$/.test(m.mst)||m.companyId!==m.mst||typeof m.databaseId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(m.databaseId)||!Number.isSafeInteger(m.schemaVersion)||m.schemaVersion<0||typeof m.appVersion!=='string'||!m.appVersion||!Number.isFinite(Date.parse(m.createdAt))||m.backupType!=='full'||!Array.isArray(m.files)||m.files.length!==1||entry?.path!==path.basename(file)||!validDigest(entry))throw Error('Manifest bản sao lưu không hợp lệ.');
  if(m.backupFormatVersion===VERSION && (m.scope!=='business'||!ORIGINS.has(m.origin))) throw Error('Phạm vi hoặc nguồn gốc bản sao lưu không hợp lệ.');
}
function verify(file,binding) {
  let raw; try {const st=fs.lstatSync(sidecar(file));if(!st.isFile()||st.size>65536)throw Error('Manifest không hợp lệ.');raw=fs.readFileSync(sidecar(file),'utf8');} catch(e){if(e.code==='ENOENT')return null;throw e;}
  const m=JSON.parse(raw), entry=m?.files?.[0];
  validate(m,file);
  const actual=digest(file);
  if(actual.size!==entry.size||actual.sha256!==entry.sha256)throw Error('SHA-256 hoặc kích thước bản sao lưu không khớp.');
  if(binding&&(binding.marker!==m.mst||binding.productId!==m.productId||binding.databaseId!==m.databaseId))throw Error('Định danh manifest không khớp SQLite.');
  return m;
}
// Retention requires both the SQLite identity and a verified management scope.
function managedSqlite(file,binding,origin) {
  if(!binding?.databaseId || exists(journal(file))) return false;
  try {
    const doc=verify(file,binding);
    if(doc?.backupFormatVersion!==VERSION||doc.origin!==origin)return false;
    const actual=require('./congtygp').docDuLieu(file);
    return actual.marker===binding.marker&&actual.productId===binding.productId&&actual.databaseId===binding.databaseId;
  } catch (e) { canhBao('backup-manifest', 'xác minh phạm vi quản lý bản sao lưu ' + path.basename(file) + ' (coi như không quản lý, không xóa)', e); return false; }
}
// Journal is local to each destination. Its contents contain only hashes and
// a random token; paths are derived, never accepted from a journal.
const journal=dest=>dest+'.hakjournal';
const exists=p=>{try{fs.lstatSync(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
const equal=(a,b)=>a&&b&&a.size===b.size&&a.sha256===b.sha256;
function syncFile(file){const fd=fs.openSync(file,'r+');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
function syncDir(dir){if(process.platform==='win32')return;const fd=fs.openSync(dir,'r');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
function paths(dest,token){const meta=sidecar(dest);return {meta,old:dest+'.previous-'+token,oldMeta:meta+'.previous-'+token,pending:meta+'.pending-'+token,record:journal(dest)};}
function validDigest(v){return v===null||v&&Number.isSafeInteger(v.size)&&v.size>=0&&typeof v.sha256==='string'&&/^[a-f0-9]{64}$/.test(v.sha256);}
function readJournal(dest){
  const file=journal(dest),st=fs.lstatSync(file);
  if(!st.isFile()||st.size>16384)throw Error('Journal backup không hợp lệ.');
  const j=JSON.parse(fs.readFileSync(file,'utf8'));
  if(j?.v!==1||typeof j.token!=='string'||!/^[a-f0-9]{16}$/.test(j.token)||j.name!==path.basename(dest)||!validDigest(j.old)||!validDigest(j.oldMeta)||!j.next||!validDigest(j.next)||!validDigest(j.nextMeta)||(!j.old&&j.oldMeta))throw Error('Journal backup không hợp lệ.');
  return j;
}
function matches(file,expected){return expected===null?!exists(file):exists(file)&&equal(digest(file),expected);}
function restorePart(dest,old,expected){
  if(matches(dest,expected))return;
  if(expected===null){fs.rmSync(dest,{force:true});return;}
  if(!matches(old,expected))throw Error('Thiếu bản dự phòng hợp lệ; giữ journal để phục hồi.');
  const tmp=dest+'.restore-'+crypto.randomBytes(8).toString('hex');
  try{fs.copyFileSync(old,tmp,fs.constants.COPYFILE_EXCL);syncFile(tmp);fs.renameSync(tmp,dest);}finally{fs.rmSync(tmp,{force:true});}
}
// Idempotent recovery: accept only the completely installed new pair; otherwise
// restore the verified old pair. Never delete recovery copies before durable completion.
function recover(dest){
  if(!exists(journal(dest)))return {recovered:false};
  const j=readJournal(dest),p=paths(dest,j.token);
  const complete=matches(dest,j.next)&&matches(p.meta,j.nextMeta);
  if(complete&&j.nextMeta)verify(dest);
  if(!complete){
    // Validate all required recovery files before changing either destination.
    for(const [target,old,expected] of [[dest,p.old,j.old],[p.meta,p.oldMeta,j.oldMeta]]){
      if(expected!==null&&!matches(target,expected)&&!matches(old,expected))throw Error('Bản dự phòng journal bị thiếu hoặc sai SHA-256.');
    }
    // Reject unexpected bytes rather than deleting unrelated data.
    for(const [target,previous,next] of [[dest,j.old,j.next],[p.meta,j.oldMeta,j.nextMeta]]){
      if(exists(target)&&!matches(target,previous)&&!matches(target,next))throw Error('Dữ liệu ngoài journal đã thay đổi; cần quản trị xác minh.');
    }
    restorePart(dest,p.old,j.old);
    restorePart(p.meta,p.oldMeta,j.oldMeta);
    if(!matches(dest,j.old)||!matches(p.meta,j.oldMeta))throw Error('Rollback backup không khớp SHA-256.');
  }
  syncDir(path.dirname(dest));
  fs.unlinkSync(p.record);syncDir(path.dirname(dest));
  for(const file of [p.old,p.oldMeta,p.pending]){try{fs.rmSync(file,{force:true});}catch(e){canhBao('backup-manifest','dọn tệp tạm '+path.basename(file)+' sau khôi phục',e);}}
  return {recovered:true,committed:complete};
}
function publish(staged,dest,doc,opts={}){
  recover(dest);
  const token=crypto.randomBytes(8).toString('hex'),p=paths(dest,token);
  const step=name=>{if(opts.step)opts.step(name);};
  let recorded=false;const pendingRecord=p.record+'.start-'+token;
  try{
    const old=exists(dest)?digest(dest):null,oldMeta=exists(p.meta)?digest(p.meta):null;
    if(oldMeta&&!old)throw Error('Manifest cũ không có dữ liệu.');
    if(!doc&&oldMeta)throw Error('Không thay bản có manifest bằng bản không có manifest.');
    if(opts.replace===false && old)throw Error('Bản sao lưu đã tồn tại.');
    if(oldMeta)verify(dest,doc&&{marker:doc.mst,productId:doc.productId,databaseId:doc.databaseId});
    if(old){fs.copyFileSync(dest,p.old,fs.constants.COPYFILE_EXCL);syncFile(p.old);if(!matches(p.old,old))throw Error('Bản dự phòng sai SHA-256.');}
    if(oldMeta){fs.copyFileSync(p.meta,p.oldMeta,fs.constants.COPYFILE_EXCL);syncFile(p.oldMeta);if(!matches(p.oldMeta,oldMeta))throw Error('Manifest dự phòng sai SHA-256.');}
    const next=digest(staged);syncFile(staged);
    if(doc){
      if(!equal(next,doc.files?.[0]))throw Error('Snapshot staging không khớp manifest nguồn.');
      const updated={...doc,files:[{path:path.basename(dest),...next}]};
      validate(updated,dest);
      fs.writeFileSync(p.pending,JSON.stringify(updated,null,2)+'\n',{flag:'wx',mode:0o600});syncFile(p.pending);
    }
    const nextMeta=doc?digest(p.pending):null;
    // Journal xuất hiện NGUYÊN VẸN hoặc không xuất hiện: ghi vào tên tạm rồi đổi tên (SIGKILL giữa openSync và write từng để lại journal rỗng, chặn mọi lần sao lưu sau).
    const fd=fs.openSync(pendingRecord,'wx',0o600);
    try{fs.writeFileSync(fd,JSON.stringify({v:1,token,name:path.basename(dest),old,oldMeta,next,nextMeta}));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    if(exists(p.record))throw Error('Đã có journal backup dang dở.');
    fs.renameSync(pendingRecord,p.record);
    recorded=true;syncDir(path.dirname(dest));step('journal');
    if(doc)fs.renameSync(p.pending,p.meta);
    syncDir(path.dirname(dest));step('manifest');
    fs.renameSync(staged,dest);syncDir(path.dirname(dest));step('payload');
    if(doc)verify(dest);
    recover(dest);
  }catch(e){
    if(e.simulateCrash)throw e;
    if(recorded){try{recover(dest);}catch(er){throw Error(e.message+'; rollback cần xác minh: '+er.message);}}
    else{for(const file of [p.old,p.oldMeta,p.pending,pendingRecord]){try{fs.rmSync(file,{force:true});}catch(er){canhBao('backup-manifest','dọn tệp tạm '+path.basename(file)+' sau lỗi ghi',er);}}}
    // Journal chưa được công bố: chưa có thay đổi nào ở đích, dọn bản dự phòng và journal tạm.
    throw e;
  }
}
module.exports={digest,create,write,verify,sidecar,publish,recover,journal,managedSqlite};
