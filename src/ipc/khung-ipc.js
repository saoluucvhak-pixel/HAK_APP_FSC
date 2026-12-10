'use strict';
/* KHUNG IPC — tách từ registerIpc() của src/main.js: fromMainFrame (chỉ nhận lời gọi từ khung chính của cửa sổ chính), kiểm quyền */
/* theo vai trò và giấy phép, handle/on bọc lỗi. Các nhóm kênh khác dùng lại qua ipcChung. chinh: ngữ cảnh main.js (src/ngu-canh.js). */
const {requestAdmin} = require('../admin-prompt');
const {ipcMain, app} = require('electron');
const DsCongTy = require('../congty-ds');
const {allows} = require('../account-permissions');
const {ganTruyCap} = require('../ngu-canh');
module.exports = function dangKyKhungIpc(chinh, ipcChung) {
  const fromMainFrame = e => chinh.win && !chinh.win.isDestroyed() && e.sender === chinh.win.webContents &&
    e.senderFrame != null && e.senderFrame === chinh.win.webContents.mainFrame;
  const denied = () => ({ok: false, error: 'Nguồn IPC không hợp lệ'});
  const forbidden = () => ({ok: false, code: 'FORBIDDEN', error: 'Tài khoản không có quyền thực hiện thao tác này.'});
  const locked = () => ({ok: false, code: 'ACCOUNT_LOCKED', error: 'Hãy đăng nhập để sử dụng hồ sơ.'});
  const unlicensed = chinh.licenseDenied;
  const accountChannels = new Set(['account:status', 'account:login', 'account:create', 'account:configureSingle', 'account:resetRequest', 'account:resetCopy', 'account:resetVerify', 'account:resetSet', 'account:resetCancel']);
  // chạy được khi chưa có giấy phép hợp lệ: giấy phép và danh sách công ty (chọn / tạo công ty, không đọc hồ sơ)
  const licenseChannels = new Set(['license:status', 'license:request', 'license:copy', 'license:submit', 'license:quit', 'congty:ds', 'congty:chon', 'congty:them', 'congty:veDs', 'congty:doiThuMuc', 'congty:taoMoi', 'congty:thuMucMoi', 'congty:huyMoi', 'congty:go', 'congty:ketNoiLai', 'congty:recovery']);
  const installChannels = new Set(['install:status','install:login','install:lock','install:create','install:resetRequest','install:resetCopy','install:resetVerify','install:resetSet','install:resetCancel','renew:request','renew:copy','renew:submit','renew:cancel']);
  const installMutations = new Set(['congty:them','congty:doiThuMuc','congty:taoMoi','congty:thuMucMoi','license:submit','congty:go','congty:ketNoiLai']);
  const canBootstrapEmptySetup = ds => chinh.installAdmin?.mode === 'setup' && !ds.loi && !ds.hong && ds.items.length === 0;
  let requestBusy = false;
  let submitBusy = false;
  let activationEpoch = 0;
  const activationChannels = new Set(['license:request','license:copy','license:submit','congty:veDs','congty:taoMoi','congty:thuMucMoi','congty:huyMoi']);
  const recoveryChannels = new Set(['account:status','account:resetRequest','account:resetCopy','account:resetVerify','account:resetSet','account:resetCancel','account:resetBack']);
  const singleSensitive = new Set([
    'account:create','account:disable','settings:setData','data:pickOther','data:useDefault',
    'restore:pick','bk:restore','bk:restoreOwner','bk:restoreForest','bk:delete',
    'owners:purgeUnlisted','import:apply','lot:apply',
    'settings:setBackup','settings:setBackupJson','settings:setBackup2','settings:setBackup2Dir',
    'settings:setAutoKeep','settings:setAutoChuKy',
    'lookup:setSheet','lookup:importExcel','lookup:confirmTabs','google:login','google:logout'
  ]);
  // Authorization belongs to this pending IPC invocation, never a reusable global token.
  async function authorizeSingle(e, channel) {
    const account = chinh.localAccount, scope = chinh.accountScope, parent = chinh.win;
    const valid = () => fromMainFrame(e) && parent === chinh.win && account === chinh.localAccount &&
      scope === chinh.accountScope && scope === chinh.congTyDangDung && !!scope && chinh.licenseOk() &&
      account?.mode === 'single' && account.unlocked && !chinh.memberSession &&
      !chinh.manChon && !chinh.themCongTy && !chinh.recoveryOnly && !chinh.dangDoi && !chinh.drainingCompany && !chinh.relaunchingCompany;
    if (!valid()) return forbidden();
    if (chinh.adminPromptBusy) return {ok:false,code:'DANG_BAN',error:'Đang xác thực quản trị.'};
    if (!account.status().protectedSingle) return {ok:false,code:'STEP_UP_REQUIRED',error:'Chưa thiết lập mật khẩu quản trị.'};
    chinh.adminPromptBusy = true;
    try {
      const approved = await requestAdmin(parent, credentials => account.verifySingle(credentials), channel);
      if (!valid()) return locked();
      return approved.ok ? {ok:true} : approved;
    } finally {chinh.adminPromptBusy = false;}
  }
  const restoreSensitive = new Set(['restore:pick','bk:restore','bk:restoreOwner','bk:restoreForest','import:apply','bk:delete']);
  async function authorizeRestore(e,channel) {
    const account=chinh.localAccount, users=chinh.companyUsers, member=chinh.memberSession, scope=chinh.accountScope, parent=chinh.win, currentStore=chinh.store;
    const valid=()=>fromMainFrame(e)&&parent===chinh.win&&account===chinh.localAccount&&users===chinh.companyUsers&&member===chinh.memberSession&&scope===chinh.accountScope&&scope===chinh.congTyDangDung&&!!scope&&currentStore===chinh.store&&chinh.licenseOk()&&chinh.sessionUnlocked()&&chinh.sessionRole()==='admin'&&!chinh.manChon&&!chinh.themCongTy&&!chinh.recoveryOnly&&!chinh.dangDoi&&!chinh.drainingCompany&&!chinh.relaunchingCompany&&!chinh.relocating;
    if(!valid())return forbidden();
    if(chinh.adminPromptBusy)return {ok:false,code:'DANG_BAN',error:'Đang xác thực quản trị.'};
    chinh.adminPromptBusy=true;
    try{
      const approved=await requestAdmin(parent,async credentials=>{
        if(!valid())return forbidden();
        if(!member)return account.verifyAdmin(credentials);
        const result=await users.authenticate(credentials);
        return result.ok&&result.role==='admin'&&result.user===member.user?{ok:true}:forbidden();
      },channel);
      if(!valid())return locked();
      return approved.ok?{ok:true}:approved;
    }finally{chinh.adminPromptBusy=false;}
  }
  const handle = (channel, fn) => ipcMain.handle(channel, async (e, ...args) => {
    if (!fromMainFrame(e)) return denied();
    if (chinh.recoveryOnly) {
      if (!recoveryChannels.has(channel)) return forbidden();
      if (chinh.localAccount !== chinh.recoveryOnly.account || chinh.license !== chinh.recoveryOnly.gp || chinh.accountScope !== chinh.recoveryOnly.mst) return forbidden();
      return fn(e,...args);
    }
    if (chinh.drainingCompany || chinh.relaunchingCompany) return {ok:false,code:'DANG_BAN',error:'Đang đóng phiên công ty.'};
    if (activationChannels.has(channel)) {
      if (chinh.manChon || chinh.store || (chinh.licenseOk() && !chinh.themCongTy) || chinh.dangDoi || ((requestBusy || submitBusy) && channel !== 'congty:veDs') || (channel === 'congty:veDs' && (submitBusy || chinh.dangTao))) return forbidden();
      if (chinh.themCongTy && !(chinh.installAuthorized() || canBootstrapEmptySetup(DsCongTy.docDs(app.getPath('userData'))))) return forbidden();
    }
    if (channel === 'congty:ds' && !chinh.manChon) return forbidden();
    if (installChannels.has(channel)) {
      if (channel === 'install:create' && chinh.localAccount?.mode === 'single') {
        const approved = await authorizeSingle(e, channel);
        if (!approved.ok) return approved;
      }
      return fn(e, ...args);
    }
    if (installMutations.has(channel)) {
      const ds = DsCongTy.docDs(app.getPath('userData'));
      if (!canBootstrapEmptySetup(ds) && !chinh.installAuthorized()) return {ok:false,code:'INSTALL_ADMIN_REQUIRED',error:'Cần đăng nhập quản trị bản cài.'};
    }
    if (licenseChannels.has(channel)) {
      if (channel === 'license:request' || channel === 'license:submit') {
        const epoch = ++activationEpoch;
        const busy = channel === 'license:request' ? 'requestBusy' : 'submitBusy';
        if (channel === 'license:request') requestBusy = true;
        else submitBusy = true;
        try {return Promise.resolve(fn(e,...args)).finally(()=>{if(activationEpoch===epoch){if(busy==='requestBusy')requestBusy=false;else submitBusy=false;}});}
        catch(err){if(activationEpoch===epoch){if(busy==='requestBusy')requestBusy=false;else submitBusy=false;}throw err;}
      }
      if (channel === 'congty:veDs' && requestBusy) { activationEpoch++; requestBusy = false; }
      if (channel === 'license:quit' && chinh.dangTao) return forbidden();
      return fn(e,...args);
    }
    if (!chinh.licenseOk()) return unlicensed();   // chưa có giấy phép hợp lệ: không kênh nào khác chạy (kể cả đăng nhập tài khoản)
    if (!chinh.localAccount || chinh.manChon || chinh.themCongTy || chinh.accountScope !== chinh.congTyDangDung) return locked();
    if (!chinh.sessionUnlocked() && !accountChannels.has(channel)) return locked();
    if (chinh.localAccount.mode === 'single' && chinh.accountScope && singleSensitive.has(channel)) {
      const approved = await authorizeSingle(e, channel);
      if (!approved.ok) return approved;
    }
    if (chinh.memberSession && !allows(chinh.sessionRole(), channel)) return forbidden();
    if (chinh.accountScope && chinh.localAccount.mode !== 'single' && restoreSensitive.has(channel)) {
      const approved=await authorizeRestore(e,channel);
      if(!approved.ok)return approved;
    }
    if (chinh.drainingCompany || chinh.relaunchingCompany) return {ok:false,code:'DANG_BAN',error:'Đang đóng phiên công ty.'};
    if (channel === 'congty:doi') return fn(e,...args);
    chinh.businessInFlight++;
    try { return Promise.resolve(fn(e,...args)).finally(()=>chinh.businessInFlight--); }
    catch(err){chinh.businessInFlight--;throw err;}
  });
  const on = (channel, fn) => ipcMain.on(channel, (e, ...args) => {
    if (!fromMainFrame(e)) e.returnValue = denied();
    else if (chinh.recoveryOnly || !chinh.licenseOk()) e.returnValue = unlicensed();
    else if (!chinh.localAccount || chinh.manChon || chinh.themCongTy || chinh.accountScope !== chinh.congTyDangDung || !chinh.sessionUnlocked()) e.returnValue = locked();
    else if (chinh.memberSession && !allows(chinh.sessionRole(), channel)) e.returnValue = forbidden();
    else if (chinh.drainingCompany || chinh.relaunchingCompany) e.returnValue = {ok:false,code:'DANG_BAN',error:'Đang đóng phiên công ty.'};
    else fn(e, ...args);
  });
  /* tên dùng ở nhóm kênh khác (trước đây cùng phạm vi registerIpc) */
  ganTruyCap(ipcChung, {authorizeRestore: () => authorizeRestore, forbidden: () => forbidden, fromMainFrame: () => fromMainFrame, handle: () => handle, locked: () => locked, on: () => on});
};
