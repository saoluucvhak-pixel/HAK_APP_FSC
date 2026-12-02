'use strict';
const fs=require('node:fs'),path=require('node:path');
const Database=require('better-sqlite3');
// A separate SQLite transaction holds an OS lock for the lifetime of the writer.
// Never delete the lease file: unlinking an active lock would split ownership.
function canonical(file){
 const absolute=path.resolve(file);
 if(fs.existsSync(absolute)){
  const stat=fs.statSync(absolute);
  if(!stat.isFile()||stat.nlink!==1)throw Error('Database path is not a unique regular file');
  return fs.realpathSync.native(absolute);
 }
 return path.join(fs.realpathSync.native(path.dirname(absolute)),path.basename(absolute));
}
function acquire(file){
 if(file===':memory:')return {release(){}};
 const target=canonical(file),lease=target+'.hak-writer-lock.sqlite';
 if(fs.existsSync(lease)){
  const st=fs.lstatSync(lease);
  if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)throw Error('Unsafe database lease path');
 }
 let db;
 try{
  db=new Database(lease,{timeout:0});
  db.exec('BEGIN IMMEDIATE');
 }catch(e){
  if(db)try{db.close();}catch(_){}
  if(e.code==='SQLITE_BUSY'||e.code==='SQLITE_LOCKED')throw Object.assign(Error('Database đang được tiến trình khác sử dụng.'),{code:'DATABASE_IN_USE'});
  throw e;
 }
 let released=false;
 return {target,release(){if(released)return;db.close();released=true;}};
}
module.exports={acquire};
