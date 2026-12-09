'use strict';
/* KÊNH CÔNG TY — congty:* (danh sách, chọn, thêm, tạo dữ liệu mới, đổi công ty, đổi thư mục). */
/* Tách từ registerIpc() của src/main.js; tên kênh, fromMainFrame và kiểm quyền giữ nguyên. */
const {app, dialog} = require('electron');
const Settings = require('../settings');
const fs = require('fs');
const AutoBackup = require('../autobackup');
const CongTyTao = require('../congty-tao');
const DsCongTy = require('../congty-ds');
const path = require('path');
const CongTyGp = require('../congtygp');
const CongTyChuyen = require('../congty-chuyen');
const {ganTruyCap} = require('../ngu-canh');
const SRC_DIR = require('path').join(__dirname, '..');   // thư mục src/ (mã chuyển từ src/main.js dùng __dirname của src)
module.exports = function dangKyCompanyIpc(chinh, ipcChung) {
  /* ===== Cài đặt hệ thống: thư mục dữ liệu, thư mục sao lưu. Kiểm thử tự động: HAKQN_PICK_DIR (thư mục chọn) và HAKQN_PICK_CHOICE ('use' | 'overwrite') thay cho hộp thoại. ===== */
  const remind = () => { const ud = app.getPath('userData'), st = Settings.load(ud); let first = NaN; try { first = fs.statSync(chinh.loc.dbFile).birthtimeMs || fs.statSync(chinh.loc.dbFile).ctimeMs; } catch (er) { /* chưa có file */ } return {remindDays: st.remindDays, lastBackup: st.lastBackup, ...Settings.backupDue(st, Date.now(), first)}; };
  const dbInfo = () => { try { const st = fs.statSync(chinh.loc.dbFile); return {size: st.size, mtime: st.mtime.toISOString(), version: chinh.store ? chinh.store.db.pragma('user_version', {simple: true}) : null, open: !!chinh.store}; } catch (e) { return {size: 0, mtime: null, version: null, open: !!chinh.store}; } };
  const autoView = () => { let st = {}; try { st = Settings.load(app.getPath('userData')); } catch (e) { /* mặc định */ } const ls = AutoBackup.list(chinh.loc.backupDir, st.autoChuKy); return {chuKy: st.autoChuKy, keep: st.autoKeep, dir2: st.backupDir2 || '', count: ls.length, last: ls[0] ? {name: ls[0].name, day: ls[0].day, size: ls[0].size} : null, result: chinh.autoBk}; };
  /* BK-04: ổ chứa dữ liệu / thư mục sao lưu còn dưới 500 MB trống → cảnh báo vàng (không chặn). Tính khi giao diện đọc cài đặt (mở app, mở tab), không lặp theo giờ. */
  const dungLuongThap = () => { let st = {}; try { st = Settings.load(app.getPath('userData')); } catch (e) { /* mặc định */ } return Settings.kiemDungLuong([['Thư mục dữ liệu', chinh.loc.dataDir], ['Thư mục sao lưu SQLite', chinh.loc.backupDir], ['Thư mục sao lưu JSON', chinh.loc.backupDirJson], ['Thư mục sao lưu thứ hai', st.backupDir2]], Settings.NGUONG_DUNG_LUONG_MB); };
  const setView = () => ({issue: chinh.dataIssue, dbInfo: dbInfo(), remind: remind(), auto: autoView(), dbFile: chinh.loc.dbFile, dataDir: chinh.loc.dataDir, defaultDataDir: chinh.loc.defaultDataDir, customData: chinh.loc.customData, backupDir: chinh.loc.backupDir, defaultBackupDir: chinh.loc.defaultBackupDir, customBackup: chinh.loc.customBackup, backupDirJson: chinh.loc.backupDirJson, customBackupJson: chinh.loc.customBackupJson, lockedByEnv: chinh.loc.lockedByEnv, missing: chinh.loc.missing, dungLuong: dungLuongThap()});
  const pickFolder = async title => {
    if (!app.isPackaged && process.env.HAKQN_PICK_DELAY_MS) {
      const ms = Number(process.env.HAKQN_PICK_DELAY_MS);
      if (Number.isFinite(ms) && ms > 0) await new Promise(resolve => setTimeout(resolve, Math.min(ms, 1000)));
    }
    if (process.env.HAKQN_PICK_DIR) return process.env.HAKQN_PICK_DIR;
    const r = await dialog.showOpenDialog(chinh.win, {title, properties: ['openDirectory', 'createDirectory']});
    return r.canceled || !r.filePaths[0] ? '' : r.filePaths[0];
  };
  /* ===== Công ty mới theo giấy phép vừa nhận (khung "Tạo dữ liệu cho công ty này" ở màn kích hoạt). Chạy được khi chưa có giấy phép hợp lệ (licenseChannels),
   * chỉ khi có giấy phép chờ (gpCho); không đọc hồ sơ. ===== */
  const CHUA_CO_GP_MOI = () => ({ok: false, code: 'KHONG_CHO', error: 'Chưa có giấy phép mới để tạo dữ liệu. Hãy kích hoạt giấy phép của công ty trước.'});
  let thuMucMoiBusy = false;
  ipcChung.handle('congty:thuMucMoi', async () => {
    if (thuMucMoiBusy) return {ok:false,code:'DANG_BAN',error:'Đang mở hộp thoại chọn thư mục.'};
    if (!chinh.gpCho) return CHUA_CO_GP_MOI();
    if (chinh.ARG_DATA_DIR) return {ok: false, error: 'Thư mục dữ liệu đã chọn trong bộ cài (' + chinh.ARG_DATA_DIR + '); không chọn lại ở đây.'};
    thuMucMoiBusy = true;
    try {
      const chon = await pickFolder('Chọn thư mục lưu dữ liệu cho công ty ' + chinh.gpCho.cfg.congTy.ten);
      if (!chon) return {ok: true, canceled: true};
      const dir = Settings.checkFolder(chon); Settings.checkSpace(dir, 0);
      const ud = app.getPath('userData');
      return {ok: true, dir, dich: CongTyTao.thuMucDich(dir, chinh.gpCho.cfg.mst, ud, DsCongTy.docDs(ud))};
    } catch (err) { return {ok: false, error: err.message}; }
    finally { thuMucMoiBusy = false; }
  });
  ipcChung.handle('congty:taoMoi', async (e, chon) => {
    if (!chinh.gpCho) return CHUA_CO_GP_MOI();
    if (chinh.dangTao) return {ok: false, error: 'Đang tạo dữ liệu, vui lòng đợi.'};
    chinh.dangTao = true;
    try { return await chinh.taoDuLieuMoi(typeof chon === 'string' ? chon.trim() : ''); }
    catch (err) { chinh.log('ERROR', 'Tạo dữ liệu cho công ty mới: ' + err.message); return {ok: false, error: 'Không tạo được dữ liệu: ' + err.message}; }
    finally { chinh.dangTao = false; }
  });
  ipcChung.handle('congty:huyMoi', () => {   // bỏ giấy phép chờ: không lưu gì; muốn kích hoạt lại cần mã yêu cầu mới
    if (chinh.dangTao) return {ok: false, error: 'Đang xử lý giấy phép hoặc tạo dữ liệu, vui lòng đợi.'};
    chinh.gpCho = null;
    try { fs.rmSync(path.join(app.getPath('userData'), chinh.GP_TAM), {force: true}); } catch (err) { chinh.log('WARN', 'Không xóa được file giấy phép tạm: ' + (err.code || err.message)); }
    return {ok: true};
  });
  /* ===== Màn chọn công ty (renderer/congty.html). Chạy được khi chưa có giấy phép hợp lệ (licenseChannels): chỉ trả tên, MST, thư mục, tình trạng — không đọc hồ sơ. ===== */
  ipcChung.handle('congty:ds', async () => {
    try { return {ok: true, ...(await chinh.dsChoManChon())}; }
    catch (err) { chinh.log('ERROR', 'Không đọc được danh sách công ty: ' + err.message); return {ok: false, error: 'Không đọc được danh sách công ty: ' + err.message}; }
  });
  for (const action of ['go','ketNoiLai']) {
    ipcChung.handle('congty:' + action, async (e, mst) => {
      if (!chinh.manChon || !chinh.installAuthorized() || chinh.dangDoi || chinh.dangTao || chinh.gpCho || chinh.installAdmin?.busy || chinh.store) return ipcChung.forbidden();
      if (typeof mst !== 'string' || !CongTyGp.chuanMst(mst)) return {ok:false,error:'Mã số thuế không hợp lệ.'};
      chinh.dangDoi = true;
      try {
        const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud);
        if (ds.loi || ds.hong) return {ok:false,code:'DS_LOI',error:'Danh sách công ty bị lỗi.'};
        const item = DsCongTy.tim(ds,mst);
        if (!item) return {ok:false,code:'KHONG_CO',error:'Không có công ty trong danh sách.'};
        let next;
        if (action === 'go') {
          const answer = await dialog.showMessageBox(chinh.win,{type:'warning',title:chinh.TITLE,message:'Gỡ công ty ' + item.ten + '?',detail:'Chỉ ẩn khỏi danh sách hoạt động. Không xóa dữ liệu, tài khoản, giấy phép hay bản sao lưu.',buttons:['Hủy','Gỡ công ty'],defaultId:0,cancelId:0,noLink:true});
          if (answer.response !== 1) return {ok:false,canceled:true};
          next = DsCongTy.goCongTy(ds,item.mst,new Date().toISOString());
        } else {
          if (!item.removed || item.chuaRoThuMuc) return {ok:false,error:'Công ty chưa được gỡ hoặc chưa xác định thư mục dữ liệu.'};
          const tt = DsCongTy.trangThai(item,ud);
          if (tt.thuMuc !== 'ok' || tt.giayPhep !== 'ok') return {ok:false,error:'Thiếu dữ liệu hoặc giấy phép gốc.'};
          const gp = chinh.makeLicense(item.licenseFile);
          await gp.kiemTra();
          const cfg = CongTyGp.docCauHinh(gp.config);
          if (!gp.valid || gp.trangThai.bypass || !cfg.ok || cfg.mst !== item.mst) return {ok:false,error:'Giấy phép không hợp lệ hoặc không đúng MST.'};
          const du = CongTyGp.docDuLieu(path.join(item.dataDir || ud,Settings.DB_NAME));
          if (du.marker !== item.mst) return {ok:false,error:'Không xác minh được MST gốc trong SQLite.'};
          DsCongTy.kiemTraDatabaseId(item, du);
          next = DsCongTy.ketNoiLai(ds,item.mst,du.marker);
        }
        if (!chinh.manChon || !chinh.installAuthorized()) return ipcChung.forbidden();
        DsCongTy.ghiDs(ud,next);
        chinh.log('INFO','COMPANY_' + (action==='go'?'REMOVED':'REATTACHED') + ' mst=' + item.mst);
        return {ok:true};
      } catch(err) { return {ok:false,code:err.code||'LOI',error:err.message}; }
      finally { chinh.dangDoi=false; }
    });
  }
  ipcChung.handle('congty:chon', async (e, mst) => {
    if (!chinh.manChon) return {ok: false, error: 'Chỉ chọn công ty ở màn chọn công ty (Tệp → Đổi công ty…).'};
    if (typeof mst !== 'string' || mst.length > 32) return {ok: false, error: 'Mã số thuế không hợp lệ.'};
    if (chinh.dangDoi || chinh.installAdmin?.busy) return {ok: false, error: 'Đang mở công ty hoặc xác thực quản trị, vui lòng đợi.'};
    chinh.renewal = null;
    chinh.dangDoi = true;
    try { return await chinh.chonCongTy(mst); }
    finally { chinh.dangDoi = false; }
  });
  ipcChung.handle('congty:them', async () => {   // "Thêm công ty": màn kích hoạt với giấy phép trống; giấy phép công ty trước giữ lại để quay về danh sách
    if (!chinh.manChon) return {ok: false, error: 'Chỉ thêm công ty ở màn chọn công ty.'};
    if (chinh.gpCho || chinh.dangTao || chinh.dangDoi || chinh.installAdmin?.busy) return {ok: false, error: 'Đang xử lý công ty khác, vui lòng đợi.'};
    const moi = chinh.makeLicense();
    if (moi.trangThai.bypass) return {ok: false, error: 'Bản chạy không cần giấy phép (bản thử/mã nguồn): không thêm công ty bằng giấy phép ở đây.'};
    chinh.renewal = null;
    chinh.themCongTy = {license: chinh.license}; chinh.license = moi; chinh.manChon = false;
    try { if (!chinh.win || chinh.win.isDestroyed()) throw new Error('Cửa sổ ứng dụng không còn mở.'); await chinh.win.loadFile(path.join(SRC_DIR, '..', 'renderer', 'kichhoat.html')); return {ok: true}; }
    catch (err) { chinh.license = chinh.themCongTy.license; chinh.themCongTy = null; chinh.manChon = true; return {ok:false,error:'Không mở được màn kích hoạt: ' + err.message}; }
  });
  ipcChung.handle('congty:veDs', () => {   // bỏ "Thêm công ty": trả giấy phép của công ty trước, không lưu gì, về màn chọn công ty
    if (!chinh.themCongTy) return {ok: false, error: 'Không ở bước thêm công ty.'};
    if (chinh.dangTao) return {ok: false, error: 'Đang xử lý giấy phép hoặc tạo dữ liệu, vui lòng đợi.'};
    chinh.gpCho = null;
    try { fs.rmSync(path.join(app.getPath('userData'), chinh.GP_TAM), {force: true}); } catch (err) { chinh.log('WARN', 'Không xóa được file giấy phép tạm: ' + (err.code || err.message)); }
    chinh.license = chinh.themCongTy.license; chinh.themCongTy = null;
    chinh.moManChon();
    return {ok: true};
  });
  ipcChung.handle('congty:doi', () => chinh.doiCongTy());
  /* Đổi thư mục (màn chọn công ty): thư mục dữ liệu của công ty đã dời (ổ khác, đổi tên) → chỉ cập nhật đường dẫn trong danh sách, không sao chép, không tạo gì.
   * Thư mục mới phải có hakqn.sqlite của CHÍNH công ty này (MST) và chưa thuộc công ty khác trong danh sách. */
  ipcChung.handle('congty:doiThuMuc', async (e, mst) => {
    if (!chinh.manChon) return {ok: false, error: 'Chỉ đổi thư mục của công ty ở màn chọn công ty.'};
    if (chinh.dangDoi || chinh.dangTao || chinh.installAdmin?.busy) return {ok: false, error: 'Đang xử lý công ty khác, vui lòng đợi.'};
    if (typeof mst !== 'string' || mst.length > 32) return {ok: false, error: 'Mã số thuế không hợp lệ.'};
    const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud);
    { const kd = chinh.dsKhongDung(ds, ud); if (kd) return kd; }
    const item = DsCongTy.tim(ds, mst);
    if (!item) return {ok: false, code: 'KHONG_CO', error: 'Không có công ty có mã số thuế ' + mst + ' trong danh sách.'};
    const ten = '“' + item.ten + '” (MST ' + CongTyGp.hienMst(item.mst) + ')';
    chinh.dangDoi = true;
    try {
      const chon = await pickFolder('Chọn thư mục dữ liệu mới của công ty ' + item.ten + ' (thư mục có file ' + Settings.DB_NAME + ')');
      if (!chon) return {ok: true, canceled: true};
      const dir = path.resolve(chon), file = path.join(dir, Settings.DB_NAME);
      if (!fs.existsSync(file)) return {ok: false, code: 'THIEU_FILE', error: 'Thư mục “' + dir + '” không có file dữ liệu ' + Settings.DB_NAME + '. Chọn đúng thư mục chứa dữ liệu của công ty ' + ten + '.'};
      let du; try { du = CongTyGp.docDuLieu(file); } catch (err) { return {ok: false, code: 'DOC_LOI', error: 'Không đọc được dữ liệu ở “' + file + '”: ' + err.message}; }
      const cungMst = du.marker ? CongTyGp.chuanMst(du.marker) === item.mst : du.companies.length > 0 && du.companies.every(c => CongTyGp.chuanMst(c && c.mst) === item.mst);
      if (!cungMst) {
        const c = du.marker ? {ten: du.markerTen, mst: du.marker} : (du.companies[0] || {});
        return {ok: false, code: 'KHAC_CONG_TY', error: 'Thư mục “' + dir + '” chứa dữ liệu của công ty ' + (c.ten ? '“' + c.ten + '” ' : '') + '(MST ' + (CongTyGp.hienMst(c.mst) || 'chưa có') + '), không phải công ty ' + ten + '. Danh sách không đổi.'};
      }
      DsCongTy.kiemTraDatabaseId(item, du);
      let ds2;
      try { DsCongTy.kiemTraVungDuLieu(ds,ud,item.mst,dir); ds2 = DsCongTy.capNhat(ds, item.mst, {dataDir: CongTyChuyen.chuanThuMuc(ud, dir), chuaRoThuMuc: false}); }
      catch (err) { return {ok: false, code: err.code || 'LOI', error: err.message + (err.code === 'TRUNG_THU_MUC' ? ' Mỗi công ty cần một thư mục dữ liệu riêng; chọn thư mục khác.' : '')}; }
      DsCongTy.ghiDs(ud, ds2);
      chinh.log('INFO', 'Đổi thư mục dữ liệu của một công ty trong danh sách');
      return {ok: true, dataDir: dir};
    } catch (err) { chinh.log('ERROR', 'Đổi thư mục công ty: ' + err.message); return {ok: false, error: 'Không đổi được thư mục: ' + err.message}; }
    finally { chinh.dangDoi = false; }
  });
  /* tên dùng ở nhóm kênh khác (trước đây cùng phạm vi registerIpc) */
  ganTruyCap(ipcChung, {pickFolder: () => pickFolder, setView: () => setView});
};
