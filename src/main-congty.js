'use strict';
/* MÀN CHỌN CÔNG TY VÀ ĐỔI CÔNG TY — tách từ src/main.js, hành vi không đổi. chinh: ngữ cảnh main.js (src/ngu-canh.js). */
const path = require('path');
const {app, dialog} = require('electron');
const DsCongTy = require('./congty-ds');
const CongTyGp = require('./congtygp');
const fs = require('fs');
const CompanyAccount = require('./company-account');
const {LocalAccount} = require('./local-account');
const Settings = require('./settings');
const CompanyJournal = require('./company-journal');
const CongTyChuyen = require('./congty-chuyen');
module.exports = function taoCongTy(chinh) {
/* ===== Màn chọn công ty và Đổi công ty ===== */
function moManChon() {
  chinh.manChon = true;
  if (chinh.win && !chinh.win.isDestroyed()) chinh.win.loadFile(path.join(__dirname, '..', 'renderer', 'congty.html')).catch(err => chinh.log('ERROR', 'Không mở được congty.html: ' + err.message));
}
/* Danh sách cho màn chọn: mỗi công ty kèm tình trạng thư mục dữ liệu (congty-ds trangThai) và giấy phép (kiểm tra thật: chữ ký, máy, hạn dùng). Không có dữ liệu hồ sơ. */
async function dsChoManChon() {
  const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud), items = [];
  for (const it of ds.items) {
    if (it.removed && !chinh.installAuthorized()) continue;
    const tt = DsCongTy.trangThai(it, ud);
    let giayPhep = tt.giayPhep, lyDoGp = '', expiresAt = null, daysRemaining = null, warningDays = null;
    if (giayPhep === 'ok') {
      try { const g = chinh.makeLicense(it.licenseFile); await g.kiemTra(); const s = g.status(); if (!g.valid) { giayPhep = s.code === 'EXPIRED' ? 'HET_HAN' : 'KHONG_HOP_LE'; lyDoGp = s.reason || ''; } else if (!s.bypass) { const cfg = CongTyGp.docCauHinh(g.config); if (!cfg.ok || cfg.mst !== it.mst) { giayPhep = 'KHONG_HOP_LE'; lyDoGp = 'Giấy phép không đúng MST của công ty.'; } else { expiresAt = s.expiresAt; daysRemaining = s.daysRemaining; warningDays = s.warningDays; } } }
      catch (e) { giayPhep = 'KHONG_HOP_LE'; lyDoGp = e.message; }
    }
    let mode = 'setup', protectedSingle = false;
    try {
      const hasScoped = fs.existsSync(path.join(CompanyAccount.accountDir(ud, it.mst), 'local-account.json'));
      const acc = hasScoped
        ? CompanyAccount.openCompanyAccount(ud, it.mst).status()
        : (ds.items.length === 1 && fs.existsSync(path.join(ud, 'local-account.json'))
          ? new LocalAccount(ud).status()
          : CompanyAccount.openCompanyAccount(ud, it.mst).status());
      mode = acc.mode || 'setup';
      protectedSingle = !!acc.protectedSingle;
    } catch (_) { mode = 'unavailable'; }
    items.push({mst: it.mst, mstHien: CongTyGp.hienMst(it.mst), ten: it.ten, dataDir: it.chuaRoThuMuc ? '' : it.dataDir || ud, macDinh: !it.dataDir && !it.chuaRoThuMuc, chuaRo: !!it.chuaRoThuMuc, lastUsed: it.lastUsed, thuMuc: tt.thuMuc, giayPhep, lyDoGp, expiresAt, daysRemaining, warningDays, removed: !!it.removed, mode, protectedSingle});
  }
  return {active: ds.active, items, hong: ds.hong, loi: ds.loi ? DsCongTy.moTaLoiDoc(ud, ds) : '', dsFile: path.join(ud, DsCongTy.FILE)};
}
/* Chọn công ty ở màn chọn: thư mục dữ liệu phải còn và có hakqn.sqlite, giấy phép phải có và hợp lệ — không thì KHÔNG đổi gì (active, settings.json),
 * không tạo dữ liệu trống, không chuyển sang thư mục mặc định. Đạt thì kích hoạt (kichHoatCongTy), mở dữ liệu; mở không được thì trả lại danh sách, cài đặt và giấy phép như trước. */
async function chonCongTy(mst) {
  const ud = app.getPath('userData'), ds = DsCongTy.docDs(ud);
  { const kd = chinh.dsKhongDung(ds, ud); if (kd) return kd; }
  const item = DsCongTy.tim(ds, mst);
  if (!item) return {ok: false, code: 'KHONG_CO', error: 'Không có công ty có mã số thuế ' + mst + ' trong danh sách.'};
  if (item.removed) return {ok:false,code:'CONG_TY_DA_GO',error:'Cần kết nối lại công ty trước khi mở.'};
  const thuMuc = item.dataDir || ud, tt = DsCongTy.trangThai(item, ud), ten = '“' + item.ten + '” (MST ' + CongTyGp.hienMst(item.mst) + ')';
  if (tt.thuMuc === 'CHUA_RO') return {ok: false, code: 'CHUA_RO_THU_MUC', error: 'Chưa rõ thư mục dữ liệu của công ty ' + ten + ' (danh sách công ty được dựng lại từ giấy phép sau khi file danh sách bị hỏng). Bấm “Đổi thư mục…” ở dòng của công ty này và chọn thư mục chứa file ' + Settings.DB_NAME + ' của công ty, rồi bấm Mở.'};
  if (tt.thuMuc === 'THIEU_THU_MUC') { chinh.log('WARN', 'Chọn công ty: không thấy thư mục dữ liệu'); return {ok: false, code: 'THIEU_THU_MUC', error: 'Không thấy thư mục dữ liệu “' + thuMuc + '” của công ty ' + ten + '. Có thể ổ USB/ổ mạng đã rút, hoặc thư mục đã bị đổi tên, xóa. Cắm lại ổ hoặc trả thư mục về chỗ cũ rồi bấm Mở lại. HAKQN không tự tạo dữ liệu trống.'}; }
  if (tt.thuMuc === 'THIEU_FILE') { chinh.log('WARN', 'Chọn công ty: thư mục dữ liệu thiếu file'); return {ok: false, code: 'THIEU_FILE', error: 'Thư mục “' + thuMuc + '” của công ty ' + ten + ' không có file dữ liệu ' + Settings.DB_NAME + '. HAKQN không tự tạo dữ liệu trống; hãy chép lại file dữ liệu vào thư mục này (hoặc khôi phục từ bản sao lưu) rồi bấm Mở lại.'}; }
  if (tt.giayPhep !== 'ok') return {ok: false, code: 'THIEU_GIAY_PHEP', error: 'Chưa có giấy phép của công ty ' + ten + ' trên máy (' + path.join(ud, item.licenseFile || DsCongTy.tenFileGiayPhep(item.mst)) + '). Bấm Thêm công ty để nhập giấy phép của công ty này.'};
  const truoc = {license: chinh.license, congTyDangDung: chinh.congTyDangDung};
  const k = await chinh.kichHoatCongTy(item.mst,true);
  if (!k.ok) return k;
  if (!chinh.openStore()) {
    const lyDo = chinh.dataIssue ? chinh.dataIssue.reason + ' (' + chinh.dataIssue.path + ')' : 'không rõ nguyên nhân';
    /* trả lại: danh sách ghi lại từ bản đã đọc (KHÔNG bao giờ xóa companies.json); settings.json ghi lại nội dung cũ nếu có */
    try { CompanyJournal.rollback(ud); } catch(er) { chinh.log('ERROR','COMPANY_JOURNAL_ROLLBACK_FAILED '+er.message); app.exit(3); return {ok:false,error:'Không phục hồi được cấu hình. Cần kiểm tra nhật ký.'}; }
    chinh.license = truoc.license; chinh.congTyDangDung = truoc.congTyDangDung; chinh.dataIssue = null; chinh.loc = Settings.resolve(ud, process.env);
    chinh.log('WARN', 'Chọn công ty: không mở được dữ liệu, giữ công ty trước');
    return {ok: false, code: 'MO_LOI', error: 'Không mở được dữ liệu của công ty ' + ten + ': ' + lyDo + '. Công ty đang dùng không đổi.'};
  }
  try { CompanyJournal.commit(ud); }
  catch(e) {
    if(chinh.store) { try {chinh.store.close();} catch(_) {} }
    chinh.store=null;chinh.lookup=null;chinh.gauth=null;
    chinh.log('ERROR','COMPANY_JOURNAL_COMMIT_FAILED '+e.message);
    app.exit(3);return {ok:false,error:'Không xác nhận được giao dịch công ty. Khởi động lại để phục hồi.'};
  }
  chinh.manChon = false; chinh.moTuManChon = true;
  setImmediate(chinh.afterLicense);
  return {ok: true};
}
/* Hỏi lưu các lô còn thay đổi chưa lưu trước khi đóng cửa sổ hoặc đổi công ty: Lưu / Bỏ thay đổi / Quay lại chỉnh sửa. HAKQN_CLOSE=save|discard|back trả lời sẵn (kiểm thử tự động).
 * Trả true = tiếp tục (đã lưu xong hoặc bỏ), false = người dùng chọn Quay lại (hoặc lưu lỗi): giữ nguyên cửa sổ và dữ liệu đang mở. */
const HOI_DONG = {nutLuu: 'Lưu và đóng', nutBo: 'Bỏ thay đổi và đóng', giaiThich: 'Có lô còn thay đổi chưa lưu. Chọn “Lưu và đóng” để lưu các lô. Nếu có lỗi, cửa sổ sẽ giữ mở để xử lý.'};
const HOI_DOI = {nutLuu: 'Lưu và đổi công ty', nutBo: 'Bỏ thay đổi và đổi công ty', giaiThich: 'Có lô còn thay đổi chưa lưu. Chọn “Lưu và đổi công ty” để lưu các lô trước khi đổi. Nếu có lỗi, HAKQN giữ công ty đang dùng để xử lý.'};
async function xuLyLoChuaLuu(hoi = HOI_DONG) {
  // Đổi công ty phải thất bại an toàn nếu renderer không xác nhận trạng thái bản nháp.
  const ask = (js, fallback) => Promise.race([chinh.win.webContents.executeJavaScript(js), new Promise(r => setTimeout(() => r(fallback), 3000))]).catch(() => fallback);
  const n = await ask('window.__stDirty ? window.__stDirty().length : null', null);
  if (!Number.isSafeInteger(n) || n < 0) {
    if (hoi === HOI_DOI || (chinh.store && chinh.win.webContents.getURL().endsWith('/renderer/index.html'))) { chinh.log('WARN', 'Không xác nhận được trạng thái bản nháp; giữ cửa sổ hiện tại'); return false; }
  }
  let tomTat = null; if (n > 0) { try { tomTat = await ask('window.__stTomTat ? window.__stTomTat() : null', null); } catch (err) { tomTat = null; } }   // PR D bước 2: nêu CỤ THỂ phần sẽ lưu / mất
  const chiTiet = tomTat && Array.isArray(tomTat.chiTiet) && tomTat.chiTiet.length ? '\n\n' + (tomTat.dong || 'Chưa lưu:') + '\n' + tomTat.chiTiet.slice(0, 12).map(x => '• ' + String(x).slice(0, 160)).join('\n') + (tomTat.chiTiet.length > 12 ? '\n• … và ' + (tomTat.chiTiet.length - 12) + ' mục nữa' : '') : '';
  let pick = 1;   // 0 = lưu rồi tiếp tục, 1 = bỏ thay đổi và tiếp tục (không có gì để hỏi), 2 = quay lại
  if (n > 0) {
    const auto = {save: 0, discard: 1, back: 2}[process.env.HAKQN_CLOSE];
    pick = auto !== undefined ? auto : (await dialog.showMessageBox(chinh.win, {type: 'warning', title: chinh.TITLE, message: 'Còn thay đổi chưa lưu', detail: hoi.giaiThich + chiTiet, buttons: [hoi.nutLuu, hoi.nutBo, 'Quay lại chỉnh sửa'], defaultId: 0, cancelId: 2, noLink: true})).response;
    if (pick === 0) { let r = null; try { r = await Promise.race([chinh.win.webContents.executeJavaScript('window.__stSaveAll ? window.__stSaveAll() : (window.__stSaveCurrent ? window.__stSaveCurrent() : {ok: true})'), new Promise(res => setTimeout(() => res(null), Math.min(120000, 15000 + 10000 * n)))]); } catch (err) { r = null; } if (!r || !r.ok) pick = 2; }
  }
  if (pick === 2) return false;
  const flushed = await ask('window.__persistFlush ? Promise.resolve(window.__persistFlush()).then(() => true) : false', false);
  if (hoi === HOI_DOI && flushed !== true) return false;
  if (n > 0 && await ask('window.__nhapTamXoa ? window.__nhapTamXoa() : 0', 0) !== 1) {
    chinh.log('WARN', 'Không xóa được bản nháp tạm; giữ phiên hiện tại.');
    return false;
  }
  // bộ nhớ trình duyệt (localStorage) ghi đĩa trễ: ép ghi rồi mới đóng, để lần xóa bản tạm không bị mất khi tiến trình thoát ngay
  if (n > 0) { try { chinh.win.webContents.session.flushStorageData(); await new Promise(r => setTimeout(r, 400)); } catch (err) { /* bỏ qua */ } }   // đóng có chủ ý (lưu hoặc bỏ): không giữ bản nháp tạm
  // dữ liệu đã đổi sau bản tự sao lưu của hôm nay: làm mới bản đó trước khi đóng dữ liệu (tối đa 30 giây; quá thời gian thì vẫn tiếp tục, bản cũ của hôm nay còn nguyên)
  if (chinh.autoBackupStale()) { try { await Promise.race([chinh.runAutoBackup(true), new Promise(r => setTimeout(r, 30000))]); } catch (err) { /* lỗi đã ghi nhật ký */ } }
  return true;
}
/* Tệp → Đổi công ty… (kênh congty:doi): hỏi lưu lô chưa lưu, lưu thư mục sao lưu của công ty đang dùng vào danh sách, đóng dữ liệu, mở màn chọn công ty.
 * Đang đổi thư mục dữ liệu / đang sao lưu: chặn (không đóng dữ liệu giữa chừng). Lỗi ở bước nào cũng giữ công ty đang dùng. */
const CHAN_DOI = () => chinh.adminPromptBusy ? 'Đang xác thực quản trị, chưa thể đổi công ty.' : chinh.businessInFlight ? 'Đang xử lý nghiệp vụ, chưa thể đổi công ty.' : (chinh.installAdmin && chinh.installAdmin.busy) || (chinh.localAccount && chinh.localAccount.busy) || (chinh.companyUsers && chinh.companyUsers.busy) ? 'Đang xử lý tài khoản, chưa thể đổi công ty.' : chinh.googleBusy ? 'Đang xử lý Google Sheets, vui lòng đợi xong rồi mới đổi công ty.' : chinh.relocating ? 'Đang đổi thư mục dữ liệu, vui lòng đợi xong rồi mới đổi công ty.' : chinh.backingUp ? 'Đang sao lưu, vui lòng đợi xong rồi mới đổi công ty.' : '';
async function doiCongTy() {
  if (!chinh.win || chinh.win.isDestroyed()) return {ok: false, error: 'Không có cửa sổ ứng dụng.'};
  if (chinh.manChon) return {ok: true, daO: true};
  if (CHAN_DOI()) return {ok: false, code: 'DANG_BAN', error: CHAN_DOI()};
  if (chinh.dangDoi) return {ok: false, code: 'DANG_BAN', error: 'Đang đổi công ty, vui lòng đợi.'};
  if (!chinh.congTyDangDung) return {ok: false, code: 'KHONG_DS', error: 'Giấy phép đang dùng chưa có thông tin công ty nên chưa dùng được danh sách công ty. Nhờ HAK cấp lại giấy phép có thông tin công ty mua hàng.'};
  chinh.dangDoi = true;
  let daTatNhapTam = false, xong = false;
  try {
    if (!(await xuLyLoChuaLuu(HOI_DOI))) return {ok: false, canceled: true, error: 'Chưa đổi công ty: còn lô chưa lưu (đã chọn Quay lại chỉnh sửa hoặc lưu chưa được).'};
    daTatNhapTam = true;
    chinh.drainingCompany = true;   // xuLyLoChuaLuu đã tắt tự lưu bản nháp tạm (__nhapTamXoa): đổi không thành thì bật lại (finally)
    if (CHAN_DOI()) return {ok: false, code: 'DANG_BAN', error: CHAN_DOI()};   // bắt đầu trong lúc hỏi
    const ud = app.getPath('userData');
    try {
      const ds = DsCongTy.docDs(ud);
      if (ds.loi) throw new Error(DsCongTy.moTaLoiDoc(ud, ds));
      if (!ds.hong && DsCongTy.tim(ds, chinh.congTyDangDung)) DsCongTy.ghiDs(ud, CongTyChuyen.luuCaiDatHienTai(ds, ud, chinh.congTyDangDung));
    } catch (e) { chinh.log('ERROR', 'Đổi công ty: không lưu được cài đặt công ty đang dùng: ' + e.message); return {ok: false, error: 'Không lưu được cài đặt của công ty đang dùng vào danh sách công ty (' + path.join(ud, DsCongTy.FILE) + '): ' + e.message + '. Vẫn dùng công ty hiện tại.'}; }
    /* TC-43 (chỉ chạy từ mã nguồn, biến bị xóa trong bản cài): giả lập bản tự sao lưu treo lâu hơn thời gian chờ, và rút ngắn thời gian chờ 30 giây */
    if (!app.isPackaged && +process.env.HAKQN_TEST_AUTOBK_HANG_MS > 0 && !chinh.autoBkP) { const treo = new Promise(r => setTimeout(r, +process.env.HAKQN_TEST_AUTOBK_HANG_MS)); chinh.autoBkP = treo; treo.then(() => { if (chinh.autoBkP === treo) chinh.autoBkP = null; }); }
    const choSaoLuuMs = (!app.isPackaged && +process.env.HAKQN_TEST_DOI_CHO_MS > 0) ? +process.env.HAKQN_TEST_DOI_CHO_MS : 30000;
    if (chinh.autoBkP) { try { await Promise.race([chinh.autoBkP, new Promise(r => setTimeout(r, choSaoLuuMs))]); } catch (e) { /* lỗi đã ghi nhật ký */ } }   // không đóng dữ liệu khi bản tự sao lưu đang chạy
    if (CHAN_DOI()) return {ok: false, code: 'DANG_BAN', error: CHAN_DOI()};
    if (chinh.autoBkP || CHAN_DOI()) return {ok:false,code:'DANG_BAN',error:'Tác vụ chưa hoàn thành. Chưa đóng dữ liệu.'};
    if (chinh.pcWin && !chinh.pcWin.isDestroyed()) chinh.pcWin.destroy();
    if (chinh.store) {
      try { chinh.store.close(); } catch(e) { chinh.log('ERROR','Đổi công ty: '+e.message); return {ok:false,error:'Không đóng được SQLite, chưa đổi công ty.'}; }
    }
    if (chinh.gauth) { try { chinh.gauth.abort(); } catch (_) {} chinh.gauth = null; }
    chinh.clearAccountSession();
    chinh.store = null; chinh.lookup = null; chinh.gauth = null; chinh.dataIssue = null; chinh.thongBaoCongTy = []; chinh.notice = null; chinh.moTuManChon = false; chinh.pendingTabs = null; chinh.autoBk = null; chinh.autoBkRev = null;
    chinh.log('INFO', 'Đổi công ty: đã đóng dữ liệu, khởi động lại tiến trình');
    chinh.relaunchingCompany = true;
    xong = true;
    // Playwright must own the replacement process in source-only E2E.
    // All production shutdown, database close and session clearing above still run.
    if (!app.isPackaged && process.env.HAKQN_TEST_RELAUNCH === 'manual') {
      setImmediate(()=>app.quit());
    } else {
      app.relaunch();
      setImmediate(()=>app.quit());
    }
    return {ok: true};
  } finally {
    chinh.dangDoi = false;
    if (!xong) chinh.drainingCompany = false;
    /* bị từ chối sau khi đã hỏi lưu (đang đổi thư mục / sao lưu, ghi danh sách lỗi...): vẫn ở công ty hiện tại, lô chưa lưu còn trong bản nháp → bật lại tự lưu tạm */
    if (daTatNhapTam && !xong && chinh.win && !chinh.win.isDestroyed()) chinh.win.webContents.executeJavaScript('window.__nhapTamBat ? window.__nhapTamBat() : 0').catch(() => { /* giao diện không trả lời: bỏ qua */ });
  }
}
  return {HOI_DONG, chonCongTy, doiCongTy, dsChoManChon, moManChon, xuLyLoChuaLuu};
};
