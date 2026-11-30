'use strict';
/* Chuyển máy đã kích hoạt bản một công ty (license.haklic + settings.json) sang danh sách công ty (companies.json), và áp cài đặt theo công ty.
 * settings.json vẫn là nơi main.js đọc thư mục dữ liệu / sao lưu: đổi công ty = ghi thư mục của công ty đích vào settings.json (ganCaiDat).
 * Không phụ thuộc Electron để kiểm thử bằng Node. Không di chuyển hay xóa dữ liệu, không đổi tên file giấy phép (main.js làm sau khi giấy phép xác minh đạt). */
const fs = require('fs'), path = require('path');
const Settings = require('./settings');
const DS = require('./congty-ds');
const {FILE_NAME} = require('./giayphep');
const CongTyGp = require('./congtygp');

const str = v => typeof v === 'string' ? v : '';
const khoa = d => { const r = path.resolve(d); return process.platform === 'win32' ? r.toLowerCase() : r; };
/* Thư mục dữ liệu trùng userData = mặc định = '' (congty-ds không biết userData nên phải chuẩn hóa trước khi thêm/cập nhật để chống trùng đúng). */
function chuanThuMuc(userDir, dataDir) {
  const d = str(dataDir).trim();
  return !d || khoa(d) === khoa(userDir) ? '' : d;
}
const caiDatTu = s => ({backupDirSql: str(s.backupDirSql), backupDirJson: str(s.backupDirJson), backupDir2: str(s.backupDir2), lastBackup: str(s.lastBackup)});

/* Chưa có companies.json mà có license.haklic: tạo mục đầu tiên từ cài đặt hiện tại, đặt hoạt động, ghi danh sách. Trả {da: false} nếu không cần chuyển. */
function chuyenMayCu(userDir, congTy, nowIso) {
  if (fs.existsSync(path.join(userDir, DS.FILE)) || !fs.existsSync(path.join(userDir, FILE_NAME))) return {da: false};
  const s = Settings.load(userDir);
  let ds = DS.them({v: 1, active: '', items: []}, {mst: congTy.mst, ten: congTy.ten, dataDir: chuanThuMuc(userDir, s.dataDir),
    licenseFile: DS.tenFileGiayPhep(congTy.mst), caiDat: caiDatTu(s)});
  ds = DS.datHoatDong(ds, congTy.mst, nowIso);
  DS.ghiDs(userDir, ds);
  return {da: true, ds, item: DS.tim(ds, congTy.mst)};
}

/* Thư mục sao lưu (SQL / JSON / thứ hai) mà công ty KHÁC mst trong danh sách đang dùng — thư mục riêng đã lưu hoặc thư mục mặc định <thư mục dữ liệu>/backups.
 * Bản tự sao lưu đặt tên theo ngày (tu-dong-YYYY-MM-DD.sqlite), không theo công ty: hai công ty chung một thư mục thì lượt làm mới / xoay vòng của công ty này
 * xóa bản của công ty kia. Trả {mst, ten, dir} của công ty đang dùng thư mục dir, hoặc null. */
const KHOA_SAO_LUU = ['backupDirSql', 'backupDirJson', 'backupDir2'];
function thuMucSaoLuuCua(item, userDir) {
  const c = item.caiDat || {}, mo = item.chuaRoThuMuc ? '' : path.join(item.dataDir || userDir, 'backups');
  const sql = str(c.backupDirSql) || mo;
  return [sql, str(c.backupDirJson) || sql, str(c.backupDir2)].filter(Boolean);
}
function congTyDungThuMucSaoLuu(ds, userDir, mst, dir) {
  if (!dir || !ds || !Array.isArray(ds.items)) return null;
  const k = khoa(dir), m = CongTyGp.chuanMst(mst);
  for (const it of ds.items) {
    if (it.mst === m) continue;
    const d = thuMucSaoLuuCua(it, userDir).find(x => khoa(x) === k);
    if (d) return {mst: it.mst, ten: it.ten, dir: d};
  }
  return null;
}

/* Ghi thư mục dữ liệu và ba thư mục sao lưu và thời điểm sao lưu cuối của công ty vào settings.json; các trường khác (nhắc sao lưu, chu kỳ...) giữ nguyên.
 * ds (tùy chọn): thư mục sao lưu riêng đã lưu của công ty mà công ty khác trong ds đang dùng thì KHÔNG áp (về mặc định của công ty này); trả {boQua: [{loai, dir, congTy}]}
 * để nơi gọi ghi nhật ký. Không đổi tên hay xóa file sao lưu nào. */
function ganCaiDat(userDir, item, ds) {
  const s = Settings.load(userDir), c = {...((item && item.caiDat) || {})}, boQua = [];
  if (ds) for (const loai of KHOA_SAO_LUU) {
    const trung = congTyDungThuMucSaoLuu(ds, userDir, item.mst, str(c[loai]));
    if (trung) { boQua.push({loai, dir: str(c[loai]), congTy: {mst: trung.mst, ten: trung.ten}}); c[loai] = ''; }
  }
  Settings.save(userDir, {...s, dataDir: str(item && item.dataDir), backupDirSql: str(c.backupDirSql), backupDir: str(c.backupDirSql),
    backupDirJson: str(c.backupDirJson), backupDir2: str(c.backupDir2), lastBackup: str(c.lastBackup)});
  return {boQua};
}

/* companies.json hỏng (đã giữ .bad): dựng lại danh sách từ các file license-<MST>.haklic trong userDir. moGiayPhep(tenFile) → GiayPhep (main.js: makeLicense).
 * Chỉ nhận giấy phép kiểm tra đạt và có thông tin công ty đúng MST trong tên file. Thư mục dữ liệu KHÔNG đoán: chỉ công ty có dữ liệu ở thư mục theo settings.json
 * (đúng MST) được nhận thư mục đó và cài đặt sao lưu hiện tại, và đặt đang dùng; công ty khác đánh dấu chuaRoThuMuc (chọn bằng "Đổi thư mục…").
 * Ghi danh sách mới chỉ khi có ít nhất một công ty và danh sách qua kiểm tra (congty-ds them). Trả {da, ds?, boQua: [lý do]}. */
const RE_GP_MST = /^license-(\d{10}|\d{13})\.haklic$/;
async function dungLaiTuGiayPhep(userDir, moGiayPhep, nowIso) {
  let names; try { names = fs.readdirSync(userDir); } catch (e) { return {da: false, boQua: ['không đọc được thư mục ' + userDir + ': ' + (e.code || e.message)]}; }
  const s = Settings.load(userDir), fileDl = path.join(s.dataDir || userDir, Settings.DB_NAME);
  let du = null; try { du = CongTyGp.docDuLieu(fileDl); } catch (e) { du = null; }
  const cuaDuLieu = mst => !!du && (du.marker ? CongTyGp.chuanMst(du.marker) === mst : du.companies.length > 0 && du.companies.every(c => CongTyGp.chuanMst(c && c.mst) === mst));
  let ds = {v: 1, active: '', items: []}, active = '';
  const boQua = [];
  for (const f of names.filter(n => RE_GP_MST.test(n)).sort()) {
    const mstTen = RE_GP_MST.exec(f)[1];
    let gp; try { gp = moGiayPhep(f); await gp.kiemTra(); } catch (e) { boQua.push(f + ': ' + e.message); continue; }
    if (!gp.valid) { boQua.push(f + ': giấy phép không dùng được (' + ((gp.status && gp.status().code) || 'không hợp lệ') + ')'); continue; }
    const cfg = CongTyGp.docCauHinh(gp.config);
    if (!cfg.ok || cfg.mst !== mstTen) { boQua.push(f + ': ' + (cfg.ok ? 'MST trong giấy phép (' + cfg.mst + ') khác tên file' : cfg.error)); continue; }
    const khop = !active && cuaDuLieu(cfg.mst);
    ds = DS.them(ds, {mst: cfg.mst, ten: cfg.congTy.ten, licenseFile: f, ...(khop ? {dataDir: chuanThuMuc(userDir, s.dataDir), caiDat: caiDatTu(s)} : {dataDir: '', chuaRoThuMuc: true})});
    if (khop) active = cfg.mst;
  }
  if (!ds.items.length) return {da: false, boQua};
  if (active) ds = DS.datHoatDong(ds, active, nowIso);
  DS.ghiDs(userDir, ds);
  return {da: true, ds, boQua};
}

/* Lưu ba thư mục sao lưu đang dùng (settings.json) vào mục của công ty mst. Trả danh sách mới (chưa ghi file). */
function luuCaiDatHienTai(ds, userDir, mst) {
  return DS.capNhat(ds, mst, {caiDat: caiDatTu(Settings.load(userDir))});
}

module.exports = {chuyenMayCu, ganCaiDat, luuCaiDatHienTai, chuanThuMuc, congTyDungThuMucSaoLuu, dungLaiTuGiayPhep};
