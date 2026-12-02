'use strict';
const fs=require('node:fs'),path=require('node:path');
const Database=require('better-sqlite3');
// A separate SQLite transaction holds an OS lock for the lifetime of the writer.
// Never delete the lease file: unlinking an active lock would split ownership.
function canonical(file){
 const absolute=path.resolve(file);
 if(lstatIfPresent(absolute)){
  const stat=fs.statSync(absolute);
  if(!stat.isFile()||stat.nlink!==1)throw Error('Database path is not a unique regular file');
  return fs.realpathSync.native(absolute);
 }
 return path.join(fs.realpathSync.native(path.dirname(absolute)),path.basename(absolute));
}
function lstatIfPresent(file) {
 try { return fs.lstatSync(file); }
 catch (e) { if (e.code !== 'ENOENT') throw e; return null; }
}
const transfers=new Map();
function acquire(file){
 if(file===':memory:')return {release(){}};
 const target=canonical(file);
 if(transfers.has(target)){const held=transfers.get(target);transfers.delete(target);return held.retain();}
 const lease=target+'.hak-writer-lock.sqlite';
 const st = lstatIfPresent(lease);
 if (st && (!st.isFile() || st.nlink !== 1)) throw Error('Unsafe database lease path');
 let db;
 try{
  db=new Database(lease,{timeout:0});
  db.exec('BEGIN IMMEDIATE');
 }catch(e){
  if(db)try{db.close();}catch(_){}
  if(e.code==='SQLITE_BUSY'||e.code==='SQLITE_LOCKED')throw Object.assign(Error('Database đang được tiến trình khác sử dụng.'),{code:'DATABASE_IN_USE'});
  throw e;
 }
 let refs=0;
 function retain(){
  refs++;let released=false;
  return {target,retain(){if(released)throw Error('Lease released');return retain();},release(){if(released)return;if(refs===1)db.close();refs--;released=true;}};
 }
 return retain();
}
// Synchronous handoff only: no other event-loop task can claim this lease.
function handoff(held,open){
 if(transfers.has(held.target))throw Error('Duplicate lease handoff');
 transfers.set(held.target,held);
 try{return open();}finally{transfers.delete(held.target);}
}
// Preflight không tạo sidecar. BEGIN IMMEDIATE chỉ giữ khóa kiểm tra, không sửa trang SQLite.
// Writer thực sự vẫn phải acquire trong thời gian ghi.
function checkExisting(file) {
 const lease = canonical(file) + '.hak-writer-lock.sqlite';
 const st = lstatIfPresent(lease);
 if (!st) return;
 if (!st.isFile() || st.nlink !== 1) throw Error('Unsafe database lease path');
 const db = new Database(lease, {fileMustExist: true, timeout: 0});
 try { db.exec('BEGIN IMMEDIATE; ROLLBACK'); }
 finally { db.close(); }
}
module.exports={acquire,handoff,checkExisting};
