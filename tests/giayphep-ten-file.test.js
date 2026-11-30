'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {GiayPhep, FILE_NAME} = require('../src/giayphep');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('./helpers/hak-issuer');

const PRODUCT = 'com.hakgroup.hakqn', MAY = b64(crypto.randomBytes(16)), KHOA = taoKhoaThu();
const id = x => x;
function gp(t, dir, over = {}) {
  if (!dir) { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gp-ten-')); t.after(() => fs.rmSync(dir, {recursive: true, force: true})); }
  return new GiayPhep({dir, product: PRODUCT, tenHienThi: 'T', issuer: KHOA.publicKey, protect: id, unprotect: id, layMaMay: async () => MAY, ...over});
}
async function kichHoat(a) {
  const {wire} = await a.taoYeuCau();
  const r = await a.nhan(maPhanHoi(wire, KHOA), taoFile(wire, KHOA));
  assert.equal(r.ok, true);
}

test('mặc định fileName là license.haklic', t => {
  const a = gp(t);
  assert.equal(a.fileName, FILE_NAME);
  assert.equal(path.basename(a.file), 'license.haklic');
});

test('doiTenFile: file cũ mất, file mới có và hợp lệ khi mở bằng fileName mới', async t => {
  const a = gp(t);
  await kichHoat(a);
  assert.ok(fs.existsSync(path.join(a.dir, 'license.haklic')));
  a.doiTenFile('license-4001234567.haklic');
  assert.equal(a.fileName, 'license-4001234567.haklic');
  assert.ok(!fs.existsSync(path.join(a.dir, 'license.haklic')));
  assert.ok(fs.existsSync(path.join(a.dir, 'license-4001234567.haklic')));
  const b = gp(t, a.dir, {fileName: 'license-4001234567.haklic'});
  assert.equal((await b.kiemTra()).valid, true);
});

test('doiTenFile: thay thế file đích đã có; không có file nguồn vẫn không lỗi', async t => {
  const a = gp(t);
  fs.writeFileSync(path.join(a.dir, 'license-1.haklic'), 'cu');
  await kichHoat(a);
  a.doiTenFile('license-1.haklic');
  assert.notEqual(fs.readFileSync(path.join(a.dir, 'license-1.haklic'), 'utf8'), 'cu');
  const c = gp(t, a.dir, {fileName: 'license-2.haklic'});
  assert.doesNotThrow(() => c.doiTenFile('license-3.haklic'));
});

test('doiTenFile: tên không hợp lệ bị từ chối', t => {
  const a = gp(t);
  for (const ten of ['../x.haklic', 'a.txt', 'a/b.haklic', 'a\\b.haklic', '', '.haklic', null])
    assert.throws(() => a.doiTenFile(ten), undefined, String(ten));
  assert.equal(a.fileName, 'license.haklic');
});

test('hai GiayPhep khác fileName cùng dir không thấy giấy phép của nhau', async t => {
  const a = gp(t, null, {fileName: 'license-1.haklic'});
  await kichHoat(a);
  const b = gp(t, a.dir, {fileName: 'license-2.haklic'});
  assert.equal((await b.kiemTra()).code, 'MISSING');
  assert.equal((await a.kiemTra()).valid, true);
});

test('M3 constructor: fileName không hợp lệ bị từ chối (cùng quy tắc doiTenFile)', t => {
  for (const ten of ['../x.haklic', 'a.txt', 'a/b.haklic', 'a\\b.haklic', '.haklic'])
    assert.throws(() => gp(t, null, {fileName: ten}), undefined, String(ten));
  assert.equal(gp(t, null, {fileName: 'license-4001234567.haklic'}).fileName, 'license-4001234567.haklic');
});
