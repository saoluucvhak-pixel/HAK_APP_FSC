'use strict';
/* TC-71 — XỬ LÝ KHI MẤT FILE ĐỒNG HỒ GIẤY PHÉP (license-clock.bin). Hai phương án, MẶC ĐỊNH KHÔNG BẬT (chính sách cấp phép hiện hành giữ nguyên
 * cho tới khi chủ sở hữu quyết định — docs/TC71_QUYET_DINH_CHINH_SACH.md). LicenseClock gọi onMissing() CHỈ khi file đồng hồ không tồn tại (ENOENT).
 *
 *  PA1 (mocDuPhong): dựng lại mốc thời gian từ các MỐC DỰ PHÒNG do chính app ghi ở nơi khác: thời điểm ghi dữ liệu mới nhất trong từng CSDL công ty
 *      (updated_at của owners/forests/companies), file mốc phụ (license-clock.mirror) cạnh từng giấy phép, issuedAt đã ký của giấy phép.
 *      Lần cài mới (không giấy phép, không dữ liệu) → mốc 0 như cũ. Không khóa người dùng khi giờ máy đúng; muốn lùi giờ phải xóa/sửa CẢ dữ liệu nghiệp vụ.
 *  PA2 (nghiemNgat): đã có giấy phép kích hoạt mà mất file đồng hồ → CLOCK_UNAVAILABLE, cần HAK cấp lại. Chặn tuyệt đối đường xóa file,
 *      nhưng KHÓA cả người dùng hợp lệ khi file mất do lỗi ổ đĩa/diệt virus.
 *
 * Giới hạn chung (offline, không có nguồn thời gian độc lập): khôi phục snapshot TOÀN BỘ máy/VM (cả dữ liệu lẫn giấy phép) không phát hiện được. */
const fs = require('node:fs');
const path = require('node:path');

const MIRROR = 'license-clock.mirror';

/* Thời điểm ghi mới nhất (ms) trong một CSDL SQLite của app; chỉ đọc; lỗi → 0 (không chặn). */
function mocCsdl(file, Database = require('better-sqlite3')) {
  if (!file || !fs.existsSync(file)) return 0;
  let db;
  try {
    db = new Database(file, {readonly: true, fileMustExist: true});
    const bang = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name));
    let max = 0;
    for (const t of ['owners', 'forests', 'companies']) {
      if (!bang.has(t)) continue;
      const r = db.prepare('SELECT MAX(updated_at) m FROM ' + t).get();
      const ms = r && r.m ? Date.parse(r.m) : NaN;
      if (Number.isFinite(ms) && ms > max) max = ms;
    }
    return max;
  } catch (_) { return 0; } finally { try { db && db.close(); } catch (_) { /* bỏ qua */ } }
}

/* File mốc phụ: {v:1, high} được bảo vệ cùng cơ chế với file đồng hồ. */
function ghiMirror(dir, high, protect) {
  const f = path.join(dir, MIRROR), tmp = f + '.' + process.pid + '.tmp';
  fs.mkdirSync(dir, {recursive: true});
  fs.writeFileSync(tmp, protect(JSON.stringify({v: 1, high})), {mode: 0o600});
  fs.renameSync(tmp, f);
}
function docMirror(dir, unprotect) {
  try { const d = JSON.parse(unprotect(fs.readFileSync(path.join(dir, MIRROR)))); return d && d.v === 1 && Number.isSafeInteger(d.high) && d.high > 0 ? d.high : 0; }
  catch (_) { return 0; }
}

/* nguon: {coGiayPhep: () => bool, csdl: () => [đường dẫn], mirrorDirs: () => [thư mục], issuedAtMs: () => [ms], unprotect} */
function mocDuPhong(nguon) {
  return () => {
    const moc = [0];
    (nguon.csdl ? nguon.csdl() : []).forEach(f => moc.push(mocCsdl(f)));
    (nguon.mirrorDirs ? nguon.mirrorDirs() : []).forEach(d => moc.push(docMirror(d, nguon.unprotect)));
    (nguon.issuedAtMs ? nguon.issuedAtMs() : []).forEach(x => { if (Number.isSafeInteger(x) && x > 0) moc.push(x); });
    return {floor: Math.max(...moc), coGiayPhep: !!(nguon.coGiayPhep && nguon.coGiayPhep())};
  };
}

function nghiemNgat(nguon) {
  return () => {
    if (nguon.coGiayPhep && nguon.coGiayPhep()) throw Object.assign(new Error('Mất trạng thái thời gian giấy phép trên máy đã kích hoạt.'), {code: 'CLOCK_UNAVAILABLE'});
    return {floor: 0, coGiayPhep: false};
  };
}

module.exports = {MIRROR, mocCsdl, ghiMirror, docMirror, mocDuPhong, nghiemNgat};
