'use strict';
/* Danh sách công ty trên máy (companies.json trong userData): mỗi công ty có thư mục dữ liệu và file giấy phép riêng.
 * Không phụ thuộc Electron để kiểm thử bằng Node. Các hàm sửa danh sách luôn trả bản mới, không đổi bản đầu vào. */
const fs = require('fs'), path = require('path');
const {chuanMst} = require('./congtygp');
const FILE = 'companies.json', DB_NAME = 'hakqn.sqlite';

const loi = (code, message) => Object.assign(new Error(message), {code});
const rong = () => ({v: 1, active: '', items: [], hong: false});
const str = v => typeof v === 'string' ? v : '';
const caiDatChuan = c => ({backupDirSql: str(c && c.backupDirSql), backupDirJson: str(c && c.backupDirJson), backupDir2: str(c && c.backupDir2), lastBackup: str(c && c.lastBackup)});
const hopLe = m => m.length === 10 || m.length === 13;

function tenFileGiayPhep(mst) {
  const m = chuanMst(mst);
  if (!hopLe(m)) throw loi('MST_SAI', 'Mã số thuế “' + mst + '” không đúng dạng (10 hoặc 13 chữ số).');
  return 'license-' + m + '.haklic';
}

function chuanMuc(it) {
  return {mst: chuanMst(it.mst), ten: str(it.ten), dataDir: str(it.dataDir), licenseFile: str(it.licenseFile), lastUsed: str(it.lastUsed), caiDat: caiDatChuan(it.caiDat)};
}

function docDs(dir) {
  const f = path.join(dir, FILE);
  let txt;
  try { txt = fs.readFileSync(f, 'utf8'); } catch (e) { return rong(); }
  try {
    const j = JSON.parse(txt);
    if (!j || typeof j !== 'object' || !Array.isArray(j.items)) throw new Error('sai cấu trúc');
    return {v: 1, active: chuanMst(j.active), items: j.items.filter(it => it && typeof it === 'object').map(chuanMuc), hong: false};
  } catch (e) {
    try { if (!fs.existsSync(f + '.bad')) fs.copyFileSync(f, f + '.bad'); } catch (_) {}
    return {...rong(), hong: true};
  }
}

function ghiDs(dir, ds) {
  fs.mkdirSync(dir, {recursive: true});
  const f = path.join(dir, FILE), tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({v: 1, active: ds.active || '', items: ds.items}, null, 2));
  fs.renameSync(tmp, f);   // ghi trọn vẹn rồi mới thay, tránh file danh sách dở dang
}

/* Thư mục dữ liệu trống = mặc định (userData): hai mục cùng mặc định là trùng. Windows không phân biệt hoa/thường. */
const khoaThuMuc = d => { const r = path.resolve(d || ''); return process.platform === 'win32' ? r.toLowerCase() : r; };
const khoaMuc = it => it.dataDir ? khoaThuMuc(it.dataDir) : '';

function kiemTraThuMuc(items, mst, dataDir) {
  const k = dataDir ? khoaThuMuc(dataDir) : '';
  const trung = items.find(x => x.mst !== mst && khoaMuc(x) === k);
  if (trung) throw loi('TRUNG_THU_MUC', dataDir ? 'Thư mục dữ liệu “' + dataDir + '” đã được công ty ' + trung.ten + ' dùng.' : 'Thư mục dữ liệu mặc định đã được công ty ' + trung.ten + ' dùng.');
}

const tim = (ds, mst) => { const m = chuanMst(mst); return ds.items.find(x => x.mst === m) || null; };

function them(ds, item) {
  const it = chuanMuc(item);
  if (!hopLe(it.mst)) throw loi('MST_SAI', 'Mã số thuế “' + item.mst + '” không đúng dạng (10 hoặc 13 chữ số).');
  if (tim(ds, it.mst)) throw loi('TRUNG_MST', 'Công ty có mã số thuế ' + it.mst + ' đã có trong danh sách.');
  kiemTraThuMuc(ds.items, it.mst, it.dataDir);
  return {...ds, items: [...ds.items, it]};
}

function capNhat(ds, mst, patch) {
  const m = chuanMst(mst), cu = tim(ds, m);
  if (!cu) throw loi('KHONG_CO', 'Không có công ty có mã số thuế ' + mst + '.');
  const moi = chuanMuc({...cu, ...patch, mst: m});
  kiemTraThuMuc(ds.items, m, moi.dataDir);
  return {...ds, items: ds.items.map(x => x.mst === m ? moi : x)};
}

function datHoatDong(ds, mst, nowIso) {
  const m = chuanMst(mst);
  return {...capNhat(ds, m, {lastUsed: nowIso}), active: m};
}

function trangThai(item, dir) {
  const dl = item.dataDir || dir;
  let thuMuc = 'ok';
  try {
    if (!fs.statSync(dl).isDirectory()) thuMuc = 'THIEU_THU_MUC';
    else if (!fs.existsSync(path.join(dl, DB_NAME))) thuMuc = 'THIEU_FILE';
  } catch (e) { thuMuc = 'THIEU_THU_MUC'; }
  return {thuMuc, giayPhep: item.licenseFile && fs.existsSync(path.join(dir, item.licenseFile)) ? 'ok' : 'THIEU'};
}

module.exports = {FILE, tenFileGiayPhep, docDs, ghiDs, them, tim, capNhat, datHoatDong, trangThai};
