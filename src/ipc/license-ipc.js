'use strict';
/* KÊNH GIẤY PHÉP, KÍCH HOẠT, TÀI KHOẢN — install:*, renew:*, license:*, congty:thongBao/recovery, account:*, users:*. */
/* Tách từ registerIpc() của src/main.js; tên kênh, fromMainFrame và kiểm quyền giữ nguyên (đăng ký qua handle/on của khung-ipc.js). */
const {getInstallationId} = require('../recovery-grant');
const {app} = require('electron');
const DsCongTy = require('../congty-ds');
const CongTyGp = require('../congtygp');
const path = require('path');
const Settings = require('../settings');
const fs = require('fs');
const CompanyAccount = require('../company-account');
const HAKR1 = require('../hakr1');
const SRC_DIR = require('path').join(__dirname, '..');   // thư mục src/ (mã chuyển từ src/main.js dùng __dirname của src)
module.exports = function dangKyLicenseIpc(chinh, ipcChung) {
  ipcChung.handle('install:status', () => chinh.installStatus());
  ipcChung.handle('install:login', async (e, credentials) => {
    if (!chinh.manChon || !chinh.installAdmin || chinh.dangDoi || chinh.dangTao) return ipcChung.forbidden();
    return chinh.installAdmin.request('login', credentials);
  });
  ipcChung.handle('install:lock', () => {
    if (!chinh.manChon || chinh.dangDoi || chinh.dangTao || chinh.themCongTy || chinh.installAdmin?.busy) return ipcChung.forbidden();
    if (chinh.installAdmin) chinh.installAdmin.unlocked = false;
    chinh.renewal = null;
    return {ok:true,...chinh.installStatus()};
  });
  ipcChung.handle('install:create', async (e, credentials) => {
    if (!chinh.installAdmin || chinh.installAdmin.mode !== 'setup' || !chinh.licenseOk() || chinh.manChon || chinh.themCongTy || chinh.dangDoi || chinh.memberSession || !chinh.localAccount || !['account','single'].includes(chinh.localAccount.mode) || !chinh.localAccount.unlocked || chinh.accountScope !== chinh.congTyDangDung) return ipcChung.forbidden();
    const result = await chinh.installAdmin.request('create', credentials);
    if (result.ok) chinh.installAdmin.unlocked = false;
    return result.ok ? {ok:true,...chinh.installStatus()} : result;
  });
  const installResetOk = () => chinh.manChon && chinh.installAdmin?.mode === 'account' && !chinh.installAdmin.unlocked && !chinh.installAdmin.busy && !chinh.dangDoi && !chinh.dangTao && !chinh.gpCho && !chinh.themCongTy && !chinh.store;
  const installResetDenied = () => ({ok: false, error: 'Chỉ đặt lại được mật khẩu quản trị bản cài khi đang khóa ở màn chọn công ty.'});
  const resolveInstallRecoveryContext = async () => {
    const account = chinh.installAdmin, gp = chinh.license;
    const validate = () => {
      if (account !== chinh.installAdmin || gp !== chinh.license || !installResetOk()) throw Error('Phiên khôi phục quản trị bản cài đã thay đổi.');
    };
    const machine = await gp.layMaMay();
    validate();
    const context = {
      product: chinh.LICENSE_PRODUCT, machine, installationId: getInstallationId(app.getPath('userData')),
      scope: {kind: 'INSTALL_ADMIN', accountId: account.record.user, companyId: '', databaseId: '', mst: ''}
    };
    return {context, validate};
  };
  ipcChung.handle('install:resetRequest', async () => {
    const gate = chinh.getRecoveryGate();
    if (!gate) return {ok: false, error: 'Chế độ khôi phục HAKR1 chưa bật trên bản này.'};
    if (!installResetOk()) return installResetDenied();
    try {
      const {context: ctx} = await resolveInstallRecoveryContext();
      const created = gate.issue(ctx);
      return {ok: true, protocol: 'HAKR1', wire: created.wire, expiresAt: created.request.expiresAt};
    } catch (err) {
      chinh.log('ERROR', 'INSTALL_RESET_REQUEST_FAILED ' + err.message);
      return {ok: false, error: err.message};
    }
  });
  ipcChung.handle('install:resetCopy', async () => {
    const gate = chinh.getRecoveryGate();
    if (!gate || !installResetOk()) return installResetDenied();
    try {
      const {context: ctx} = await resolveInstallRecoveryContext();
      const pending = gate.getPending(ctx);
      if (!pending) return {ok: false, error: 'Chưa có mã yêu cầu.'};
      require('electron').clipboard.writeText(pending.wire);
      return {ok: true};
    } catch (err) { return {ok: false, error: err.message}; }
  });
  ipcChung.handle('install:resetCancel', async () => {
    const gate = chinh.getRecoveryGate();
    if (!gate || !installResetOk()) return installResetDenied();
    try { gate.cancel((await resolveInstallRecoveryContext()).context); } catch (_) {}
    return {ok: true};
  });
  ipcChung.handle('install:resetVerify', async (e, reply) => {
    const gate = chinh.getRecoveryGate();
    if (!gate) return {ok: false, error: 'Chế độ khôi phục HAKR1 chưa bật trên bản này.'};
    if (!installResetOk()) return installResetDenied();
    try {
      const {context: ctx} = await resolveInstallRecoveryContext();
      const r = gate.authorize(reply, ctx);
      if (!r.ok) chinh.log('WARN', 'INSTALL_RESET_REJECTED ' + (r.code || 'DENIED'));
      return r;
    } catch (err) { return {ok: false, error: err.message}; }
  });
  ipcChung.handle('install:resetSet', async (e, credentials) => {
    const gate = chinh.getRecoveryGate();
    if (!gate) return {ok: false, error: 'Chế độ khôi phục HAKR1 chưa bật trên bản này.'};
    if (!installResetOk()) return installResetDenied();
    try {
      const {context: ctx, validate} = await resolveInstallRecoveryContext();
      const target = chinh.installAdmin;
      const r = await gate.reset(target, () => { validate(); return ctx; }, credentials, () => {
        if (chinh.installAdmin) chinh.installAdmin.unlocked = false;
        chinh.renewal = null;
      });
      if (r.ok) chinh.log('INFO', 'INSTALL_AUTH_RESET_BY_HAKR1 user=' + String(r.user).slice(0, 64));
      return r.ok ? {ok: true} : r;
    } catch (err) { return {ok: false, error: err.message}; }
  });
  const canRenew = () => chinh.manChon && chinh.installAuthorized() && !chinh.dangDoi && !chinh.dangTao && !chinh.gpCho && !chinh.themCongTy && !chinh.store && !chinh.installAdmin.busy;
  const renewItem = mst => {
    const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud);
    if (ds.loi || ds.hong) throw Error('Danh sách công ty bị lỗi.');
    const item = DsCongTy.tim(ds,mst);
    if (!item || item.chuaRoThuMuc || item.licenseFile !== DsCongTy.tenFileGiayPhep(item.mst)) throw Error('Chưa xác định được hồ sơ hoặc file giấy phép riêng của công ty.');
    const du = CongTyGp.docDuLieu(path.join(item.dataDir || ud,Settings.DB_NAME));
    if (du.marker !== item.mst) throw Error('Không xác minh được MST gốc trong SQLite.');
    return item;
  };
  ipcChung.handle('renew:request', async (e,mst) => {
    if (!canRenew()) return ipcChung.forbidden();
    if (typeof mst !== 'string' || !CongTyGp.chuanMst(mst)) return {ok:false,error:'MST không hợp lệ.'};
    chinh.dangDoi=true; chinh.renewal=null;
    try {
      const item=renewItem(mst), gp=chinh.makeLicense(item.licenseFile);
      if(gp.bypass) return ipcChung.forbidden();
      await gp.kiemTra();
      const old=gp.status();
      const req=await gp.taoYeuCau();
      chinh.renewal={mst:item.mst,gp,oldExpiry:old.valid?gp.trangThai.expiresAt:0};
      return {ok:true,mst:item.mst,ten:item.ten,...req};
    } catch(err) {return {ok:false,error:err.message};}
    finally {chinh.dangDoi=false;}
  });
  ipcChung.handle('renew:copy', () => {
    if(!canRenew() || !chinh.renewal?.gp.pending) return ipcChung.forbidden();
    require('electron').clipboard.writeText(chinh.renewal.gp.pending.wire);
    return {ok:true};
  });
  ipcChung.handle('renew:cancel', () => {
    if(!canRenew()) return ipcChung.forbidden();
    chinh.renewal=null;return {ok:true};
  });
  ipcChung.handle('renew:submit',async(e,reply,file)=>{
    if(!canRenew() || !chinh.renewal) return ipcChung.forbidden();
    if(typeof reply!=='string'||reply.length>2048||!(file instanceof Uint8Array)||!file.length||file.length>32768) return {ok:false,error:'Cần mã HAKA4 và file .haksetup hợp lệ.'};
    const request=chinh.renewal;
    chinh.dangDoi=true;
    try {
      const result=await request.gp.nhan(reply,Buffer.from(file),(config,expiry)=>{
        if(chinh.renewal!==request||!chinh.manChon||!chinh.installAuthorized()) return ipcChung.forbidden();
        const item=renewItem(request.mst), cfg=CongTyGp.docCauHinh(config);
        if(item.licenseFile!==request.gp.fileName||!cfg.ok||cfg.mst!==request.mst) return {ok:false,code:'GP_LECH_MST',error:'Giấy phép không thuộc công ty đã chọn.'};
        if(expiry<request.oldExpiry) return {ok:false,code:'GP_NGAN_HON',error:'Không thay giấy phép còn hạn bằng giấy phép có hạn ngắn hơn.'};
        return {ok:true};
      });
      if(result.ok) {
        if(chinh.congTyDangDung===request.mst) chinh.license=request.gp;
        chinh.renewal=null;
        chinh.log('INFO','LICENSE_RENEWED mst='+request.mst);
      }
      return result;
    } catch(err){return {ok:false,error:err.message};}
    finally{chinh.dangDoi=false;}
  });
  ipcChung.handle('license:status', () => ({ok: true, ...chinh.license.status(), install: chinh.ARG_ACTIVATE_INSTALL, tuDanhSach: !!chinh.themCongTy}));
  ipcChung.handle('license:request', async () => {
    if (chinh.licenseOk()) return {ok: false, error: 'Máy này đã được kích hoạt.'};
    try { return {ok: true, ...(await chinh.license.taoYeuCau())}; }
    catch (err) { chinh.log('ERROR', 'Không tạo được mã yêu cầu: ' + err.message); return {ok: false, error: 'Không tạo được mã yêu cầu trên máy này. ' + err.message}; }
  });
  ipcChung.handle('license:copy', () => {   // chỉ sao chép đúng mã yêu cầu của phiên đang chờ (không nhận văn bản tùy ý từ giao diện)
    if (!chinh.license.pending) return {ok: false, error: 'Chưa có mã yêu cầu.'};
    require('electron').clipboard.writeText(chinh.license.pending.wire);
    return {ok: true};
  });
  ipcChung.handle('license:submit', async (e, reply, file) => {
    if (chinh.licenseOk()) return {ok: false, error: 'Máy này đã được kích hoạt.'};
    if (chinh.gpCho) return {ok: false, error: 'Đang chờ tạo dữ liệu cho công ty “' + chinh.gpCho.cfg.congTy.ten + '”. Bấm Tạo dữ liệu, hoặc Hủy để nhập giấy phép khác.'};
    if (typeof reply !== 'string' || reply.length > 2048 || !(file instanceof Uint8Array) || file.length === 0 || file.length > 32768)
      return {ok: false, error: 'Cần dán mã phản hồi HAKA4 và chọn file .haksetup (tối đa 32 KB).'};
    /* Danh sách công ty đọc lỗi (file bị khóa...): dừng TRƯỚC khi dùng phiên yêu cầu, để thử lại được với cùng mã phản hồi. */
    { const ud = app.getPath('userData'), d0 = DsCongTy.docDs(ud); if (d0.loi) return {ok: false, code: 'DS_LOI', error: DsCongTy.moTaLoiDoc(ud, d0)}; }
    /* Nhận vào file tạm (không phải file của công ty đang dùng), rồi mới quyết định lưu dưới tên nào (nhanGiayPhep). */
    const gpMoi = chinh.makeLicense(chinh.GP_TAM);
    gpMoi.pending = chinh.license.pending;
    const r = await gpMoi.nhan(reply, Buffer.from(file));
    if (!r.ok) return r;
    chinh.license.pending = null;   // phiên yêu cầu đã dùng
    const xoaTam = () => { try { fs.rmSync(path.join(app.getPath('userData'), chinh.GP_TAM), {force: true}); } catch (err) { chinh.log('WARN', 'Không xóa được file giấy phép tạm: ' + (err.code || err.message)); } };
    try { return await chinh.nhanGiayPhep(gpMoi, r, xoaTam); }
    catch (err) { xoaTam(); chinh.gpCho = null; chinh.log('ERROR', 'Không lưu được giấy phép: ' + err.message); return {ok: false, error: 'Không lưu được giấy phép: ' + err.message}; }
  });
  ipcChung.handle('license:quit', () => {
    if (chinh.dangTao) return ipcChung.forbidden();
    if (chinh.gpCho) {
      try { fs.rmSync(path.join(app.getPath('userData'), chinh.GP_TAM), {force: true}); }
      catch (err) { chinh.log('WARN', 'Không xóa được file giấy phép tạm khi thoát: ' + (err.code || err.message)); }
    }
    setImmediate(() => app.exit(chinh.ARG_ACTIVATE_INSTALL ? 1 : 0));
    return {ok: true};
  });
  ipcChung.handle('congty:thongBao', () => { const m = chinh.thongBaoCongTy; chinh.thongBaoCongTy = []; return {ok: true, thongBao: m}; });
  ipcChung.handle('congty:recovery', async(e,mst)=>{
    if(!chinh.manChon || chinh.dangDoi || chinh.dangTao || chinh.gpCho || chinh.themCongTy || chinh.store || chinh.installAdmin?.busy) return ipcChung.forbidden();
    if(typeof mst!=='string'||!CongTyGp.chuanMst(mst)) return ipcChung.forbidden();
    const win = chinh.win;
    const windowOpen = () => win && chinh.win === win && !win.isDestroyed();
    const windowError = 'Cửa sổ khôi phục đã đóng.';
    if (!windowOpen()) return {ok: false, error: windowError};
    chinh.dangDoi=true;
    try {
      const ud=app.getPath('userData'),ds=DsCongTy.docDs(ud);
      if(ds.loi||ds.hong) return ipcChung.forbidden();
      const item=DsCongTy.tim(ds,mst);
      if(!item||item.removed||item.chuaRoThuMuc||item.licenseFile!==DsCongTy.tenFileGiayPhep(item.mst))return ipcChung.forbidden();
      const gp=chinh.makeLicense(item.licenseFile);
      await gp.kiemTra();
      if (!windowOpen()) return {ok: false, error: windowError};
      if(gp.status().code!=='EXPIRED')return {ok:false,error:'Chỉ dùng chế độ này khi giấy phép đã hết hạn.'};
      const db=path.join(item.dataDir||ud,Settings.DB_NAME);
      if(CongTyGp.docDuLieu(db).marker!==item.mst)return {ok:false,error:'Không xác minh được MST gốc trong SQLite.'};
      const account=CompanyAccount.openCompanyAccount(ud,item.mst);
      if(account.mode!=='account'||account.unlocked)return {ok:false,error:'Không có tài khoản quản trị đã thiết lập.'};
      const before = {
        manChon: chinh.manChon, license: chinh.license, congTyDangDung: chinh.congTyDangDung,
        localAccount: chinh.localAccount, accountScope: chinh.accountScope,
        recoveryOnly: chinh.recoveryOnly, renewal: chinh.renewal
      };
      const admin = chinh.installAdmin, adminUnlocked = admin?.unlocked;
      try {
        chinh.clearAccountSession();
        chinh.renewal = null;
        if (admin) admin.unlocked = false;
        chinh.license = gp;
        chinh.congTyDangDung = item.mst;
        chinh.localAccount = account;
        chinh.accountScope = item.mst;
        chinh.recoveryOnly = {account, gp, mst: item.mst, db,
          previous: {license: before.license, mst: before.congTyDangDung}};
        chinh.manChon = false;
        await win.loadFile(path.join(SRC_DIR, '..', 'renderer', 'account.html'));
        if (!windowOpen()) throw Error(windowError);
      } catch (err) {
        Object.assign(chinh, before);
        if (admin && chinh.installAdmin === admin) admin.unlocked = adminUnlocked;
        throw err;
      }
      return {ok:true};
    }catch(err){return {ok:false,error:err.message};}
    finally{chinh.dangDoi=false;}
  });
  ipcChung.handle('account:resetBack',()=>{
    if(!chinh.recoveryOnly||chinh.dangDoi||chinh.localAccount?.busy)return ipcChung.forbidden();
    const prev=chinh.recoveryOnly.previous;
    chinh.clearAccountSession();chinh.recoveryOnly=null;chinh.license=prev.license;chinh.congTyDangDung=prev.mst;
    chinh.moManChon();return {ok:true};
  });
  ipcChung.handle('account:configureSingle', async (e, credentials) => {
    const account=chinh.localAccount, scope=chinh.accountScope;
    if (!scope || account.mode !== 'setup' || chinh.memberSession || !chinh.companyUsers?.available || chinh.companyUsers.users.length) return ipcChung.forbidden();
    { const chan = chinh.chanDatLaiQuanTri(account, scope); if (chan) return chan; }
    const result=await account.configureSingle(credentials);
    if (result.ok && account===chinh.localAccount && scope===chinh.accountScope) { chinh.ghiDauQuanTri(); chinh.quyenDatLaiHoSo = null; }
    if (account!==chinh.localAccount || scope!==chinh.accountScope || !chinh.licenseOk()) return ipcChung.locked();
    if(result.ok) setImmediate(()=>{if(account===chinh.localAccount && scope===chinh.accountScope && chinh.licenseOk()) chinh.openWorkspace();});
    return result;
  });
  ipcChung.handle('account:status', () => chinh.recoveryOnly ? {mode:'account',unlocked:false,recoveryOnly:true,mst:chinh.recoveryOnly.mst} : chinh.memberSession ? {mode: 'account', unlocked: true, user: chinh.memberSession.user, role: chinh.memberSession.role} : {...chinh.localAccount.status(),companyScoped:!!chinh.accountScope});
  const ownerOnly = () => chinh.companyUsers && chinh.localAccount && chinh.localAccount.mode === 'account' && chinh.localAccount.unlocked && !chinh.memberSession && !chinh.dangDoi;
  ipcChung.handle('users:list', () => ownerOnly() ? chinh.companyUsers.list() : ipcChung.forbidden());
  ipcChung.handle('users:add', (e, credentials) => ownerOnly() ? chinh.companyUsers.add('admin', credentials, chinh.localAccount.record.user) : ipcChung.forbidden());
  ipcChung.handle('users:setDisabled', (e, user, disabled) => ownerOnly() ? chinh.companyUsers.setDisabled('admin', user, disabled) : ipcChung.forbidden());
  ipcChung.handle('users:setRole', (e, user, role) => ownerOnly() ? chinh.companyUsers.setRole('admin', user, role) : ipcChung.forbidden());
  ipcChung.handle('users:changePassword', (e, user, credentials) => ownerOnly() ? chinh.companyUsers.changePassword('admin', user, credentials) : ipcChung.forbidden());
  /* Quên mật khẩu quản trị: khi bật HAKR1 (QA/cutover) dùng RecoveryGrant + HAKR1/HAKRA1 + journal bền vững; production mặc định giữ HAK4/HAKA4/.haksetup. */
  const resetOk = () => chinh.localAccount?.mode === 'account' && !chinh.localAccount.busy && !chinh.sessionUnlocked() && !(chinh.companyUsers && chinh.companyUsers.busy) && !chinh.manChon && !chinh.themCongTy && !chinh.dangDoi && chinh.accountScope === chinh.congTyDangDung;
  const resetDenied = () => ({ok: false, error: 'Chỉ đặt lại được mật khẩu ở màn đăng nhập khi đã bật tài khoản.'});
  const resolveCompanyRecoveryContext = async () => {
    const account = chinh.localAccount, gp = chinh.license, mst = chinh.accountScope, recovery = chinh.recoveryOnly;
    const ud = app.getPath('userData');
    const readScope = () => {
      if (!mst || chinh.localAccount !== account || chinh.license !== gp || chinh.recoveryOnly !== recovery || mst !== chinh.accountScope || !resetOk())
        throw Error('Phiên khôi phục công ty đã thay đổi.');
      const ds = DsCongTy.docDs(ud, {readOnly: true});
      const item = !ds.loi && !ds.hong ? DsCongTy.tim(ds, mst) : null;
      if (!item?.databaseId || item.removed || item.chuaRoThuMuc) throw Error('Chưa xác minh được định danh của hồ sơ công ty.');
      const file = recovery ? recovery.db : chinh.dbFileHienTai();
      DsCongTy.kiemTraDatabaseId(item, CongTyGp.docDuLieu(file));
      return {kind: 'COMPANY_ADMIN', accountId: account.record.user, companyId: mst, databaseId: item.databaseId, mst};
    };
    const machine = await gp.layMaMay();
    const getContext = () => ({product: chinh.LICENSE_PRODUCT, machine, installationId: getInstallationId(ud), scope: readScope()});
    return {context: getContext(), getContext};
  };
  ipcChung.handle('account:resetRequest', async () => {
    if (!resetOk()) return resetDenied();
    chinh.resetAuthAt = 0;
    const gate = chinh.getRecoveryGate();
    if (gate) {
      try {
        const {context: ctx} = await resolveCompanyRecoveryContext();
        const created = gate.issue(ctx);
        return {ok: true, protocol: 'HAKR1', wire: created.wire, expiresAt: created.request.expiresAt};
      } catch (err) {
        chinh.log('ERROR', 'Không tạo được mã yêu cầu HAKR1: ' + err.message);
        return {ok: false, error: 'Không tạo được mã yêu cầu HAKR1: ' + err.message};
      }
    }
    try { return {ok: true, protocol: 'HAK4', ...(await chinh.license.taoYeuCauDatLai())}; }
    catch (err) { chinh.log('ERROR', 'Không tạo được mã yêu cầu đặt lại mật khẩu: ' + err.message); return {ok: false, error: 'Không tạo được mã yêu cầu trên máy này. ' + err.message}; }
  });
  ipcChung.handle('account:resetCopy', async () => {   // chỉ sao chép đúng mã yêu cầu của phiên đang chờ
    if (!resetOk()) return resetDenied();
    const gate = chinh.getRecoveryGate();
    if (gate) {
      try {
        const {context: ctx} = await resolveCompanyRecoveryContext();
        const pending = gate.getPending(ctx);
        if (!pending) return {ok: false, error: 'Chưa có mã yêu cầu.'};
        require('electron').clipboard.writeText(pending.wire);
        return {ok: true};
      } catch (err) { return {ok: false, error: err.message}; }
    }
    if (!chinh.license.pendingReset) return {ok: false, error: 'Chưa có mã yêu cầu.'};
    require('electron').clipboard.writeText(chinh.license.pendingReset.wire);
    return {ok: true};
  });
  ipcChung.handle('account:resetCancel', async () => {
    if (!resetOk()) return resetDenied();
    chinh.resetAuthAt = 0;
    if (chinh.license) chinh.license.pendingReset = null;
    const gate = chinh.getRecoveryGate();
    if (gate) {
      try { gate.cancel((await resolveCompanyRecoveryContext()).context); } catch (_) {}
    }
    return {ok: true};
  });
  ipcChung.handle('account:resetVerify', async (e, reply, file) => {
    if (!resetOk()) return resetDenied();
    const account = chinh.localAccount, scope = chinh.accountScope, gpSession = chinh.license;
    const gate = chinh.getRecoveryGate();
    if (gate) {
      if (typeof reply !== 'string' || reply.length > HAKR1.MAX_RESPONSE_WIRE) {
        return {ok: false, error: 'Cần dán mã phản hồi HAKRA1 hợp lệ.'};
      }
      try {
        const {context: ctx} = await resolveCompanyRecoveryContext();
        if (chinh.localAccount !== account || chinh.accountScope !== scope || chinh.license !== gpSession || !resetOk()) return resetDenied();
        const r = gate.authorize(reply, ctx);
        if (!r.ok) chinh.log('WARN', 'AUTH_RESET_REJECTED ' + (r.code || 'ERROR'));
        return r;
      } catch (err) {
        chinh.log('WARN', 'AUTH_RESET_REJECTED ' + err.message);
        return {ok: false, error: err.message};
      }
    }
    if (typeof reply !== 'string' || reply.length > 2048 || !(file instanceof Uint8Array) || file.length === 0 || file.length > 32768)
      return {ok: false, error: 'Cần dán mã phản hồi HAKA4 và chọn file .haksetup (tối đa 32 KB).'};
    const r = await gpSession.xacMinhDatLai(reply, Buffer.from(file), config => {   // file cấp phép dùng để đặt lại mật khẩu phải cùng công ty (MST) với dữ liệu trên máy
      const gp = CongTyGp.docCauHinh(config); let ct = gp;
      if (!gp.ok && gp.code === 'GP_THIEU_CONG_TY') return (chinh.congTyDangDung || chinh.BAT_BUOC_CONG_TY) ? {ok: false, code: gp.code, error: chinh.THIEU_CONG_TY_MSG} : {ok: true};   // giấy phép chưa có công ty: chưa đối chiếu (trừ khi chính sách bắt buộc)
      if (gp.ok && chinh.congTyDangDung && gp.mst !== chinh.congTyDangDung) return {ok: false, code: 'GP_LECH_MST', error: 'Giấy phép khôi phục không thuộc công ty đang chọn.'};
      if (gp.ok) { try { ct = CongTyGp.doiChieu(gp, CongTyGp.docDuLieu(chinh.recoveryOnly ? chinh.recoveryOnly.db : chinh.dbFileHienTai())); } catch (err) { ct = {ok: false, code: 'GP_LECH_MST', error: 'Không đọc được dữ liệu trên máy để đối chiếu công ty: ' + err.message}; } }
      if (!ct.ok) chinh.log('WARN', 'AUTH_RESET_REJECTED ' + ct.code);
      return ct;
    });
    if (chinh.localAccount !== account || chinh.accountScope !== scope || chinh.license !== gpSession || !resetOk()) return resetDenied();
    if (r.ok) chinh.resetAuthAt = performance.now();
    else chinh.log('WARN', 'AUTH_RESET_REJECTED ' + (r.code || 'ERROR'));
    return r.ok ? {ok: true} : r;
  });
  ipcChung.handle('account:resetSet', async (e, credentials) => {
    if (!resetOk()) return resetDenied();
    const gate = chinh.getRecoveryGate();
    if (gate) {
      const account = chinh.localAccount, scope = chinh.accountScope;
      try {
        const {getContext} = await resolveCompanyRecoveryContext();
        const r = await gate.reset(account, getContext, credentials, () => {
          chinh.memberSession = null;
          chinh.resetAuthAt = 0;
          if (chinh.license) chinh.license.pendingReset = null;
        });
        if (chinh.localAccount !== account || chinh.accountScope !== scope) return resetDenied();
        if (r.ok) { chinh.log('INFO', 'AUTH_RESET_BY_HAKR1 user=' + String(r.user).slice(0, 64)); return {ok: true}; }
        return r;
      } catch (err) { return {ok: false, error: err.message}; }
    }
    if (!chinh.resetAuthAt || performance.now() - chinh.resetAuthAt > 15 * 60 * 1000) { chinh.resetAuthAt = 0; return {ok: false, error: 'Chưa có phê duyệt của HAK hoặc đã quá 15 phút. Hãy tạo mã yêu cầu và xác minh lại.'}; }
    // Invalid input has no authorization side effects. Consume only before an actual write attempt.
    const password = credentials?.password;
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 256)
      return {ok:false,error:'Mật khẩu phải có ít nhất 8 ký tự và tối đa 256 byte.'};
    if (password !== credentials.confirm) return {ok:false,error:'Mật khẩu nhập lại chưa khớp.'};
    const account = chinh.localAccount, scope = chinh.accountScope;
    chinh.resetAuthAt = 0; // consume before async write; a failed write requires fresh approval
    const r = await account.resetPassword(credentials);
    if (chinh.localAccount !== account || chinh.accountScope !== scope) return resetDenied();
    if (r.ok) { chinh.resetAuthAt = 0; chinh.log('INFO', 'AUTH_RESET_BY_LICENSE user=' + String(r.user).slice(0, 64)); return {ok: true}; }
    return r;
  });
};
