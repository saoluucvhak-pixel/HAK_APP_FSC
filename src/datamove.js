'use strict';
/* Đổi thư mục dữ liệu an toàn. Không phụ thuộc Electron (dùng better-sqlite3) để kiểm thử bằng Node.
 *
 * Nguyên tắc:
 *  - Mọi bước ghi đều làm trên file tạm trong thư mục đích; chỉ "đổi tên" (nguyên tử) khi file tạm đã qua kiểm tra toàn vẹn.
 *  - Đường dẫn mới chỉ được lưu vào cấu hình SAU KHI cơ sở dữ liệu mới đã mở và dùng được. Lỗi ở bất kỳ bước nào: hoàn tác file,
 *    giữ nguyên phiên làm việc cũ (cấu hình không đổi).
 *  - Ghi đè: bản dự phòng nhất quán của đích (kể cả giao dịch đã commit còn trong WAL) được tạo bằng cơ chế sao lưu SQLite và phải mở
 *    được trước khi động vào file đích. Đích đang được tiến trình khác dùng thì dừng và báo.
 *  - Bản cũ (nguồn) không bao giờ bị xóa hay sửa.
 * Hàm relocate nhận các bước "hooks.step(tên)" để kiểm thử lỗi giả lập (ném lỗi tại bước đó). */
const fs = require('fs'), path = require('path');
const Database = require('better-sqlite3');
const {createHash} = require('node:crypto');
const Settings = require('./settings');
const CT = require('./congtygp');
function assertSameBinding(source, target) {
  // Unbound legacy/test databases retain old behavior only when both are unbound.
  if (!source.marker && !target.marker) return;
  if (!source.marker || source.marker !== target.marker || source.productId !== target.productId || source.databaseId !== target.databaseId)
    throw new RelocError('DB_ID_MISMATCH','Định danh dữ liệu nguồn và đích không khớp; không thay thế dữ liệu.');
}

const REQUIRED_TABLES = ['meta', 'owners', 'forests'];
const MAGIC = 'SQLite format 3\0';

class RelocError extends Error { constructor(code, message, extra) { super(message); this.code = code; Object.assign(this, extra || {}); } }

const size = f => { try { return fs.statSync(f).size; } catch (e) { return 0; } };
const sizeWithWal = f => size(f) + size(f + '-wal');
const stampOf = d => d.toISOString().replace(/[:.]/g, '-');

/* Xem một file có phải cơ sở dữ liệu HAKQN dùng được không (mở chỉ-đọc): toàn vẹn, phiên bản cấu trúc, các bảng bắt buộc, số bản ghi từng bảng. */
function inspect(file, supportedVersion, opts = {}) {
  const out = {file, ok: false, exists: false, isSqlite: false, isHakqn: false, integrity: '', version: 0, tables: [], counts: {}, size: 0, mtime: null, code: '', error: ''};
  let st;
  try { st = fs.statSync(file); } catch (e) { out.code = e.code === 'ENOENT' ? 'MISSING' : 'IO'; out.error = Settings.describeError(e, file); return out; }
  out.exists = true; out.size = st.size; out.mtime = st.mtime.toISOString();
  let fd;
  try { fd = fs.openSync(file, 'r'); const b = Buffer.alloc(16); fs.readSync(fd, b, 0, 16, 0); out.isSqlite = b.toString('latin1') === MAGIC; }
  catch (e) { out.code = 'IO'; out.error = Settings.describeError(e, file); return out; }
  finally { if (fd != null) try { fs.closeSync(fd); } catch (e) { /* bỏ qua */ } }
  if (!out.isSqlite) { out.code = 'NOT_SQLITE'; out.error = 'Không phải file cơ sở dữ liệu SQLite hoặc đã bị hỏng.'; return out; }
  let db;
  try {
    db = new Database(file, {readonly: true, fileMustExist: true});
    const ic = db.pragma('integrity_check').map(r => r.integrity_check);
    out.integrity = ic.join('; ');
    if (!(ic.length === 1 && ic[0] === 'ok')) { out.code = 'CORRUPT'; out.error = 'Cơ sở dữ liệu bị hỏng (kiểm tra toàn vẹn: ' + out.integrity.slice(0, 160) + ').'; return out; }
    out.version = db.pragma('user_version', {simple: true});
    out.tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
    for (const t of out.tables) out.counts[t] = db.prepare('SELECT count(*) AS n FROM "' + t.replace(/"/g, '""') + '"').get().n;
    out.isHakqn = REQUIRED_TABLES.every(t => out.tables.includes(t));
    if (!out.isHakqn) { out.code = 'NOT_HAKQN'; out.error = 'Đây không phải cơ sở dữ liệu của HAKQN (thiếu bảng ' + REQUIRED_TABLES.filter(t => !out.tables.includes(t)).join(', ') + ').'; return out; }
    if (supportedVersion != null && out.version > supportedVersion) { out.code = 'NEWER_VERSION'; out.error = 'Cơ sở dữ liệu thuộc phiên bản cấu trúc mới hơn (v' + out.version + ') so với ứng dụng này (hỗ trợ đến v' + supportedVersion + '). Hãy cài bản ứng dụng mới hơn.'; return out; }
    if (out.version < 1) { out.code = 'NOT_HAKQN'; out.error = 'Cơ sở dữ liệu chưa có phiên bản cấu trúc HAKQN hợp lệ.'; return out; }
    out.ok = true; return out;
  } catch (e) {
    out.code = /SQLITE_BUSY|locked/i.test(e.message) ? 'BUSY' : /CANTOPEN/i.test(e.code || e.message) ? 'IO' : 'NOT_SQLITE';
    out.error = out.code === 'BUSY' ? 'Cơ sở dữ liệu đang bị khóa bởi tiến trình khác.' : 'Không mở được cơ sở dữ liệu: ' + e.message;
    return out;
  } finally { if (db) try { db.close(); } catch (e) { /* bỏ qua */ } if (opts.cleanSidecars) cleanSidecars(file); }
}
/* Mở chỉ-đọc một bản sao ở chế độ WAL có thể để lại -shm/-wal rỗng cạnh file: dọn (chỉ khi WAL rỗng, tuyệt đối không đụng WAL có dữ liệu). */
function cleanSidecars(file) {
  if (size(file + '-wal') === 0) { for (const x of ['-wal', '-shm']) try { fs.unlinkSync(file + x); } catch (e) { /* không có */ } }
}

/* Dấu vân tay để so hai cơ sở dữ liệu có cùng nội dung: phiên bản cấu trúc + số bản ghi từng bảng. */
function fingerprint(db) {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
  const counts = {}; for (const t of tables) counts[t] = db.prepare('SELECT count(*) AS n FROM "' + t.replace(/"/g, '""') + '"').get().n;
  return {version: db.pragma('user_version', {simple: true}), counts};
}
const sameFp = (a, b) => a.version === b.version && JSON.stringify(a.counts) === JSON.stringify(b.counts);

/* Mở file với khóa độc quyền: thất bại nếu tiến trình khác đang mở cơ sở dữ liệu (kể cả chế độ WAL). */
function openExclusive(file) {
  const db = new Database(file, {fileMustExist: true, timeout: 0});
  try {
    db.pragma('locking_mode = EXCLUSIVE');
    db.prepare('SELECT count(*) FROM sqlite_master').get();
    db.exec('BEGIN IMMEDIATE; COMMIT');   // giữ khóa ghi: nếu bên khác đang giữ thì ném SQLITE_BUSY
    return db;
  } catch (e) { try { db.close(); } catch (er) { /* bỏ qua */ } throw e; }
}

const same = (a, b) => path.resolve(a) === path.resolve(b);
const devOf = d => { try { return fs.statSync(d).dev; } catch (e) { return null; } };
const unique = (dir, base, ext) => { let n = 0, f; do { f = path.join(dir, base + (n ? '_' + (n + 1) : '') + ext); n++; } while (fs.existsSync(f)); return f; };

/* Dọn dấu vết lần đổi trước bị ngắt giữa chừng (app đóng, mất điện): khôi phục file đích đã đổi tên tạm nếu thiếu, xóa file tạm của chính ta. */
function recoverInterrupted(destDir, log = () => {}, {userDir} = {}) {
  const held = require('./database-lease').acquire(path.join(destDir, Settings.DB_NAME));
  try { return recoverInterruptedLocked(path.dirname(held.target), log, userDir); }
  finally { held.release(); }
}

const REPLACE_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const REPLACE_HASH = /^[a-f0-9]{64}$/;
const REPLACE_SUFFIXES = ['', '-wal', '-shm', '-journal'];
const JOURNAL_LIMIT = 16 * 1024;

function regularFile(file) {
  try {
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.nlink !== 1) throw Error('Tệp phải là tệp thường độc lập.');
    return st;
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

function replaceJournalBytes(journal) {
  const body = JSON.stringify(journal);
  return JSON.stringify({body, sha256: createHash('sha256').update(body).digest('hex')});
}

function readReplaceJournal(file, basename) {
  try {
    const st = regularFile(file);
    if (!st) return null;
    if (st.size > JOURNAL_LIMIT) throw Error('Nhật ký vượt giới hạn.');
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (typeof saved?.body !== 'string' || createHash('sha256').update(saved.body).digest('hex') !== saved.sha256) {
      throw Error('Checksum nhật ký không khớp.');
    }
    const j = JSON.parse(saved.body);
    if (!j || j.v !== 2 || typeof j.token !== 'string' || !/^[a-f0-9]{16}$/.test(j.token) ||
        j.target !== basename || j.stage !== basename + '.replace-stage-' + j.token ||
        typeof j.committed !== 'boolean' || typeof j.databaseIdChanged !== 'boolean' ||
        typeof j.mst !== 'string' || CT.chuanMst(j.mst) !== j.mst ||
        typeof j.newDatabaseId !== 'string' || !REPLACE_ID.test(j.newDatabaseId) ||
        (j.oldDatabaseId !== null && (typeof j.oldDatabaseId !== 'string' || !REPLACE_ID.test(j.oldDatabaseId))) ||
        (j.databaseIdChanged && (!j.oldDatabaseId || j.oldDatabaseId === j.newDatabaseId ||
          typeof j.companyJournalSha256 !== 'string' || !REPLACE_HASH.test(j.companyJournalSha256))) ||
        (!j.databaseIdChanged && j.companyJournalSha256 !== null) ||
        typeof j.stageSha256 !== 'string' || !REPLACE_HASH.test(j.stageSha256) ||
        (j.oldSha256 !== null && (typeof j.oldSha256 !== 'string' || !REPLACE_HASH.test(j.oldSha256)))) {
      throw Error('Cấu trúc nhật ký không hợp lệ.');
    }
    const allowed = REPLACE_SUFFIXES.map(suffix => basename + suffix + '.thay-' + j.token);
    if (!Array.isArray(j.retired) || j.retired.some(entry => !allowed.includes(entry)) ||
        new Set(j.retired).size !== j.retired.length || j.retired.includes(allowed[0]) !== (j.oldSha256 !== null)) {
      throw Error('Danh sách tệp trong nhật ký không hợp lệ.');
    }
    return j;
  } catch (e) {
    throw new RelocError('CORRUPT_JOURNAL', 'Không đọc được nhật ký thay thế database: ' + e.message);
  }
}

function verifyRegistryRecovery(userDir, j, destDir) {
  if (!j.databaseIdChanged) return null;
  if (!userDir) throw new RelocError('REGISTRY_CONTEXT_REQUIRED', 'Cần hồ sơ ứng dụng để phục hồi Registry.');
  const CompanyJournal = require('./company-journal');
  const DsCongTy = require('./congty-ds');
  const companyFile = path.join(userDir, CompanyJournal.FILE);
  const ds = DsCongTy.docDs(userDir, {readOnly: true});
  const item = DsCongTy.tim(ds, j.mst);
  const canonical = require('./database-lease').canonical;
  if (ds.loi || ds.hong || !item || item.removed || item.chuaRoThuMuc || ![j.oldDatabaseId, j.newDatabaseId].includes(item.databaseId) ||
      canonical(path.join(item.dataDir || userDir, Settings.DB_NAME)) !== canonical(path.join(destDir, Settings.DB_NAME))) {
    throw new RelocError('REPLACE_RECOVERY_REQUIRED', 'Registry không khớp giao dịch thay thế.');
  }
  if (regularFile(companyFile)) {
    if (require('./backup-manifest').digest(companyFile).sha256 !== j.companyJournalSha256) {
      throw new RelocError('REPLACE_RECOVERY_REQUIRED', 'Nhật ký Registry không thuộc giao dịch thay thế.');
    }
    if (j.committed && item.databaseId !== j.newDatabaseId) {
      throw new RelocError('REPLACE_RECOVERY_REQUIRED', 'Registry chưa ghi định danh đã commit.');
    }
    return CompanyJournal;
  }
  if (item.databaseId !== (j.committed ? j.newDatabaseId : j.oldDatabaseId)) {
    throw new RelocError('REPLACE_RECOVERY_REQUIRED', 'Thiếu nhật ký Registry để khôi phục.');
  }
  return null;
}

function recoverReplaceJournal(destDir, log, userDir) {
  const done = [];
  const dest = path.join(destDir, Settings.DB_NAME);
  const jFile = dest + '.hakreplace-journal';
  const j = readReplaceJournal(jFile, Settings.DB_NAME);
  if (!j) return done;
  const Manifest = require('./backup-manifest');
  const reg = verifyRegistryRecovery(userDir, j, destDir);
  const remove = file => { if (regularFile(file)) fs.unlinkSync(file); };
  const retiredMain = dest + '.thay-' + j.token;
  const digest = file => regularFile(file) ? Manifest.digest(file).sha256 : null;
  const liveHash = digest(dest);
  const oldHash = digest(retiredMain);
  if (j.committed) {
    const binding = liveHash === null ? null : CT.docDuLieu(dest);
    if (!binding || binding.databaseId !== j.newDatabaseId || binding.marker !== j.mst ||
        binding.productId !== 'com.hakgroup.hakqn' || !inspect(dest).ok) {
      throw new RelocError('REPLACE_RECOVERY_REQUIRED', 'Database chưa khớp định danh đã commit.');
    }
    if (reg) reg.commit(userDir,{databaseReplacement:true});
    for (const rel of j.retired) remove(path.join(destDir, rel));
    done.push('hoàn tất commit thay thế database');
  } else {
    const oldLive = j.oldSha256 !== null && liveHash === j.oldSha256;
    const newLive = liveHash === j.stageSha256;
    // Sau pha mở/hậu kiểm, Store đã mở bản mới và có thể đổi byte (WAL, nâng cấp cấu trúc) nên băm không còn bằng stageSha256.
    // Vẫn hoàn tác an toàn khi bản cũ đã được cất (.thay-) đúng SHA-256 và bản đang chạy mang đúng MST/Product/databaseId của giao dịch.
    let newOpened = false;
    if (liveHash !== null && !oldLive && !newLive && (j.oldSha256 === null || oldHash === j.oldSha256)) {
      try {
        const lb = CT.docDuLieu(dest);
        newOpened = lb.databaseId === j.newDatabaseId && lb.marker === j.mst && lb.productId === 'com.hakgroup.hakqn';
      } catch (_) { /* không đọc được: giữ journal, yêu cầu xác minh */ }
    }
    if ((oldHash !== null && oldHash !== j.oldSha256) ||
        (j.oldSha256 !== null && !oldLive && oldHash === null) ||
        (liveHash !== null && !oldLive && !newLive && !newOpened)) {
      throw new RelocError('REPLACE_RECOVERY_REQUIRED', 'Không xác minh được các bản database để hoàn tác.');
    }
    if (!oldLive && liveHash !== null) {
      for (const suffix of REPLACE_SUFFIXES) remove(dest + suffix);
    }
    for (const rel of j.retired.slice().reverse()) {
      const rp = path.join(destDir, rel);
      const orig = rp.slice(0, -('.thay-' + j.token).length);
      if (!regularFile(rp)) continue;
      if (regularFile(orig)) {
        if (orig === dest && oldLive && oldHash === j.oldSha256) { remove(rp); continue; }
        throw new RelocError('REPLACE_RECOVERY_REQUIRED', 'Tệp đích đã có dữ liệu khi hoàn tác.');
      }
      fs.renameSync(rp, orig);
      done.push('khôi phục ' + path.basename(orig));
    }
    if (reg) reg.rollback(userDir,{databaseReplacement:true});
    done.push('hoàn tất rollback thay thế database');
  }
  remove(path.join(destDir, j.stage));
  remove(jFile + '.done-' + j.token);
  fs.unlinkSync(jFile);
  log('WARN', 'Đã phục hồi giao dịch thay thế database bị gián đoạn.');
  return done;
}

/* Phiếu dọn tệp đích cũ của relocate (chế độ ghi đè): chỉ ghi SAU KHI cấu hình đã trỏ sang đích, nên có phiếu nghĩa là đã commit.
 * Liệt kê các tệp hakqn.sqlite*.thay-<stamp> đã cất và bản dự phòng truoc-ghi-de đã kiểm tra. Máy tắt giữa commit và lúc xóa thì lần
 * recoverInterrupted sau xóa nốt (trước đây các tệp này nằm lại vô thời hạn vì đích đã tồn tại). */
const DON_THAY = Settings.DB_NAME + '.don-thay-cu';
function ghiPhieuDonThay(destDir, replaced, backupFile) {
  const f = path.join(destDir, DON_THAY), tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({v: 1, files: replaced.map(([, r]) => path.basename(r)), backupFile: backupFile || null}), {mode: 0o600});
  fs.renameSync(tmp, f);
}
function donThayDaCommit(destDir, log) {
  const done = [], f = path.join(destDir, DON_THAY), dest = path.join(destDir, Settings.DB_NAME);
  try { fs.unlinkSync(f + '.tmp'); } catch (e) { /* không có */ }
  let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') log('WARN', 'Phiếu dọn tệp đích cũ không đọc được: ' + e.message); return done; }
  const ten = /^hakqn\.sqlite(?:-wal|-shm)?\.thay-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/;
  // Chỉ xóa khi phiếu hợp lệ, đích đang có (đã commit) và bản dự phòng truoc-ghi-de đã kiểm tra còn đó; thiếu gì thì giữ nguyên để không mất bản cũ.
  if (!(j && j.v === 1 && Array.isArray(j.files) && j.files.every(n => typeof n === 'string' && ten.test(n)) && typeof j.backupFile === 'string' && path.isAbsolute(j.backupFile) && fs.existsSync(j.backupFile) && fs.existsSync(dest))) {
    log('WARN', 'Giữ tệp đích cũ: phiếu dọn không hợp lệ, đích hoặc bản dự phòng không còn.');
    return done;
  }
  for (const n of j.files) {
    try { fs.unlinkSync(path.join(destDir, n)); done.push('xóa tệp đích cũ ' + n); }
    catch (e) { if (e.code !== 'ENOENT') { log('WARN', 'Không xóa được tệp đích cũ ' + n + ': ' + e.message); return done; } }
  }
  fs.unlinkSync(f);
  return done;
}

function recoverInterruptedLocked(destDir, log, userDir) {
  const done = recoverReplaceJournal(destDir, log, userDir);
  try { done.push(...donThayDaCommit(destDir, log)); } catch (e) { log('WARN', 'Dọn tệp đích cũ lỗi: ' + e.message); }
  let names = []; try { names = fs.readdirSync(destDir); } catch (e) { return done; }
  const dest = path.join(destDir, Settings.DB_NAME);
  /* Chỉ khôi phục khi file chính vắng mặt, và khôi phục theo bộ cùng dấu thời gian: -wal/-shm cũ trước, file chính sau cùng (máy tắt giữa chừng
   * thì file chính .thay- vẫn còn nên lần sau làm tiếp). Không bao giờ đặt -wal/-shm cũ cạnh một file chính khác (bản mới đã công bố):
   * SQLite sẽ áp WAL cũ lên trang của bản mới. */
  for (const n of names) {
    const m = /^hakqn\.sqlite\.thay-(.+)$/.exec(n);
    if (!m || fs.existsSync(dest)) continue;
    try {
      for (const x of ['-wal', '-shm']) {
        const phu = path.join(destDir, Settings.DB_NAME + x + '.thay-' + m[1]);
        if (names.includes(path.basename(phu)) && !fs.existsSync(dest + x)) { fs.renameSync(phu, dest + x); done.push('khôi phục ' + path.basename(phu)); }
      }
      fs.renameSync(path.join(destDir, n), dest); done.push('khôi phục ' + n); log('WARN', 'Khôi phục file đích bị đổi tên dở: ' + n);
    } catch (e) { /* để lần sau */ }
  }
  for (const n of names) {
    // gồm cả -wal/-shm/-journal của file staging và journal tạm (.start-) chưa kịp công bố; chỉ tới đây khi không còn journal thật (đã xử lý ở trên)
    if (/^hakqn\.sqlite\.(?:tmp-\d+-\d+(?:-wal|-shm|-journal)?|replace-stage-[a-f0-9]+(?:-wal|-shm|-journal)?|hakreplace-journal\.start-[a-f0-9]{16})$/.test(n)) { try { fs.unlinkSync(path.join(destDir, n)); done.push('xóa tạm ' + n); } catch (e) { /* bỏ qua */ } }
  }
  return done;
}

/* o = {srcDb, srcFile, destDir, choice: 'copy'|'use'|'overwrite'|undefined, backupDir, supportedVersion,
 *      openNew(file) -> Store (đã mở), commitConfig() (ném lỗi nếu không lưu được), hooks: {step(name)}, log, now}
 * Trả {ok, choice, newStore, backupFile, replacedKept}. Ném RelocError (đã hoàn tác) khi lỗi. */
async function relocate(o) {
  const log = o.log || (() => {}), step = name => { if (o.hooks && o.hooks.step) return o.hooks.step(name); };
  const dest = path.join(o.destDir, Settings.DB_NAME), stamp = stampOf((o.now || (() => new Date()))());
  const undo = [];            // các bước hoàn tác, chạy ngược
  let newStore = null, destLease = null;
  let committed = false;
  const Lease = require('./database-lease');
  const rollback = () => {
    try {
      if (newStore) { newStore.close(); newStore = null; }
      for (const f of undo.reverse()) f();
    } catch (e) {
      log('ERROR', 'Hoàn tác lỗi: ' + e.message);
      return false;
    }
    undo.length = 0;
    return true;
  };
  try {
    Settings.checkFolder(o.destDir);
    if (same(dest, o.srcFile)) throw new RelocError('SAME', 'Đó đang là cơ sở dữ liệu hiện tại.');
    try { destLease = Lease.acquire(dest); } catch(e) { if(e.code==='DATABASE_IN_USE') throw new RelocError('IN_USE',e.message); throw e; }
    for (const s of recoverInterruptedLocked(o.destDir, log)) log('INFO', 'Dọn lần đổi trước: ' + s);
    const exists = fs.existsSync(dest);
    const sourceBinding = CT.docTuDb(o.srcDb);
    if (exists && sourceBinding.marker) assertSameBinding(sourceBinding, CT.docDuLieu(dest));
    else if (exists) {
      // Reject a bound target even if the source has no binding; let existing inspection handle unreadable legacy targets.
      let targetBinding;
      try { targetBinding = CT.docDuLieu(dest); } catch (_) {}
      if (targetBinding?.marker) assertSameBinding(sourceBinding,targetBinding);
    }
    let choice = o.choice;
    if (exists && !choice) throw new RelocError('NEED_CHOICE', 'Thư mục đích đã có cơ sở dữ liệu.');
    if (!exists) { if (choice === 'use') throw new RelocError('MISSING', 'Thư mục đích chưa có ' + Settings.DB_NAME + ' để dùng.'); choice = 'copy'; }
    const srcBytes = sizeWithWal(o.srcFile), destBytes = exists ? sizeWithWal(dest) : 0;

    /* ---- Dùng dữ liệu có sẵn ---- */
    if (choice === 'use') {
      const insp = inspect(dest, o.supportedVersion);
      if (!insp.ok) throw new RelocError(insp.code || 'INVALID', 'Không thể dùng cơ sở dữ liệu trong thư mục đó: ' + insp.error, {inspect: insp});
      // nâng cấp cấu trúc (nếu bản cũ hơn) sẽ tạo bản chụp trước khi nâng cấp: cần chỗ ở thư mục sao lưu
      if (insp.version < o.supportedVersion && o.backupDir) { fs.mkdirSync(o.backupDir, {recursive: true}); Settings.checkFree(o.backupDir, destBytes, null, 'Ổ chứa bản sao lưu'); }
    } else {
      /* ---- Dung lượng theo thao tác thực tế: file tạm ở đích (kích thước nguồn); với ghi đè còn bản dự phòng ở thư mục sao lưu ---- */
      const needDest = srcBytes, needBackup = choice === 'overwrite' ? destBytes : 0;
      if (needBackup) fs.mkdirSync(o.backupDir, {recursive: true});
      if (needBackup && devOf(o.backupDir) === devOf(o.destDir)) Settings.checkFree(o.destDir, needDest + needBackup, null, 'Ổ đích (cũng chứa bản dự phòng)');
      else { Settings.checkFree(o.destDir, needDest, null, 'Ổ đích'); if (needBackup) Settings.checkFree(o.backupDir, needBackup, null, 'Ổ chứa bản sao lưu'); }
    }

    /* ---- Ghi đè: bản dự phòng nhất quán của đích (gồm cả WAL) trước khi động vào ---- */
    let backupFile = null;
    if (choice === 'overwrite') {
      const insp = inspect(dest);
      if (!insp.isSqlite || insp.code === 'NOT_SQLITE' || insp.code === 'CORRUPT' || insp.code === 'IO')
        throw new RelocError('DEST_UNUSABLE', 'Không thể ghi đè một cách an toàn vì không tạo được bản dự phòng đọc được của file đích: ' + insp.error + ' Hãy di chuyển hoặc xóa file này thủ công rồi thử lại, hoặc chọn thư mục khác.', {inspect: insp});
      if (!insp.isHakqn) throw new RelocError('NOT_HAKQN', 'File ' + Settings.DB_NAME + ' ở thư mục đích không phải cơ sở dữ liệu HAKQN nên không ghi đè. ' + insp.error, {inspect: insp});
      let t;
      try { t = openExclusive(dest); }
      catch (e) { throw new RelocError('IN_USE', 'Cơ sở dữ liệu ở thư mục đích đang được chương trình hoặc tiến trình khác sử dụng nên không thể thay thế an toàn (' + (e.code || e.message) + '). Hãy đóng chương trình đang dùng nó rồi thử lại.'); }
      try {
        fs.mkdirSync(o.backupDir, {recursive: true});
        backupFile = unique(o.backupDir, 'truoc-ghi-de-' + stamp, '.sqlite');
        undo.push(() => { try { fs.unlinkSync(backupFile); } catch (e) { /* có thể chưa tạo */ } });
        const fpDest = fingerprint(t);
        await t.backup(backupFile);
        const bi = inspect(backupFile, undefined, {cleanSidecars: true});
        if (!bi.ok && bi.code !== 'NEWER_VERSION') throw new RelocError('BACKUP_FAILED', 'Bản dự phòng của file đích không đọc được (' + bi.error + '); chưa thay đổi gì.');
        if (JSON.stringify(bi.counts) !== JSON.stringify(fpDest.counts) || bi.version !== fpDest.version) throw new RelocError('BACKUP_FAILED', 'Bản dự phòng của file đích không khớp nội dung gốc; chưa thay đổi gì.');
        undo.pop();   // bản dự phòng đã kiểm tra: giữ lại kể cả khi các bước sau lỗi
      } catch (e) { if (e instanceof RelocError) throw e; throw new RelocError('BACKUP_FAILED', 'Không tạo được bản dự phòng của file đích: ' + Settings.describeError(e, backupFile) + '. Chưa thay đổi gì.'); }
      finally { try { t.close(); } catch (e) { /* bỏ qua */ } }
      await step('after-backup');
    }

    /* ---- Bản sao nguồn vào file tạm trong thư mục đích, kiểm tra trước khi dùng ---- */
    if (choice === 'copy' || choice === 'overwrite') {
      const tmp = dest + '.tmp-' + process.pid + '-' + Date.now();
      undo.push(() => { for (const x of ['', '-wal', '-shm', '-journal']) try { fs.unlinkSync(tmp + x); } catch (e) { /* không có */ } });
      const fpSrc = fingerprint(o.srcDb);
      await o.srcDb.backup(tmp);
      await step('after-tmp');
      const ti = inspect(tmp, o.supportedVersion, {cleanSidecars: true});
      if (!ti.ok) throw new RelocError('COPY_INVALID', 'Bản sao dữ liệu ở thư mục đích không qua kiểm tra (' + ti.error + '); dữ liệu cũ không bị ảnh hưởng.');
      if (JSON.stringify(ti.counts) !== JSON.stringify(fpSrc.counts) || ti.version !== fpSrc.version) throw new RelocError('COPY_INVALID', 'Bản sao không khớp số bản ghi với dữ liệu đang dùng; dữ liệu cũ không bị ảnh hưởng.');
      assertSameBinding(sourceBinding, CT.docDuLieu(tmp));
      cleanSidecars(tmp);
      if (exists && sourceBinding.marker) assertSameBinding(sourceBinding, CT.docDuLieu(dest));
      // thay file đích (nếu có) bằng bản đã kiểm tra: đổi tên file cũ sang tên tạm để hoàn tác được
      const replaced = [];
      let published = false;
      // Đăng ký hoàn tác trước lần đổi tên đầu tiên để xử lý khi chỉ đổi được một phần.
      undo.push(() => {
        if (published) {
          for (const x of ['', '-wal', '-shm']) {
            try { fs.unlinkSync(dest + x); } catch (e) { if (e.code !== 'ENOENT') throw e; }
          }
        }
        for (const [f, r] of replaced.slice().reverse()) fs.renameSync(r, f);
      });
      if (exists) {
        for (const x of ['', '-wal', '-shm']) {
          const f = dest + x; if (!fs.existsSync(f)) continue;
          const r = f + '.thay-' + stamp; fs.renameSync(f, r); replaced.push([f, r]);
          await step('after-retire' + (x || '-main'));
        }
        await step('after-replace-old');
      }
      fs.renameSync(tmp, dest);
      published = true;
      await step('after-replace');
      o._replaced = replaced;
    }

    /* ---- Mở và dùng thử cơ sở dữ liệu mới, rồi mới lưu đường dẫn ---- */
    try {
      assertSameBinding(sourceBinding, CT.docDuLieu(dest));
      newStore = Lease.handoff(destLease, () => o.openNew(dest));
      newStore.load();   // đọc thử
      const ic = newStore.db.pragma('integrity_check').map(r => r.integrity_check);
      if (!(ic.length === 1 && ic[0] === 'ok')) throw new Error('kiểm tra toàn vẹn sau khi mở: ' + ic.join('; '));
    } catch (e) { throw new RelocError('OPEN_FAILED', 'Không mở được cơ sở dữ liệu mới: ' + (e.message || e) + '. Vẫn dùng vị trí cũ.'); }
    await step('after-open');
    try { await step('commit'); o.commitConfig(); }
    catch (e) { throw new RelocError('CONFIG_FAILED', 'Không lưu được cấu hình đường dẫn mới: ' + (e.message || e) + '. Vẫn dùng vị trí cũ, dữ liệu ở đích được giữ nguyên.'); }
    committed = true;
    if ((o._replaced || []).length) {
      try { ghiPhieuDonThay(o.destDir, o._replaced, backupFile); }
      catch (e) { log('WARN', 'Không ghi được phiếu dọn tệp đích cũ: ' + e.message); }
    }
    try { await step('after-commit'); }
    catch (e) {
      if (e.simulateCrash) throw e;
      log('WARN', 'Đã lưu cấu hình. Kiểm tra sau commit báo lỗi: ' + e.message);
    }
    // thành công: bản dự phòng đã kiểm tra, xóa các file đích cũ đã đổi tên tạm
    let kept = [];
    for (const [, r] of (o._replaced || [])) { try { fs.unlinkSync(r); } catch (e) { if (e.code !== 'ENOENT') kept.push(r); } }
    if (!kept.length && (o._replaced || []).length) { try { fs.unlinkSync(path.join(o.destDir, DON_THAY)); } catch (e) { /* chưa ghi được phiếu */ } }
    undo.length = 0;
    return {ok: true, choice, newStore, backupFile, replacedKept: kept};
  } catch (e) {
    let rolledBack = false;
    if (!committed && !e.simulateCrash) rolledBack = rollback();
    else { if (newStore) { try { newStore.db.close(); } catch (er) { /* bỏ qua */ } } }   // giả lập app bị đóng đột ngột: không hoàn tác
    if (e instanceof RelocError) { e.rolledBack = rolledBack; throw e; }
    const re = new RelocError('FAILED', 'Đổi thư mục dữ liệu không hoàn tất: ' + (e.message || e), {rolledBack});
    throw re;
  } finally { if(destLease) destLease.release(); }
}

/* Thay thế file SQLite vật lý theo giao dịch: PRECHECK -> STAGE -> VERIFY -> SNAPSHOT -> COMMIT -> POSTCHECK -> CLEANUP/ROLLBACK.
 * Phân biệt với restore dữ liệu nghiệp vụ (applyImport): hàm này thay thế file vật lý, đóng Store trước cutover,
 * đồng bộ Registry (nếu đổi databaseId hợp lệ có xác thực) và mở lại Store. */
async function replaceDatabase(o) {
  const crypto = require('node:crypto');
  const Lease = require('./database-lease');
  const Manifest = require('./backup-manifest');
  const CompanyJournal = require('./company-journal');
  const DsCongTy = require('./congty-ds');
  regularFile(o.targetFile);
  o = {...o, targetFile: Lease.canonical(o.targetFile)};
  if (path.basename(o.targetFile) !== Settings.DB_NAME) throw new RelocError('INVALID_TARGET', 'Tên SQLite đích không hợp lệ.');
  const log = o.log || (() => {});
  const step = name => { if (o.hooks && o.hooks.step) return o.hooks.step(name); };
  const nowFn = o.now || (() => new Date());
  const stamp = stampOf(nowFn());
  const token = crypto.randomBytes(8).toString('hex');
  const destDir = path.dirname(o.targetFile);
  const stageFile = o.targetFile + '.replace-stage-' + token;
  const journalFile = o.targetFile + '.hakreplace-journal';
  const syncFile = f => { const fd = fs.openSync(f, 'r+'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } };
  const syncDir = d => { if (process.platform === 'win32') return; const fd = fs.openSync(d, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } };

  let lease = null, newStore = null, committed = false, companyJournalOpen = false, journalOwned = false;
  let companyJournalSha256 = null;
  const retired = [];
  let published = false;
  const cleanupTemp = () => {
    for (const x of REPLACE_SUFFIXES) { try { fs.unlinkSync(stageFile + x); } catch (_) {} }
    for (const phase of ['start','done']) { try { fs.unlinkSync(journalFile + '.' + phase + '-' + token); } catch (_) {} }
  };
  const rollback = () => {
    let ok = true;
    try {
      if (newStore) { try { newStore.close(); } catch (_) {} newStore = null; }
      if (published) {
        for (const x of REPLACE_SUFFIXES) {
          try { fs.unlinkSync(o.targetFile + x); } catch (e) { if (e.code !== 'ENOENT') throw e; }
        }
      }
      for (const [orig, ret] of retired.slice().reverse()) {
        if (fs.existsSync(ret)) fs.renameSync(ret, orig);
      }
      if (companyJournalOpen && o.userDir) {
        const owned = path.join(o.userDir, CompanyJournal.FILE);
        if (!companyJournalSha256 || !regularFile(owned) || Manifest.digest(owned).sha256 !== companyJournalSha256) {
          throw new RelocError('REPLACE_RECOVERY_REQUIRED', 'Không xác minh được quyền sở hữu nhật ký Registry.');
        }
        CompanyJournal.rollback(o.userDir,{databaseReplacement:true});
        companyJournalOpen = false;
      }
      cleanupTemp();
      if (journalOwned) fs.unlinkSync(journalFile);
    } catch (e) {
      ok = false;
      log('ERROR', 'Rollback thay thế database lỗi: ' + e.message);
    }
    return ok;
  };

  try {
    // 1. PRECHECK
    Settings.checkFolder(destDir);
    if (!o.sourceFile || !regularFile(o.sourceFile)) throw new RelocError('MISSING_SOURCE', 'File nguồn thay thế không tồn tại.');
    if (Lease.canonical(o.sourceFile) === o.targetFile) throw new RelocError('SAME', 'File nguồn trùng với database đích.');
    if (o.requireExistingTarget && !fs.existsSync(o.targetFile)) throw new RelocError('MISSING_TARGET', 'Database đích không tồn tại; không tạo database trắng.');
    if (o.targetStore && o.targetStore.writerLease?.target !== o.targetFile) throw new RelocError('INVALID_TARGET', 'SQLite đích không khớp khóa writer.');
    if (fs.existsSync(Manifest.journal(o.sourceFile))) throw new RelocError('SOURCE_BUSY', 'Bản sao lưu nguồn còn journal dang dở.');
    const assertNoSourceJournal = () => {
      for (const suffix of ['-wal', '-journal']) {
        const marker = regularFile(o.sourceFile + suffix);
        if (marker?.size > 0) throw new RelocError('SOURCE_WAL', 'File nguồn còn nhật ký SQLite chưa checkpoint.');
      }
    };
    assertNoSourceJournal();

    const srcInsp = inspect(o.sourceFile, o.supportedVersion, {cleanSidecars: false});
    if (!srcInsp.ok) throw new RelocError(srcInsp.code || 'INVALID_SOURCE', 'File nguồn không hợp lệ: ' + srcInsp.error);
    const srcBinding = CT.docDuLieu(o.sourceFile);
    if (!srcBinding.marker || srcBinding.productId !== 'com.hakgroup.hakqn' || !srcBinding.databaseId) {
      throw new RelocError('UNBOUND_SOURCE', 'File nguồn thiếu định danh MST/Product/databaseId hợp lệ.');
    }
    const srcManifest = Manifest.verify(o.sourceFile, srcBinding);
    if (!srcManifest && o.requireManifest !== false) throw new RelocError('MISSING_MANIFEST', 'File nguồn thiếu manifest đã xác minh.');
    if (o.expectedSourceSha256 !== undefined && (!REPLACE_HASH.test(o.expectedSourceSha256) ||
        srcManifest?.files[0]?.sha256 !== o.expectedSourceSha256)) {
      throw new RelocError('SOURCE_CHANGED', 'SHA-256 nguồn khác bản sao lưu được xác nhận.');
    }
    if (srcManifest && srcManifest.schemaVersion !== srcInsp.version) throw new RelocError('SCHEMA_MISMATCH', 'Schema trong manifest không khớp SQLite nguồn.');

    let targetBinding = null, databaseIdChanged = false;
    // Đánh giá lại khi đích thay đổi (sau recovery giao dịch dở): binding tính trước recovery có thể là DB nửa chừng của giao dịch trước.
    const evalTarget = () => {
      targetBinding = o.targetStore ? CT.docTuDb(o.targetStore.db) : (fs.existsSync(o.targetFile) ? CT.docDuLieu(o.targetFile) : null);
      databaseIdChanged = false;
      if (targetBinding?.marker) {
        if (targetBinding.marker !== srcBinding.marker) throw new RelocError('MST_MISMATCH', 'Không được thay đổi MST của dữ liệu.');
        if (targetBinding.productId && targetBinding.productId !== srcBinding.productId) throw new RelocError('PRODUCT_MISMATCH', 'Product ID nguồn và đích không khớp.');
        if (targetBinding.databaseId && targetBinding.databaseId !== srcBinding.databaseId) {
          if (o.allowDatabaseIdChange !== true || o.authorized !== true || !o.userDir || !o.mst || CT.chuanMst(o.mst) !== targetBinding.marker) {
            throw new RelocError('DB_ID_MISMATCH', 'Thay đổi databaseId yêu cầu quy trình được xác thực và hợp đồng Registry.');
          }
          databaseIdChanged = true;
        }
      }
    };
    evalTarget();

    lease = o.targetStore
      ? Lease.handoff(o.targetStore.writerLease, () => Lease.acquire(o.targetFile))
      : Lease.acquire(o.targetFile);

    const recovered = recoverInterruptedLocked(destDir, log, o.userDir);
    for (const s of recovered) log('INFO', 'Dọn giao dịch trước: ' + s);
    if (recovered.length) evalTarget();
    const needSpace = sizeWithWal(o.sourceFile) + (fs.existsSync(o.targetFile) ? sizeWithWal(o.targetFile) : 0);
    Settings.checkFree(destDir, needSpace, null, 'Ổ đích');
    if (o.backupDir) { fs.mkdirSync(o.backupDir, {recursive: true}); Settings.checkFree(o.backupDir, needSpace, null, 'Ổ sao lưu'); }
    await step('precheck');

    // 2. STAGE
    assertNoSourceJournal();
    fs.copyFileSync(o.sourceFile, stageFile, fs.constants.COPYFILE_EXCL);
    syncFile(stageFile);
    await step('stage');
    assertNoSourceJournal();
    const srcDig = Manifest.digest(o.sourceFile), stageDig = Manifest.digest(stageFile);
    const expected = srcManifest?.files[0] || srcDig;
    if (srcDig.size !== stageDig.size || srcDig.sha256 !== stageDig.sha256 ||
        expected.size !== stageDig.size || expected.sha256 !== stageDig.sha256) {
      throw new RelocError('STAGE_HASH_MISMATCH', 'File staging không khớp bản sao lưu đã xác minh.');
    }
    const stageInsp = inspect(stageFile, o.supportedVersion, {cleanSidecars: true});
    if (!stageInsp.ok) throw new RelocError(stageInsp.code || 'STAGE_INVALID', 'File staging không qua kiểm tra: ' + stageInsp.error);
    const stageBinding = CT.docDuLieu(stageFile);
    if (stageBinding.marker !== srcBinding.marker || stageBinding.productId !== srcBinding.productId || stageBinding.databaseId !== srcBinding.databaseId) {
      throw new RelocError('STAGE_BINDING_MISMATCH', 'Định danh file staging thay đổi.');
    }
    cleanSidecars(stageFile);

    // 3. VERIFY
    if (o.targetStore) {
      const [cp] = o.targetStore.db.pragma('wal_checkpoint(TRUNCATE)');
      if (cp && cp.busy) throw new RelocError('WAL_BUSY', 'SQLite đích đang bận checkpoint WAL.');
    }
    await step('verify');

    // 4. SNAPSHOT (nguồn + đích)
    let destBackup = null, srcBackup = null;
    if (o.backupDir) {
      fs.mkdirSync(o.backupDir, {recursive: true});
      const pkgVer = require('../package.json').version;
      if (fs.existsSync(o.targetFile)) {
        destBackup = unique(o.backupDir, 'truoc-thay-the-' + stamp, '.sqlite');
        const tmpDestBk = destBackup + '.tmp-' + process.pid;
        try {
          if (o.targetStore) { await o.targetStore.db.backup(tmpDestBk); }
          else { const t = openExclusive(o.targetFile); try { await t.backup(tmpDestBk); } finally { t.close(); } }
          const dbi = inspect(tmpDestBk, undefined, {cleanSidecars: true});
          if (!dbi.ok && dbi.code !== 'NEWER_VERSION') throw new Error('Snapshot đích không hợp lệ: ' + dbi.error);
          cleanSidecars(tmpDestBk);
          const dbBind = CT.docDuLieu(tmpDestBk);
          const dDoc = dbBind.databaseId ? Manifest.create(tmpDestBk, dbBind, dbi.version, nowFn().toISOString(), pkgVer, 'safety') : null;
          cleanSidecars(tmpDestBk);   // CT.docDuLieu mở lại chỉ-đọc nên có thể tạo lại -wal/-shm rỗng: dọn trước khi đổi tên để không bỏ mồ côi cạnh bản sao lưu
          Manifest.publish(tmpDestBk, destBackup, dDoc, {replace: false});
        } catch (e) { try { fs.unlinkSync(tmpDestBk); } catch (_) {} cleanSidecars(tmpDestBk); throw new RelocError('SNAPSHOT_DEST_FAILED', e.message); }
      }
      srcBackup = unique(o.backupDir, 'nguon-thay-the-' + stamp, '.sqlite');
      const tmpSrcBk = srcBackup + '.tmp-' + process.pid;
      try {
        fs.copyFileSync(stageFile, tmpSrcBk, fs.constants.COPYFILE_EXCL);
        syncFile(tmpSrcBk);
        const sDoc = Manifest.create(tmpSrcBk, stageBinding, stageInsp.version, nowFn().toISOString(), pkgVer, 'safety');
        Manifest.publish(tmpSrcBk, srcBackup, sDoc, {replace: false});
      } catch (e) { try { fs.unlinkSync(tmpSrcBk); } catch (_) {} throw new RelocError('SNAPSHOT_SRC_FAILED', e.message); }
    }
    await step('snapshot');
    await step('before-journal');

    if (o.validate) o.validate();
    const oldSha256 = regularFile(o.targetFile) ? Manifest.digest(o.targetFile).sha256 : null;
    const retiredNames = REPLACE_SUFFIXES
      .filter(suffix => regularFile(o.targetFile + suffix))
      .map(suffix => path.basename(o.targetFile + suffix) + '.thay-' + token);
    const registryJournal = databaseIdChanged
      ? CompanyJournal.prepare(o.userDir,o.mst,{databaseReplacement:true})
      : null;
    companyJournalSha256 = registryJournal?.sha256 ?? null;
    const journal = {
      v: 2, token, target: path.basename(o.targetFile), stage: path.basename(stageFile),
      stageSha256: stageDig.sha256, oldSha256, retired: retiredNames,
      oldDatabaseId: targetBinding?.databaseId || null, newDatabaseId: srcBinding.databaseId,
      databaseIdChanged, companyJournalSha256, mst: srcBinding.marker, committed: false
    };
    // Publish the SQLite anchor first. Without a Registry journal yet, startup
    // can verify the original Registry UUID and discard the uncommitted stage.
    const pendingJournal = journalFile + '.start-' + token;
    const jFd = fs.openSync(pendingJournal, 'wx', 0o600);
    try {
      fs.writeFileSync(jFd, replaceJournalBytes(journal));
      fs.fsyncSync(jFd);
    } finally { fs.closeSync(jFd); }
    if (regularFile(journalFile)) throw new RelocError('REPLACE_RECOVERY_REQUIRED', 'Đã có nhật ký thay thế database.');
    fs.renameSync(pendingJournal,journalFile);
    journalOwned = true;
    syncDir(destDir);
    await step('before-registry-journal');
    if (registryJournal) {
      registryJournal.publish();
      companyJournalOpen = true;
    }
    await step('after-journal');

    // 5. COMMIT
    await step('before-close');
    if (o.validate) o.validate();
    if (o.targetStore) o.targetStore.close();
    if (oldSha256 !== null && Manifest.digest(o.targetFile).sha256 !== oldSha256) {
      throw new RelocError('TARGET_CHANGED', 'Database đích thay đổi sau khi ghi nhật ký.');
    }
    // Staging đã xác minh ở pha STAGE phải còn NGUYÊN BYTE ngay trước khi công bố: nếu bị sửa sau đó thì không được trở thành database chính.
    const stageNow = Manifest.digest(stageFile);
    if (stageNow.size !== stageDig.size || stageNow.sha256 !== stageDig.sha256) {
      throw new RelocError('STAGE_HASH_MISMATCH', 'File staging bị thay đổi sau khi xác minh; không công bố.');
    }

    for (const x of REPLACE_SUFFIXES) {
      const f = o.targetFile + x;
      if (!fs.existsSync(f)) continue;
      const r = f + '.thay-' + token;
      fs.renameSync(f, r);
      retired.push([f, r]);
      await step('after-retire' + (x || '-main'));
    }
    fs.renameSync(stageFile, o.targetFile);
    published = true;
    syncDir(destDir);
    await step('after-replace');

    if (databaseIdChanged && o.userDir) {
      const ds = DsCongTy.docDs(o.userDir);
      if (ds.loi || ds.hong) throw new RelocError('REGISTRY_UNREADABLE', 'Không đọc được Registry công ty.');
      const nextDs = DsCongTy.thayDatabaseId(ds, o.mst, targetBinding.databaseId, srcBinding.databaseId, {authorized: true});
      DsCongTy.ghiDs(o.userDir, nextDs);
      await step('after-registry');
    }

    // 6. POSTCHECK
    newStore = Lease.handoff(lease, () => o.openNew(o.targetFile));
    newStore.load();
    const ic = newStore.db.pragma('integrity_check').map(r => r.integrity_check);
    if (!(ic.length === 1 && ic[0] === 'ok')) throw new RelocError('POSTCHECK_CORRUPT', 'Hậu kiểm integrity_check thất bại: ' + ic.join('; '));
    const newBinding = CT.docTuDb(newStore.db);
    if (newBinding.marker !== srcBinding.marker || newBinding.productId !== srcBinding.productId || newBinding.databaseId !== srcBinding.databaseId) {
      throw new RelocError('POSTCHECK_BINDING', 'Hậu kiểm định danh database sau thay thế không khớp.');
    }
    const postFp = fingerprint(newStore.db);
    if (JSON.stringify(postFp.counts) !== JSON.stringify(stageInsp.counts)) {
      throw new RelocError('POSTCHECK_COUNTS', 'Hậu kiểm số lượng bản ghi nghiệp vụ không khớp.');
    }
    if (databaseIdChanged && o.userDir) {
      const regItem = DsCongTy.tim(DsCongTy.docDs(o.userDir), o.mst);
      if (!regItem || regItem.databaseId !== srcBinding.databaseId) throw new RelocError('POSTCHECK_REGISTRY', 'Registry chưa đồng bộ databaseId mới.');
    }
    await step('postcheck');

    // 7. CLEANUP
    await step('before-cleanup');
    const tmpJ = journalFile + '.done-' + token;
    fs.writeFileSync(tmpJ, replaceJournalBytes({...journal, committed: true}), {flag: 'wx', mode: 0o600});
    syncFile(tmpJ);
    fs.renameSync(tmpJ, journalFile);
    committed = true;
    syncDir(destDir);
    await step('after-commit');
    if (companyJournalOpen && o.userDir) {
      const reg = verifyRegistryRecovery(o.userDir, {...journal, committed: true}, destDir);
      if (reg) reg.commit(o.userDir,{databaseReplacement:true});
      companyJournalOpen = false;
    }
    for (const [, r] of retired) { if (regularFile(r)) fs.unlinkSync(r); }
    fs.unlinkSync(journalFile);
    syncDir(destDir);
    return {ok: true, newStore, destBackup, srcBackup, counts: stageInsp.counts, databaseIdChanged};
  } catch (e) {
    let rolledBack = false;
    if (!committed && !e.simulateCrash) rolledBack = rollback();
    else if (newStore) { try { newStore.close(); } catch (_) {} }
    if (e instanceof RelocError) { e.rolledBack = rolledBack; throw e; }
    throw new RelocError(e.code || 'REPLACE_FAILED', 'Thay thế database thất bại: ' + (e.message || e), {rolledBack});
  } finally {
    if (lease) lease.release();
  }
}

module.exports = {assertSameBinding, inspect, cleanSidecars, fingerprint, sameFp, openExclusive, relocate, replaceDatabase, recoverInterrupted, RelocError, REQUIRED_TABLES, DON_THAY};
