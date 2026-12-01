'use strict';
/* Chọn và kiểm tra thư mục dữ liệu cho công ty MỚI (nhập giấy phép của công ty chưa có trong danh sách companies.json).
 * Thuần Node (không Electron) để kiểm thử. Không ghi đè dữ liệu có sẵn: thư mục đã có hakqn.sqlite thì cùng công ty (MST) → dùng dữ liệu có sẵn,
 * khác công ty → từ chối, nêu tên công ty đang có. Không dùng thư mục đã thuộc công ty khác trong danh sách. */
const fs = require('fs'), path = require('path');
const Settings = require('./settings');
const DM = require('./datamove');
const DS = require('./congty-ds');
const CongTyGp = require('./congtygp');
const {chuanThuMuc} = require('./congty-chuyen');

const DB = Settings.DB_NAME;
const khoa = d => { const r = path.resolve(d); return process.platform === 'win32' ? r.toLowerCase() : r; };
const coDb = d => { try { return fs.statSync(path.join(d, DB)).isFile(); } catch (e) { return false; } };
const loi = (code, error) => ({ok: false, code, error});

/* Thư mục dữ liệu sẽ dùng khi người dùng chọn `dir`: chính `dir` nếu đã có hakqn.sqlite, hoặc tên thư mục đã là MST, hoặc là thư mục mặc định (userData)
 * chưa công ty nào dùng; còn lại là thư mục con mới `dir/<MST>`. */
function thuMucDich(dir, mst, userDir, ds) {
  const d = path.resolve(dir);
  if (coDb(d) || path.basename(d) === mst) return d;
  if (khoa(d) === khoa(userDir) && !ds.items.some(x => !x.dataDir)) return d;
  return path.join(d, mst);
}

/* Thư mục đề xuất sẵn: thư mục mặc định (userData) nếu chưa công ty nào dùng và chưa có dữ liệu của công ty khác; không thì userData/<MST>. */
function macDinh(userDir, gp, ds) {
  const free = !ds.items.some(x => !x.dataDir);
  if (free && (!coDb(userDir) || cungCongTy(path.join(userDir, DB), gp).ok)) return path.resolve(userDir);
  return path.join(path.resolve(userDir), gp.mst);
}

/* File dữ liệu có sẵn có thuộc công ty của giấy phép không. Trả {ok} hoặc {ok:false, ten, mst}. */
function cungCongTy(file, gp) {
  let du; try { du = CongTyGp.docDuLieu(file); } catch (e) { return {ok: false, ten: '', mst: '', loiDoc: e.message}; }
  const r = CongTyGp.doiChieuChuSoHuu(gp, du);
  if (r.ok) return {ok: true};
  const c = du.marker ? {ten: du.markerTen, mst: du.marker} : (du.companies[0] || {});
  return {ok: false, ten: c.ten || '', mst: CongTyGp.hienMst(c.mst) || ''};
}

/* Kiểm tra thư mục đích `dich` cho công ty của giấy phép `gp` (CongTyGp.docCauHinh). Không tạo, không ghi gì.
 * Trả {ok: true, dich, dataDir (chuẩn hóa: '' = mặc định), coSan: đã có dữ liệu cùng công ty} hoặc {ok: false, code, error}. */
function kiemTraDich({dich, gp, ds, userDir, supportedVersion}) {
  const d = path.resolve(dich), dataDir = chuanThuMuc(userDir, d);
  // Inspect an existing file read-only before path policy, so damaged data has a precise diagnostic.
  const existingFile=path.join(d,DB);
  if(coDb(d)) {const check=DM.inspect(existingFile,supportedVersion);if(!check.ok)return loi('DICH_HONG','Thư mục “'+d+'” đã có file dữ liệu không dùng được: '+check.error+' Không ghi đè.');}
  try { DS.kiemTraVungDuLieu(ds,userDir,gp.mst,dataDir); DS.them(ds, {mst: gp.mst, ten: gp.congTy.ten, dataDir, licenseFile: DS.tenFileGiayPhep(gp.mst)}); }
  catch (e) { return loi(e.code || 'LOI', e.code === 'TRUNG_THU_MUC' ? e.message + ' Mỗi công ty cần một thư mục dữ liệu riêng; chọn thư mục khác.' : e.message); }
  const f = path.join(d, DB);
  if (coDb(d)) {
    const insp = DM.inspect(f, supportedVersion);
    if (!insp.ok) return loi('DICH_HONG', 'Thư mục “' + d + '” đã có file ' + DB + ' nhưng không dùng được: ' + insp.error + ' HAKQN không ghi đè; chọn thư mục khác.');
    const c = cungCongTy(f, gp);
    if (!c.ok) return loi('DICH_CONG_TY_KHAC', 'Thư mục “' + d + '” đã có dữ liệu của công ty ' + (c.ten ? '“' + c.ten + '” ' : '') + '(MST ' + (c.mst || 'chưa có') +
      '), khác công ty “' + gp.congTy.ten + '” (MST ' + gp.congTy.mst + ') của giấy phép. HAKQN không ghi đè dữ liệu này; chọn thư mục khác.');
    return {ok: true, dich: d, dataDir, coSan: true};
  }
  if (fs.existsSync(d)) { try { if (!fs.statSync(d).isDirectory()) return loi('DICH_SAI', '“' + d + '” không phải thư mục.'); } catch (e) { return loi('DICH_SAI', Settings.describeError(e, d)); } }
  return {ok: true, dich: d, dataDir, coSan: false};
}

module.exports = {thuMucDich, macDinh, kiemTraDich, cungCongTy};
