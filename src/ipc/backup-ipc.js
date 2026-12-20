'use strict';
/* KÊNH KHO SAO LƯU VÀ KHÔI PHỤC — bk:*, restore:pick. */
/* Tách từ registerIpc() của src/main.js; tên kênh, fromMainFrame và kiểm quyền giữ nguyên. */
const Settings = require('../settings');
const {app, dialog} = require('electron');
const KhoSaoLuu = require('../khosaoluu');
const {SCHEMA_VERSION, Store} = require('../store');
const CongTyGp = require('../congtygp');
const path = require('path');
const fs = require('fs');
const DsCongTy = require('../congty-ds');
const LoRung = require('../lorung');
const DM = require('../datamove');
const {Lookup} = require('../lookup');
const {afterAutoBackup} = require('./after-auto-backup');
module.exports = function dangKyBackupIpc(chinh, ipcChung) {
  /* ===== KHO SAO LƯU (src/khosaoluu.js): liệt kê, kiểm tra, khôi phục từ bản .sqlite, xóa bản cũ, tự sao lưu ngay. Đường dẫn do giao diện gửi lên chỉ được dùng khi
   * file đó ĐANG CÓ trong danh sách của thư mục sao lưu (timTrongKho); không thao tác trên đường dẫn tùy ý. ===== */
  const bkDirs = () => { let st = {}; try { st = Settings.load(app.getPath('userData')); } catch (e) { /* mặc định */ } return [chinh.loc.backupDir, chinh.loc.backupDirJson, st.backupDir2 || ''].filter(Boolean); };   // phiếu #13a: cả thư mục sao lưu JSON
  const bkFile = f => KhoSaoLuu.timTrongKho(bkDirs(), f);
  ipcChung.handle('bk:list', () => chinh.wrap(() => ({...KhoSaoLuu.lietKe(bkDirs()), dirs: bkDirs(), auto: chinh.autoBk, chuaVaoBanTuDong: chinh.autoBackupStale()}), true)());
  ipcChung.handle('bk:verify', (e, f) => chinh.wrap(() => ({kiem: KhoSaoLuu.kiemTra(bkFile(f).file, SCHEMA_VERSION)}), true)());
  const physicalRestoreQa = () => !app.isPackaged && process.env.HAKQN_PHYSICAL_RESTORE_QA === '1';
  function physicalRestoreInfo(item, binding) {
    if (!physicalRestoreQa() || !binding.databaseId || item.dinhDang !== 'sqlite') return null;
    const source=CongTyGp.docDuLieu(item.file), kind=KhoSaoLuu.classifyRecovery(binding,source);
    if (!['same-database','different-uuid-confirmation-required'].includes(kind)) return null;
    const doc=require('../backup-manifest').verify(item.file,source);
    if (doc?.backupFormatVersion!==2 || doc.schemaVersion!==SCHEMA_VERSION) return null;
    return {kind, source, sha256:doc.files[0].sha256};
  }
  ipcChung.handle('bk:preview', chinh.afterReloc((e, f) => chinh.wrap(() => {
    const item=bkFile(f), xem=KhoSaoLuu.xemTruoc(chinh.store,item.file,SCHEMA_VERSION);
    return {xem, physicalQa:!!physicalRestoreInfo(item,CongTyGp.docTuDb(chinh.store.db))};
  })()));
  /* phiếu #13a: "Khôi phục toàn bộ…" nhận .json và .sqlite chọn ở BẤT KỲ ĐÂU. Hộp thoại mở ở tiến trình chính (giao diện không gửi đường dẫn tùy ý);
   * kiểm thử dùng HAKQN_RESTORE_FILE. .json: trả nội dung cho màn xem trước khôi phục hiện có. .sqlite: kiểm tra, CHÉP vào thư mục sao lưu SQLite thành
   * nhap-ngoai-<thời điểm>.sqlite (file gốc không bị sửa) rồi trả tên để giao diện dùng đúng luồng xem trước / khôi phục của kho (bk:preview, bk:restore). */
  ipcChung.handle('restore:pick', chinh.afterReloc(async () => {
    try {
      let p = process.env.HAKQN_RESTORE_FILE || '';
      if (!p) { const r = await dialog.showOpenDialog(chinh.win, {title: 'Chọn file sao lưu để khôi phục toàn bộ', filters: [{name: 'Sao lưu HAKQN (.json, .sqlite)', extensions: ['json', 'sqlite']}], properties: ['openFile']}); if (r.canceled || !r.filePaths[0]) return {ok: true, canceled: true}; p = r.filePaths[0]; }
      if (/\.json$/i.test(p)) { return {ok: true, dinhDang: 'json', name: path.basename(p), ...ipcChung.readVerifiedJson(p)}; }
      if (!/\.sqlite$/i.test(p)) throw new Error('Chỉ khôi phục được file .json hoặc .sqlite.');
      const current=chinh.store, scope=chinh.accountScope, target=CongTyGp.docTuDb(current.db);
      KhoSaoLuu.assertSnapshot(p);
      const kt = KhoSaoLuu.kiemTra(p, SCHEMA_VERSION); if (!kt.ok) throw new Error('Bản sao lưu SQLite không dùng được: ' + kt.error);
      const kind=KhoSaoLuu.classifyRecovery(target,CongTyGp.docDuLieu(p));
      const exceptional=['legacy-marker-confirmation-required','different-uuid-confirmation-required'].includes(kind);
      const plan=exceptional?KhoSaoLuu.prepareRecovery(current,p,SCHEMA_VERSION):null;
      if(!exceptional)KhoSaoLuu.assertRestoreSource(current,p);
      if (chinh.store && path.resolve(p) === path.resolve(chinh.store.file)) throw new Error('Đây chính là cơ sở dữ liệu đang dùng, không phải bản sao lưu.');
      const dir = chinh.loc.backupDirSql; fs.mkdirSync(dir, {recursive: true});
      const d = new Date(), pad = n => String(n).padStart(2, '0'), stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
      let dest = path.join(dir, 'nhap-ngoai-' + stamp + '.sqlite'); for (let n = 2; fs.existsSync(dest); n++) dest = path.join(dir, 'nhap-ngoai-' + stamp + '_' + n + '.sqlite');
      const tmp = dest + '.tmp-' + process.pid; fs.copyFileSync(p, tmp);
      const manifest=require('../backup-manifest'), sourceHash=manifest.digest(p), destHash=manifest.digest(tmp);
      if(sourceHash.size!==destHash.size||sourceHash.sha256!==destHash.sha256){fs.rmSync(tmp,{force:true});throw Error('Bản sao staging không khớp SHA-256.');}
      const k2 = KhoSaoLuu.kiemTra(tmp, SCHEMA_VERSION); if (!k2.ok) { try { fs.unlinkSync(tmp); } catch (er) { /* bỏ qua */ } throw new Error('Bản chép vào kho không qua kiểm tra: ' + k2.error); }
      try {
        const binding=CongTyGp.docDuLieu(tmp), doc=manifest.verify(p,binding);
        if(doc && doc.files[0].sha256!==destHash.sha256)throw Error('Manifest nguồn không khớp staging.');
        if(chinh.store!==current||chinh.accountScope!==scope||!chinh.sessionUnlocked()||!chinh.licenseOk())throw Error('Phiên công ty đã thay đổi.');
        if(plan){
          if(plan.sha256!==destHash.sha256||plan.mst!==binding.marker||plan.sourceId!==(binding.databaseId||null))throw Error('Nguồn phục hồi đặc biệt đã thay đổi.');
          if(plan.kind==='different-uuid-confirmation-required'&&!doc)throw Error('Thiếu manifest nguồn.');
        }else require('../datamove').assertSameBinding(target,binding);
        manifest.publish(tmp,dest,doc);
      } finally {fs.rmSync(tmp,{force:true});}
      chinh.log('INFO', 'Chép bản sao lưu ngoài vào kho: ' + path.basename(dest));
      return {ok: true, dinhDang: 'sqlite', name: path.basename(dest), file: dest, nguon: path.basename(p), exceptionalRecovery: exceptional};
    } catch (err) { chinh.log('ERROR', err.message); return {ok: false, error: err.message}; }
  }));
  async function restoreSqliteQa(e,item,current,target) {
    if (!physicalRestoreQa()) return ipcChung.forbidden();
    const info=physicalRestoreInfo(item,target);
    if (!info) throw Error('Cần bản SQLite Manifest V2 đúng công ty và schema hiện tại.');
    const ud=app.getPath('userData'), scope=chinh.accountScope, account=chinh.localAccount, member=chinh.memberSession, gp=chinh.license;
    const validate=()=>{
      if (!ipcChung.fromMainFrame(e)||chinh.store!==current||scope!==chinh.accountScope||scope!==chinh.congTyDangDung||account!==chinh.localAccount||member!==chinh.memberSession||
          gp!==chinh.license||!chinh.licenseOk()||chinh.sessionRole()!=='admin'||chinh.manChon||chinh.dangDoi||chinh.relaunchingCompany||chinh.relocating||chinh.autoBkP||chinh.backingUp||chinh.googleBusy||chinh.businessInFlight!==1)
        throw Error('Hồ sơ đang bận hoặc phiên đã thay đổi. Hãy thử lại.');
      const ds=DsCongTy.docDs(ud,{readOnly:true}), entry=DsCongTy.tim(ds,scope);
      if(ds.loi||ds.hong||!entry?.databaseId||entry.removed||entry.chuaRoThuMuc)throw Error('Chưa xác minh được hồ sơ công ty.');
      DsCongTy.kiemTraDatabaseId(entry,CongTyGp.docTuDb(current.db));
    };
    validate();
    const snapshot=KhoSaoLuu.docBanSqlite(item.file);
    const lifecycle=require('../vongdoi');
    if(snapshot.sha256!==info.sha256||snapshot.goi.some(record=>!lifecycle.kiemGoi({hash:record.hash},record.data,record.forest_id).ok)||
        Object.values(snapshot.data.rs).some(owner=>Object.values(owner.forests||{}).some(LoRung.loiToanVen)))
      throw Error('Bản sao hoặc hồ sơ đã chốt không qua kiểm tra toàn vẹn.');
    const changeId=info.kind==='different-uuid-confirmation-required';
    const response=await dialog.showMessageBox(chinh.win,{
      type:'warning',title:chinh.TITLE,message:'Thay tệp SQLite của công ty (QA)?',
      detail:['MST: '+scope,'UUID hiện tại: '+target.databaseId,'UUID sau khi thay: '+info.source.databaseId,'SHA-256: '+info.sha256,'Dữ liệu hiện tại sẽ được sao lưu trước khi thay.'].join('\n'),
      buttons:['Hủy','Xác nhận thay SQLite'],defaultId:0,cancelId:0,noLink:true
    });
    if (response.response!==1) return {ok:true,canceled:true};
    validate();
    chinh.drainingCompany=true;
    try {
      const result=await DM.replaceDatabase({sourceFile:item.file,targetFile:current.file,targetStore:current,
        expectedSourceSha256:info.sha256,supportedVersion:SCHEMA_VERSION,requireExistingTarget:true,
        userDir:ud,mst:scope,backupDir:chinh.loc.backupDir,allowDatabaseIdChange:changeId,authorized:true,validate,log: chinh.log,
        openNew:file=>new Store(file,{backupDir:chinh.loc.backupDir,log: chinh.log})});
      chinh.store=result.newStore;chinh.lookup=new Lookup(chinh.store);chinh.autoBkRev=null;chinh.pendingTabs=null;ipcChung.verifiedJson=null;
      if (chinh.gauth) { chinh.gauth.abort(); chinh.gauth=null; }
      const db=chinh.store.load();
      chinh.log('INFO','PHYSICAL_RESTORE_QA '+info.kind+' '+info.sha256);
      return {ok:true,physical:true,backup:result.destBackup,name:item.name,db,counts:Store.counts(db)};
    } catch (error) {
      if (!current.db.open) {
        chinh.store=null;chinh.lookup=null;chinh.pendingTabs=null;ipcChung.verifiedJson=null;
        if (chinh.gauth) { chinh.gauth.abort(); chinh.gauth=null; }
        if (error.rolledBack) chinh.openStore();
        else chinh.dataIssue={state:'unavailable',path:current.file,code:'RESTORE_RECOVERY_REQUIRED',reason:error.message};
      }
      throw error;
    } finally { chinh.drainingCompany=false; }
  }
  ipcChung.handle('bk:restore', chinh.afterReloc(afterAutoBackup(chinh, async (e, f, physical) => {
    try {
      const it=bkFile(f), current=chinh.store, target=CongTyGp.docTuDb(current.db);
      if (physical===true) return await restoreSqliteQa(e,it,current,target);
      if(it.dinhDang==='sqlite' && target.databaseId){
        KhoSaoLuu.assertSnapshot(it.file);
        const kind=KhoSaoLuu.classifyRecovery(target,CongTyGp.docDuLieu(it.file));
        if(['legacy-marker-confirmation-required','different-uuid-confirmation-required'].includes(kind)){
          const scope=chinh.accountScope, account=chinh.localAccount, member=chinh.memberSession, parent=chinh.win;
          const valid=()=>ipcChung.fromMainFrame(e)&&chinh.store===current&&scope===chinh.accountScope&&scope===chinh.congTyDangDung&&account===chinh.localAccount&&member===chinh.memberSession&&parent===chinh.win&&chinh.licenseOk()&&chinh.sessionUnlocked()&&chinh.sessionRole()==='admin'&&!chinh.manChon&&!chinh.themCongTy&&!chinh.recoveryOnly&&!chinh.dangDoi&&!chinh.relocating&&!chinh.drainingCompany&&!chinh.relaunchingCompany;
          if(!valid())return ipcChung.forbidden();
          const ds=DsCongTy.docDs(app.getPath('userData')), item=DsCongTy.tim(ds,scope);
          if(ds.loi||ds.hong||!item)throw Error('Không xác minh được hồ sơ công ty.');
          DsCongTy.kiemTraDatabaseId(item,target);
          const plan=KhoSaoLuu.prepareRecovery(current,it.file,SCHEMA_VERSION);
          const answer=await dialog.showMessageBox(parent,{type:'warning',title:chinh.TITLE,message:'Phục hồi đặc biệt: thay toàn bộ hồ sơ nghiệp vụ?',detail:'MST: '+plan.mst+'\\nUUID nguồn: '+(plan.sourceId||'Legacy chưa có UUID')+'\\nUUID đích (giữ nguyên): '+plan.targetId+'\\nSHA-256: '+plan.sha256+'\\nNguồn legacy không có chứng thực mật mã. Chỉ tiếp tục nếu đã đối chiếu nguồn gốc. Dữ liệu hiện tại được sao lưu trước khi ghi.',buttons:['Hủy','Xác nhận nguồn và phục hồi'],defaultId:0,cancelId:0,noLink:true});
          if(answer.response!==1)return {ok:true,canceled:true};
          if(!valid())return ipcChung.forbidden();
          const approved=await ipcChung.authorizeRestore(e,'bk:restore');if(!approved.ok)return approved;
          if(!valid())return ipcChung.forbidden();
          const freshRegistry=DsCongTy.docDs(app.getPath('userData')), freshItem=DsCongTy.tim(freshRegistry,scope);
          if(freshRegistry.loi||freshRegistry.hong||!freshItem)throw Error('Hồ sơ công ty đã thay đổi trong lúc xác nhận.');
          DsCongTy.kiemTraDatabaseId(freshItem,CongTyGp.docTuDb(current.db));
          const result=KhoSaoLuu.commitRecovery(current,plan);chinh.log('INFO','RECOVERY_IMPORT '+plan.kind+' '+plan.mst+' '+plan.sha256);chinh.checkModel('khoiphuc');
          return {ok:true,...result,name:it.name,db:current.load(),rev:current.rev};
        }
      }
    }catch(err){return {ok:false,error:err.message,code:err.code};}
    return chinh.wrap(() => {
    const it = bkFile(f); if (it.dinhDang !== 'sqlite') throw new Error('Bản .json khôi phục qua màn xem trước của “Khôi phục toàn bộ dữ liệu”.');
    { const l = chinh.lechFileNgoaiCongTy(it.file); if (l) throw new Error(l); }
    if (chinh.congTyDangDung && chinh.license?.valid && !chinh.license.trangThai.bypass) {
      const ds = DsCongTy.docDs(app.getPath('userData')), item = DsCongTy.tim(ds, chinh.congTyDangDung);
      if (ds.loi || ds.hong || !item) throw Error('Không xác minh được hồ sơ công ty.');
      DsCongTy.kiemTraDatabaseId(item, CongTyGp.docDuLieu(it.file));
    }
    const r = KhoSaoLuu.khoiPhuc(chinh.store, it.file, SCHEMA_VERSION); chinh.log('INFO', 'Khôi phục toàn bộ từ bản sao lưu ' + it.name); chinh.checkModel('khoiphuc');
    return {...r, name: it.name, db: chinh.store.load(), rev: chinh.store.rev};
  })(); })));
  ipcChung.handle('bk:readJson', (e, f) => chinh.wrap(() => { const it = bkFile(f); if (it.dinhDang !== 'json') throw new Error('Không phải bản sao lưu .json.'); if (it.size > 512 * 1024 * 1024) throw new Error('File quá lớn.'); return {name: it.name, ...ipcChung.readVerifiedJson(it.file)}; }, true)());
  ipcChung.handle('bk:delete', (e, f) => chinh.wrap(() => { const r = KhoSaoLuu.xoa(bkDirs(), f, chinh.loc.dbFile, CongTyGp.docTuDb(chinh.store.db)); chinh.log('INFO', 'Xóa bản sao lưu ' + r.name); return r; })());
  ipcChung.handle('bk:inspectDetail', (e, f) => chinh.wrap(() => ({detail: KhoSaoLuu.docChiTiet(bkFile(f).file, SCHEMA_VERSION)}), true)());
  ipcChung.handle('bk:restoreOwner', chinh.afterReloc(afterAutoBackup(chinh, (e, f, ownerId, strategy) => chinh.wrap(() => {
    const it = bkFile(f);
    { const l = chinh.lechFileNgoaiCongTy(it.file); if (l) throw new Error(l); }
    const r = KhoSaoLuu.khoiPhucChuRong(chinh.store, it.file, ownerId, strategy || 'overwrite', SCHEMA_VERSION);
    chinh.log('INFO', 'Khôi phục chủ rừng ' + r.ten + ' từ bản sao lưu ' + it.name);
    chinh.checkModel('khoiphuc-chu');
    return {...r, name: it.name, db: chinh.store.load(), rev: chinh.store.rev};
  })())));
  ipcChung.handle('bk:restoreForest', chinh.afterReloc(afterAutoBackup(chinh, (e, f, ownerId, forestId, strategy) => chinh.wrap(() => {
    const it = bkFile(f);
    { const l = chinh.lechFileNgoaiCongTy(it.file); if (l) throw new Error(l); }
    const r = KhoSaoLuu.khoiPhucLoRungTuBanSao(chinh.store, it.file, ownerId, forestId, strategy || 'overwrite', SCHEMA_VERSION);
    chinh.log('INFO', 'Khôi phục lô rừng ' + r.maRung + ' từ bản sao lưu ' + it.name);
    chinh.checkModel('khoiphuc-lo');
    return {...r, name: it.name, db: chinh.store.load(), rev: chinh.store.rev};
  })())));
  /* Bản dự phòng trước khi ghi lô nhận thay đổi từ Google Sheets. */
  ipcChung.handle('bk:truocSheets', chinh.afterReloc(afterAutoBackup(chinh, () => chinh.wrap(() => { const f = chinh.store.snapshotFile('truoc-cap-nhat-sheets', {keep: 10}); if (!f) throw new Error('Không tạo được bản sao SQLite.'); return {file: path.basename(f)}; })())));
  ipcChung.handle('bk:autoNow', chinh.afterReloc(async () => { if (!chinh.store) return {ok: false, error: chinh.NO_STORE(), unavailable: true}; await chinh.runAutoBackup(true, true); const chep = chinh.autoBkCopyP; if (chep) await chep.catch(() => {}); /* bấm tay: chờ chép sang thư mục thứ hai xong để màn hình báo được lỗi USB / ổ ngoài */ return {ok: !!(chinh.autoBk && chinh.autoBk.ok), auto: chinh.autoBk, error: chinh.autoBk && !chinh.autoBk.ok ? chinh.autoBk.error : undefined}; }));
};
