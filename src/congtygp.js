'use strict';
/* Công ty trong giấy phép HAK và đối chiếu với dữ liệu trên máy (mã số thuế).
 *
 * Giấy phép (.haksetup, phần cấu hình do HAK nhúng) là NGUỒN thông tin công ty mua hàng. Tên trường dùng đúng tên trường của HTML cấp phép HAK:
 *   TenCty, DiaChi, MST, SDT, DiaChiThuMua, MaHS, NhaMay (bắt buộc: TenCty, DiaChi, MST đúng 10 hoặc 13 chữ số).
 * Dữ liệu trên máy gắn với MST đã ghi ở khóa meta 'lk:congTyGp' của file dữ liệu (khóa 'lk:' không đi vào bản sao lưu và không bị lưu toàn bộ xóa).
 *
 * Quy tắc mỗi lần mở app (doiChieu):
 *   - đã ghi MST trong dữ liệu: phải TRÙNG MST giấy phép, lệch → chặn, đề nghị cấp phép lại, nêu rõ cả hai MST;
 *   - chưa ghi (dữ liệu cũ trước khi có tính năng, hoặc dữ liệu mới): có công ty cùng MST trong danh mục → nhận; danh mục chưa có công ty nào → nhận;
 *     có công ty nhưng không công ty nào cùng MST → chặn;
 *   - Setup “Cài mới” cũng theo đúng quy tắc này (từ 3.9.0 không còn chế độ bỏ đối chiếu): dữ liệu của công ty khác không bị gắn sang giấy phép.
 * Khi nhận: ghi MST vào dữ liệu và cập nhật (hoặc thêm) công ty có cùng MST từ giấy phép; công ty khác trong danh mục giữ nguyên. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const Database = require('better-sqlite3');

const KEY = 'lk:congTyGp';
const PRODUCT_ID = 'com.hakgroup.hakqn';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function readBinding(value) {
  const v = JSON.parse(value);
  if (!chuanMst(v?.mst)) throw Error('invalid MST');
  if (v.productId !== undefined && v.productId !== PRODUCT_ID) throw Error('invalid product');
  if (v.databaseId !== undefined && !UUID.test(v.databaseId)) throw Error('invalid databaseId');
  if ((v.productId === undefined) !== (v.databaseId === undefined)) throw Error('incomplete binding');
  return v;
}
const TRUONG = {TenCty: 200, DiaChi: 300, MST: 40, SDT: 40, DiaChiThuMua: 300, MaHS: 32, NhaMay: 80};
/* Đồng bộ định dạng đầu vào với CapPhep; giữ định danh nội bộ 10/13 chữ số để không đổi tên file hiện có. */
const chuanMst = v => {
  const m = /^(\d{10})(?:-?(\d{3}))?$/.exec(typeof v === 'string' ? v.replace(/[\s.]/g, '') : '');
  return m ? m[1] + (m[2] || '') : '';
};
const hienMst = v => { const m = chuanMst(v); return m.length === 13 ? m.slice(0, 10) + '-' + m.slice(10) : m; };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const loi = (code, error) => ({ok: false, code, error});

/* Đọc công ty từ phần cấu hình của giấy phép. */
function docCauHinh(config) {
  const c = config && typeof config === 'object' && !Array.isArray(config) ? config : {};
  const g = k => (typeof c[k] === 'string' ? c[k].trim() : '');
  if (!g('TenCty') && !g('MST') && !g('DiaChi'))
    return loi('GP_THIEU_CONG_TY', 'Giấy phép này chưa có thông tin công ty (tên, địa chỉ, mã số thuế). Cần HAK cấp lại giấy phép có đủ thông tin công ty mua hàng.');
  for (const k of Object.keys(TRUONG)) if (g(k).length > TRUONG[k]) return loi('GP_CONG_TY_SAI', 'Thông tin công ty trong giấy phép quá dài ở mục ' + k + '. Cần HAK cấp lại.');
  const thieu = [['TenCty', 'tên công ty'], ['DiaChi', 'địa chỉ công ty'], ['MST', 'mã số thuế']].filter(([k]) => !g(k)).map(([, t]) => t);
  if (thieu.length) return loi('GP_CONG_TY_SAI', 'Giấy phép thiếu ' + thieu.join(', ') + '. Cần HAK cấp lại.');
  const mst = chuanMst(g('MST'));
  if (!(mst.length === 10 || mst.length === 13)) return loi('GP_CONG_TY_SAI', 'Mã số thuế “' + g('MST') + '” trong giấy phép không đúng dạng (10 hoặc 13 chữ số). Cần HAK cấp lại.');
  return {ok: true, mst, congTy: {ten: g('TenCty'), diaChi: g('DiaChi'), mst: hienMst(mst), sdt: g('SDT'), diaChiThuMua: g('DiaChiThuMua'), maHS: g('MaHS'), nhaMay: g('NhaMay')}};
}

/* du = {marker: MST đã ghi | null, markerTen, companies: [{id, ten, mst}], coDuLieu: có hồ sơ chủ rừng/lô hay không}. */
function doiChieu(gp, du) {
  if (!gp || !gp.ok) return gp || loi('GP_THIEU_CONG_TY', 'Giấy phép không có thông tin công ty.');
  const d = du || {companies: []};
  const cts = Array.isArray(d.companies) ? d.companies : [];
  if (d.marker) {
    if (chuanMst(d.marker) === gp.mst) return {ok: true, hanhDong: 'khop'};
    return loi('GP_LECH_MST', 'Mã số thuế trong giấy phép (' + hienMst(gp.mst) + ' – ' + gp.congTy.ten + ') khác mã số thuế của dữ liệu trên máy (' + hienMst(d.marker) +
      (d.markerTen ? ' – ' + d.markerTen : '') + '). Cần HAK cấp lại giấy phép đúng công ty của dữ liệu này, hoặc dùng bản cài mới nếu muốn dùng giấy phép này với dữ liệu mới.');
  }
  const trung = cts.find(c => chuanMst(c && c.mst) === gp.mst);
  if (trung) return {ok: true, hanhDong: 'nhan-cong-ty'};
  if (!cts.length) return {ok: true, hanhDong: 'nhan-moi'};
  return loi('GP_LECH_MST', 'Mã số thuế trong giấy phép (' + hienMst(gp.mst) + ' – ' + gp.congTy.ten + ') không trùng công ty nào trong dữ liệu trên máy (' +
    cts.slice(0, 3).map(c => hienMst(c.mst) || 'chưa có MST').join(', ') + (cts.length > 3 ? ', …' : '') + '). Cần HAK cấp lại giấy phép đúng công ty của dữ liệu này.');
}

/* Strict owner check for opening/attaching a database, not for importing partner records.
 * A partner list is not authoritative when it contains conflicting or missing MSTs.
 */
function doiChieuChuSoHuu(gp, du) {
  const r = doiChieu(gp, du);
  if (!r.ok || du?.marker) return r;
  const companies = Array.isArray(du?.companies) ? du.companies : [];
  if ((!companies.length && du?.coDuLieu) || (companies.length && !companies.every(c => chuanMst(c?.mst) === gp.mst)))
    return loi('GP_CHUA_RO_CHU_SO_HUU', 'Chưa xác minh được chủ sở hữu dữ liệu cũ. Không tự gắn MST; cần xác minh hồ sơ nguồn.');
  return r;
}

/* Đọc từ một kết nối SQLite đang mở (chỉ đọc, không đổi gì). */
function docTuDb(db) {
  const out = {marker: null, markerTen: '', companies: [], coDuLieu: false, coFile: true};
  const has = n => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(n);
  if (has('meta')) { const r = db.prepare('SELECT value FROM meta WHERE key=?').get(KEY); if (r) { try { const v = readBinding(r.value); out.marker = chuanMst(v.mst); if (v.databaseId) { out.databaseId = v.databaseId; out.productId = v.productId; } if (!out.marker) throw new Error('invalid marker'); out.markerTen = String(v.ten || ''); } catch (e) { throw new Error('MST gốc trong dữ liệu bị hỏng; cần xác minh trước khi mở.'); } } }
  if (has('companies')) out.companies = db.prepare('SELECT id, ten, mst FROM companies').all();
  if (has('owners')) out.coDuLieu = !!db.prepare('SELECT 1 FROM owners LIMIT 1').get();
  return out;
}

/* Đọc chỉ-đọc từ file dữ liệu (không chạy nâng cấp cấu trúc, không tạo file). Không có file → dữ liệu mới. */
function docDuLieu(dbFile) {
  const rong = {marker: null, markerTen: '', companies: [], coDuLieu: false, coFile: false};
  let st; try { st = fs.statSync(dbFile); } catch (e) { if (e.code === 'ENOENT') return rong; throw e; }
  if (!st.isFile() || st.size === 0) throw new Error('File dữ liệu không hợp lệ; không thể xác minh MST.');
  const db = new Database(dbFile, {readonly: true, fileMustExist: true});
  try { return docTuDb(db); } finally { db.close(); }
}

/* Các trường của app TRÙNG với trường của HTML cấp phép HAK (TenCty→ten, DiaChi→diaChi, MST→mst, SDT→sdt) lấy theo giấy phép và KHÓA trong màn hình
 * (muốn đổi phải HAK cấp lại giấy phép). SĐT chỉ khóa khi giấy phép có SĐT. Các trường còn lại (người đại diện, chức vụ, fax, email, nơi lập, tọa độ, địa chỉ giao…)
 * sửa và lưu tay. Danh sách khóa nằm trong chính hồ sơ công ty (trường giayPhep) để giao diện biết. */
const truongKhoa = ct => ['ten', 'diaChi', 'mst'].concat(ct.sdt ? ['sdt'] : []);

/* Ghi vào Store đang mở: MST gốc + công ty từ giấy phép (cùng MST thì cập nhật tên/địa chỉ/SĐT, giữ các trường khác; chưa có thì thêm). Trả công ty đã ghi. */
function ganVaoStore(store, gp, now, ketQua) {
  if (!gp || !gp.ok) throw new Error('Giấy phép không có thông tin công ty.');
  const db = store.db, t = new Date(now || Date.now()).toISOString(), ct = gp.congTy;
  let ghi;
  const thongBao = [];
  db.transaction(() => {
    const rows = db.prepare('SELECT id, mst, data FROM companies').all();
    const goc = db.prepare('SELECT value FROM meta WHERE key=?').get(KEY);
    let binding;
    if (goc) {
      try { binding = readBinding(goc.value); } catch (_) { throw new Error('MST gốc hoặc định danh dữ liệu không hợp lệ.'); }
      if (chuanMst(binding.mst) !== gp.mst) throw new Error('Không được thay đổi MST gốc của dữ liệu.');
    }
    const daCoGoc = !!goc;
    const coDuLieu = rows.length > 0 || !!db.prepare('SELECT 1 FROM owners LIMIT 1').get();
    const cu = rows.find(r => chuanMst(r.mst) === gp.mst);
    let o;
    if (cu) { try { o = JSON.parse(cu.data); } catch (e) { o = {}; } o.id = cu.id; }
    else o = {id: 'gp' + gp.mst, diaChiGiao: [], lat: null, lng: null, nguoiDaiDien: '', chucVu: '', fax: '', noiLap: '', nguoiLap: '', email: '', ghiChu: ''};
    const truoc = {ten: o.ten, diaChi: o.diaChi, sdt: o.sdt};
    o.ten = ct.ten; o.diaChi = ct.diaChi; o.mst = ct.mst; if (ct.sdt) o.sdt = ct.sdt; else if (o.sdt == null) o.sdt = '';
    o.giayPhep = truongKhoa(ct);
    // thông báo cho người dùng (không chỉ ghi nhật ký): lần đầu gắn dữ liệu với MST của giấy phép, và thông tin công ty đổi theo giấy phép mới
    if (!daCoGoc && coDuLieu) thongBao.push('Dữ liệu trên máy chưa ghi mã số thuế công ty. HAKQN đã gắn dữ liệu này với công ty “' + ct.ten + '” (MST ' + ct.mst + ') theo giấy phép HAK. Nếu đây không phải công ty của dữ liệu này, hãy liên hệ HAK để cấp lại giấy phép.');
    if (cu) {
      const ds = [['Tên công ty', truoc.ten, o.ten], ['Địa chỉ', truoc.diaChi, o.diaChi]].concat(ct.sdt ? [['Số điện thoại', truoc.sdt, o.sdt]] : []).filter(([, a, b]) => String(a || '') !== String(b || ''));
      if (ds.length) thongBao.push('Giấy phép mới đã đổi thông tin công ty (MST ' + ct.mst + ') và HAKQN đã cập nhật theo: ' + ds.map(([t, a, b]) => t + ': “' + (a || '(trống)') + '” → “' + b + '”').join('; ') + '.');
    }
    // công ty khác từng là công ty của giấy phép cũ (cài mới sang công ty khác): bỏ dấu khóa, trở lại sửa tay được
    rows.filter(r => r.id !== o.id).forEach(r => {
      let d; try { d = JSON.parse(r.data); } catch (e) { return; }
      if (!d || !d.giayPhep) return;
      delete d.giayPhep; const dj = JSON.stringify(d);
      db.prepare('UPDATE companies SET data=?, hash=?, updated_at=? WHERE id=?').run(dj, sha(dj), t, r.id);
    });
    const data = JSON.stringify(o);
    db.prepare(`INSERT INTO companies(id,ten,mst,data,hash,updated_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET ten=excluded.ten,mst=excluded.mst,data=excluded.data,hash=excluded.hash,updated_at=excluded.updated_at`).run(o.id, o.ten, o.mst, data, sha(data), t);
    db.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(KEY, JSON.stringify({mst: gp.mst, ten: ct.ten, at: t, productId: PRODUCT_ID, databaseId: binding?.databaseId || crypto.randomUUID()}));
    ghi = o;
  })();
  if (ketQua && Array.isArray(ketQua.thongBao)) ketQua.thongBao.push(...thongBao);
  return ghi;
}

/* Dữ liệu NGOÀI (bản sao lưu, gói lô, file .json) có thuộc cùng công ty với giấy phép không? companies: mảng hoặc map {id, ten, mst};
 * marker: MST gốc ghi trong file (chỉ có ở bản .sqlite). Trả thông báo lỗi, hoặc null nếu khớp / không có gì để đối chiếu. */
function lechDuLieuNgoai(gp, companies, marker) {
  if (!gp || !gp.ok) return null;
  const cts = (Array.isArray(companies) ? companies : Object.values(companies || {})).map(c => ({id: c && c.id, ten: c && c.ten, mst: c && c.mst}));
  if (!cts.length && !marker) return null;
  const r = doiChieu(gp, {marker: marker || null, markerTen: '', companies: cts});
  if (r.ok) return null;
  const khac = marker ? hienMst(marker) : cts.slice(0, 3).map(c => hienMst(c.mst) || 'chưa có MST').join(', ') + (cts.length > 3 ? ', …' : '');
  return 'Không khôi phục/nhập: dữ liệu này thuộc công ty khác (MST ' + khac + ') với giấy phép HAK (MST ' + hienMst(gp.mst) + ' – ' + gp.congTy.ten + '). Dữ liệu hiện tại không bị thay đổi.';
}
module.exports = {truongKhoa, KEY, chuanMst, hienMst, docCauHinh, doiChieu, doiChieuChuSoHuu, docDuLieu, docTuDb, ganVaoStore, lechDuLieuNgoai};
