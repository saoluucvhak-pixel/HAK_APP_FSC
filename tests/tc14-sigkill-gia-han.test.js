'use strict';
/* TC-14 / LC-46 — Gia hạn giấy phép bị GIẾT TIẾN TRÌNH THẬT (SIGKILL) ở từng pha ghi.
 * Gia hạn chỉ ghi bền vững MỘT tệp (license-<MST>.haklic, qua GiayPhep.luu); phiên yêu cầu nằm trong bộ nhớ, Registry/companies.json
 * không bị renew:submit ghi. Tiến trình con thật nhận gia hạn và bị treo tại: trong protect (chưa ghi gì), giữa lúc ghi tệp tạm (ghi dở),
 * sau ghi tệp tạm (trước fsync), sau fsync (trước đổi tên), sau đổi tên. Tiến trình cha SIGKILL rồi mở lại bằng đối tượng mới:
 *  • trước đổi tên: giấy phép cũ NGUYÊN BYTE, hợp lệ, hạn cũ; • sau đổi tên: giấy phép mới hợp lệ, hạn mới;
 *  • không bao giờ hỏng/không đọc được; tệp tạm mồ côi không ảnh hưởng; gia hạn lại (yêu cầu mới) thành công, thư mục còn đúng một tệp giấy phép
 *    cộng tối đa tệp tạm mồ côi của lần bị giết.
 *  • Tệp tạm được fsync trước khi đổi tên (kiểm bằng thứ tự lời gọi trong tiến trình con). */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {GiayPhep} = require('../src/giayphep');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('./helpers/hak-issuer');

const ROOT = path.join(__dirname, '..');
const PRODUCT = 'com.hakgroup.hakqn', MST = '4001234567';
const nowS = () => Math.floor(Date.now() / 1000);
const PROTECT_SRC = `
const protectGia = s => { const k = Buffer.alloc(32, 7), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv); const d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]); };
const unprotectGia = b => { const k = Buffer.alloc(32, 7), d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };`;
// eslint-disable-next-line no-new-func
const {protectGia, unprotectGia} = new Function('crypto', PROTECT_SRC + 'return {protectGia, unprotectGia};')(crypto);
const gp = (dir, khoa, may) => new GiayPhep({dir, product: PRODUCT, tenHienThi: 'HAKQN thử', issuer: khoa.publicKey, protect: protectGia, unprotect: unprotectGia, layMaMay: async () => may, fileName: 'license-' + MST + '.haklic'});

// Tiến trình con: tạo yêu cầu gia hạn, ký bằng khóa thử, nhận; treo (Atomics.wait) ở pha chỉ định và in READY.
const CON = `
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const [root, dir, khoaPem, khoaPub, may, newEnd, pha] = process.argv.slice(1);
${PROTECT_SRC}
const {GiayPhep} = require(path.join(root, 'src/giayphep'));
const {maPhanHoi, taoFile} = require(path.join(root, 'tests/helpers/hak-issuer'));
const khoa = {privateKey: crypto.createPrivateKey(khoaPem), publicKey: khoaPub};
const treo = () => { process.stdout.write('READY ' + pha + '\\n'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0); };
const thuTu = [];
const goc = {writeFileSync: fs.writeFileSync, fsyncSync: fs.fsyncSync, renameSync: fs.renameSync};
fs.writeFileSync = function (p, d, ...r) {
  if (/\\.tmp$/.test(String(p))) {
    thuTu.push('write');
    if (pha === 'giua-ghi') { goc.writeFileSync.call(this, p, Buffer.from(d).subarray(0, Math.floor(Buffer.from(d).length / 2)), ...r); treo(); }
    const kq = goc.writeFileSync.call(this, p, d, ...r);
    if (pha === 'sau-ghi-tam') treo();
    return kq;
  }
  return goc.writeFileSync.call(this, p, d, ...r);
};
fs.fsyncSync = function (fd) { thuTu.push('fsync'); const kq = goc.fsyncSync.call(this, fd); if (pha === 'sau-fsync') treo(); return kq; };
fs.renameSync = function (a, b) {
  if (/\\.tmp$/.test(String(a))) { thuTu.push('rename'); if (process.env.TC14_THU_TU) process.stderr.write('THU_TU ' + thuTu.join(',') + '\\n'); }
  const kq = goc.renameSync.call(this, a, b);
  if (/\\.tmp$/.test(String(a)) && pha === 'sau-doi-ten') treo();
  return kq;
};
(async () => {
  const a = new GiayPhep({dir, product: 'com.hakgroup.hakqn', tenHienThi: 'HAKQN thử', issuer: khoa.publicKey, layMaMay: async () => may, fileName: 'license-4001234567.haklic',
    protect: s => { if (pha === 'trong-protect') treo(); return protectGia(s); }, unprotect: unprotectGia});
  await a.kiemTra();
  const req = await a.taoYeuCau();
  const r = await a.nhan(maPhanHoi(req.wire, khoa), taoFile(req.wire, khoa, {config: {mst: '4001234567'}, expiresAt: +newEnd}), () => ({ok: true}));
  process.stdout.write('XONG ' + JSON.stringify(r) + '\\n');
  process.exit(0);
})().catch(e => { process.stdout.write('LOI ' + e.message + '\\n'); process.exit(3); });
`;

function chayCon(args, env = {}) {
  return new Promise((resolve, reject) => {
    const c = spawn(process.execPath, ['-e', CON, ...args], {env: {...process.env, ELECTRON_RUN_AS_NODE: '1', ...env}, stdio: ['ignore', 'pipe', 'pipe']});
    let out = '', err = '';
    const to = setTimeout(() => { c.kill('SIGKILL'); reject(new Error('quá thời gian: ' + out + err)); }, 20000);
    c.stdout.on('data', d => { out += d; if (/READY /.test(out)) c.kill('SIGKILL'); });
    c.stderr.on('data', d => { err += d; });
    c.on('exit', (code, sig) => { clearTimeout(to); resolve({code, sig, out, err}); });
  });
}

async function hienTruong(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc14-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const khoa = taoKhoaThu(), may = b64(crypto.randomBytes(16));
  const a = gp(dir, khoa, may), oldEnd = nowS() + 86400, newEnd = oldEnd + 86400;
  const r0 = await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(r0.wire, khoa), taoFile(r0.wire, khoa, {config: {mst: MST}, expiresAt: oldEnd}))).ok, true);
  const pem = khoa.privateKey.export({type: 'pkcs8', format: 'pem'});
  return {dir, khoa, may, a, oldEnd, newEnd, oldBytes: fs.readFileSync(a.file), args: pha => [ROOT, dir, pem, khoa.publicKey, may, String(newEnd), pha]};
}

const PHA = [
  ['trong-protect', 'cu'],
  ['giua-ghi', 'cu'],
  ['sau-ghi-tam', 'cu'],
  ['sau-fsync', 'cu'],
  ['sau-doi-ten', 'moi']
];

for (const [pha, mongDoi] of PHA) {
  test('TC-14/LC-46 SIGKILL thật khi gia hạn ở pha ' + pha + ': mở lại thấy giấy phép ' + (mongDoi === 'cu' ? 'CŨ nguyên byte' : 'MỚI') + ', không hỏng; gia hạn lại thành công', async t => {
    const h = await hienTruong(t);
    const ketQua = await chayCon(h.args(pha));
    assert.equal(ketQua.sig, 'SIGKILL', 'tiến trình con bị giết thật tại pha ' + pha + ': ' + ketQua.out + ketQua.err);
    assert.match(ketQua.out, new RegExp('READY ' + pha));
    const mo = gp(h.dir, h.khoa, h.may);
    const st = await mo.kiemTra();
    assert.equal(st.valid, true, 'giấy phép sau khi bị giết vẫn đọc được và hợp lệ: ' + JSON.stringify(st));
    if (mongDoi === 'cu') {
      assert.ok(fs.readFileSync(mo.file).equals(h.oldBytes), 'trước khi đổi tên: byte giấy phép cũ không đổi');
      assert.equal(mo.trangThai.expiresAt, h.oldEnd, 'hạn cũ');
    } else {
      assert.equal(mo.trangThai.expiresAt, h.newEnd, 'sau khi đổi tên: hạn mới');
    }
    const conLai = fs.readdirSync(h.dir).filter(f => f !== path.basename(mo.file));
    assert.ok(conLai.every(f => /^license-4001234567\.haklic\.[0-9a-f]{16}\.tmp$/.test(f)) && conLai.length <= 1, 'chỉ có thể còn tối đa một tệp tạm mồ côi: ' + conLai.join(','));
    // Gia hạn lại bằng yêu cầu mới trên đối tượng mở lại
    const end2 = h.newEnd + 86400;
    const r = await mo.taoYeuCau();
    const kq = await mo.nhan(maPhanHoi(r.wire, h.khoa), taoFile(r.wire, h.khoa, {config: {mst: MST}, expiresAt: end2}), () => ({ok: true}));
    assert.equal(kq.ok, true, JSON.stringify(kq));
    const mo2 = gp(h.dir, h.khoa, h.may);
    assert.equal((await mo2.kiemTra()).valid, true);
    assert.equal(mo2.trangThai.expiresAt, end2);
  });
}

test('TC-14: gia hạn ghi tệp tạm → fsync → đổi tên (thứ tự lời gọi trong tiến trình thật)', async t => {
  const h = await hienTruong(t);
  const ketQua = await chayCon(h.args('khong'), {TC14_THU_TU: '1'});
  assert.equal(ketQua.code, 0, ketQua.out + ketQua.err);
  assert.match(ketQua.out, /XONG \{"ok":true/);
  assert.match(ketQua.err, /THU_TU write,fsync,rename/);
  const mo = gp(h.dir, h.khoa, h.may);
  assert.equal((await mo.kiemTra()).valid, true);
  assert.equal(mo.trangThai.expiresAt, h.newEnd);
  assert.deepEqual(fs.readdirSync(h.dir), ['license-' + MST + '.haklic'], 'gia hạn bình thường không để lại tệp tạm');
});
