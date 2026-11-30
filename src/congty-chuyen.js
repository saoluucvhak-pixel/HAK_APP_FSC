'use strict';
/* Chuyển máy đã kích hoạt bản một công ty (license.haklic + settings.json) sang danh sách công ty (companies.json), và áp cài đặt theo công ty.
 * settings.json vẫn là nơi main.js đọc thư mục dữ liệu / sao lưu: đổi công ty = ghi thư mục của công ty đích vào settings.json (ganCaiDat).
 * Không phụ thuộc Electron để kiểm thử bằng Node. Không di chuyển hay xóa dữ liệu, không đổi tên file giấy phép (main.js làm sau khi giấy phép xác minh đạt). */
const fs = require('fs'), path = require('path');
const Settings = require('./settings');
const DS = require('./congty-ds');
const {FILE_NAME} = require('./giayphep');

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

/* Ghi thư mục dữ liệu và ba thư mục sao lưu và thời điểm sao lưu cuối của công ty vào settings.json; các trường khác (nhắc sao lưu, chu kỳ...) giữ nguyên. */
function ganCaiDat(userDir, item) {
  const s = Settings.load(userDir), c = (item && item.caiDat) || {};
  Settings.save(userDir, {...s, dataDir: str(item && item.dataDir), backupDirSql: str(c.backupDirSql), backupDir: str(c.backupDirSql),
    backupDirJson: str(c.backupDirJson), backupDir2: str(c.backupDir2), lastBackup: str(c.lastBackup)});
}

/* Lưu ba thư mục sao lưu đang dùng (settings.json) vào mục của công ty mst. Trả danh sách mới (chưa ghi file). */
function luuCaiDatHienTai(ds, userDir, mst) {
  return DS.capNhat(ds, mst, {caiDat: caiDatTu(Settings.load(userDir))});
}

module.exports = {chuyenMayCu, ganCaiDat, luuCaiDatHienTai, chuanThuMuc};
