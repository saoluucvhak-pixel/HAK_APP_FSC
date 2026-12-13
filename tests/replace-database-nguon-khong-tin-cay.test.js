'use strict';
/* Nguồn KHÔNG TIN CẬY bị từ chối trước khi chạm dữ liệu thật (replaceDatabase = bước cutover của restore SQLite vật lý).
 * Manifest chỉ là metadata toàn vẹn, KHÔNG phải chữ ký: kẻ tạo bản sao lưu giả có thể tự tính lại SHA-256. Vì vậy ranh giới tin cậy là Registry
 * (databaseId do máy này ghim cho MST) + định danh nhúng trong SQLite + xác nhận admin (authorized). Mỗi ca khẳng định: ném lỗi, SQLite đích nguyên byte,
 * Registry nguyên byte, tệp xác thực nguyên byte, không journal/stage/.thay- mồ côi, bản cũ mở lại được. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Store, SCHEMA_VERSION} = require('../src/store');
const DM = require('../src/datamove');
const CT = require('../src/congtygp');
const M = require('../src/backup-manifest');
const DsCongTy = require('../src/congty-ds');
const H = require('./helpers/dot8-hien-truong');

const MST = '0400000001';
const AUTH = ['local-account.json', 'company-users.json', 'license-clock.bin', 'license-' + MST + '.haklic', 'license.haklic'];

async function nguon(t, {mst = MST, ten = 'Công ty A', tag = 'N', sua} = {}) {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-nktc-')); t.after(() => H.rmq(r));
  const f = path.join(r, 'nguon.sqlite');
  const s = new Store(f); CT.ganVaoStore(s, H.gp(mst, ten)); s.save(H.duLieu(tag, 2));
  const b = CT.docTuDb(s.db), v = s.db.pragma('user_version', {simple: true}); s.close();
  M.write(f, b, v, new Date().toISOString(), '3.9.1', 'manual');
  if (sua) sua(f, b, v);
  return {f, b, v};
}
function quanSat(d) {
  const dir = path.dirname(d.s.file);
  return () => ({db: H.sha(d.s.file), reg: H.sha(d.registry), auth: H.bamXacThuc(d.userDir, AUTH), dir: fs.readdirSync(dir).filter(n => !/-(wal|shm)$/.test(n)).sort(), ud: fs.readdirSync(d.userDir).sort()});
}
async function thuTuChoi(t, ten, {chuanBi, opts = {}, ma}) {
  await t.test(ten, async t2 => {
    const d = H.dich(t2, {mst: MST, tag: 'A'});
    H.ghiXacThuc(d.userDir, MST);
    const src = await chuanBi(t2, d);
    d.s.close();
    const truoc = quanSat(d)(), cu = JSON.stringify((() => { const x = new Store(d.s.file); try { return x.load(); } finally { x.close(); } })());
    const sau0 = quanSat(d)();   // mở Store có thể ghi WAL header: lấy mốc SAU lần đọc đối chứng
    assert.ok(truoc && sau0);
    const bk = path.join(d.root, 'rb');
    await assert.rejects(() => DM.replaceDatabase({sourceFile: src, targetFile: d.s.file, backupDir: bk, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f), userDir: d.userDir, mst: MST, requireExistingTarget: true, ...opts}),
      e => { if (ma) assert.match(String(e.code), ma, e.code + ': ' + e.message); return true; });
    assert.deepEqual(quanSat(d)(), sau0, 'đích, Registry, tệp xác thực và thư mục dữ liệu không đổi');
    const x = new Store(d.s.file);
    try { assert.equal(JSON.stringify(x.load()), cu, 'dữ liệu cũ còn nguyên'); assert.ok(CT.docTuDb(x.db).databaseId); } finally { x.close(); }
  });
}

test('replaceDatabase từ chối nguồn không tin cậy trước khi chạm dữ liệu thật', async t => {
  await thuTuChoi(t, 'manifest giả tự nhất quán (SHA tính lại) nhưng databaseId khác, chưa có xác nhận admin: DB_ID_MISMATCH', {
    chuanBi: async t2 => (await nguon(t2)).f, ma: /DB_ID_MISMATCH/
  });
  await thuTuChoi(t, 'có allowDatabaseIdChange nhưng thiếu authorized: DB_ID_MISMATCH', {
    chuanBi: async t2 => (await nguon(t2)).f, opts: {allowDatabaseIdChange: true}, ma: /DB_ID_MISMATCH/
  });
  await thuTuChoi(t, 'xác nhận đủ nhưng bản sao của CÔNG TY KHÁC (MST khác): MST_MISMATCH', {
    chuanBi: async t2 => (await nguon(t2, {mst: '0401234567'})).f, opts: {allowDatabaseIdChange: true, authorized: true}, ma: /MST_MISMATCH/
  });
  await thuTuChoi(t, 'payload bị sửa sau khi lập manifest (SHA-256 lệch)', {
    chuanBi: async t2 => (await nguon(t2, {sua: f => { const b = fs.readFileSync(f); b[b.length - 1] ^= 0xff; fs.writeFileSync(f, b); }})).f,
    opts: {allowDatabaseIdChange: true, authorized: true}
  });
  await thuTuChoi(t, 'bản SQLite bị cắt cụt (đĩa hỏng) dù manifest còn', {
    chuanBi: async t2 => (await nguon(t2, {sua: f => { const b = fs.readFileSync(f); fs.writeFileSync(f, b.subarray(0, 4096)); }})).f,
    opts: {allowDatabaseIdChange: true, authorized: true}
  });
  await thuTuChoi(t, 'thiếu manifest (bản chép tay, không rõ nguồn gốc)', {
    chuanBi: async t2 => (await nguon(t2, {sua: f => fs.rmSync(M.sidecar(f))})).f,
    opts: {allowDatabaseIdChange: true, authorized: true}, ma: /MISSING_MANIFEST/
  });
  await thuTuChoi(t, 'manifest khai databaseId khác với databaseId nhúng trong SQLite (nhãn dán sai)', {
    chuanBi: async t2 => (await nguon(t2, {sua: (f, b, v) => {
      const doc = JSON.parse(fs.readFileSync(M.sidecar(f), 'utf8')); doc.databaseId = '99999999-9999-4999-8999-999999999999';
      fs.writeFileSync(M.sidecar(f), JSON.stringify(doc));
    }})).f,
    opts: {allowDatabaseIdChange: true, authorized: true}
  });
  await thuTuChoi(t, 'manifest khai productId khác', {
    chuanBi: async t2 => (await nguon(t2, {sua: f => { const doc = JSON.parse(fs.readFileSync(M.sidecar(f), 'utf8')); doc.productId = 'com.evil.app'; fs.writeFileSync(M.sidecar(f), JSON.stringify(doc)); }})).f,
    opts: {allowDatabaseIdChange: true, authorized: true}
  });
  await thuTuChoi(t, 'đổi databaseId mà không có hồ sơ Registry (thiếu userDir): DB_ID_MISMATCH', {
    chuanBi: async t2 => (await nguon(t2)).f, opts: {allowDatabaseIdChange: true, authorized: true, userDir: undefined}, ma: /DB_ID_MISMATCH/
  });
  await thuTuChoi(t, 'Registry ghim databaseId KHÁC với SQLite đích (Registry không tin cậy khớp): đổi bị hoàn tác, đích và Registry nguyên byte', {
    chuanBi: async (t2, d) => {
      const ds = DsCongTy.docDs(d.userDir), it = DsCongTy.tim(ds, MST);
      const khac = JSON.parse(JSON.stringify(ds)); (khac.items || khac.congTy || []).forEach(x => { if (x.mst === MST) x.databaseId = '88888888-8888-4888-8888-888888888888'; });
      fs.writeFileSync(d.registry, JSON.stringify(khac)); assert.ok(it);
      return (await nguon(t2)).f;
    }, opts: {allowDatabaseIdChange: true, authorized: true}
  });
});

test('nguồn sao lưu đang có journal dang dở hoặc còn WAL chưa checkpoint bị từ chối trước khi chạm đích', async t => {
  for (const [ten, sua, ma] of [['journal manifest dang dở', f => fs.writeFileSync(M.journal(f), '{}'), /SOURCE_BUSY/], ['WAL có dữ liệu', f => fs.writeFileSync(f + '-wal', 'x'), /SOURCE_WAL/]]) {
    await thuTuChoi(t, ten, {chuanBi: async t2 => (await nguon(t2, {sua})).f, opts: {allowDatabaseIdChange: true, authorized: true}, ma});
  }
});
