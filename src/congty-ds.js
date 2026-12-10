'use strict';
/* Danh sách công ty trên máy (companies.json trong userData): mỗi công ty có thư mục dữ liệu và file giấy phép riêng.
 * Không phụ thuộc Electron để kiểm thử bằng Node. Các hàm sửa danh sách luôn trả bản mới, không đổi bản đầu vào. */
const fs = require('fs'), path = require('path'), crypto = require('node:crypto');
const {chuanMst} = require('./congtygp');
const {canhBao} = require('./canh-bao');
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
function kiemTraDinhDanh(j) {
  if (!j || j.v !== 1 || !Array.isArray(j.items)) throw loi('DS_SCHEMA', 'Phiên bản hoặc cấu trúc danh sách công ty không được hỗ trợ.');
  const seen = new Set(), licenses = new Set(), databases = new Set();
  for (const it of j.items) {
    const mst = chuanMst(it?.mst);
    if (!hopLe(mst) || seen.has(mst)) throw loi('DS_IDENTITY', 'Danh sách có MST không hợp lệ hoặc trùng nhau.');
    seen.add(mst);
    if (it.databaseId !== undefined) {
      if (typeof it.databaseId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(it.databaseId) || databases.has(it.databaseId.toLowerCase())) throw loi('DS_IDENTITY', 'DatabaseId không hợp lệ hoặc trùng nhau.');
      databases.add(it.databaseId.toLowerCase());
    }
    const lf = str(it.licenseFile);
    if (RE_GIAY_PHEP.test(lf)) {
      if (lf !== 'license.haklic' && lf !== tenFileGiayPhep(mst)) throw loi('DS_IDENTITY', 'Tên giấy phép không khớp MST.');
      if (licenses.has(lf)) throw loi('DS_IDENTITY', 'Nhiều hồ sơ cùng tham chiếu một giấy phép.');
      licenses.add(lf);
    }
  }
}
function chuanMuc(it) {
  const mst = chuanMst(it.mst), lf = str(it.licenseFile);
  return {mst, ten: str(it.ten), dataDir: str(it.dataDir), licenseFile: RE_GIAY_PHEP.test(lf) ? lf : hopLe(mst) ? 'license-' + mst + '.haklic' : '',
    lastUsed: str(it.lastUsed), caiDat: caiDatChuan(it.caiDat),
    ...(it.databaseId !== undefined ? {databaseId: it.databaseId} : {}),
    ...(it.removed === true ? {removed: true, removedAt: str(it.removedAt)} : {}),
    /* danh sách dựng lại từ giấy phép (companies.json hỏng): chưa biết thư mục dữ liệu, người dùng phải chọn bằng "Đổi thư mục…" trước khi mở */
    ...(it.chuaRoThuMuc === true ? {chuaRoThuMuc: true} : {})};
}

/* Lỗi đọc khác "chưa có file" (file bị khóa bởi phần mềm diệt virus / OneDrive, không có quyền): KHÔNG coi là danh sách rỗng —
 * trả {loi: mã lỗi} để nơi gọi dừng; ghiDs từ chối ghi danh sách đọc lỗi (không ghi đè danh sách thật bằng danh sách rỗng). */
function moTaLoiDoc(dir, ds) {
  return 'Không đọc được danh sách công ty (' + path.join(dir, FILE) + '): ' + ((ds && ds.loi) || 'lỗi không rõ') +
    '. Có thể file đang bị chương trình khác giữ (phần mềm diệt virus, OneDrive) hoặc không có quyền đọc. HAKQN không thay đổi gì; đóng chương trình đó hoặc kiểm tra quyền rồi thử lại.';
}

function docDs(dir, {readOnly = false} = {}) {
  const f = path.join(dir, FILE);
  let txt;
  try { txt = fs.readFileSync(f, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? rong() : {...rong(), loi: e.code || 'EIO'}; }
  try {
    const j = JSON.parse(txt);
    kiemTraDinhDanh(j);
    const items = j.items.map(chuanMuc);
    const active = chuanMst(j.active);
    return {v: 1, active: items.some(it => it.mst === active && !it.removed) ? active : '', items, hong: false};
  } catch (e) {
    if (!readOnly) {
      try { if (!fs.existsSync(f + '.bad')) fs.copyFileSync(f, f + '.bad'); } catch (e2) { canhBao('congty-ds', 'giữ bản hỏng ' + path.basename(f) + '.bad', e2); }
    }
    // Semantic conflicts must not trigger automatic reconstruction (which may discard tombstones/settings).
    if (e.code === 'DS_SCHEMA' || e.code === 'DS_IDENTITY') return {...rong(), loi: e.code};
    return {...rong(), hong: true};
  }
}

function ghiDs(dir, ds) {
  if (ds && ds.loi) throw loi('DS_LOI', moTaLoiDoc(dir, ds));
  kiemTraDinhDanh(ds);
  // Also protect an existing conflicting registry from direct write callers.
  const existing = docDs(dir);
  if (existing.loi) throw loi('DS_LOI', moTaLoiDoc(dir, existing));
  fs.mkdirSync(dir, {recursive: true});
  const f = path.join(dir, FILE), tmp = f + '.tmp-' + crypto.randomBytes(12).toString('hex');
  const fd = fs.openSync(tmp, 'wx');
  try {
    try { fs.writeFileSync(fd, JSON.stringify({v: 1, active: ds.active || '', items: ds.items}, null, 2)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, f);
  } finally {
    try { fs.rmSync(tmp, {force: true}); }
    catch (e) { canhBao('congty-ds', 'dọn tệp tạm companies.json', e); }
  }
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
  const next = {...ds, items: [...ds.items, it]};
  kiemTraDinhDanh(next);
  return next;
}

function capNhat(ds, mst, patch) {
  const m = chuanMst(mst), cu = tim(ds, m);
  if (!cu) throw loi('KHONG_CO', 'Không có công ty có mã số thuế ' + mst + '.');
  if (cu.databaseId && Object.hasOwn(patch,'databaseId') && patch.databaseId !== cu.databaseId) throw loi('DB_ID_MISMATCH', 'Không tự thay đổi định danh cơ sở dữ liệu đã đăng ký.');
  const moi = chuanMuc({...cu, ...patch, mst: m});
  kiemTraThuMuc(ds.items, m, moi.dataDir, moi.chuaRoThuMuc);
  const next = {...ds, items: ds.items.map(x => x.mst === m ? moi : x)};
  kiemTraDinhDanh(next);
  return next;
}

function thayDatabaseId(ds, mst, expectedOldId, newId, opts = {}) {
  if (!opts || opts.authorized !== true) throw loi('UNAUTHORIZED', 'Thay đổi databaseId yêu cầu xác thực hợp lệ.');
  const m = chuanMst(mst), cu = tim(ds, m);
  if (!cu) throw loi('KHONG_CO', 'Không có công ty có mã số thuế ' + mst + '.');
  if (cu.databaseId && cu.databaseId !== expectedOldId) throw loi('DB_ID_MISMATCH', 'DatabaseId hiện tại không khớp hợp đồng thay thế.');
  if (typeof newId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(newId)) {
    throw loi('DB_ID_INVALID', 'DatabaseId mới không hợp lệ.');
  }
  const moi = chuanMuc({...cu, databaseId: newId, mst: m});
  const next = {...ds, items: ds.items.map(x => x.mst === m ? moi : x)};
  kiemTraDinhDanh(next);
  return next;
}

function datHoatDong(ds, mst, nowIso) {
  const m = chuanMst(mst);
  if (tim(ds, m)?.removed) throw loi('CONG_TY_DA_GO', 'Công ty đã gỡ khỏi danh sách. Cần kết nối lại trước khi mở.');
  return {...capNhat(ds, m, {lastUsed: nowIso}), active: m};
}

function goCongTy(ds, mst, nowIso) {
  if (ds.loi || ds.hong) throw loi('DS_LOI', 'Không thể thay đổi danh sách công ty bị lỗi.');
  const item = tim(ds, mst);
  if (!item) throw loi('KHONG_CO', 'Không có công ty trong danh sách.');
  if (item.removed) return ds;
  if (ds.active === item.mst) throw loi('CONG_TY_DANG_DUNG', 'Hãy chọn công ty khác trước khi gỡ công ty đang dùng.');
  if (ds.items.filter(x => !x.removed).length <= 1) throw loi('CONG_TY_CUOI', 'Không gỡ công ty hoạt động cuối cùng.');
  return capNhat(ds, item.mst, {removed: true, removedAt: nowIso});
}
function ketNoiLai(ds, mst, verifiedMst) {
  if (ds.loi || ds.hong) throw loi('DS_LOI', 'Không thể thay đổi danh sách công ty bị lỗi.');
  const item = tim(ds, mst);
  if (!item || !item.removed) throw loi('KHONG_CO', 'Không có công ty đã gỡ để kết nối lại.');
  if (chuanMst(verifiedMst) !== item.mst) throw loi('GP_LECH_MST', 'Không xác minh được MST công ty.');
  return capNhat(ds, item.mst, {removed: false, removedAt: ''});
}
function kiemTraDatabaseId(item, du) {
  if (!item || !item.databaseId) return;
  if (du?.marker && du.marker !== item.mst) throw loi('DB_ID_MISMATCH', 'Cơ sở dữ liệu có mã số thuế (MST) '+du.marker+' khác mã số thuế đã đăng ký '+item.mst+'. Giữ nguyên dữ liệu.');
  if (!du || du.marker !== item.mst || du.productId !== 'com.hakgroup.hakqn' || du.databaseId !== item.databaseId)
    throw loi('DB_ID_MISMATCH', 'Cơ sở dữ liệu không khớp định danh đã đăng ký. Giữ nguyên dữ liệu; cần xác minh khôi phục.');
}
// The legacy default DB occupies userData/hakqn.sqlite, not every child of userData.
function kiemTraVungDuLieu(ds, userDir, mst, dataDir) {
  const root = khoaThuMuc(userDir), target = khoaThuMuc(dataDir || userDir);
  const reserved = ['company-accounts','company-auth','install-admin','license','logs','cache','temp','backups'];
  if (target !== root && reserved.some(n => chongLan(target,path.join(root,n))))
    throw loi('PATH_RESERVED','Thư mục dữ liệu chồng lấn vùng dành riêng của ứng dụng.');
  if (target !== root && chongLan(target,root) && path.dirname(target) !== root)
    throw loi('PATH_RESERVED','Không dùng thư mục cha hoặc thư mục lồng sâu trong vùng cài đặt.');
  for (const it of ds.items) {
    if (it.mst === mst || it.chuaRoThuMuc) continue;
    const other = khoaThuMuc(it.dataDir || userDir);
    // Preserve the existing direct-child MST layout beside a legacy default DB.
    const legacyPair = (other === root && target === khoaThuMuc(path.join(root,mst))) ||
      (target === root && other === khoaThuMuc(path.join(root,it.mst)));
    if (!legacyPair && chongLan(target,other)) throw loi('TRUNG_THU_MUC','Thư mục dữ liệu chồng lấn công ty '+it.ten+'.');
    const backup = it.caiDat || {};
    for (const dir of [backup.backupDirSql,backup.backupDirJson,backup.backupDir2,path.join(other,'backups')].filter(Boolean)) {
      // The default root may contain its own backups, but must not claim another company's backup.
      if (chongLan(target,dir) && !(legacyPair && target === root && khoaThuMuc(dir) === khoaThuMuc(path.join(other,'backups'))))
        throw loi('TRUNG_THU_MUC','Thư mục dữ liệu chồng lấn vùng sao lưu công ty khác.');
    }
  }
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

module.exports = {kiemTraVungDuLieu, kiemTraDatabaseId, khoaThuMuc, chongLan, FILE, RE_GIAY_PHEP, tenFileGiayPhep, moTaLoiDoc, docDs, ghiDs, them, tim, capNhat, thayDatabaseId, datHoatDong, goCongTy, ketNoiLai, trangThai};
