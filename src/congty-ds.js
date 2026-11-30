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

/* Tên file giấy phép trong danh sách chỉ được là license-<MST 10/13 số>.haklic hoặc tên cũ license.haklic (không có đường dẫn); sai dạng → tên theo MST. */
const RE_GIAY_PHEP = /^license(-\d{10}|-\d{13})?\.haklic$/;
function chuanMuc(it) {
  const mst = chuanMst(it.mst), lf = str(it.licenseFile);
  return {mst, ten: str(it.ten), dataDir: str(it.dataDir), licenseFile: RE_GIAY_PHEP.test(lf) ? lf : hopLe(mst) ? 'license-' + mst + '.haklic' : '',
    lastUsed: str(it.lastUsed), caiDat: caiDatChuan(it.caiDat),
    /* danh sách dựng lại từ giấy phép (companies.json hỏng): chưa biết thư mục dữ liệu, người dùng phải chọn bằng "Đổi thư mục…" trước khi mở */
    ...(it.chuaRoThuMuc === true ? {chuaRoThuMuc: true} : {})};
}

/* Lỗi đọc khác "chưa có file" (file bị khóa bởi phần mềm diệt virus / OneDrive, không có quyền): KHÔNG coi là danh sách rỗng —
 * trả {loi: mã lỗi} để nơi gọi dừng; ghiDs từ chối ghi danh sách đọc lỗi (không ghi đè danh sách thật bằng danh sách rỗng). */
function moTaLoiDoc(dir, ds) {
  return 'Không đọc được danh sách công ty (' + path.join(dir, FILE) + '): ' + ((ds && ds.loi) || 'lỗi không rõ') +
    '. Có thể file đang bị chương trình khác giữ (phần mềm diệt virus, OneDrive) hoặc không có quyền đọc. HAKQN không thay đổi gì; đóng chương trình đó hoặc kiểm tra quyền rồi thử lại.';
}

function docDs(dir) {
  const f = path.join(dir, FILE);
  let txt;
  try { txt = fs.readFileSync(f, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? rong() : {...rong(), loi: e.code || 'EIO'}; }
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
  if (ds && ds.loi) throw loi('DS_LOI', moTaLoiDoc(dir, ds));
  fs.mkdirSync(dir, {recursive: true});
  const f = path.join(dir, FILE), tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({v: 1, active: ds.active || '', items: ds.items}, null, 2));
  fs.renameSync(tmp, f);   // ghi trọn vẹn rồi mới thay, tránh file danh sách dở dang
}

/* Thư mục dữ liệu trống = mặc định (userData): hai mục cùng mặc định là trùng. Windows không phân biệt hoa/thường. */
/* Resolve existing ancestors too: a new child under a junction must not evade comparison.
 * Missing/offline paths remain comparable lexically; access errors are not treated as absence. */
function khoaThuMuc(d) {
  let p = path.resolve(d), tail = [];
  for (;;) {
    try {
      p = path.join(fs.realpathSync.native(p), ...tail);
      return process.platform === 'win32' ? p.toLowerCase() : p;
    } catch (e) {
      if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
      const parent = path.dirname(p);
      if (parent === p) {
        const r = path.resolve(d);
        return process.platform === 'win32' ? r.toLowerCase() : r;
      }
      tail.unshift(path.basename(p)); p = parent;
    }
  }
}
function chongLan(a, b) {
  const x = khoaThuMuc(a), y = khoaThuMuc(b);
  const within = (p, q) => {
    const rel = path.relative(p, q);
    return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep));
  };
  return within(x, y) || within(y, x);
}
const khoaMuc = it => it.dataDir ? khoaThuMuc(it.dataDir) : '';

/* Mục chưa rõ thư mục (chuaRoThuMuc) không chiếm thư mục nào. */
function kiemTraThuMuc(items, mst, dataDir, chuaRo) {
  if (chuaRo) return;
  const k = dataDir ? khoaThuMuc(dataDir) : '';
  const trung = items.find(x => x.mst !== mst && !x.chuaRoThuMuc && (khoaMuc(x) === k || (dataDir && x.dataDir && chongLan(dataDir, x.dataDir))));
  if (trung) throw loi('TRUNG_THU_MUC', dataDir ? 'Thư mục dữ liệu “' + dataDir + '” đã được công ty ' + trung.ten + ' dùng.' : 'Thư mục dữ liệu mặc định đã được công ty ' + trung.ten + ' dùng.');
}

const tim = (ds, mst) => { const m = chuanMst(mst); return ds.items.find(x => x.mst === m) || null; };

function them(ds, item) {
  const it = chuanMuc(item);
  if (!hopLe(it.mst)) throw loi('MST_SAI', 'Mã số thuế “' + item.mst + '” không đúng dạng (10 hoặc 13 chữ số).');
  if (tim(ds, it.mst)) throw loi('TRUNG_MST', 'Công ty có mã số thuế ' + it.mst + ' đã có trong danh sách.');
  kiemTraThuMuc(ds.items, it.mst, it.dataDir, it.chuaRoThuMuc);
  return {...ds, items: [...ds.items, it]};
}

function capNhat(ds, mst, patch) {
  const m = chuanMst(mst), cu = tim(ds, m);
  if (!cu) throw loi('KHONG_CO', 'Không có công ty có mã số thuế ' + mst + '.');
  const moi = chuanMuc({...cu, ...patch, mst: m});
  kiemTraThuMuc(ds.items, m, moi.dataDir, moi.chuaRoThuMuc);
  return {...ds, items: ds.items.map(x => x.mst === m ? moi : x)};
}

function datHoatDong(ds, mst, nowIso) {
  const m = chuanMst(mst);
  return {...capNhat(ds, m, {lastUsed: nowIso}), active: m};
}

function trangThai(item, dir) {
  const dl = item.dataDir || dir;
  let thuMuc = 'ok';
  if (item.chuaRoThuMuc) thuMuc = 'CHUA_RO';
  else try {
    if (!fs.statSync(dl).isDirectory()) thuMuc = 'THIEU_THU_MUC';
    else if (!fs.existsSync(path.join(dl, DB_NAME))) thuMuc = 'THIEU_FILE';
  } catch (e) { thuMuc = 'THIEU_THU_MUC'; }
  return {thuMuc, giayPhep: item.licenseFile && fs.existsSync(path.join(dir, item.licenseFile)) ? 'ok' : 'THIEU'};
}

module.exports = {khoaThuMuc, chongLan, FILE, RE_GIAY_PHEP, tenFileGiayPhep, moTaLoiDoc, docDs, ghiDs, them, tim, capNhat, datHoatDong, trangThai};
