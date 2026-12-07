'use strict';
/* Đợt 8: TC-57 (đọc DB lỗi/schema lạ/MST sai TRƯỚC Store/migrator), TC-42 (schema mới hơn: chặn ghi, byte không đổi, có hướng dẫn),
 * TC-34 (gói sao lưu hỏng / đi ra ngoài kho (traversal) / schema mới hơn: từ chối trước khi đổi dữ liệu). Assertion trên byte tệp (SHA-256), danh sách tệp,
 * cấu trúc sqlite_master, user_version; không đếm test. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const Database = require('better-sqlite3');
const {Store, SCHEMA_VERSION} = require('../src/store');
const K = require('../src/khosaoluu');
const DM = require('../src/datamove');
const CT = require('../src/congtygp');
const Manifest = require('../src/backup-manifest');
const DsCongTy = require('../src/congty-ds');
const CongTyTao = require('../src/congty-tao');
const H = require('./helpers/dot8-hien-truong');

const tmp = (t, p) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p || 'hak-d8-')); t.after(() => H.rmq(d)); return d; };
/* Tệp + mọi phụ kiện (-wal/-shm/-journal) và danh sách thư mục: dấu vết đầy đủ của "không ghi gì" */
/* -wal rỗng và -shm là phụ kiện của SQLite chế độ WAL (không chứa dữ liệu); -wal CÓ nội dung thì ghi vào walBytes để assertion bắt được */
const dauVet = file => { const w = file + '-wal'; return {sha: H.sha(file), size: fs.statSync(file).size, walBytes: fs.existsSync(w) ? fs.statSync(w).size : 0, dir: fs.readdirSync(path.dirname(file)).filter(n => !/\.sqlite-(wal|shm)$/.test(n)).sort()}; };
const taoFoeign = (file, ver = 7) => { const db = new Database(file); db.exec("CREATE TABLE hoa_don(id INTEGER PRIMARY KEY, so TEXT); INSERT INTO hoa_don(so) VALUES('A1'),('A2'); CREATE TABLE khach(id INTEGER, ten TEXT)"); db.pragma('user_version = ' + ver); db.pragma('journal_mode = DELETE'); db.close(); };
const cauTruc = file => { const db = new Database(file, {readonly: true}); try { return {t: db.prepare("SELECT type,name,sql FROM sqlite_master ORDER BY name").all(), v: db.pragma('user_version', {simple: true})}; } finally { db.close(); } };

/* ============================== TC-57 ============================== */
test('TC-57 SQLite hợp lệ nhưng schema/bảng LẠ (không phải HAKQN): docDuLieu chỉ đọc (không tạo bảng/WAL/tệp), inspect/kiemTraDich/kiemTraDatabaseId từ chối với mã phân biệt, không tạo DB trắng', t => {
  const dir = tmp(t), f = path.join(dir, 'hakqn.sqlite'); taoFoeign(f);
  const truoc = dauVet(f), ct = cauTruc(f);
  const du = CT.docDuLieu(f);
  assert.deepEqual({marker: du.marker, companies: du.companies, coDuLieu: du.coDuLieu, coFile: du.coFile}, {marker: null, companies: [], coDuLieu: false, coFile: true});
  assert.deepEqual(dauVet(f), truoc, 'đọc trước Store không đổi byte, không sinh -wal/-shm/-journal');
  assert.deepEqual(cauTruc(f), ct, 'không tạo bảng HAKQN nào, user_version giữ 7');
  const insp = DM.inspect(f, SCHEMA_VERSION); assert.equal(insp.ok, false); assert.ok(insp.error, 'có thông điệp lỗi');
  // đích đăng ký công ty: file lạ bị từ chối, nguyên byte
  const gp = H.gp('0400000001', 'Công ty X'), ds = DsCongTy.docDs(dir);
  const r = CongTyTao.kiemTraDich({dich: dir, gp, ds, userDir: path.join(dir, 'ud'), supportedVersion: SCHEMA_VERSION});
  assert.equal(r.ok, false); assert.equal(r.code, 'DICH_HONG');
  assert.deepEqual(dauVet(f).sha, truoc.sha); assert.deepEqual(cauTruc(f), ct);
  // mục đã đăng ký (có databaseId): DB lạ không thể được "nhận nhầm"
  assert.throws(() => DsCongTy.kiemTraDatabaseId({mst: '0400000001', databaseId: 'db-1'}, du), e => e.code === 'DB_ID_MISMATCH');
  assert.deepEqual(dauVet(f), truoc);
});

test('TC-57 DB HAKQN có meta/binding hỏng, MST sai hoặc không phải SQLite: mỗi lỗi có thông điệp/mã riêng, tệp nguyên byte, không tạo tệp', t => {
  const dir = tmp(t);
  // (1) tệp rác không phải SQLite
  const rac = path.join(dir, 'rac.sqlite'); fs.writeFileSync(rac, crypto.randomBytes(4096));
  const t1 = dauVet(rac);
  let e1; try { CT.docDuLieu(rac); } catch (e) { e1 = e; }
  assert.ok(e1, 'tệp rác phải ném lỗi'); assert.match(String(e1.code || e1.message), /SQLITE_NOTADB|not a database/i);
  assert.deepEqual(dauVet(rac), t1);
  // (2) HAKQN hợp lệ nhưng binding hỏng
  const f2 = path.join(dir, 'hong.sqlite'); const s = new Store(f2); s.save(H.duLieu('A')); CT.ganVaoStore(s, H.gp('0400000001', 'Cty'));
  s.db.prepare("UPDATE meta SET value='{khong-phai-json' WHERE key='lk:congTyGp'").run(); s.db.pragma('wal_checkpoint(TRUNCATE)'); s.close();
  const t2 = dauVet(f2), ngoaiSidecar = d => d.filter(n => !/\.sqlite-(wal|shm)$/.test(n));
  assert.throws(() => CT.docDuLieu(f2), /MST gốc/);
  const a2 = dauVet(f2); assert.equal(a2.sha, t2.sha); assert.equal(a2.size, t2.size);
  assert.deepEqual(ngoaiSidecar(a2.dir), ngoaiSidecar(t2.dir), 'chỉ đọc: chỉ có thể sinh -wal/-shm rỗng của SQLite, không tệp nào khác');
  // (3) HAKQN hợp lệ, MST gắn khác MST giấy phép: lỗi riêng, không đổi DB
  const f3 = path.join(dir, 'khac.sqlite'); const s3 = new Store(f3); s3.save(H.duLieu('B')); CT.ganVaoStore(s3, H.gp('0400000002', 'Cty B')); s3.db.pragma('wal_checkpoint(TRUNCATE)'); s3.close();
  const t3 = dauVet(f3);
  const r = CT.doiChieuChuSoHuu(H.gp('0400000001', 'Cty A'), CT.docDuLieu(f3));
  assert.equal(r.ok, false, 'MST giấy phép khác MST gốc dữ liệu bị chặn trước khi mở Store');
  const a3 = dauVet(f3); assert.equal(a3.sha, t3.sha); assert.equal(a3.size, t3.size);
  assert.notEqual(e1.message, 'MST gốc hoặc định danh dữ liệu không hợp lệ.', 'lỗi tệp rác khác lỗi binding hỏng');
  // (4) không có tệp trong thư mục: docDuLieu không tạo DB trắng
  const trong = path.join(dir, 'trong'); fs.mkdirSync(trong);
  const du = CT.docDuLieu(path.join(trong, 'hakqn.sqlite'));
  assert.equal(du.coFile, false); assert.deepEqual(fs.readdirSync(trong), [], 'không tạo DB trắng khi chỉ đọc');
});

test('TC-57 bản sao lưu SQLite có schema lạ đặt trong kho (tu-dong-*.sqlite): kiemTra không ok, khoiPhuc ném BAN_HONG, DB đích/registry nguyên byte, bản nguồn nguyên byte', t => {
  const d = H.dich(t); const kho = d.bk; fs.mkdirSync(kho, {recursive: true});
  const f = path.join(kho, 'tu-dong-2026-11-14.sqlite'); taoFoeign(f);
  const nguon = dauVet(f), before = d.state();
  assert.equal(K.kiemTra(f, SCHEMA_VERSION).ok, false);
  assert.throws(() => K.khoiPhuc(d.s, f, SCHEMA_VERSION), e => e.code === 'BAN_HONG');
  assert.throws(() => K.khoiPhucChuRong(d.s, f, 'x', 'overwrite', SCHEMA_VERSION));
  assert.throws(() => K.prepareRecovery(d.s, f, SCHEMA_VERSION));
  const after = d.state();
  assert.equal(after.db, before.db); assert.equal(after.registry, before.registry); assert.equal(after.load, before.load);
  assert.deepEqual(after.bkFiles, before.bkFiles.filter(n => n !== 'x'), 'không tạo bản truoc-khoi-phuc/tệp tạm nào');
  assert.deepEqual(dauVet(f), nguon);
});

/* ============================== TC-42 ============================== */
test('TC-42 DB có user_version MỚI HƠN ứng dụng: Store từ chối với hướng dẫn cài bản mới, tệp nguyên byte, không WAL/bản sao nâng cấp, mở lại vẫn từ chối; đọc binding vẫn chỉ-đọc', t => {
  const dir = tmp(t), f = path.join(dir, 'hakqn.sqlite');
  const s = new Store(f); s.save(H.duLieu('N')); CT.ganVaoStore(s, H.gp('0400000001', 'Cty N')); s.close();
  const db = new Database(f); db.pragma('user_version = ' + (SCHEMA_VERSION + 4)); db.pragma('wal_checkpoint(TRUNCATE)'); db.close();   // vẫn ở chế độ WAL như mọi DB do HAKQN tạo
  for (const x of ['-wal', '-shm', '-journal']) fs.rmSync(f + x, {force: true});
  const truoc = dauVet(f), ct = cauTruc(f);
  for (let lan = 0; lan < 2; lan++) {
    assert.throws(() => new Store(f), e => /phiên bản mới hơn ứng dụng \(v\d+\)/.test(e.message) && /cài bản ứng dụng mới hơn/i.test(e.message), 'lần ' + (lan + 1) + ': thông điệp có số phiên bản và hướng dẫn');
    assert.deepEqual(dauVet(f), truoc, 'byte, kích thước, danh sách tệp không đổi (không -wal/-shm/truoc-nang-cap/bản sao)');
  }
  assert.deepEqual(cauTruc(f), ct, 'không chạy migrator: sqlite_master và user_version không đổi');
  assert.equal(CT.docDuLieu(f).marker, '0400000001', 'đường chỉ-đọc vẫn xác minh được MST để hiển thị lý do');
  assert.deepEqual(dauVet(f), truoc);
  const insp = DM.inspect(f, SCHEMA_VERSION); assert.equal(insp.ok, false); assert.match(insp.error, /mới hơn|phiên bản/i);
  assert.deepEqual(dauVet(f), truoc);
  assert.ok(!fs.readdirSync(dir).some(n => /truoc-nang-cap/.test(n)), 'không tạo bản sao nâng cấp');
  assert.equal(dauVet(f).walBytes, 0, 'không có dữ liệu nào nằm trong WAL');
  const khoa = new Store(path.join(dir, 'khac.sqlite')); khoa.close();   // khóa ghi của lần mở thất bại đã nhả: mở DB khác cùng thư mục bình thường
});

test('TC-42 bản sao lưu có schema mới hơn (manifest + user_version): kiemTra/khoiPhuc/xemTruoc từ chối, DB đích nguyên byte, không bản truoc-khoi-phuc', async t => {
  const d = H.dich(t);
  const file = await H.banCungUuid(t, d, 'M', 2);
  // nâng user_version của chính bản sao lưu và ký lại manifest với phiên bản mới (một bản do ứng dụng MỚI HƠN tạo)
  const nv = SCHEMA_VERSION + 3;
  const db = new Database(file); db.pragma('user_version = ' + nv); db.pragma('journal_mode = DELETE'); db.close();
  for (const x of ['-wal', '-shm']) fs.rmSync(file + x, {force: true});
  fs.rmSync(Manifest.sidecar(file), {force: true});
  Manifest.write(file, CT.docDuLieu(file), nv, new Date().toISOString(), '99.0.0', 'manual');
  const nguon = dauVet(file), before = d.state();
  const kt = K.kiemTra(file, SCHEMA_VERSION); assert.equal(kt.ok, false); assert.match(kt.error, /mới hơn|phiên bản/i);
  assert.throws(() => K.khoiPhuc(d.s, file, SCHEMA_VERSION), e => e.code === 'BAN_HONG' && /mới hơn|phiên bản/i.test(e.message));
  assert.throws(() => K.xemTruoc(d.s, file, SCHEMA_VERSION), e => e.code === 'BAN_HONG');
  assert.throws(() => K.prepareRecovery(d.s, file, SCHEMA_VERSION));
  const after = d.state();
  assert.deepEqual(after, before, 'DB đích, registry, dữ liệu, danh sách tệp (không bản truoc-khoi-phuc) nguyên vẹn');
  assert.deepEqual(dauVet(file), nguon, 'bản nguồn không bị sửa');
});

/* ============================== TC-34 ============================== */
test('TC-34 đường dẫn đi ra ngoài kho (../, tuyệt đối, UNC, tên có dấu phân cách): không được liệt kê/khôi phục/xóa; tệp ngoài kho nguyên byte', async t => {
  const d = H.dich(t); fs.mkdirSync(d.bk, {recursive: true});
  const ngoai = tmp(t, 'hak-d8-ngoai-');
  const nan = path.join(ngoai, 'tu-dong-2026-11-14.sqlite');       // đúng dạng tên sao lưu nhưng nằm ngoài kho
  const goc = await H.banCungUuid(t, d, 'T', 2); fs.copyFileSync(goc, nan); fs.copyFileSync(Manifest.sidecar(goc), Manifest.sidecar(nan));
  const thuNhan = path.join(ngoai, 'khong-lien-quan.txt'); fs.writeFileSync(thuNhan, 'KHÔNG ĐƯỢC XÓA');
  const before = d.state(), sNan = dauVet(nan), sTxt = H.sha(thuNhan);
  const rel = path.relative(d.bk, nan), relDir = path.relative(d.bk, thuNhan);
  const ten = ['../../etc/passwd', rel, relDir, nan, thuNhan, '..\\..\\Windows\\System32\\config\\SAM', '\\\\server\\share\\tu-dong-2026-11-14.sqlite', 'C:\\x\\tu-dong-2026-11-14.sqlite', path.join(d.bk, '..', path.basename(nan)), '', null, undefined, 42, {}];
  for (const x of ten) {
    // main.js chỉ gọi khoiPhuc/xoa sau bkFile = timTrongKho (không thao tác trên đường dẫn do giao diện gửi): đây là cổng đường dẫn
    assert.throws(() => K.timTrongKho([d.bk], x), e => e.code === 'KHONG_CO', 'timTrongKho từ chối ' + String(x));
  }
  assert.throws(() => K.xoa([d.bk], nan, d.s.file, CT.docTuDb(d.s.db)), e => e.code === 'KHONG_CO' || /không còn|khong/i.test(e.message));
  assert.throws(() => K.xoa([d.bk], thuNhan, d.s.file, CT.docTuDb(d.s.db)));
  assert.ok(fs.existsSync(nan) && fs.existsSync(thuNhan), 'tệp ngoài kho không bị xóa');
  assert.deepEqual(dauVet(nan), sNan); assert.equal(H.sha(thuNhan), sTxt);
  assert.deepEqual(d.state(), before);
  assert.deepEqual(K.lietKe([d.bk]).items, [], 'kho trống: tệp ngoài kho không được liệt kê');
});

test('TC-34 symlink/junction trong kho trỏ ra ngoài: không được liệt kê và không khôi phục/xóa được, tệp đích nguyên byte', async t => {
  const d = H.dich(t); fs.mkdirSync(d.bk, {recursive: true});
  const ngoai = tmp(t, 'hak-d8-ln-'); const goc = await H.banCungUuid(t, d, 'L', 2); const dich = path.join(ngoai, 'that.sqlite'); fs.copyFileSync(goc, dich); fs.copyFileSync(Manifest.sidecar(goc), Manifest.sidecar(dich));
  const lk = path.join(d.bk, 'tu-dong-2026-11-14.sqlite');
  try { fs.symlinkSync(dich, lk); } catch (e) { t.skip('không tạo được symlink trên nền này: ' + e.code); return; }
  const before = d.state(), s0 = dauVet(dich);
  assert.deepEqual(K.lietKe([d.bk]).items, [], 'liên kết không phải tệp thường: không liệt kê');
  assert.throws(() => K.timTrongKho([d.bk], lk), e => e.code === 'KHONG_CO'); assert.throws(() => K.khoiPhuc(d.s, lk, SCHEMA_VERSION), 'khoiPhuc trực tiếp trên symlink cũng từ chối (assertSnapshot)');
  assert.throws(() => K.xoa([d.bk], lk, d.s.file, CT.docTuDb(d.s.db)));
  assert.deepEqual(dauVet(dich), s0); assert.equal(Object.keys(d.s.load().rs).length, 1);
  assert.deepEqual(d.state(), before);
});

test('TC-34 gói bị hỏng một bit (SHA manifest lệch) / cắt dở / manifest thiếu / manifest ghi schema mới hơn: mọi đường khôi phục từ chối trước khi ghi, DB đích nguyên vẹn', async t => {
  const d = H.dich(t); const before = d.state();
  const mo = async tag => H.banCungUuid(t, d, tag, 2);
  // (1) lật một bit giữa tệp
  const f1 = await mo('B1'); const b = fs.readFileSync(f1); b[Math.floor(b.length / 2)] ^= 0x01; fs.writeFileSync(f1, b);
  // (2) cắt dở
  const f2 = await mo('B2'); fs.truncateSync(f2, Math.floor(fs.statSync(f2).size / 2));
  // (3) mất manifest
  const f3 = await mo('B3'); fs.rmSync(Manifest.sidecar(f3));
  // (4) manifest nói schema mới hơn (sửa nội dung manifest)
  const f4 = await mo('B4'); const m = JSON.parse(fs.readFileSync(Manifest.sidecar(f4), 'utf8')); m.schemaVersion = SCHEMA_VERSION + 9; fs.writeFileSync(Manifest.sidecar(f4), JSON.stringify(m));
  for (const [i, f] of [f1, f2, f3, f4].entries()) {
    const nguon = dauVet(f);
    if (i !== 2) assert.equal(K.kiemTra(f, SCHEMA_VERSION).ok, false, 'ca ' + (i + 1) + ' kiemTra không ok');   // ca 3 (mất manifest) bị chặn ở bước khôi phục, kiemTra chỉ đọc cấu trúc
    assert.throws(() => K.khoiPhuc(d.s, f, SCHEMA_VERSION), i === 2 ? /thiếu manifest/i : /./, 'ca ' + (i + 1) + ' khoiPhuc phải ném lỗi');
    assert.throws(() => K.khoiPhucChuRong(d.s, f, Object.keys(d.s.load().rs)[0], 'overwrite', SCHEMA_VERSION), 'ca ' + (i + 1) + ' khoiPhucChuRong');
    assert.deepEqual(dauVet(f), nguon, 'ca ' + (i + 1) + ': gói lỗi không bị sửa/xóa');
    assert.deepEqual(d.state(), before, 'ca ' + (i + 1) + ': DB đích + registry + kho sao lưu của đích không đổi');
  }
});

test('TC-34 thiết kế gói: sao lưu là tệp .sqlite/.json + manifest .hakmanifest (không có định dạng zip/giải nén); mã khôi phục không có đường giải nén archive', () => {
  const src = ['backup.js', 'khosaoluu.js', 'backup-manifest.js', 'autobackup.js', 'datamove.js'].map(n => fs.readFileSync(path.join(__dirname, '..', 'src', n), 'utf8')).join('\n');
  assert.ok(!/jszip|adm-zip|unzipper|extract-zip|\.zip\b|yauzl|tar\./i.test(src), 'mã sao lưu/khôi phục không đọc/giải nén gói nén');
  const loai = K.lietKe([]); assert.deepEqual(loai.items, []);
  // mọi tên được kho nhận phải là tệp phẳng .sqlite/.json (regex LOAI không cho dấu phân cách đường dẫn)
  const mau = ['tu-dong-2026-11-14.sqlite', 'HoSoKhaiThac_SaoLuu_20261120-080000-000.json', 'truoc-khoi-phuc-lo-abc.sqlite'];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-d8-ten-')); try {
    for (const n of mau) fs.writeFileSync(path.join(dir, n), 'x');
    for (const n of ['x.zip', 'tu-dong-2026-11-14.sqlite.zip', 'tu-dong-..-..-etc.sqlite', 'HoSoKhaiThac_SaoLuu_a b.sqlite']) fs.writeFileSync(path.join(dir, n), 'x');
    assert.deepEqual(K.lietKe([dir]).items.map(x => x.name).sort(), mau.slice().sort(), 'chỉ tên đúng dạng phẳng được nhận');
  } finally { H.rmq(dir); }
});
