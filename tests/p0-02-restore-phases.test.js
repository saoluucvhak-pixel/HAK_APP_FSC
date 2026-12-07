'use strict';
/* P0-02: kiểm chứng luồng restore/backup/journal Preflight -> Staging -> Verify -> Commit -> Publish -> Cleanup
 * theo 15 kịch bản. Mọi test khẳng định TRẠNG THÁI CUỐI THẬT: SHA-256 SQLite đích/nguồn, SHA-256 registry,
 * danh sách tệp còn lại (không staging/journal/.thay mồ côi), databaseId trong DB và registry, bản sao lưu cũ nguyên byte.
 * Bảng ánh xạ kịch bản -> test: docs/P0-02-BANG-CHUNG.md (tên test bắt đầu bằng "S<n>"). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn, spawnSync} = require('node:child_process');
const {Store, SCHEMA_VERSION} = require('../src/store');
const DM = require('../src/datamove');
const Manifest = require('../src/backup-manifest');
const CT = require('../src/congtygp');
const DsCongTy = require('../src/congty-ds');
const CompanyJournal = require('../src/company-journal');
const K = require('../src/khosaoluu');
const Lease = require('../src/database-lease');

const MST = '0123456789', MST_B = '0987654321';
const gp = (mst, ten = 'Cty') => CT.docCauHinh({TenCty: ten, DiaChi: 'Quảng Ninh', MST: mst});
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const shaOrNull = f => fs.existsSync(f) ? sha(f) : null;
const rmq = p => { try { fs.rmSync(p, {recursive: true, force: true, maxRetries: 10, retryDelay: 100}); } catch (_) { /* tạm */ } };
const accessory = n => /^hakqn\.sqlite-(wal|shm)$/.test(n) || /^hakqn\.sqlite\.hak-writer-lock\.sqlite(-journal|-wal|-shm)?$/.test(n);
const leftovers = dir => fs.readdirSync(dir).filter(n => !accessory(n)).sort();

function seed(store, {owner, forest, ma, kl}) {
  store.save({v: 2, rs: {[owner]: {id: owner, info: {ten: 'Chủ ' + owner, ma: 'CR-' + owner, cccd: '001090000001'}, forests: {[forest]: {
    id: forest, info: {maRung: ma, tenRung: 'Rừng ' + ma, dienTich: 5.5}, doi: [], hdvc: [], nc: [], dx: [],
    pc: [{id: 'p1', soPhieu: 'PC-' + ma, klKg: kl, ngay: '05/01/2026'}], nhatKy: []}}}}});
}
/* Tạo DB đã gắn MST (+ dữ liệu), checkpoint WAL để SHA-256 file ổn định. */
function makeDb(file, {mst = MST, tag = 'OLD', kl = 1000, fromFile} = {}) {
  if (fromFile) fs.copyFileSync(fromFile, file);
  const s = new Store(file);
  if (!fromFile) CT.ganVaoStore(s, gp(mst));
  seed(s, {owner: 'o_' + tag, forest: 'f_' + tag, ma: tag, kl});
  const binding = CT.docTuDb(s.db), version = s.db.pragma('user_version', {simple: true});
  s.db.pragma('wal_checkpoint(TRUNCATE)'); s.close();
  for (const x of ['-wal', '-shm']) fs.rmSync(file + x, {force: true});
  return {binding, version};
}

/* Hiện trường: thư mục đích + registry + nguồn có manifest.
 * sameId=true: nguồn cùng databaseId với đích (khôi phục bản sao lưu của chính DB) -> không cần registry;
 * sameId=false: nguồn khác databaseId (đổi định danh có xác thực) -> đồng bộ registry + journal Registry. */
function hienTruong(t, {sameId = true, tag = 'dir'} = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-p002-' + tag + '-'));
  t.after(() => rmq(dir));
  const userDir = path.join(dir, 'ud'), targetDir = path.join(dir, 'target'), backupDir = path.join(dir, 'bk');
  [userDir, targetDir, backupDir].forEach(d => fs.mkdirSync(d));
  const targetFile = path.join(targetDir, 'hakqn.sqlite'), sourceFile = path.join(dir, 'source.sqlite');
  const oldB = makeDb(targetFile, {tag: 'OLD', kl: 1111}).binding;
  let newI;
  if (sameId) {
    // bản sao lưu của CHÍNH database: cùng databaseId, nội dung mới
    const tmp = path.join(dir, 'clone.sqlite'); fs.copyFileSync(targetFile, tmp);
    newI = makeDb(sourceFile, {tag: 'NEW', kl: 2222, fromFile: tmp}); fs.rmSync(tmp);
  } else newI = makeDb(sourceFile, {tag: 'NEW', kl: 2222});
  Manifest.write(sourceFile, newI.binding, newI.version, new Date().toISOString(), '3.9.1', 'manual');
  if (!sameId) {
    DsCongTy.ghiDs(userDir, DsCongTy.them(DsCongTy.docDs(userDir), {mst: MST, ten: 'Cty', dataDir: targetDir, databaseId: oldB.databaseId}));
  }
  const registryFile = path.join(userDir, DsCongTy.FILE);
  const opts = (extra = {}) => ({sourceFile, targetFile, backupDir, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f),
    ...(!sameId && {userDir, mst: MST, allowDatabaseIdChange: true, authorized: true}), ...extra});
  const snap = () => ({target: shaOrNull(targetFile), source: sha(sourceFile), sourceManifest: shaOrNull(Manifest.sidecar(sourceFile)),
    registry: shaOrNull(registryFile), targetDir: leftovers(targetDir), userDir: fs.readdirSync(userDir).sort(), backups: fs.readdirSync(backupDir).sort()});
  const crash = phase => ({hooks: {step: n => { if (n === phase) throw Object.assign(new Error('crash@' + phase), {simulateCrash: true}); }}});
  const fault = (phase, code) => ({hooks: {step: n => { if (n === phase) throw Object.assign(new Error(code + '@' + phase), {code}); }}});
  const recover = () => DM.recoverInterrupted(targetDir, undefined, {userDir});
  const regId = () => DsCongTy.tim(DsCongTy.docDs(userDir), MST).databaseId;
  const loadOwners = () => { const s = new Store(targetFile); try { return Object.keys(s.load().rs); } finally { s.close(); } };
  return {dir, userDir, targetDir, targetFile, sourceFile, backupDir, registryFile, oldB, newB: newI.binding, opts, snap, crash, fault, recover, regId, loadOwners, sameId};
}
/* Sau khi hoàn tác: đích về ĐÚNG byte gốc, nguồn không đổi, registry không đổi, không rác trong thư mục đích/userDir. */
function assertRolledBack(h, before) {
  const after = h.snap();
  assert.equal(after.target, before.target, 'SHA-256 SQLite đích phải về đúng byte gốc');
  assert.equal(after.source, before.source, 'bản nguồn không bị đụng');
  assert.equal(after.sourceManifest, before.sourceManifest);
  assert.equal(after.registry, before.registry, 'registry nguyên byte');
  assert.deepEqual(after.targetDir, ['hakqn.sqlite'], 'không staging/journal/.thay-* mồ côi');
  assert.deepEqual(after.userDir.filter(n => n === CompanyJournal.FILE || /\.tmp|journal/.test(n)), []);
  assert.equal(CT.docDuLieu(h.targetFile).databaseId, h.oldB.databaseId, 'databaseId không bị ghi nhầm');
  assert.deepEqual(h.loadOwners(), ['o_OLD']);
  if (!h.sameId) assert.equal(h.regId(), h.oldB.databaseId);
}
/* Backup đã sinh trong lúc thay thế (safety) phải đều có manifest hợp lệ: không có bản chưa xác minh được công bố. */
function assertBackupsVerified(dir) {
  for (const n of fs.readdirSync(dir)) {
    if (/\.hakmanifest$/.test(n)) continue;
    assert.ok(!/\.tmp/.test(n), 'không còn tệp tạm trong thư mục sao lưu: ' + n);
    const f = path.join(dir, n);
    assert.ok(Manifest.verify(f, CT.docDuLieu(f)), 'bản sao lưu công bố phải có manifest khớp SHA-256: ' + n);
  }
}
/* Sửa trực tiếp registry (giả lập bên khác/đời khác đổi databaseId hay thư mục), vì API công khai chặn đổi databaseId. */
function editRegistry(userDir, mst, patch) {
  const f = path.join(userDir, DsCongTy.FILE), j = JSON.parse(fs.readFileSync(f, 'utf8'));
  const it = j.items.find(x => x.mst === mst); Object.assign(it, patch); fs.writeFileSync(f, JSON.stringify(j));
}
const ganFs = (name, fn) => { const real = fs[name]; fs[name] = fn(real); return () => { fs[name] = real; }; };
const eacces = () => Object.assign(new Error('EACCES: permission denied'), {code: 'EACCES'});
const enospc = () => Object.assign(new Error('ENOSPC: no space left on device'), {code: 'ENOSPC'});

/* Chạy replaceDatabase ở tiến trình con rồi SIGKILL thật khi tới pha `phase`. */
async function killAt(h, phase) {
  const script = `
    const DM = require(process.argv[1]); const {Store, SCHEMA_VERSION} = require(process.argv[2]);
    const o = JSON.parse(process.argv[3]);
    DM.replaceDatabase({...o, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f),
      hooks: {step: async n => { if (n === process.argv[4]) { require('node:fs').writeSync(1, 'READY'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0); } }}
    }).catch(e => { console.error(e); process.exit(2); });`;
  const o = h.opts(); delete o.openNew; delete o.supportedVersion;
  const child = spawn(process.execPath, ['-e', script, require.resolve('../src/datamove'), require.resolve('../src/store'), JSON.stringify(o), phase], {stdio: ['ignore', 'pipe', 'pipe'], env: {...process.env, NODE_OPTIONS: ''}});
  const exited = new Promise((res, rej) => { child.once('error', rej); child.once('exit', (code, signal) => res({code, signal})); });
  let timer;
  try {
    await Promise.race([
      new Promise((res, rej) => { timer = setTimeout(() => rej(Error('Con không tới pha ' + phase)), 15000); child.stdout.on('data', c => { if (String(c).includes('READY')) res(); }); }),
      exited.then(r => { throw Error('Con thoát sớm trước ' + phase + ': ' + JSON.stringify(r)); })
    ]);
    assert.equal(child.kill('SIGKILL'), true);
    assert.deepEqual(await exited, {code: null, signal: 'SIGKILL'});
  } finally { clearTimeout(timer); if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited.catch(() => {}); }
}

/* ===================== S1: kill trước staging ===================== */
for (const sameId of [true, false]) {
  test('S1 SIGKILL thật tại precheck (trước staging, sameId=' + sameId + '): đích/registry/nguồn nguyên byte, chưa có staging hay journal, recovery không việc gì', async t => {
    const h = hienTruong(t, {sameId}), before = h.snap();
    await killAt(h, 'precheck');
    assert.equal(sha(h.targetFile), before.target);
    assert.deepEqual(leftovers(h.targetDir), ['hakqn.sqlite'], 'chưa tạo staging/journal');
    assert.deepEqual(h.recover(), [], 'không có gì để phục hồi');
    assertRolledBack(h, before);
    assert.deepEqual(h.snap().backups, [], 'chưa công bố bản sao lưu nào');
  });
}
test('S1 giả lập crash tại precheck rồi chạy lại replaceDatabase đầy đủ: đích == nguồn byte-by-byte, không rác', async t => {
  const h = hienTruong(t);
  await assert.rejects(() => DM.replaceDatabase(h.opts(h.crash('precheck'))), /crash@precheck/);
  const res = await DM.replaceDatabase(h.opts());
  res.newStore.close();
  assert.equal(sha(h.targetFile), sha(h.sourceFile), 'DB đích đúng bằng nguồn đã xác minh');
  assert.deepEqual(leftovers(h.targetDir), ['hakqn.sqlite']);
  assert.deepEqual(h.loadOwners(), ['o_NEW']);
  assertBackupsVerified(h.backupDir);
});

/* ===================== S2: kill khi ghi staging ===================== */
test('S2 SIGKILL thật ngay sau khi ghi staging (chưa journal): đích nguyên byte, staging KHÔNG được coi là dữ liệu chính thức, recovery xóa staging, idempotent', async t => {
  const h = hienTruong(t), before = h.snap();
  await killAt(h, 'stage');
  const stages = fs.readdirSync(h.targetDir).filter(n => /\.replace-stage-/.test(n));
  assert.equal(stages.length, 1, 'staging còn lại sau kill');
  assert.equal(sha(h.targetFile), before.target, 'đích không đổi dù staging tồn tại');
  assert.deepEqual(h.loadOwners(), ['o_OLD'], 'ứng dụng mở hakqn.sqlite chỉ thấy dữ liệu cũ');
  assert.equal(fs.existsSync(h.targetFile + '.hakreplace-journal'), false, 'chưa có journal');
  h.recover(); h.recover();
  assertRolledBack(h, before);
});
test('S2 staging ghi dở (cắt cụt) do tiến trình chết: recovery xóa, không bao giờ được dùng làm DB; lần thay thế sau dùng bản mới sạch', async t => {
  const h = hienTruong(t), before = h.snap();
  const partial = h.targetFile + '.replace-stage-' + 'a'.repeat(16);
  fs.writeFileSync(partial, fs.readFileSync(h.sourceFile).subarray(0, 700));
  const lone = h.targetFile + '.tmp-4242-1700000000000'; fs.writeFileSync(lone, 'dở');
  assert.deepEqual(h.loadOwners(), ['o_OLD']);
  h.recover(); h.recover();
  assertRolledBack(h, before);
  const res = await DM.replaceDatabase(h.opts()); res.newStore.close();
  assert.equal(sha(h.targetFile), sha(h.sourceFile));
});
test('S2 hết chỗ GIỮA CHỪNG khi chép staging (ghi một phần rồi ENOSPC): hoàn tác, staging dở bị dọn, đích + registry nguyên byte', async t => {
  const h = hienTruong(t, {sameId: false}), before = h.snap();
  const undo = ganFs('copyFileSync', real => function (from, to, ...r) {
    if (/\.replace-stage-/.test(String(to))) { fs.writeFileSync(to, fs.readFileSync(from).subarray(0, 512)); throw enospc(); }
    return real.call(this, from, to, ...r);
  });
  try { await assert.rejects(() => DM.replaceDatabase(h.opts()), e => e.code === 'ENOSPC' && e.rolledBack === true); } finally { undo(); }
  assertRolledBack(h, before);
  assert.deepEqual(h.snap().backups, [], 'chưa công bố bản sao lưu nào');
});

/* ===================== S3: bản sao lưu hỏng ===================== */
test('S3 nguồn là SQLite bị cắt cụt/ghi rác (kèm manifest cũ): từ chối ở Preflight, đích/registry nguyên byte, không bản sao lưu nào được công bố', async t => {
  const h = hienTruong(t, {sameId: false}), before = h.snap();
  const good = fs.readFileSync(h.sourceFile);
  for (const bad of [good.subarray(0, Math.floor(good.length / 2)), Buffer.concat([good.subarray(0, 100), Buffer.alloc(good.length - 100, 7)]), Buffer.from('không phải sqlite')]) {
    fs.writeFileSync(h.sourceFile, bad);
    await assert.rejects(() => DM.replaceDatabase(h.opts()), e => e instanceof Error && e.rolledBack !== undefined || e.code !== undefined);
    const after = h.snap();
    assert.equal(after.target, before.target); assert.equal(after.registry, before.registry);
    assert.deepEqual(after.targetDir, ['hakqn.sqlite']); assert.deepEqual(after.backups, []);
    assert.deepEqual(after.userDir.filter(n => n === CompanyJournal.FILE), []);
  }
});
test('S3 nguồn hỏng và KHÔNG manifest (requireManifest=false): vẫn bị chặn bởi kiểm tra cấu trúc, đích nguyên byte', async t => {
  const h = hienTruong(t), before = h.snap();
  fs.rmSync(Manifest.sidecar(h.sourceFile));
  fs.writeFileSync(h.sourceFile, Buffer.from('SQLite format 3\0' + 'x'.repeat(300)));
  await assert.rejects(() => DM.replaceDatabase(h.opts({requireManifest: false})), e => !!e.code);
  assert.equal(sha(h.targetFile), before.target);
  assert.deepEqual(h.snap().targetDir, ['hakqn.sqlite']); assert.deepEqual(h.snap().backups, []);
});
test('S3 khôi phục nghiệp vụ (khoiPhuc) từ bản .sqlite hỏng: BAN_HONG, DB đang dùng nguyên byte', async t => {
  const h = hienTruong(t);
  const s = new Store(h.targetFile);
  try {
    const bad = path.join(h.backupDir, 'HoSoKhaiThac_SaoLuu_hong.sqlite');
    fs.writeFileSync(bad, Buffer.from('SQLite format 3\0' + 'z'.repeat(400)));
    s.db.pragma('wal_checkpoint(TRUNCATE)');
    const before = sha(h.targetFile);
    assert.throws(() => K.khoiPhuc(s, bad, SCHEMA_VERSION), e => e.code === 'BAN_HONG');
    s.db.pragma('wal_checkpoint(TRUNCATE)');
    assert.equal(sha(h.targetFile), before);
    assert.deepEqual(Object.keys(s.load().rs), ['o_OLD']);
  } finally { s.close(); }
});

/* ===================== S4: backup sai databaseId ===================== */
test('S4 khác databaseId nhưng KHÔNG được ủy quyền (hoặc thiếu userDir/mst): DB_ID_MISMATCH, đích + registry nguyên byte, không journal, không ghi nhầm databaseId', async t => {
  const h = hienTruong(t, {sameId: false}), before = h.snap();
  for (const extra of [{allowDatabaseIdChange: false}, {authorized: false}, {userDir: undefined}, {mst: undefined}, {mst: MST_B}]) {
    await assert.rejects(() => DM.replaceDatabase(h.opts(extra)), {code: 'DB_ID_MISMATCH'});
    assertRolledBack(h, before);
    assert.deepEqual(h.snap().backups, []);
  }
});
test('S4 manifest ghi databaseId khác databaseId thật trong SQLite: bị từ chối, đích/registry nguyên byte', async t => {
  const h = hienTruong(t, {sameId: false}), before = h.snap();
  const m = JSON.parse(fs.readFileSync(Manifest.sidecar(h.sourceFile), 'utf8'));
  m.databaseId = h.oldB.databaseId;   // manifest "tuyên bố" là DB của đích để lọt qua cổng cùng-UUID
  fs.writeFileSync(Manifest.sidecar(h.sourceFile), JSON.stringify(m, null, 2));
  const manifestSha = sha(Manifest.sidecar(h.sourceFile));
  await assert.rejects(() => DM.replaceDatabase(h.opts()), /Định danh manifest không khớp|manifest/i);
  assert.equal(sha(Manifest.sidecar(h.sourceFile)), manifestSha);
  assert.equal(sha(h.targetFile), before.target); assert.equal(h.snap().registry, before.registry);
  assert.deepEqual(h.snap().targetDir, ['hakqn.sqlite']); assert.deepEqual(h.snap().backups, []);
});
test('S4 registry trỏ databaseId KHÁC cả đích lẫn nguồn: giao dịch thất bại, hoàn tác, registry và đích không bị ghi đè databaseId', async t => {
  const h = hienTruong(t, {sameId: false});
  const other = '99999999-9999-4999-8999-999999999999';
  editRegistry(h.userDir, MST, {databaseId: other});
  const regBefore = sha(h.registryFile), tgtBefore = sha(h.targetFile);
  await assert.rejects(() => DM.replaceDatabase(h.opts()), e => !!e.code);
  assert.equal(sha(h.registryFile), regBefore, 'registry không bị ghi databaseId mới');
  assert.equal(sha(h.targetFile), tgtBefore);
  assert.deepEqual(leftovers(h.targetDir), ['hakqn.sqlite']);
  assert.equal(fs.existsSync(path.join(h.userDir, CompanyJournal.FILE)), false);
  assert.equal(DsCongTy.tim(DsCongTy.docDs(h.userDir), MST).databaseId, other);
});
test('S4 nguồn thuộc công ty MST khác: MST_MISMATCH, đích/registry nguyên byte', async t => {
  const h = hienTruong(t, {sameId: false}), before = h.snap();
  const other = path.join(h.dir, 'other.sqlite'), ob = makeDb(other, {mst: MST_B, tag: 'B'});
  Manifest.write(other, ob.binding, ob.version, new Date().toISOString(), '3.9.1', 'manual');
  await assert.rejects(() => DM.replaceDatabase(h.opts({sourceFile: other})), {code: 'MST_MISMATCH'});
  assertRolledBack(h, before);
});

/* ===================== S5: backup legacy thiếu provenance ===================== */
test('S5 nguồn SQLite legacy KHÔNG manifest: MISSING_MANIFEST, đích/registry nguyên byte, không bản sao lưu công bố', async t => {
  const h = hienTruong(t), before = h.snap();
  fs.rmSync(Manifest.sidecar(h.sourceFile));
  await assert.rejects(() => DM.replaceDatabase(h.opts()), {code: 'MISSING_MANIFEST'});
  const after = h.snap();
  assert.equal(after.target, before.target); assert.deepEqual(after.targetDir, ['hakqn.sqlite']); assert.deepEqual(after.backups, []);
  assert.equal(sha(h.sourceFile), before.source, 'nguồn legacy không bị sửa/gán nhãn');
  assert.equal(fs.existsSync(Manifest.sidecar(h.sourceFile)), false, 'không tự sinh manifest cho nguồn không rõ gốc');
});
test('S5 nguồn SQLite chưa gắn định danh (thiếu MST/databaseId): UNBOUND_SOURCE, đích nguyên byte', async t => {
  const h = hienTruong(t), before = h.snap();
  const s = new Store(h.sourceFile); seed(s, {owner: 'o_X', forest: 'f_X', ma: 'X', kl: 1}); s.db.pragma('wal_checkpoint(TRUNCATE)'); s.close();   // dữ liệu đúng, nhưng chưa ganVaoStore
  const raw = path.join(h.dir, 'unbound.sqlite');
  const u = new Store(raw); seed(u, {owner: 'o_U', forest: 'f_U', ma: 'U', kl: 5}); u.db.pragma('wal_checkpoint(TRUNCATE)'); u.close();
  await assert.rejects(() => DM.replaceDatabase(h.opts({sourceFile: raw})), {code: 'UNBOUND_SOURCE'});
  assert.equal(sha(h.targetFile), before.target); assert.deepEqual(h.snap().targetDir, ['hakqn.sqlite']); assert.deepEqual(h.snap().backups, []);
});
test('S5 khoiPhuc từ .sqlite cùng UUID nhưng thiếu manifest: bị chặn, DB đang dùng nguyên byte, không tạo truoc-khoi-phuc', async t => {
  const h = hienTruong(t);
  const s = new Store(h.targetFile, {backupDir: h.backupDir});
  try {
    const legacy = path.join(h.backupDir, 'HoSoKhaiThac_SaoLuu_legacy.sqlite');
    await s.db.backup(legacy);
    s.db.pragma('wal_checkpoint(TRUNCATE)');
    const before = sha(h.targetFile), real = () => fs.readdirSync(h.backupDir).filter(n => !/-(wal|shm)$/.test(n)).sort(), names = real();
    assert.throws(() => K.khoiPhuc(s, legacy, SCHEMA_VERSION), /manifest/i);
    s.db.pragma('wal_checkpoint(TRUNCATE)');
    assert.equal(sha(h.targetFile), before);
    assert.deepEqual(real(), names, 'không sinh thêm tệp nào ở thư mục sao lưu');
  } finally { s.close(); }
});

/* ===================== S6: mất quyền thư mục ===================== */
test('S6 EACCES khi đổi tên staging -> đích (pha Publish): hoàn tác khôi phục đúng file cũ, rolledBack=true, không rác', async t => {
  const h = hienTruong(t, {sameId: false}), before = h.snap();
  const undo = ganFs('renameSync', real => function (from, to, ...r) {
    // So bằng đường dẫn chuẩn hóa như replaceDatabase (Lease.canonical): trên Windows os.tmpdir() có thể là tên 8.3 (RUNNER~1)
    // và chữ hoa/thường khác, nên so chuỗi thô sẽ không bao giờ khớp và lỗi không được tiêm.
    if (/\.replace-stage-/.test(String(from)) && Lease.canonical(String(to)) === Lease.canonical(h.targetFile)) throw eacces();
    return real.call(this, from, to, ...r);
  });
  try { await assert.rejects(() => DM.replaceDatabase(h.opts()), e => e.code === 'EACCES' && e.rolledBack === true); } finally { undo(); }
  assertRolledBack(h, before);
  assertBackupsVerified(h.backupDir);
});
test('S6 EACCES khi đổi tên file đích sang .thay- (pha Commit): chưa đổi gì, đích nguyên byte', async t => {
  const h = hienTruong(t), before = h.snap();
  const undo = ganFs('renameSync', real => function (from, to, ...r) {
    if (/\.thay-/.test(String(to))) throw eacces();
    return real.call(this, from, to, ...r);
  });
  try { await assert.rejects(() => DM.replaceDatabase(h.opts()), e => e.code === 'EACCES' && e.rolledBack === true); } finally { undo(); }
  assertRolledBack(h, before);
});
test('S6 mất quyền ghi journal (EACCES lúc mở .start-): không staging mồ côi, đích nguyên byte, registry không có journal', async t => {
  const h = hienTruong(t, {sameId: false}), before = h.snap();
  const undo = ganFs('openSync', real => function (p, flags, ...r) {
    if (/\.hakreplace-journal\.start-/.test(String(p))) throw eacces();
    return real.call(this, p, flags, ...r);
  });
  try { await assert.rejects(() => DM.replaceDatabase(h.opts()), e => e.code === 'EACCES'); } finally { undo(); }
  assertRolledBack(h, before);
});
test('S6 thư mục sao lưu không tạo/ghi được (cha là tệp thường -> ENOTDIR): Preflight từ chối trước khi staging, đích nguyên byte', async t => {
  const h = hienTruong(t), before = h.snap();
  const blocker = path.join(h.dir, 'khong-phai-thu-muc'); fs.writeFileSync(blocker, 'x');
  await assert.rejects(() => DM.replaceDatabase(h.opts({backupDir: path.join(blocker, 'bk')})), e => !!e.code);
  assert.equal(sha(h.targetFile), before.target); assert.deepEqual(h.snap().targetDir, ['hakqn.sqlite']);
});
test('S6 thư mục đích mất quyền ghi (chmod 0555, khi không chạy bằng root): từ chối và đích nguyên byte', {skip: process.platform === 'win32' || (process.getuid && process.getuid() === 0)}, async t => {
  const h = hienTruong(t), before = h.snap();
  fs.chmodSync(h.targetDir, 0o555);
  try { await assert.rejects(() => DM.replaceDatabase(h.opts()), e => !!e.code); } finally { fs.chmodSync(h.targetDir, 0o755); }
  assertRolledBack(h, before);
});

/* ===================== S7: hết dung lượng ===================== */
test('S7 ENOSPC khi công bố bản sao lưu an toàn (pha Snapshot, ghi dở): hoàn tác, thư mục sao lưu không còn bản dở/chưa xác minh, đích nguyên byte', async t => {
  const h = hienTruong(t), before = h.snap();
  const undo = ganFs('copyFileSync', real => function (from, to, ...r) {
    if (/nguon-thay-the-.*\.tmp-/.test(String(to))) { fs.writeFileSync(to, fs.readFileSync(from).subarray(0, 256)); throw enospc(); }
    return real.call(this, from, to, ...r);
  });
  try { await assert.rejects(() => DM.replaceDatabase(h.opts()), e => e.code === 'SNAPSHOT_SRC_FAILED' || e.code === 'ENOSPC'); } finally { undo(); }
  assert.equal(sha(h.targetFile), before.target); assert.deepEqual(h.snap().targetDir, ['hakqn.sqlite']);
  assert.deepEqual(h.snap().backups.filter(n => /\.tmp/.test(n) || /nguon-thay-the/.test(n)), [], 'không bản nguồn dở/chưa xác minh');
  assertBackupsVerified(h.backupDir);   // bản an toàn của đích (nếu đã công bố) phải hợp lệ
});

/* ===================== S8: checksum failure ===================== */
test('S8 nguồn bị sửa 1 byte sau khi có manifest (SHA-256 sai): từ chối, đích/registry nguyên byte, không bản sao lưu công bố', async t => {
  const h = hienTruong(t, {sameId: false}), before = h.snap();
  const bytes = fs.readFileSync(h.sourceFile); bytes[bytes.length - 1] ^= 0xff; fs.writeFileSync(h.sourceFile, bytes);
  await assert.rejects(() => DM.replaceDatabase(h.opts()), /SHA-256|manifest|nguồn/i);
  const after = h.snap();
  assert.equal(after.target, before.target); assert.equal(after.registry, before.registry);
  assert.deepEqual(after.targetDir, ['hakqn.sqlite']); assert.deepEqual(after.backups, []);
});
test('S8 expectedSourceSha256 sai: SOURCE_CHANGED, đích nguyên byte', async t => {
  const h = hienTruong(t), before = h.snap();
  await assert.rejects(() => DM.replaceDatabase(h.opts({expectedSourceSha256: 'f'.repeat(64)})), {code: 'SOURCE_CHANGED'});
  assert.equal(sha(h.targetFile), before.target); assert.deepEqual(h.snap().targetDir, ['hakqn.sqlite']);
});
for (const phase of ['stage', 'verify', 'snapshot', 'before-journal', 'after-journal', 'before-close']) {
  test('S8 [hồi quy TOCTOU] staging bị đổi byte (đã qua kiểm tra, trước Commit) tại pha ' + phase + ': KHÔNG được công bố làm DB chính, hoàn tác về đúng byte gốc', async t => {
    const h = hienTruong(t, {sameId: false}), before = h.snap();
    const tamper = () => {
      const st = fs.readdirSync(h.targetDir).find(n => /\.replace-stage-[a-f0-9]+$/.test(n));
      const f = path.join(h.targetDir, st), s = new (require('better-sqlite3'))(f);
      try { s.exec("UPDATE kv SET v = v WHERE 0"); } catch (_) { /* bảng kv có thể không tồn tại */ }
      s.close();
      const b = fs.readFileSync(f); b[b.length - 40] ^= 0x01; fs.writeFileSync(f, b);   // đổi 1 bit trong dữ liệu trang
    };
    await assert.rejects(() => DM.replaceDatabase(h.opts({hooks: {step: n => { if (n === phase) tamper(); }}})), e => !!e.code && e.rolledBack === true);
    assertRolledBack(h, before);
  });
}
test('S8 backup-manifest.publish: staged không khớp manifest -> từ chối TRƯỚC khi đụng đích; bản sao lưu cũ + manifest cũ nguyên byte, không journal', t => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-p002-pub-')); t.after(() => rmq(d));
  const binding = {marker: '0401234567', productId: 'com.hakgroup.hakqn', databaseId: '11111111-1111-4111-8111-111111111111'};
  const dest = path.join(d, 'b.sqlite'), stage = path.join(d, 'stage.sqlite');
  fs.writeFileSync(dest, 'old snapshot'); Manifest.write(dest, binding, 14, '2026-12-01T00:00:00Z', '3.9.0');
  fs.writeFileSync(stage, 'new snapshot'); Manifest.write(stage, binding, 14, '2026-12-01T01:00:00Z', '3.9.0');
  const doc = Manifest.verify(stage, binding);
  fs.writeFileSync(stage, 'new snapshoT');   // sai checksum sau khi tạo manifest
  const oldBytes = fs.readFileSync(dest), oldMeta = fs.readFileSync(Manifest.sidecar(dest));
  assert.throws(() => Manifest.publish(stage, dest, doc), /staging không khớp manifest/);
  assert.deepEqual(fs.readFileSync(dest), oldBytes); assert.deepEqual(fs.readFileSync(Manifest.sidecar(dest)), oldMeta);
  assert.equal(fs.existsSync(Manifest.journal(dest)), false);
  assert.deepEqual(fs.readdirSync(d).filter(n => /previous-|pending-/.test(n)), [], 'không rác .previous/.pending');
  assert.ok(Manifest.verify(dest, binding), 'bản cũ vẫn xác minh được');
});
test('S8 backup-manifest.publish crash sau journal: bản cũ vẫn xác minh SHA-256, recovery đưa về đúng bản cũ, bản mới chưa được công bố', t => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-p002-pub2-')); t.after(() => rmq(d));
  const binding = {marker: '0401234567', productId: 'com.hakgroup.hakqn', databaseId: '11111111-1111-4111-8111-111111111111'};
  const dest = path.join(d, 'b.sqlite'), stage = path.join(d, 'stage.sqlite');
  fs.writeFileSync(dest, 'old snapshot'); Manifest.write(dest, binding, 14, '2026-12-01T00:00:00Z', '3.9.0');
  fs.writeFileSync(stage, 'new snapshot'); Manifest.write(stage, binding, 14, '2026-12-01T01:00:00Z', '3.9.0');
  const doc = Manifest.verify(stage, binding), oldSha = sha(dest), oldMeta = sha(Manifest.sidecar(dest));
  assert.throws(() => Manifest.publish(stage, dest, doc, {step: n => { if (n === 'manifest') throw Object.assign(new Error('crash'), {simulateCrash: true}); }}), /crash/);
  assert.deepEqual(Manifest.recover(dest), {recovered: true, committed: false});
  assert.equal(sha(dest), oldSha); assert.equal(sha(Manifest.sidecar(dest)), oldMeta);
  assert.deepEqual(Manifest.recover(dest), {recovered: false});
  assert.ok(Manifest.verify(dest, binding));
});

/* ===================== S9: gián đoạn trước Commit ===================== */
for (const phase of ['after-journal', 'before-close']) for (const sameId of [true, false]) {
  test('S9 crash trước Commit tại ' + phase + ' (sameId=' + sameId + '): đích chưa bị thay (SHA nguyên), journal+staging còn, recovery hoàn tác về byte gốc, idempotent', async t => {
    const h = hienTruong(t, {sameId}), before = h.snap();
    await assert.rejects(() => DM.replaceDatabase(h.opts(h.crash(phase))), /crash@/);
    assert.equal(sha(h.targetFile), before.target, 'chưa Commit => đích chưa đổi');
    assert.ok(fs.existsSync(h.targetFile + '.hakreplace-journal'));
    assert.ok(fs.readdirSync(h.targetDir).some(n => /\.replace-stage-/.test(n)), 'staging còn nhưng chưa là dữ liệu chính');
    if (!sameId) assert.throws(() => DM.recoverInterrupted(h.targetDir), {code: 'REGISTRY_CONTEXT_REQUIRED'}, 'thiếu ngữ cảnh registry thì từ chối, không đoán');
    h.recover();
    assertRolledBack(h, before);
    const again = h.snap(); h.recover(); assert.deepEqual(h.snap(), again);
  });
}

/* ===================== S10: sau Commit, trước Publish ===================== */
for (const sameId of [true, false]) {
  test('S10 SIGKILL thật sau khi file đích đã bị retire (sau commit, trước publish; sameId=' + sameId + '): không có DB trắng, recovery đưa về byte gốc', async t => {
    const h = hienTruong(t, {sameId}), before = h.snap();
    await killAt(h, 'after-retire-main');
    assert.equal(fs.existsSync(h.targetFile), false, 'cửa sổ nguy hiểm: đích đang vắng mặt');
    assert.ok(fs.readdirSync(h.targetDir).some(n => /^hakqn\.sqlite\.thay-/.test(n)), 'bản gốc còn nguyên dưới tên .thay-');
    h.recover(); h.recover();
    assertRolledBack(h, before);
  });
}

/* ===================== S11: gián đoạn khi Publish ===================== */
for (const phase of ['after-replace', 'after-registry']) {
  test('S11 crash tại ' + phase + ' (đã publish nhưng chưa chốt): trước recovery đích == nguồn, sau recovery về ĐÚNG byte gốc + registry cũ, mọi thứ idempotent', async t => {
    const h = hienTruong(t, {sameId: false}), before = h.snap();
    await assert.rejects(() => DM.replaceDatabase(h.opts(h.crash(phase))), /crash@/);
    assert.equal(sha(h.targetFile), sha(h.sourceFile), 'DB mới đã được publish nhưng journal chưa committed');
    if (phase === 'after-registry') assert.equal(h.regId(), h.newB.databaseId, 'registry đã chuyển sang UUID mới');
    assert.ok(fs.existsSync(path.join(h.userDir, CompanyJournal.FILE)), 'journal Registry giữ ảnh gốc để hoàn tác');
    h.recover(); h.recover(); h.recover();
    assertRolledBack(h, before);
  });
}
test('S11 SIGKILL thật tại after-replace: tiến trình mới phục hồi, registry và DB cùng về một phía (gốc)', async t => {
  const h = hienTruong(t, {sameId: false}), before = h.snap();
  await killAt(h, 'after-replace');
  h.recover();
  assertRolledBack(h, before);
});

/* ===================== S12: gián đoạn trước Cleanup ===================== */
for (const phase of ['postcheck', 'before-cleanup']) {
  test('S12 crash tại ' + phase + ' (publish xong, chưa ghi dấu committed): recovery hoàn tác về byte gốc, registry về UUID cũ', async t => {
    const h = hienTruong(t, {sameId: false}), before = h.snap();
    await assert.rejects(() => DM.replaceDatabase(h.opts(h.crash(phase))), /crash@/);
    assert.equal(sha(h.targetFile), sha(h.sourceFile));
    h.recover();
    assertRolledBack(h, before);
  });
}
for (const sameId of [true, false]) {
  test('S12 crash tại after-commit (đã ghi dấu committed, chưa cleanup; sameId=' + sameId + '): recovery ROLL-FORWARD, đích == nguồn byte-by-byte, registry UUID mới, dọn sạch .thay/journal/staging, idempotent', async t => {
    const h = hienTruong(t, {sameId});
    await assert.rejects(() => DM.replaceDatabase(h.opts(h.crash('after-commit'))), /crash@/);
    assert.ok(fs.readdirSync(h.targetDir).some(n => /\.thay-/.test(n)), 'bản gốc còn dưới .thay- cho tới khi cleanup xong');
    h.recover();
    const first = h.snap(); h.recover(); h.recover();
    assert.deepEqual(h.snap(), first, 'idempotent');
    assert.equal(sha(h.targetFile), sha(h.sourceFile));
    assert.deepEqual(first.targetDir, ['hakqn.sqlite']);
    assert.deepEqual(first.userDir.filter(n => n === CompanyJournal.FILE), []);
    assert.deepEqual(h.loadOwners(), ['o_NEW']);
    assert.equal(CT.docDuLieu(h.targetFile).databaseId, h.newB.databaseId);
    if (!sameId) assert.equal(h.regId(), h.newB.databaseId);
    assertBackupsVerified(h.backupDir);
  });
}

/* ===================== S13: khởi động lại + replay journal ===================== */
function recoverInChild(h, withUser) {
  const r = spawnSync(process.execPath, ['-e',
    "const DM=require(process.argv[1]);const out=DM.recoverInterrupted(process.argv[2],undefined,process.argv[3]?{userDir:process.argv[3]}:{});console.log(JSON.stringify(out));",
    require.resolve('../src/datamove'), h.targetDir, withUser ? h.userDir : ''], {encoding: 'utf8', env: {...process.env, NODE_OPTIONS: ''}, timeout: 30000});
  return r;
}
for (const [phase, committed] of [['after-journal', false], ['after-replace', false], ['after-commit', true]]) {
  test('S13 khởi động lại (tiến trình mới) replay journal sau crash tại ' + phase + ': ' + (committed ? 'roll-forward' : 'rollback') + ' đúng, trạng thái cuối khớp byte', async t => {
    const h = hienTruong(t, {sameId: false}), before = h.snap();
    await killAt(h, phase);
    const noCtx = recoverInChild(h, false);
    assert.notEqual(noCtx.status, 0, 'không có userDir thì tiến trình mới từ chối');
    assert.match(noCtx.stderr, /REGISTRY_CONTEXT_REQUIRED|hồ sơ ứng dụng/);
    assert.ok(fs.existsSync(h.targetFile + '.hakreplace-journal'), 'journal giữ nguyên khi từ chối');
    const r = recoverInChild(h, true);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(JSON.parse(r.stdout.trim()).length >= 1);
    if (committed) {
      assert.equal(sha(h.targetFile), sha(h.sourceFile)); assert.equal(h.regId(), h.newB.databaseId);
      assert.deepEqual(h.snap().targetDir, ['hakqn.sqlite']);
    } else assertRolledBack(h, before);
    const r2 = recoverInChild(h, true);
    assert.equal(r2.status, 0, r2.stderr); assert.deepEqual(JSON.parse(r2.stdout.trim()), [], 'lần replay thứ hai không còn gì');
  });
}

/* ===================== S14: recovery lặp lại ===================== */
test('S14 recovery gọi 5 lần liên tiếp sau mỗi kiểu gián đoạn: trạng thái (SHA đích, registry, danh sách tệp) không đổi sau lần đầu; thay thế mới vẫn chạy được', async t => {
  for (const [phase, sameId] of [['after-journal', false], ['after-retire-main', true], ['after-replace', false], ['after-commit', false]]) {
    const h = hienTruong(t, {sameId, tag: 'idem'});
    await assert.rejects(() => DM.replaceDatabase(h.opts(h.crash(phase))), /crash@/);
    h.recover();
    const first = h.snap();
    for (let i = 0; i < 4; i++) { assert.deepEqual(h.recover(), [], phase); assert.deepEqual(h.snap(), first, phase); }
    // sau recovery, một lần thay thế mới hoàn chỉnh phải chạy bình thường (không kẹt journal cũ)
    const res = await DM.replaceDatabase(h.opts()); res.newStore.close();
    assert.equal(sha(h.targetFile), sha(h.sourceFile), phase);
    assert.deepEqual(leftovers(h.targetDir), ['hakqn.sqlite'], phase);
  }
});
test('S14 [hồi quy bug binding cũ] replaceDatabase mới tự phục hồi journal dang dở (rollback) rồi mới chạy và đồng bộ registry: đích cuối == nguồn, không rác, không dùng staging cũ', async t => {
  const h = hienTruong(t, {sameId: false});
  await assert.rejects(() => DM.replaceDatabase(h.opts(h.crash('after-replace'))), /crash@/);
  assert.ok(fs.existsSync(h.targetFile + '.hakreplace-journal') && fs.readdirSync(h.targetDir).some(n => /\.thay-/.test(n)));
  const res = await DM.replaceDatabase(h.opts()); res.newStore.close();
  assert.equal(sha(h.targetFile), sha(h.sourceFile));
  assert.deepEqual(leftovers(h.targetDir), ['hakqn.sqlite']);
  assert.equal(h.regId(), h.newB.databaseId);
  assert.equal(fs.existsSync(path.join(h.userDir, CompanyJournal.FILE)), false);
 
});
test('S14 journal dang dở bị hỏng: replace mới từ chối, journal + đích nguyên byte (không xóa bằng chứng)', async t => {
  const h = hienTruong(t, {sameId: true});
  await assert.rejects(() => DM.replaceDatabase(h.opts(h.crash('after-replace'))), /crash@/);
  const jf = h.targetFile + '.hakreplace-journal', raw = fs.readFileSync(jf); raw[raw.length - 5] ^= 1; fs.writeFileSync(jf, raw);
  const jBytes = fs.readFileSync(jf), tgt = sha(h.targetFile);
  await assert.rejects(() => DM.replaceDatabase(h.opts()), {code: 'CORRUPT_JOURNAL'});
  assert.deepEqual(fs.readFileSync(jf), jBytes); assert.equal(sha(h.targetFile), tgt);
});

/* ===================== S15: đổi tài khoản/công ty giữa chừng ===================== */
test('S15 recovery của công ty A với registry/userDir của công ty B: REPLACE_RECOVERY_REQUIRED, DB A + journal A + registry B nguyên byte (không rò chéo)', async t => {
  const a = hienTruong(t, {sameId: false, tag: 'A'});
  await assert.rejects(() => DM.replaceDatabase(a.opts(a.crash('after-replace'))), /crash@/);
  // userDir của công ty B: registry chỉ có B (MST khác, thư mục dữ liệu khác)
  const userB = path.join(a.dir, 'udB'), dataB = path.join(a.dir, 'dataB'); fs.mkdirSync(userB); fs.mkdirSync(dataB);
  const bDb = path.join(dataB, 'hakqn.sqlite'), bb = makeDb(bDb, {mst: MST_B, tag: 'B'});
  DsCongTy.ghiDs(userB, DsCongTy.them(DsCongTy.docDs(userB), {mst: MST_B, ten: 'Cty B', dataDir: dataB, databaseId: bb.binding.databaseId}));
  const regB = sha(path.join(userB, DsCongTy.FILE)), dbB = sha(bDb), aTarget = sha(a.targetFile), aJ = fs.readFileSync(a.targetFile + '.hakreplace-journal'), aCJ = fs.readFileSync(path.join(a.userDir, CompanyJournal.FILE)), aReg = sha(a.registryFile);
  assert.throws(() => DM.recoverInterrupted(a.targetDir, undefined, {userDir: userB}), {code: 'REPLACE_RECOVERY_REQUIRED'});
  assert.equal(sha(a.targetFile), aTarget); assert.deepEqual(fs.readFileSync(a.targetFile + '.hakreplace-journal'), aJ);
  assert.deepEqual(fs.readFileSync(path.join(a.userDir, CompanyJournal.FILE)), aCJ); assert.equal(sha(a.registryFile), aReg);
  assert.equal(sha(path.join(userB, DsCongTy.FILE)), regB); assert.equal(sha(bDb), dbB);
  assert.equal(fs.existsSync(path.join(userB, CompanyJournal.FILE)), false, 'không tạo journal ở userDir công ty B');
  // đúng ngữ cảnh A thì phục hồi bình thường
  a.recover();
  assertRolledBack(a, {...a.snap(), target: sha(a.targetFile)});
  assert.equal(a.regId(), a.oldB.databaseId);
});
test('S15 registry cùng MST nhưng trỏ thư mục dữ liệu KHÁC (tài khoản/công ty đã chuyển): recovery từ chối, không đụng DB và journal', async t => {
  const a = hienTruong(t, {sameId: false, tag: 'A2'});
  await assert.rejects(() => DM.replaceDatabase(a.opts(a.crash('after-journal'))), /crash@/);
  const moved = path.join(a.dir, 'moved'); fs.mkdirSync(moved);
  editRegistry(a.userDir, MST, {dataDir: moved});
  const aTarget = sha(a.targetFile), aJ = fs.readFileSync(a.targetFile + '.hakreplace-journal');
  assert.throws(() => a.recover(), {code: 'REPLACE_RECOVERY_REQUIRED'});
  assert.equal(sha(a.targetFile), aTarget); assert.deepEqual(fs.readFileSync(a.targetFile + '.hakreplace-journal'), aJ);
  assert.equal(fs.readdirSync(a.targetDir).filter(n => /\.replace-stage-/.test(n)).length, 1, 'staging được giữ làm bằng chứng, không bị xóa');
});
test('S15 registry bị công ty khác gỡ/đổi UUID giữa chừng (databaseId không thuộc giao dịch): recovery từ chối, DB nguyên byte', async t => {
  const a = hienTruong(t, {sameId: false, tag: 'A3'});
  await assert.rejects(() => DM.replaceDatabase(a.opts(a.crash('after-replace'))), /crash@/);
  const stranger = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  editRegistry(a.userDir, MST, {databaseId: stranger});
  const aTarget = sha(a.targetFile);
  assert.throws(() => a.recover(), {code: 'REPLACE_RECOVERY_REQUIRED'});
  assert.equal(sha(a.targetFile), aTarget); assert.ok(fs.existsSync(a.targetFile + '.hakreplace-journal'));
  assert.equal(DsCongTy.tim(DsCongTy.docDs(a.userDir), MST).databaseId, stranger, 'recovery không ghi đè registry của bên khác');
});
test('S15 journal của công ty A bị đặt nhầm vào thư mục dữ liệu công ty B: recovery từ chối vì SHA đích không thuộc giao dịch, DB B nguyên byte', async t => {
  const a = hienTruong(t, {sameId: true, tag: 'A4'});
  await assert.rejects(() => DM.replaceDatabase(a.opts(a.crash('after-replace'))), /crash@/);
  const dataB = path.join(a.dir, 'dataB'); fs.mkdirSync(dataB);
  const bDb = path.join(dataB, 'hakqn.sqlite'); makeDb(bDb, {mst: MST_B, tag: 'B', kl: 77});
  fs.copyFileSync(a.targetFile + '.hakreplace-journal', bDb + '.hakreplace-journal');
  fs.copyFileSync(path.join(a.targetDir, fs.readdirSync(a.targetDir).find(n => /\.thay-/.test(n))), path.join(dataB, fs.readdirSync(a.targetDir).find(n => /\.thay-/.test(n))));
  const bSha = sha(bDb);
  assert.throws(() => DM.recoverInterrupted(dataB), {code: 'REPLACE_RECOVERY_REQUIRED'});
  assert.equal(sha(bDb), bSha, 'DB của công ty B không bị ghi đè/xóa');
  assert.equal(CT.docDuLieu(bDb).marker, MST_B);
});
test('S15 hai công ty độc lập: giao dịch của B hoàn tất khi A đang dở dang, bài làm của A (journal, staging, .thay) nguyên byte, sau đó A phục hồi riêng', async t => {
  const a = hienTruong(t, {sameId: true, tag: 'A5'});
  await assert.rejects(() => DM.replaceDatabase(a.opts(a.crash('after-retire-main'))), /crash@/);
  const snapA = a.snap(), aJ = fs.readFileSync(a.targetFile + '.hakreplace-journal');
  const b = hienTruong(t, {sameId: true, tag: 'B5'});
  const res = await DM.replaceDatabase(b.opts()); res.newStore.close();
  assert.equal(sha(b.targetFile), sha(b.sourceFile));
  assert.deepEqual(a.snap(), snapA, 'giao dịch B không động tới A');
  assert.deepEqual(fs.readFileSync(a.targetFile + '.hakreplace-journal'), aJ);
  a.recover();
  assertRolledBack(a, {...snapA, target: sha(a.targetFile)});
});

/* ===================== TC-42 trên đường restore vật lý ===================== */
test('TC-42 replaceDatabase từ bản sao lưu schema MỚI HƠN (manifest hợp lệ): từ chối, đích/registry/nguồn nguyên byte, không rác, không bản sao lưu an toàn', async t => {
  for (const sameId of [true, false]) {
    const h = hienTruong(t, {sameId, tag: 'tc42-' + sameId});
    // Nâng user_version của nguồn lên SCHEMA_VERSION+1 rồi ghi lại manifest cho khớp (bản sao lưu "hợp lệ" của bản app mới hơn).
    const s = new Store(h.sourceFile); const binding = CT.docTuDb(s.db); s.close();
    const db = new (require('better-sqlite3'))(h.sourceFile); db.pragma('user_version = ' + (SCHEMA_VERSION + 1)); db.pragma('wal_checkpoint(TRUNCATE)'); db.close();
    for (const x of ['-wal', '-shm']) fs.rmSync(h.sourceFile + x, {force: true});
    fs.rmSync(Manifest.sidecar(h.sourceFile), {force: true});
    Manifest.write(h.sourceFile, binding, SCHEMA_VERSION + 1, new Date().toISOString(), '9.9.9', 'manual');
    const before = h.snap();
    await assert.rejects(() => DM.replaceDatabase(h.opts()), e => e.code === 'NEWER_VERSION' && /mới hơn/.test(e.message), 'sameId=' + sameId);
    assertRolledBack(h, before);
    assert.deepEqual(h.snap().backups, before.backups, 'không tạo bản sao lưu an toàn khi đã từ chối ở Preflight');
    const s2 = new Store(h.targetFile); try { assert.equal(s2.db.pragma('user_version', {simple: true}), SCHEMA_VERSION, 'đích không bị nâng/hạ schema'); } finally { s2.close(); }
  }
});
