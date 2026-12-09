'use strict';
/* Dựng dữ liệu cho kiểm thử quyền (NTFS trên Windows, và bản tự kiểm trên Linux): CSDL đã gắn MST + databaseId,
 * bản sao lưu nguồn có manifest (cùng hoặc khác databaseId), registry công ty. Chạy bằng tài khoản quản trị/người chạy test,
 * KHÔNG chạy trong tiến trình Standard User. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const {Store} = require('../src/store');
const CT = require('../src/congtygp');
const Manifest = require('../src/backup-manifest');
const DsCongTy = require('../src/congty-ds');

const MST = '0123456789';
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function chot(s, file) {
  s.db.pragma('wal_checkpoint(TRUNCATE)'); s.close();
  for (const x of ['-wal', '-shm']) fs.rmSync(file + x, {force: true});
}
function ghiDuLieu(s, tag) {
  s.db.prepare("INSERT INTO meta(key,value) VALUES('acl-tag',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(tag));   // bảng meta lưu giá trị dạng JSON
}
/* CSDL đích đã gắn MST (có databaseId), dữ liệu đánh dấu tag. Trả binding. */
function taoDbGan(file, tag = 'GOC') {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const s = new Store(file); CT.ganVaoStore(s, CT.docCauHinh({TenCty: 'Cty ACL', DiaChi: 'Quảng Ninh', MST}));
  ghiDuLieu(s, tag); const b = CT.docTuDb(s.db); chot(s, file); return b;
}
/* Bản sao lưu để khôi phục: sameId=true = bản của chính CSDL đích (cùng databaseId), ngược lại CSDL khác cùng MST. Có manifest. */
function taoNguon(targetFile, sourceFile, {sameId = true, tag = 'MOI'} = {}) {
  let s;
  if (sameId) { fs.copyFileSync(targetFile, sourceFile); s = new Store(sourceFile); }
  else { s = new Store(sourceFile); CT.ganVaoStore(s, CT.docCauHinh({TenCty: 'Cty ACL', DiaChi: 'Quảng Ninh', MST})); }
  ghiDuLieu(s, tag);
  const b = CT.docTuDb(s.db), v = s.db.pragma('user_version', {simple: true}); chot(s, sourceFile);
  Manifest.write(sourceFile, b, v, new Date().toISOString(), '3.9.1', 'manual');
  return b;
}
/* Registry công ty trỏ CSDL đích (cần cho restore đổi databaseId: journal Registry ghi ở userDir). */
function taoRegistry(userDir, dataDir, databaseId) {
  fs.mkdirSync(userDir, {recursive: true});
  DsCongTy.ghiDs(userDir, DsCongTy.them(DsCongTy.docDs(userDir), {mst: MST, ten: 'Cty ACL', dataDir, databaseId}));
  return path.join(userDir, DsCongTy.FILE);
}
const regId = userDir => DsCongTy.tim(DsCongTy.docDs(userDir), MST).databaseId;
/* Đọc tag dữ liệu và databaseId trong CSDL (mở rồi đóng ngay; chỉ dùng khi không có giao dịch dở). */
function docCsdl(file) {
  const s = new Store(file);
  try { const v = s.db.prepare("SELECT value FROM meta WHERE key='acl-tag'").get();
    return {tag: v ? JSON.parse(v.value) : undefined, databaseId: CT.docTuDb(s.db).databaseId}; }
  finally { s.close(); }
}
/* File rác còn lại trong thư mục đích sau giao dịch (staging, journal, .thay-, tạm). Bỏ qua WAL/SHM/khóa writer. */
const rac = dir => fs.readdirSync(dir).filter(n => n !== 'hakqn.sqlite' && !/^hakqn\.sqlite-(wal|shm)$/.test(n) && !/hak-writer-lock/.test(n)).sort();

module.exports = {MST, sha, taoDbGan, taoNguon, taoRegistry, regId, docCsdl, rac};
