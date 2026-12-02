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
function recoverInterrupted(destDir, log = () => {}) {
  const held = require('./database-lease').acquire(path.join(destDir, Settings.DB_NAME));
  try { return recoverInterruptedLocked(destDir, log); }
  finally { held.release(); }
}

function recoverReplaceJournal(destDir, log = () => {}) {
  const done = [];
  const dest = path.join(destDir, Settings.DB_NAME);
  const jFile = dest + '.hakreplace-journal';
  if (!fs.existsSync(jFile)) return done;
  let j;
  try {
    const raw = fs.readFileSync(jFile, 'utf8');
    j = JSON.parse(raw);
    if (!j || j.v !== 1 || typeof j.token !== 'string' || !/^[a-f0-9]{16}$/.test(j.token)) throw new Error('Journal thay thế database không hợp lệ.');
  } catch (e) {
    throw new RelocError('CORRUPT_JOURNAL', 'Journal thay thế database bị hỏng; không tự động phục hồi: ' + e.message);
  }
  const stageFile = path.join(destDir, j.stage || '');
  if (j.committed) {
    for (const rel of (j.retired || [])) {
      const rp = path.join(destDir, rel);
      if (fs.existsSync(rp)) { try { fs.unlinkSync(rp); done.push('xóa bản cũ ' + rel); } catch (_) {} }
    }
    if (j.stage && fs.existsSync(stageFile)) { try { fs.unlinkSync(stageFile); } catch (_) {} }
    fs.unlinkSync(jFile);
    done.push('hoàn tất dọn journal');
    return done;
  }
  // Not committed: restore retired files if dest is missing or matches stage, then remove stage & journal.
  const Manifest = require('./backup-manifest');
  const destExists = fs.existsSync(dest);
  const destIsStage = destExists && j.stageSha256 && (() => { try { return Manifest.digest(dest).sha256 === j.stageSha256; } catch (_) { return false; } })();
  if (destIsStage || !destExists) {
    if (destExists) {
      for (const x of ['', '-wal', '-shm']) { try { fs.unlinkSync(dest + x); } catch (_) {} }
    }
    for (const rel of (j.retired || []).slice().reverse()) {
      const rp = path.join(destDir, rel);
      const orig = path.join(destDir, rel.replace(/\.thay-[a-f0-9]+$/, ''));
      if (fs.existsSync(rp) && !fs.existsSync(orig)) {
        fs.renameSync(rp, orig);
        done.push('khôi phục ' + path.basename(orig));
      }
    }
  }
  if (j.userDir && fs.existsSync(path.join(j.userDir, require('./company-journal').FILE))) {
    require('./company-journal').rollback(j.userDir);
    done.push('hoàn tác registry');
  }
  if (j.stage && fs.existsSync(stageFile)) { try { fs.unlinkSync(stageFile); done.push('xóa staging'); } catch (_) {} }
  fs.unlinkSync(jFile);
  done.push('hoàn tất rollback thay thế database');
  log('WARN', 'Đã phục hồi giao dịch thay thế database bị gián đoạn.');
  return done;
}

function recoverInterruptedLocked(destDir, log) {
  const done = recoverReplaceJournal(destDir, log);
  let names = []; try { names = fs.readdirSync(destDir); } catch (e) { return done; }
  const dest = path.join(destDir, Settings.DB_NAME);
  for (const n of names) {
    const m = /^hakqn\.sqlite(-wal|-shm)?\.thay-(.+)$/.exec(n);
    if (m && !fs.existsSync(dest + (m[1] || ''))) { try { fs.renameSync(path.join(destDir, n), dest + (m[1] || '')); done.push('khôi phục ' + n); log('WARN', 'Khôi phục file đích bị đổi tên dở: ' + n); } catch (e) { /* để lần sau */ } }
  }
  for (const n of names) {
    if (/^hakqn\.sqlite\.(?:tmp-\d+-\d+|replace-stage-[a-f0-9]+)$/.test(n)) { try { fs.unlinkSync(path.join(destDir, n)); done.push('xóa tạm ' + n); } catch (e) { /* bỏ qua */ } }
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
    try { await step('after-commit'); }
    catch (e) {
      if (e.simulateCrash) throw e;
      log('WARN', 'Đã lưu cấu hình. Kiểm tra sau commit báo lỗi: ' + e.message);
    }
    // thành công: bản dự phòng đã kiểm tra, xóa các file đích cũ đã đổi tên tạm
    let kept = [];
    for (const [, r] of (o._replaced || [])) { try { fs.unlinkSync(r); } catch (e) { kept.push(r); } }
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

  let lease = null, newStore = null, committed = false, companyJournalOpen = false;
  const retired = [];
  let published = false;
  const cleanupTemp = () => {
    for (const x of ['', '-wal', '-shm', '-journal']) { try { fs.unlinkSync(stageFile + x); } catch (_) {} }
  };
  const rollback = () => {
    let ok = true;
    try {
      if (newStore) { try { newStore.close(); } catch (_) {} newStore = null; }
      if (published) {
        for (const x of ['', '-wal', '-shm']) {
          try { fs.unlinkSync(o.targetFile + x); } catch (e) { if (e.code !== 'ENOENT') throw e; }
        }
      }
      for (const [orig, ret] of retired.slice().reverse()) {
        if (fs.existsSync(ret)) fs.renameSync(ret, orig);
      }
      if (companyJournalOpen && o.userDir) { CompanyJournal.rollback(o.userDir); companyJournalOpen = false; }
      cleanupTemp();
      if (fs.existsSync(journalFile)) fs.unlinkSync(journalFile);
    } catch (e) {
      ok = false;
      log('ERROR', 'Rollback thay thế database lỗi: ' + e.message);
    }
    return ok;
  };

  try {
    // 1. PRECHECK
    Settings.checkFolder(destDir);
    if (!o.sourceFile || !fs.existsSync(o.sourceFile)) throw new RelocError('MISSING_SOURCE', 'File nguồn thay thế không tồn tại.');
    if (same(o.sourceFile, o.targetFile)) throw new RelocError('SAME', 'File nguồn trùng với database đích.');
    if (o.requireExistingTarget && !fs.existsSync(o.targetFile)) throw new RelocError('MISSING_TARGET', 'Database đích không tồn tại; không tạo database trắng.');
    if (fs.existsSync(Manifest.journal(o.sourceFile))) throw new RelocError('SOURCE_BUSY', 'Bản sao lưu nguồn còn journal dang dở.');
    try {
      const wal = fs.lstatSync(o.sourceFile + '-wal');
      if (!wal.isFile() || wal.size > 0) throw new RelocError('SOURCE_WAL', 'File nguồn còn WAL chưa checkpoint.');
    } catch (e) { if (e.code !== 'ENOENT') throw e; }

    const srcInsp = inspect(o.sourceFile, o.supportedVersion, {cleanSidecars: false});
    if (!srcInsp.ok) throw new RelocError(srcInsp.code || 'INVALID_SOURCE', 'File nguồn không hợp lệ: ' + srcInsp.error);
    const srcBinding = CT.docDuLieu(o.sourceFile);
    if (!srcBinding.marker || srcBinding.productId !== 'com.hakgroup.hakqn' || !srcBinding.databaseId) {
      throw new RelocError('UNBOUND_SOURCE', 'File nguồn thiếu định danh MST/Product/databaseId hợp lệ.');
    }
    const srcManifest = Manifest.verify(o.sourceFile, srcBinding);
    if (!srcManifest && o.requireManifest !== false) throw new RelocError('MISSING_MANIFEST', 'File nguồn thiếu manifest đã xác minh.');
    if (srcManifest && srcManifest.schemaVersion !== srcInsp.version) throw new RelocError('SCHEMA_MISMATCH', 'Schema trong manifest không khớp SQLite nguồn.');

    const targetBinding = o.targetStore ? CT.docTuDb(o.targetStore.db) : (fs.existsSync(o.targetFile) ? CT.docDuLieu(o.targetFile) : null);
    let databaseIdChanged = false;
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

    lease = o.targetStore
      ? Lease.handoff(o.targetStore.writerLease, () => Lease.acquire(o.targetFile))
      : Lease.acquire(o.targetFile);

    for (const s of recoverInterruptedLocked(destDir, log)) log('INFO', 'Dọn giao dịch trước: ' + s);
    const needSpace = sizeWithWal(o.sourceFile) + (fs.existsSync(o.targetFile) ? sizeWithWal(o.targetFile) : 0);
    Settings.checkFree(destDir, needSpace, null, 'Ổ đích');
    if (o.backupDir) { fs.mkdirSync(o.backupDir, {recursive: true}); Settings.checkFree(o.backupDir, needSpace, null, 'Ổ sao lưu'); }
    await step('precheck');

    // 2. STAGE
    fs.copyFileSync(o.sourceFile, stageFile, fs.constants.COPYFILE_EXCL);
    syncFile(stageFile);
    await step('stage');
    const srcDig = Manifest.digest(o.sourceFile), stageDig = Manifest.digest(stageFile);
    if (srcDig.size !== stageDig.size || srcDig.sha256 !== stageDig.sha256) throw new RelocError('STAGE_HASH_MISMATCH', 'File staging không khớp SHA-256 nguồn.');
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
          Manifest.publish(tmpDestBk, destBackup, dDoc, {replace: false});
        } catch (e) { try { fs.unlinkSync(tmpDestBk); } catch (_) {} throw new RelocError('SNAPSHOT_DEST_FAILED', e.message); }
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

    const retiredNames = [];
    for (const x of ['', '-wal', '-shm']) {
      if (fs.existsSync(o.targetFile + x)) retiredNames.push(path.basename(o.targetFile + x) + '.thay-' + token);
    }
    const jFd = fs.openSync(journalFile, 'wx', 0o600);
    try {
      fs.writeFileSync(jFd, JSON.stringify({
        v: 1, token, target: path.basename(o.targetFile), stage: path.basename(stageFile),
        stageSha256: stageDig.sha256, retired: retiredNames, destBackup, srcBackup,
        oldDatabaseId: targetBinding?.databaseId || null, newDatabaseId: srcBinding.databaseId,
        databaseIdChanged, userDir: databaseIdChanged ? o.userDir : null, mst: srcBinding.marker, committed: false
      }));
      fs.fsyncSync(jFd);
    } finally { fs.closeSync(jFd); }
    syncDir(destDir);
    if (databaseIdChanged && o.userDir) {
      CompanyJournal.begin(o.userDir, o.mst);
      companyJournalOpen = true;
    }
    await step('after-journal');

    // 5. COMMIT
    await step('before-close');
    if (o.targetStore) o.targetStore.close();

    for (const x of ['', '-wal', '-shm']) {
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
    committed = true;
    await step('before-cleanup');
    const tmpJ = journalFile + '.done-' + token;
    fs.writeFileSync(tmpJ, JSON.stringify({v: 1, token, stage: path.basename(stageFile), retired: retiredNames, committed: true}));
    syncFile(tmpJ);
    fs.renameSync(tmpJ, journalFile);
    if (companyJournalOpen && o.userDir) { CompanyJournal.commit(o.userDir); companyJournalOpen = false; }
    for (const [, r] of retired) { try { fs.unlinkSync(r); } catch (_) {} }
    try { fs.unlinkSync(journalFile); } catch (_) {}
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

module.exports = {assertSameBinding, inspect, cleanSidecars, fingerprint, sameFp, openExclusive, relocate, replaceDatabase, recoverInterrupted, RelocError, REQUIRED_TABLES};
