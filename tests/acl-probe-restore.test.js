'use strict';
/* Tự kiểm lệnh restore/recover của scripts/acl-probe.js (dùng trong kiểm thử NTFS Standard User trên Windows):
 * chạy probe như tiến trình con, đi qua DM.replaceDatabase thật. Trên Linux không đặt ACL; mục đích là chứng minh
 * probe gọi đúng mã sản phẩm, trả kết quả đúng và trạng thái cuối (SHA-256, databaseId, registry, file rác) đúng. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const F = require('../scripts/acl-fixture');
const PROBE = path.join(__dirname, '..', 'scripts', 'acl-probe.js');

const probe = (...a) => {
  const r = cp.spawnSync(process.execPath, [PROBE, ...a], {encoding: 'utf8', env: {...process.env}});
  const dong = r.stdout.trim().split(/\r?\n/).filter(Boolean);
  return JSON.parse(dong[dong.length - 1]);
};
const hienTruong = t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-acl-probe-')); t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const dir = path.join(root, 'D'), bk = path.join(root, 'bk'), ud = path.join(root, 'ud'); fs.mkdirSync(bk);
  return {root, dir, bk, ud, target: path.join(dir, 'hakqn.sqlite'), src: path.join(root, 'nguon.sqlite')};
};

test('probe restore cùng databaseId: đích nhận dữ liệu bản sao lưu, giữ databaseId, không file rác', t => {
  const h = hienTruong(t); const goc = F.taoDbGan(h.target); F.taoNguon(h.target, h.src, {sameId: true});
  const shaNguon = F.sha(h.src);
  const o = probe('restore', h.dir, h.src, h.bk);
  assert.equal(o.ok, true, JSON.stringify(o)); assert.equal(o.databaseIdChanged, false);
  assert.deepEqual(F.docCsdl(h.target), {tag: 'MOI', databaseId: goc.databaseId});
  assert.equal(F.sha(h.src), shaNguon, 'nguồn không đổi'); assert.deepEqual(F.rac(h.dir), []);
});

test('probe restore khác databaseId có ủy quyền: journal Registry ở userDir, registry cập nhật databaseId mới', t => {
  const h = hienTruong(t); const goc = F.taoDbGan(h.target); F.taoRegistry(h.ud, h.dir, goc.databaseId);
  const moi = F.taoNguon(h.target, h.src, {sameId: false});
  assert.notEqual(moi.databaseId, goc.databaseId);
  const o = probe('restore', h.dir, h.src, h.bk, h.ud, F.MST);
  assert.equal(o.ok, true, JSON.stringify(o)); assert.equal(o.databaseIdChanged, true);
  assert.deepEqual(F.docCsdl(h.target), {tag: 'MOI', databaseId: moi.databaseId});
  assert.equal(F.regId(h.ud), moi.databaseId); assert.deepEqual(F.rac(h.dir), []);
});

test('probe restore bị từ chối (nguồn sai manifest): báo lỗi, đích nguyên byte, không file rác; recover rỗng', t => {
  const h = hienTruong(t); F.taoDbGan(h.target); F.taoNguon(h.target, h.src, {sameId: true});
  fs.appendFileSync(h.src, Buffer.from('rac')); // nguồn bị sửa sau khi ghi manifest
  const truoc = F.sha(h.target);
  const o = probe('restore', h.dir, h.src, h.bk);
  assert.equal(o.ok, false, JSON.stringify(o)); assert.ok(o.code, 'có mã lỗi');
  assert.equal(F.sha(h.target), truoc); assert.deepEqual(F.rac(h.dir), []);
  const r = probe('recover', h.dir); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.n, 0);
});
