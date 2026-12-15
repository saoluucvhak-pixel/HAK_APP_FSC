'use strict';
/* Dọn tệp đích cũ (hakqn.sqlite*.thay-<stamp>) sau khi đổi thư mục dữ liệu ở chế độ ghi đè đã commit cấu hình mà máy tắt trước khi xóa xong.
 * Báo cáo KCS 06/12/2026 mục m8: trước đây recoverInterrupted chỉ đổi tên tệp .thay- lại khi đích vắng, nên khi đích đã có các tệp này nằm lại vô thời hạn.
 * Nay relocate ghi phiếu DON_THAY ngay sau commit; recoverInterrupted chỉ xóa đúng các tệp có trong phiếu khi đích còn và bản truoc-ghi-de còn. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const DM = require('../src/datamove');

const STAMP = '2026-12-15T07-04-19-123Z';
function hienTruong(t, {phieu, coBackup = true, coDich = true} = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-donthay-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const dir = path.join(root, 'dich'), bk = path.join(root, 'backups'); fs.mkdirSync(dir); fs.mkdirSync(bk);
  const backupFile = path.join(bk, 'truoc-ghi-de-' + STAMP + '.sqlite');
  if (coBackup) fs.writeFileSync(backupFile, 'ban du phong');
  if (coDich) fs.writeFileSync(path.join(dir, 'hakqn.sqlite'), 'ban moi');
  const thay = ['', '-wal'].map(x => 'hakqn.sqlite' + x + '.thay-' + STAMP);
  for (const n of thay) fs.writeFileSync(path.join(dir, n), 'ban cu');
  fs.writeFileSync(path.join(dir, 'ghi-chu.txt'), 'khong lien quan');
  fs.writeFileSync(path.join(dir, DM.DON_THAY), JSON.stringify(phieu || {v: 1, files: thay, backupFile}));
  return {dir, thay, backupFile};
}
const ds = d => fs.readdirSync(d).filter(n => !n.includes('.hak-writer-lock')).sort();   // bỏ tệp khóa ghi của database-lease

test('đã commit, đích và bản truoc-ghi-de còn: xóa đúng các tệp .thay- trong phiếu và xóa phiếu, không đụng tệp khác', t => {
  const h = hienTruong(t);
  const done = DM.recoverInterrupted(h.dir);
  assert.deepEqual(ds(h.dir), ['ghi-chu.txt', 'hakqn.sqlite']);
  assert.equal(fs.readFileSync(path.join(h.dir, 'hakqn.sqlite'), 'utf8'), 'ban moi');
  assert.ok(fs.existsSync(h.backupFile), 'bản dự phòng giữ nguyên');
  assert.equal(done.filter(s => /xóa tệp đích cũ/.test(s)).length, 2);
  assert.deepEqual(DM.recoverInterrupted(h.dir), [], 'chạy lại không còn gì để làm');
});

test('bản truoc-ghi-de không còn: giữ nguyên tệp .thay- và phiếu (không làm mất bản cũ)', t => {
  const h = hienTruong(t, {coBackup: false});
  DM.recoverInterrupted(h.dir);
  for (const n of h.thay) assert.ok(fs.existsSync(path.join(h.dir, n)), n);
  assert.ok(fs.existsSync(path.join(h.dir, DM.DON_THAY)));
});

test('phiếu nêu tệp ngoài mẫu .thay-<stamp> (đường dẫn lạ, chính tệp đích): không xóa gì', t => {
  for (const files of [['../ghi-chu.txt'], ['hakqn.sqlite'], ['ghi-chu.txt'], ['hakqn.sqlite.thay-abc']]) {
    const h = hienTruong(t, {phieu: {v: 1, files, backupFile: path.join(os.tmpdir(), 'khong-co')}});
    fs.writeFileSync(path.join(path.dirname(h.dir), 'backups', 'x'), '');
    const h2files = ds(h.dir);
    DM.recoverInterrupted(h.dir);
    assert.deepEqual(ds(h.dir), h2files, JSON.stringify(files));
  }
  const h = hienTruong(t);
  fs.writeFileSync(path.join(h.dir, DM.DON_THAY), JSON.stringify({v: 1, files: ['hakqn.sqlite'], backupFile: h.backupFile}));
  DM.recoverInterrupted(h.dir);
  assert.equal(fs.readFileSync(path.join(h.dir, 'hakqn.sqlite'), 'utf8'), 'ban moi', 'không bao giờ xóa chính tệp đích');
});

test('phiếu hỏng (ghi dở) hoặc tệp tạm của phiếu: không xóa tệp .thay-, dọn tệp tạm', t => {
  const h = hienTruong(t);
  fs.writeFileSync(path.join(h.dir, DM.DON_THAY), '{"v":1,"fil');
  fs.writeFileSync(path.join(h.dir, DM.DON_THAY + '.tmp'), '{');
  DM.recoverInterrupted(h.dir);
  for (const n of h.thay) assert.ok(fs.existsSync(path.join(h.dir, n)), n);
  assert.equal(fs.existsSync(path.join(h.dir, DM.DON_THAY + '.tmp')), false);
});

test('không có phiếu, đích đã là bản mới: không đặt -wal cũ cạnh bản mới (SQLite sẽ áp WAL cũ lên bản mới)', t => {
  const h = hienTruong(t);
  fs.unlinkSync(path.join(h.dir, DM.DON_THAY));
  DM.recoverInterrupted(h.dir);
  assert.equal(fs.existsSync(path.join(h.dir, 'hakqn.sqlite-wal')), false);
  for (const n of h.thay) assert.ok(fs.existsSync(path.join(h.dir, n)), 'giữ bản cũ ' + n);
});

test('đích vắng (ngắt giữa lúc cất bản cũ): khôi phục cả bộ file chính và -wal cùng dấu thời gian', t => {
  const h = hienTruong(t, {coDich: false});
  fs.unlinkSync(path.join(h.dir, DM.DON_THAY));
  DM.recoverInterrupted(h.dir);
  assert.deepEqual(ds(h.dir), ['ghi-chu.txt', 'hakqn.sqlite', 'hakqn.sqlite-wal']);
  assert.equal(fs.readFileSync(path.join(h.dir, 'hakqn.sqlite-wal'), 'utf8'), 'ban cu');
});
