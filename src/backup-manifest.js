'use strict';
// Integrity metadata is not a signature. Never trust a sidecar as proof of ownership.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const PRODUCT='com.hakgroup.hakqn';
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
function write(file,binding,schemaVersion,createdAt,appVersion) {
  if(binding.productId!==PRODUCT || !binding.marker || !binding.databaseId) throw Error('Thiếu định danh bản sao lưu.');
  const doc={backupFormatVersion:1,productId:PRODUCT,companyId:binding.marker,mst:binding.marker,databaseId:binding.databaseId,schemaVersion,appVersion,createdAt,backupType:'full',files:[{path:path.basename(file),...digest(file)}]};
  const dest=sidecar(file), tmp=dest+'.'+crypto.randomBytes(8).toString('hex')+'.tmp';
  try {fs.writeFileSync(tmp,JSON.stringify(doc,null,2)+'\n',{flag:'wx',mode:0o600}); fs.copyFileSync(tmp,dest,fs.constants.COPYFILE_EXCL);} finally {fs.rmSync(tmp,{force:true});}
  return dest;
}
function verify(file,binding) {
  let raw; try {const st=fs.lstatSync(sidecar(file));if(!st.isFile()||st.size>65536)throw Error('Manifest không hợp lệ.');raw=fs.readFileSync(sidecar(file),'utf8');} catch(e){if(e.code==='ENOENT')return null;throw e;}
  const m=JSON.parse(raw), entry=m?.files?.[0];
  if(m?.backupFormatVersion!==1||m.productId!==PRODUCT||!/^\d{10}(\d{3})?$/.test(m.mst)||m.companyId!==m.mst||typeof m.databaseId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(m.databaseId)||!Number.isSafeInteger(m.schemaVersion)||m.schemaVersion<0||typeof m.appVersion!=='string'||!m.appVersion||!Number.isFinite(Date.parse(m.createdAt))||m.backupType!=='full'||!Array.isArray(m.files)||m.files.length!==1||entry.path!==path.basename(file)||!Number.isSafeInteger(entry.size)||entry.size<0||!/^[0-9a-f]{64}$/.test(entry.sha256))throw Error('Manifest bản sao lưu không hợp lệ.');
  const actual=digest(file);
  if(actual.size!==entry.size||actual.sha256!==entry.sha256)throw Error('SHA-256 hoặc kích thước bản sao lưu không khớp.');
  if(binding&&(binding.marker!==m.mst||binding.productId!==m.productId||binding.databaseId!==m.databaseId))throw Error('Định danh manifest không khớp SQLite.');
  return m;
}
module.exports={digest,write,verify,sidecar};
