'use strict';
/* Lấp khoảng trống HAK_ACCEPTANCE_MATRIX: TC-11 (khôi phục TOÀN BỘ từ công ty MST khác), TC-12 (khôi phục thực từ product khác),
 * TC-19 (restore hết dung lượng). Mọi test khẳng định trực tiếp trên dữ liệu: SHA-256 file SQLite đích (sau checkpoint), SHA-256 registry (companies.json),
 * nội dung s.load(), danh sách file còn lại trong thư mục. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const Database = require('better-sqlite3');
const {Store, SCHEMA_VERSION} = require('../src/store');
const K = require('../src/khosaoluu');
const AB = require('../src/autobackup');
const CT = require('../src/congtygp');
const DM = require('../src/datamove');
const Manifest = require('../src/backup-manifest');
const DsCongTy = require('../src/congty-ds');
const CompanyJournal = require('../src/company-journal');

/* Dọn thư mục tạm của test: trên Windows tệp SQLite vừa đóng có thể còn bị giữ ngắn; thử lại và không để lỗi dọn dẹp làm hỏng test */
function rmq(p) { try { fs.rmSync(p, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}); } catch (_) { /* thư mục tạm, hệ điều hành sẽ dọn */ } }


const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const day = (y, m, d) => () => new Date(y, m - 1, d, 8, 0, 0);
const lo = (id, ma, kl) => ({id, info: {maRung: ma, tenRung: 'Rừng ' + ma, giayTo: []}, nc: [{stt: 1, ten: 'NGƯỜI ' + ma, cccd: '049000000011', vaiTro: 'Tổ trưởng'}], dx: [], pc: [{stt: 1, ngay: '05/01/2026', bienSo: '92C-00001', soPhieu: ma + '-1', kl}], exp: {}});
const duLieu = (tag, nOwners = 1) => ({v: 2, rs: Object.fromEntries(Array.from({length: nOwners}, (_, i) => {
  const id = tag + i; return [id, {id, info: {ma: 'CR' + tag + i, ten: 'CHỦ ' + tag + i, cccd: '04900000000' + i}, forests: {['f' + tag + i]: lo('f' + tag + i, 'R' + tag + i, 10 + i)}}];
}))});
const gp = (mst, ten) => CT.docCauHinh({TenCty: ten, DiaChi: 'Quảng Ninh', MST: mst});
/* Dịch vụ hiện trường: thư mục riêng, DB đích đã gắn MST, registry (companies.json) và thư mục sao lưu của đích */
function dich(t, {mst = '0400000001', tag = 'A'} = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tcrs-'));
  const userDir = path.join(root, 'ud'), dataDir = path.join(root, 'data'), bk = path.join(dataDir, 'bk');
  fs.mkdirSync(userDir); fs.mkdirSync(dataDir);
  const s = new Store(path.join(dataDir, 'hakqn.sqlite'), {backupDir: bk});
  s.save(duLieu(tag)); CT.ganVaoStore(s, gp(mst, 'Công ty ' + tag));
  const ds = DsCongTy.them(DsCongTy.docDs(userDir), {mst, ten: 'Công ty ' + tag, dataDir, databaseId: CT.docTuDb(s.db).databaseId});
  DsCongTy.ghiDs(userDir, ds);
  t.after(() => { try { s.close(); } catch (_) {} rmq(root); });
  const registry = path.join(userDir, DsCongTy.FILE);
  const flush = () => s.db.pragma('wal_checkpoint(TRUNCATE)');
  const state = () => { flush(); return {db: sha(s.file), registry: sha(registry), load: JSON.stringify(s.load()), dataFiles: fs.readdirSync(dataDir).sort(), bkFiles: fs.existsSync(bk) ? fs.readdirSync(bk).sort() : [], users: fs.readdirSync(userDir).sort()}; };
  return {root, userDir, dataDir, bk, s, registry, state};
}
/* Bản sao lưu hợp lệ (có manifest) của MỘT cơ sở dữ liệu khác, tạo bằng đường tự sao lưu thật */
async function banSao(t, {mst, tag, ten = 'Công ty khác', dir}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tcrs-src-'));
  t.after(() => rmq(d));
  const s = new Store(path.join(d, 'hakqn.sqlite'));
  try { s.save(duLieu(tag, 2)); CT.ganVaoStore(s, gp(mst, ten)); const r = await AB.daily(s, {dir: dir || path.join(d, 'bk'), now: day(2026, 11, 14)}); assert.ok(r.ok, r.error); return {file: r.file, binding: CT.docTuDb(s.db), data: s.load()}; }
  finally { s.close(); }
}

/* ============================== TC-11 ============================== */
test('TC-11 khôi phục TOÀN BỘ (khoiPhuc) từ bản sao lưu của công ty MST khác: từ chối, DB đích + registry không đổi byte', async t => {
  const d = dich(t, {mst: '0400000001', tag: 'A'});
  const src = await banSao(t, {mst: '0400000002', tag: 'B', ten: 'Công ty B'});
  assert.notEqual(src.binding.marker, CT.docTuDb(d.s.db).marker, 'tiền điều kiện: hai MST khác nhau');
  assert.ok(K.kiemTra(src.file, SCHEMA_VERSION).ok, 'bản của công ty B tự nó hoàn toàn hợp lệ (có manifest, qua kiểm tra toàn vẹn)');
  const before = d.state(), srcSha = sha(src.file);
  assert.throws(() => K.khoiPhuc(d.s, src.file, SCHEMA_VERSION), e => e.code === 'DB_ID_MISMATCH' && /không khớp/.test(e.message));
  assert.throws(() => K.prepareRecovery(d.s, src.file, SCHEMA_VERSION), /foreign-company/);
  const after = d.state();
  assert.equal(after.db, before.db, 'SHA-256 SQLite đích không đổi');
  assert.equal(after.registry, before.registry, 'SHA-256 registry không đổi');
  assert.equal(after.load, before.load, 'nội dung hồ sơ đích không đổi');
  assert.deepEqual(after.dataFiles, before.dataFiles); assert.deepEqual(after.bkFiles, before.bkFiles, 'không tạo bản truoc-khoi-phuc/file tạm nào');
  assert.deepEqual(after.users, before.users);
  assert.ok(!after.load.includes('CHỦ B'), 'không lọt dữ liệu của công ty B');
  assert.equal(sha(src.file), srcSha, 'bản sao lưu nguồn không bị đụng');
});

test('TC-11 commitRecovery với kế hoạch foreign-company giả mạo (không do prepareRecovery cấp): không ghi, DB đích + registry không đổi', async t => {
  const d = dich(t, {mst: '0400000001', tag: 'A'});
  const src = await banSao(t, {mst: '0400000002', tag: 'B'});
  const before = d.state();
  const forged = Object.freeze({kind: 'foreign-company', mst: '0400000002', sourceId: src.binding.databaseId, targetId: CT.docTuDb(d.s.db).databaseId, sha256: sha(src.file), counts: {}});
  assert.throws(() => K.commitRecovery(d.s, forged), /hết hạn/, 'plan không do prepareRecovery cấp thì không ghi');
  assert.throws(() => K.commitRecovery(d.s, {...forged}), /hết hạn/);
  const after = d.state();
  assert.equal(after.db, before.db); assert.equal(after.registry, before.registry); assert.equal(after.load, before.load);
  assert.deepEqual(after.bkFiles, before.bkFiles);
});

test('TC-11 khôi phục riêng chủ rừng/lô từ MST khác cũng không đổi byte DB đích (đối chiếu đường khoiPhuc toàn bộ)', async t => {
  const d = dich(t, {mst: '0400000001', tag: 'A'});
  const src = await banSao(t, {mst: '0400000002', tag: 'B'});
  const before = d.state();
  const ownerId = Object.keys(src.data.rs)[0], forestId = Object.keys(src.data.rs[ownerId].forests)[0];
  assert.throws(() => K.khoiPhucChuRong(d.s, src.file, ownerId, 'overwrite', SCHEMA_VERSION));
  assert.throws(() => K.khoiPhucLoRungTuBanSao(d.s, src.file, ownerId, forestId, 'overwrite', SCHEMA_VERSION));
  const after = d.state();
  assert.equal(after.db, before.db); assert.equal(after.registry, before.registry); assert.equal(after.load, before.load); assert.deepEqual(after.bkFiles, before.bkFiles);
});

/* ============================== TC-12 ============================== */
/* Bản nguồn CÙNG MST, CÙNG databaseId với đích, chỉ khác productId: chỉ productId là lý do từ chối */
async function banKhacProduct(t, d) {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tcrs-prod-'));
  t.after(() => rmq(r));
  const bind = CT.docTuDb(d.s.db);
  const s = new Store(path.join(r, 'hakqn.sqlite'));
  s.save(duLieu('P', 2)); CT.ganVaoStore(s, gp(bind.marker, 'Công ty P'));
  s.db.prepare('UPDATE meta SET value=? WHERE key=?').run(JSON.stringify({mst: bind.marker, ten: 'Công ty P', at: new Date().toISOString(), productId: 'other-app', databaseId: bind.databaseId}), 'lk:congTyGp');
  s.db.pragma('wal_checkpoint(TRUNCATE)'); s.close();
  const file = path.join(r, 'tu-dong-2026-11-14.sqlite');
  fs.copyFileSync(path.join(r, 'hakqn.sqlite'), file);
  return file;
}

test('TC-12 khoiPhuc từ bản sao lưu có productId khác: từ chối, DB đích + registry không đổi byte', async t => {
  const d = dich(t);
  const file = await banKhacProduct(t, d);
  assert.equal(new Database(file, {readonly: true}).prepare("SELECT json_extract(value,'$.productId') p FROM meta WHERE key='lk:congTyGp'").get().p, 'other-app');
  const before = d.state();
  assert.throws(() => K.khoiPhuc(d.s, file, SCHEMA_VERSION), /MST gốc trong dữ liệu bị hỏng/);
  assert.throws(() => K.prepareRecovery(d.s, file, SCHEMA_VERSION));
  const after = d.state();
  assert.equal(after.db, before.db); assert.equal(after.registry, before.registry); assert.equal(after.load, before.load);
  assert.deepEqual(after.bkFiles, before.bkFiles, 'không sinh bản truoc-khoi-phuc'); assert.deepEqual(after.dataFiles, before.dataFiles);
  assert.ok(!after.load.includes('CHỦ P'));
});

test('TC-12 khoiPhucChuRong và khoiPhucLoRungTuBanSao từ bản productId khác: từ chối, DB không đổi', async t => {
  const d = dich(t);
  const file = await banKhacProduct(t, d);
  const before = d.state();
  assert.throws(() => K.khoiPhucChuRong(d.s, file, 'P0', 'overwrite', SCHEMA_VERSION));
  assert.throws(() => K.khoiPhucLoRungTuBanSao(d.s, file, 'P0', 'fP0', 'overwrite', SCHEMA_VERSION));
  const after = d.state();
  assert.equal(after.db, before.db); assert.equal(after.registry, before.registry); assert.equal(after.load, before.load); assert.deepEqual(after.bkFiles, before.bkFiles);
});

test('TC-12 bản sao lưu hợp lệ nhưng manifest (sidecar) ghi productId khác: khoiPhuc từ chối, DB không đổi', async t => {
  const d = dich(t);
  const src = await banSao(t, {mst: '0400000001', tag: 'Q'});     // cùng MST, UUID khác, có manifest thật
  const sidecar = Manifest.sidecar(src.file);
  const doc = JSON.parse(fs.readFileSync(sidecar, 'utf8'));
  fs.writeFileSync(sidecar, JSON.stringify({...doc, productId: 'other-app'}));
  const before = d.state();
  assert.throws(() => K.khoiPhuc(d.s, src.file, SCHEMA_VERSION), /Manifest bản sao lưu không hợp lệ/);
  assert.throws(() => K.khoiPhucChuRong(d.s, src.file, Object.keys(src.data.rs)[0], 'overwrite', SCHEMA_VERSION));
  const after = d.state();
  assert.equal(after.db, before.db); assert.equal(after.registry, before.registry); assert.equal(after.load, before.load); assert.deepEqual(after.bkFiles, before.bkFiles);
});

/* ============================== TC-19 ============================== */
const enospc = () => Object.assign(new Error('ENOSPC: no space left on device, write'), {code: 'ENOSPC'});

/* Bản sao lưu hợp lệ (manifest thật) CÙNG MST và CÙNG databaseId với đích nhưng dữ liệu khác: đi hết nhánh khôi phục toàn bộ tới bước ghi. */
async function banCungUuid(t, d, tag, nOwners) {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tcrs-uuid-'));
  t.after(() => rmq(r));
  const bind = CT.docTuDb(d.s.db), copy = path.join(r, 'hakqn.sqlite');
  await d.s.db.backup(copy);
  const s2 = new Store(copy);
  try { s2.save(duLieu(tag, nOwners), {allowBulkDelete: true}); const snap = await AB.daily(s2, {dir: path.join(r, 'bk'), now: day(2026, 11, 14)}); assert.ok(snap.ok, snap.error); return snap.file; }
  finally { s2.close(); assert.equal(bind.databaseId, CT.docTuDb(d.s.db).databaseId); }
}
const ganFs = (name, fn) => { const real = fs[name]; fs[name] = fn(real); return () => { fs[name] = real; }; };

test('TC-19 restore hết dung lượng khi tạo bản truoc-khoi-phuc: DB gốc nguyên byte, không file tạm mồ côi, thử lại sau khi có chỗ thì thành công', async t => {
  const d = dich(t);
  const file = await banCungUuid(t, d, 'N', 3);
  assert.equal(CT.docDuLieu(file).databaseId, CT.docTuDb(d.s.db).databaseId, 'tiền điều kiện: cùng UUID, vào được bước ghi');
  const before = d.state();
  const undo = ganFs('copyFileSync', real => function (from, to, ...r) {
    if (/truoc-khoi-phuc-.*\.sqlite\.tmp-/.test(String(to))) { real.call(this, from, to, ...r); fs.truncateSync(to, 1024); throw enospc(); }   // đã ghi dở một phần rồi hết chỗ
    return real.call(this, from, to, ...r);
  });
  try { assert.throws(() => K.khoiPhuc(d.s, file, SCHEMA_VERSION), e => e.code === 'ENOSPC'); } finally { undo(); }
  const after = d.state();
  assert.equal(after.db, before.db, 'SHA-256 SQLite đích không đổi'); assert.equal(after.registry, before.registry); assert.equal(after.load, before.load);
  assert.deepEqual(after.bkFiles, before.bkFiles, 'không còn .tmp-* hay bản truoc-khoi-phuc dở dang'); assert.deepEqual(after.dataFiles.filter(n => n !== 'bk'), before.dataFiles.filter(n => n !== 'bk'));
  assert.deepEqual(d.s.db.pragma('integrity_check').map(r => r.integrity_check), ['ok']);
  const ok = K.khoiPhuc(d.s, file, SCHEMA_VERSION);   // có chỗ trở lại: khôi phục thành công và bản dự phòng hoàn chỉnh giữ dữ liệu cũ
  assert.equal(Object.keys(d.s.load().rs).length, 3);
  const cu = new Store(ok.backup); try { assert.equal(JSON.stringify(cu.load()), before.load); } finally { cu.close(); }
});

test('TC-19 restore hết dung lượng ngay lúc ghi (SQLITE_FULL qua max_page_count): giao dịch hoàn tác, dữ liệu đích nguyên vẹn, không bản dở dang', async t => {
  const d = dich(t);
  const file = await banCungUuid(t, d, 'F', 40);
  const before = d.state();
  const pages = d.s.db.pragma('page_count', {simple: true});
  d.s.db.pragma('max_page_count = ' + pages);   // đĩa "đầy": mọi thao tác làm DB lớn thêm đều thất bại
  try {
    assert.throws(() => K.khoiPhuc(d.s, file, SCHEMA_VERSION), /full|SQLITE_FULL/i);
  } finally { d.s.db.pragma('max_page_count = 1073741823'); }
  const after = d.state();
  assert.equal(after.load, before.load, 'nội dung hồ sơ đích không đổi');
  assert.equal(after.db, before.db, 'SHA-256 SQLite đích không đổi'); assert.equal(after.registry, before.registry);
  assert.deepEqual(d.s.db.pragma('integrity_check').map(r => r.integrity_check), ['ok']);
  assert.deepEqual(after.bkFiles.filter(n => /\.tmp-/.test(n)), [], 'không còn file tạm');
  for (const n of after.bkFiles.filter(n => /^truoc-khoi-phuc-.*\.sqlite$/.test(n))) {   // nếu bản dự phòng đã kịp hoàn tất thì phải là bản đầy đủ, dùng được
    const c = new Store(path.join(d.bk, n)); try { assert.equal(JSON.stringify(c.load()), before.load); } finally { c.close(); }
  }
  K.khoiPhuc(d.s, file, SCHEMA_VERSION);   // hết "đầy": khôi phục lại bình thường
  assert.equal(Object.keys(d.s.load().rs).length, 40);
});

test('TC-19 restore hết dung lượng khi chép bản sao lưu ra thư mục tạm (staging): không còn thư mục tạm, DB đích nguyên byte', async t => {
  const d = dich(t);
  const file = await banCungUuid(t, d, 'S', 3);
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tcrs-tmp-'));
  t.after(() => rmq(tmpRoot));
  const oldEnv = {TMPDIR: process.env.TMPDIR, TEMP: process.env.TEMP, TMP: process.env.TMP}; process.env.TMPDIR = process.env.TEMP = process.env.TMP = tmpRoot;   // Windows đọc TEMP/TMP, Linux đọc TMPDIR;   // os.tmpdir() của khosaoluu.docBanSqlite trỏ vào thư mục riêng để đếm chính xác
  const before = d.state();
  const undo = ganFs('copyFileSync', real => function (from, to, ...r) {
    if (String(to).startsWith(tmpRoot)) { real.call(this, from, to, ...r); fs.truncateSync(to, 512); throw enospc(); }
    return real.call(this, from, to, ...r);
  });
  try {
    assert.throws(() => K.khoiPhuc(d.s, file, SCHEMA_VERSION), e => e.code === 'ENOSPC');
    assert.throws(() => K.xemTruoc(d.s, file, SCHEMA_VERSION), e => e.code === 'ENOSPC');
    assert.deepEqual(fs.readdirSync(tmpRoot), [], 'thư mục staging được dọn dù chép dở');
  } finally { undo(); for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  const after = d.state();
  assert.equal(after.db, before.db); assert.equal(after.registry, before.registry); assert.equal(after.load, before.load); assert.deepEqual(after.bkFiles, before.bkFiles);
});

/* replaceDatabase (thay file SQLite vật lý từ bản sao lưu) với ENOSPC được tiêm tại từng pha, qua hook hooks.step có sẵn trong mã */
async function hienTruongReplace(t, {coDich = true} = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tcrs-rep-'));
  t.after(() => rmq(dir));
  const MST = '0123456789', userDir = path.join(dir, 'ud'), targetDir = path.join(dir, 'target'), backupDir = path.join(dir, 'bk');
  [userDir, targetDir, backupDir].forEach(x => fs.mkdirSync(x));
  const targetFile = path.join(targetDir, 'hakqn.sqlite'), sourceFile = path.join(dir, 'source.sqlite');
  const mk = (file, tag) => { const s = new Store(file); s.save(duLieu(tag)); CT.ganVaoStore(s, gp(MST, 'Công ty ' + tag)); const b = CT.docTuDb(s.db), v = s.db.pragma('user_version', {simple: true}); s.db.pragma('wal_checkpoint(TRUNCATE)'); s.close(); return {b, v}; };
  const oldB = coDich ? mk(targetFile, 'OLD').b : null, newI = mk(sourceFile, 'NEW');
  Manifest.write(sourceFile, newI.b, newI.v, new Date().toISOString(), '3.9.1', 'manual');
  if (oldB) DsCongTy.ghiDs(userDir, DsCongTy.them(DsCongTy.docDs(userDir), {mst: MST, ten: 'Cty', dataDir: targetDir, databaseId: oldB.databaseId}));
  const run = phase => DM.replaceDatabase({sourceFile, targetFile, backupDir, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f), userDir, mst: MST, allowDatabaseIdChange: true, authorized: true,
    hooks: {step: name => { if (name === phase.name) { const e = enospc(); if (phase.crash) e.simulateCrash = true; throw e; } }}});
  const snap = () => ({db: coDich ? sha(targetFile) : null, registry: fs.existsSync(path.join(userDir, DsCongTy.FILE)) ? sha(path.join(userDir, DsCongTy.FILE)) : null, targetDir: fs.readdirSync(targetDir).sort(), userDir: fs.readdirSync(userDir).sort(), source: sha(sourceFile)});
  return {dir, userDir, targetDir, targetFile, sourceFile, backupDir, oldB, newB: newI.b, run, snap, MST};
}
/* -wal/-shm và file khóa writer là phụ kiện hợp lệ của SQLite/lease, không phải file mồ côi */
const sach = list => list.filter(n => !/^hakqn\.sqlite(-wal|-shm|\.hak-writer-lock\.sqlite)$/.test(n));
const orphan = n => /\.replace-stage-|\.hakreplace-journal|\.thay-|\.tmp/.test(n);

for (const name of ['stage', 'snapshot', 'after-journal', 'before-close', 'postcheck']) {
  test('TC-19 replaceDatabase gặp ENOSPC tại pha ' + name + ': hoàn tác, DB gốc + registry nguyên byte, không file staging/journal mồ côi, không DB trắng', async t => {
    const h = await hienTruongReplace(t), before = h.snap();
    await assert.rejects(() => h.run({name}), e => e.code === 'ENOSPC' && e.rolledBack === true);
    const after = h.snap();
    assert.equal(after.db, before.db, 'SHA-256 SQLite đích không đổi'); assert.equal(after.registry, before.registry, 'SHA-256 registry không đổi');
    assert.deepEqual(sach(after.targetDir), ['hakqn.sqlite'], 'thư mục đích chỉ còn đúng DB gốc (không staging, journal, file .thay-*)');
    assert.deepEqual(after.userDir.filter(n => orphan(n) || n === CompanyJournal.FILE), [], 'journal Registry không còn dở dang');
    assert.equal(after.source, before.source, 'bản nguồn không bị đụng');
    assert.equal(CT.docDuLieu(h.targetFile).databaseId, h.oldB.databaseId);
    assert.equal(DsCongTy.tim(DsCongTy.docDs(h.userDir), h.MST).databaseId, h.oldB.databaseId, 'registry vẫn trỏ UUID cũ');
    const c = new Store(h.targetFile); try { assert.ok(c.load().rs.OLD0, 'dữ liệu gốc còn'); assert.ok(!c.load().rs.NEW0); } finally { c.close(); }
    assert.deepEqual(fs.readdirSync(h.backupDir).filter(n => /\.tmp/.test(n)), []);
  });
}

for (const name of ['after-journal', 'after-replace', 'after-registry']) {
  test('TC-19 replaceDatabase hết dung lượng kèm sập tiến trình tại ' + name + ': journal còn lại khôi phục được (idempotent), về đúng DB + registry gốc', async t => {
    const h = await hienTruongReplace(t), before = h.snap();
    await assert.rejects(() => h.run({name, crash: true}), e => e.code === 'ENOSPC');
    assert.ok(fs.existsSync(h.targetFile + '.hakreplace-journal'), 'journal giao dịch còn để khôi phục');
    DM.recoverInterrupted(h.targetDir, undefined, {userDir: h.userDir});
    DM.recoverInterrupted(h.targetDir, undefined, {userDir: h.userDir});   // lần hai: không lỗi, không đổi
    const after = h.snap();
    assert.equal(after.db, before.db, 'SHA-256 SQLite đích về đúng bản gốc'); assert.equal(after.registry, before.registry, 'SHA-256 registry về đúng bản gốc');
    assert.deepEqual(sach(after.targetDir), ['hakqn.sqlite']); assert.deepEqual(after.userDir.filter(n => orphan(n) || n === CompanyJournal.FILE), []);
    assert.equal(CT.docDuLieu(h.targetFile).databaseId, h.oldB.databaseId);
  });
}

test('TC-19 replaceDatabase ENOSPC khi đích chưa tồn tại: không tạo DB trắng và không để lại file nào trong thư mục đích', async t => {
  const h = await hienTruongReplace(t, {coDich: false});
  await assert.rejects(() => DM.replaceDatabase({sourceFile: h.sourceFile, targetFile: h.targetFile, backupDir: h.backupDir, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f), requireExistingTarget: false,
    hooks: {step: n => { if (n === 'stage') throw enospc(); }}}), e => e.code === 'ENOSPC');
  assert.deepEqual(sach(fs.readdirSync(h.targetDir)), [], 'thư mục đích trống: không có hakqn.sqlite trắng, staging hay journal');
  await assert.rejects(() => DM.replaceDatabase({sourceFile: h.sourceFile, targetFile: h.targetFile, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f), requireExistingTarget: true}), e => e.code === 'MISSING_TARGET');
  assert.deepEqual(sach(fs.readdirSync(h.targetDir)), []);
  assert.equal(fs.existsSync(h.targetFile), false, 'không tạo hakqn.sqlite trắng');
});
