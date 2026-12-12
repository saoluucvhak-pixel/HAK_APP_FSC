'use strict';
/* Bản sao lưu tốt (đã có manifest) phải còn NGUYÊN BYTE khi lần sao lưu/làm mới sau đó lỗi giữa chừng, và lần lỗi không được báo thành công.
 * Lỗi chèn ở tầng fs thật: ENOSPC, EBUSY, EPERM, EIO (đọc/ghi giữa chừng), ổ bị rút (thư mục biến mất) tại từng bước của đường làm mới tự sao lưu
 * (Manifest.publish qua AutoBackup.tuDong refresh) và đường sao lưu tay (backupAll). Sau lỗi: thử lại không lỗi thì thành công và bản mới đầy đủ. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {Store} = require('../src/store');
const AB = require('../src/autobackup');
const B = require('../src/backup');
const CT = require('../src/congtygp');
const M = require('../src/backup-manifest');
const H = require('./helpers/dot8-hien-truong');

const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const err = (code, msg) => Object.assign(new Error(msg || code), {code});
const ngay = H.day(2026, 11, 14);
function ganFs(name, pred, fault) {
  const real = fs[name]; let lan = 0;
  fs[name] = function (...a) { if (pred(...a)) { lan++; return fault.call(this, real, a, lan); } return real.apply(this, a); };
  return () => { fs[name] = real; return lan; };
}
async function hienTruong(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-btgn-')); t.after(() => H.rmq(root));
  const s = new Store(path.join(root, 'hakqn.sqlite'));
  s.save(H.duLieu('A')); CT.ganVaoStore(s, H.gp('0400000001', 'Công ty A'));
  t.after(() => { try { s.close(); } catch (_) {} });
  const dir = path.join(root, 'bk');
  const r = await AB.tuDong(s, {dir, now: ngay}); assert.ok(r.ok, r.error);
  const chup = () => Object.fromEntries(fs.readdirSync(dir).map(n => [n, sha(path.join(dir, n))]));
  s.save(H.duLieu('A', 3), {allowBulkDelete: true});   // dữ liệu đổi: lần làm mới sau phải chứa 3 chủ rừng
  return {s, dir, root, file: r.file, truoc: chup(), chup};
}
const dem = f => { const x = new Store(f); try { return Object.keys(x.load().rs).length; } finally { x.close(); } };

const LOI = [
  ['EBUSY khi đổi tên bản mới vào chỗ bản cũ (payload)', 'renameSync', (a, b) => /\.tmp-\d+$/.test(String(a)) && /tu-dong-2026-11-14\.sqlite$/.test(String(b)), () => err('EBUSY', 'EBUSY: resource busy or locked')],
  ['EPERM khi công bố manifest mới', 'renameSync', (a, b) => /\.hakmanifest\.pending-/.test(String(a)), () => err('EPERM', 'EPERM: operation not permitted')],
  ['ENOSPC khi chép bản dự phòng (.previous)', 'copyFileSync', (a, b) => /\.previous-/.test(String(b)), () => err('ENOSPC', 'ENOSPC: no space left on device')],
  ['ENOSPC khi chép manifest dự phòng', 'copyFileSync', (a, b) => /\.hakmanifest\.previous-/.test(String(b)), () => err('ENOSPC', 'ENOSPC: no space left on device')],
  ['ENOSPC khi ghi manifest chờ (.pending), ghi dở', 'writeFileSync', f => /\.hakmanifest\.pending-/.test(String(f)), (real, a) => { real.call(fs, a[0], String(a[1]).slice(0, 10), a[2]); throw err('ENOSPC'); }],
  ['EIO khi fsync bản staging', 'fsyncSync', () => true, () => { throw err('EIO', 'EIO: i/o error, fsync'); }],
  ['ổ bị rút: thư mục sao lưu biến mất khi ghi journal', 'openSync', f => /\.hakjournal\.start-/.test(String(f)), (real, a, lan) => { throw err('ENODEV', 'ENODEV: no such device'); }]
];
for (const [ten, ham, pred, fault] of LOI) {
  test('tự sao lưu làm mới gặp ' + ten + ': bản tốt cũ nguyên byte, báo lỗi (không thành công giả), thử lại thì ra bản mới', async t => {
    const f = await hienTruong(t);
    const go = ganFs(ham, (...a) => pred(...a), fault);
    let r, lan; try { r = await AB.tuDong(f.s, {dir: f.dir, now: ngay, refresh: true}); } finally { lan = go(); }
    assert.ok(lan > 0, 'lỗi chèn phải thực sự được kích hoạt');
    assert.equal(r.ok, false, 'phải báo lỗi: ' + JSON.stringify(r));
    assert.deepEqual(f.chup(), f.truoc, 'mọi tệp trong thư mục sao lưu nguyên byte (bản tốt + manifest), không tệp tạm/journal mồ côi');
    assert.ok(M.verify(f.file, CT.docTuDb(f.s.db)), 'bản cũ vẫn xác minh được');
    assert.equal(dem(f.file.replace(/\.sqlite$/, '') && (() => { const c = path.join(f.root, 'doc.sqlite'); fs.copyFileSync(f.file, c); return c; })()), 1);
    const r2 = await AB.tuDong(f.s, {dir: f.dir, now: ngay, refresh: true});
    assert.ok(r2.ok, r2.error);
    const c2 = path.join(f.root, 'doc2.sqlite'); fs.copyFileSync(f.file, c2);
    assert.equal(dem(c2), 3, 'sau khi thử lại bản làm mới chứa dữ liệu mới');
    assert.ok(M.verify(f.file, CT.docTuDb(f.s.db)));
  });
}

test('tự sao lưu làm mới: db.backup lỗi giữa chừng (EIO): bản tốt cũ nguyên byte, không tệp tạm', async t => {
  const f = await hienTruong(t);
  const real = f.s.db.backup.bind(f.s.db);
  f.s.db.backup = async dest => { await real(dest); fs.truncateSync(dest, 2048); throw err('EIO', 'EIO: i/o error'); };
  let r; try { r = await AB.tuDong(f.s, {dir: f.dir, now: ngay, refresh: true}); } finally { delete f.s.db.backup; }
  assert.equal(r.ok, false);
  assert.deepEqual(f.chup(), f.truoc);
});

test('tự sao lưu làm mới: bản SQLite mới bị cắt cụt/hỏng sau khi chép (đĩa lỗi) bị từ chối trước khi chạm bản tốt', async t => {
  const f = await hienTruong(t);
  const real = f.s.db.backup.bind(f.s.db);
  f.s.db.backup = async dest => { await real(dest); const b = fs.readFileSync(dest); fs.writeFileSync(dest, b.subarray(0, Math.floor(b.length / 2))); };
  let r; try { r = await AB.tuDong(f.s, {dir: f.dir, now: ngay, refresh: true}); } finally { delete f.s.db.backup; }
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.deepEqual(f.chup(), f.truoc);
});

test('sao lưu tay (backupAll) lỗi ở từng bước: các bản tốt có sẵn nguyên byte; bản dở không có manifest hợp lệ thì không tồn tại; không báo thành công', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-btgn2-')); t.after(() => H.rmq(root));
  const s = new Store(path.join(root, 'hakqn.sqlite')); t.after(() => { try { s.close(); } catch (_) {} });
  s.save(H.duLieu('A')); CT.ganVaoStore(s, H.gp('0400000001', 'Công ty A'));
  const out = path.join(root, 'bk');
  const tot = await B.backupAll({db: s.db, data: s.load(), outDir: out, createDirs: true, now: () => new Date(2026, 10, 13, 9, 0, 0)});
  assert.ok(tot.ok, tot.message);
  const chup = () => Object.fromEntries(fs.readdirSync(out).map(n => [n, sha(path.join(out, n))]));
  const truoc = chup();
  const ca = [
    ['hook trước JSON ném EIO', {hooks: {beforeJson: () => { throw err('EIO', 'EIO'); }}}],
    ['hook trước SQLite ném ENOSPC', {hooks: {beforeSqlite: () => { throw err('ENOSPC', 'ENOSPC'); }}}],
    ['SQLite chép xong rồi mất ổ', {hooks: {afterSqliteCopy: () => { throw err('EIO', 'EIO'); }}}],
    ['ghi JSON tạm ENOSPC giữa chừng', {io: {...fs, writeFileSync: (f, d, o) => { if (/\.json\.tmp-/.test(String(f))) { fs.writeFileSync(f, String(d).slice(0, 30)); throw err('ENOSPC'); } return fs.writeFileSync(f, d, o); }}}],
    ['đọc lại JSON tạm EIO', {io: {...fs, readFileSync: (f, o) => { if (/\.json\.tmp-/.test(String(f))) throw err('EIO'); return fs.readFileSync(f, o); }}}]
  ];
  for (const [ten, extra] of ca) {
    const r = await B.backupAll({db: s.db, data: s.load(), outDir: out, now: () => new Date(2026, 10, 13, 10, 0, 0), ...extra});
    assert.equal(r.ok, false, ten);
    for (const [n, h] of Object.entries(truoc)) assert.equal(sha(path.join(out, n)), h, ten + ': bản tốt ' + n + ' nguyên byte');
    for (const n of fs.readdirSync(out)) {
      if (n in truoc) continue;
      assert.ok(!/\.tmp-|\.hakjournal|\.previous-|\.pending-/.test(n), ten + ': tệp dở ' + n);
      if (/\.(json|sqlite)$/.test(n)) assert.ok(M.verify(path.join(out, n), CT.docTuDb(s.db)), ten + ': ' + n + ' phải có manifest xác minh được');
    }
    for (const m of r.manifests) assert.ok(fs.existsSync(m.file));
    for (const n of fs.readdirSync(out)) if (n.endsWith('.hakmanifest')) assert.ok(fs.existsSync(path.join(out, n.replace(/\.hakmanifest$/, ''))), 'manifest mồ côi ' + n);
  }
});
