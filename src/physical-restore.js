'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const CT=require('./congtygp');
const DM=require('./datamove');
const Lease=require('./database-lease');
const Manifest=require('./backup-manifest');
const Settings=require('./settings');

function recover(file) {
  try { fs.lstatSync(Manifest.journal(file)); }
  catch(e) { if(e.code==='ENOENT')return false; throw e; }
  const lease=Lease.acquire(file);
  try { return Manifest.recover(lease.target).recovered; }
  finally { lease.release(); }
}

// Replace a registered SQLite file only with a verified snapshot of the same UUID.
// The registry path and identity remain unchanged; the live file has its own write-ahead journal.
function replace(store,source,{binding,schema,open,onOpen,validate,step,freeBytes}) {
  const K=require('./khosaoluu');
  // Use the same canonical path as the existing writer lease. Windows may
  // expand short directory names even when the registered file is regular.
  const file=store.writerLease?.target;
  if(!binding?.databaseId||!file)throw Error('Cần đường dẫn SQLite chính của hồ sơ đã đăng ký.');
  const active=fs.lstatSync(store.file);
  if(!active.isFile()||active.nlink!==1||fs.realpathSync.native(store.file)!==file)
    throw Error('Tệp SQLite đang dùng không còn khớp khóa ghi.');
  K.assertRestoreSource(store,source);
  const doc=Manifest.verify(source,binding);
  if(doc?.backupFormatVersion!==2||doc.schemaVersion!==schema)throw Error('Cần snapshot Manifest V2 cùng phiên bản cấu trúc.');
  const snapshot=K.docBanSqlite(source,{targetBinding:binding});
  const V=require('./vongdoi'), Lots=require('./lorung');
  if(snapshot.sha256!==doc.files[0].sha256||snapshot.goi.some(r=>!V.kiemGoi({hash:r.hash},r.data,r.forest_id).ok)||
     Object.values(snapshot.data.rs).some(o=>Object.values(o.forests||{}).some(Lots.loiToanVen)))throw Error('Snapshot hoặc gói đã chốt không qua kiểm tra.');
  if(fs.existsSync(Manifest.sidecar(file))||fs.existsSync(Manifest.journal(file)))throw Error('SQLite hiện tại còn metadata cần xử lý.');
  const destDir=path.dirname(file), oldSize=fs.statSync(file).size, nextSize=doc.files[0].size;
  Settings.checkFree(destDir,oldSize+nextSize,freeBytes,'Ổ dữ liệu và staging');
  const staged=path.join(destDir,'.hak-restore-'+randomBytes(12).toString('hex')+'.sqlite');
  const held=store.writerLease.retain();
  let closed=false, backup=null;
  try {
    fs.copyFileSync(source,staged,fs.constants.COPYFILE_EXCL);
    const digest=Manifest.digest(staged);
    K.assertSnapshot(source);
    const second=Manifest.verify(source,binding);
    if(second.files[0].sha256!==digest.sha256||digest.sha256!==doc.files[0].sha256||digest.size!==nextSize)throw Error('SQLite staging không khớp bản đã xác minh.');
    const inspected=DM.inspect(staged,schema,{cleanSidecars:true});
    if(!inspected.ok||inspected.version!==schema)throw Error('SQLite staging không qua integrity check. '+inspected.error);
    DM.assertSameBinding(binding,CT.docDuLieu(staged));
    DM.cleanSidecars(staged);
    const checkpoint=store.db.pragma('wal_checkpoint(TRUNCATE)')[0];
    if(checkpoint.busy)throw Error('SQLite đang bận. Chưa khôi phục.');
    backup=store.snapshotFile('truoc-khoi-phuc',{keep:20});
    validate();
    store.close(); closed=true;
    for(const suffix of ['-wal','-shm','-journal']) {
      if(fs.existsSync(file+suffix))throw Error('SQLite còn sidecar hoạt động, chưa thay thế.');
    }
    Manifest.publish(staged,file,null,{step});
    const next=Lease.handoff(held,()=>open(file));
    closed=false;
    onOpen(next);
    return {backup};
  } catch(e) {
    if(closed&&!e.simulateCrash) {
      try {
        Manifest.recover(file);
        if(Manifest.digest(file).sha256===doc.files[0].sha256&&backup) {
          const verified=Manifest.verify(backup,binding);
          const rollback=staged+'.rollback';
          try {
            fs.copyFileSync(backup,rollback,fs.constants.COPYFILE_EXCL);
            if(Manifest.digest(rollback).sha256!==verified.files[0].sha256)throw Error('Bản dự phòng sai SHA-256.');
            for(const suffix of ['-wal','-shm','-journal'])if(fs.existsSync(file+suffix))throw Error('SQLite còn sidecar trong lúc hoàn tác.');
            Manifest.publish(rollback,file,null);
          } finally { fs.rmSync(rollback,{force:true}); }
        }
        onOpen(Lease.handoff(held,()=>open(file)));
      } catch(err) {
        throw Object.assign(Error('Cần phục hồi từ bản dự phòng: '+err.message),{code:'PHYSICAL_RESTORE_RECOVERY_REQUIRED',backup});
      }
    }
    throw e;
  } finally {
    held.release();
    for(const suffix of ['','-wal','-shm','-journal'])try { fs.rmSync(staged+suffix,{force:true}); } catch (_) { /* giữ lại để chẩn đoán */ }
  }
}

module.exports={replace,recover};
