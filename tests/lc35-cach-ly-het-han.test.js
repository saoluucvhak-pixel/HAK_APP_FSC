'use strict';
/* LC-35 mở rộng: giấy phép công ty A hết hạn KHÔNG làm công ty B, C mất hiệu lực.
 * Mỗi công ty có file giấy phép riêng; các công ty dùng chung một đồng hồ chống lùi giờ (LicenseClock).
 * Mọi thời điểm đều lấy từ đồng hồ ảo `ms` (không trộn Date.now()), để kết quả không phụ thuộc tốc độ máy CI. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {GiayPhep} = require('../src/giayphep');
const {LicenseClock} = require('../src/license-clock');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('./helpers/hak-issuer');

const PRODUCT = 'com.hakgroup.hakqn', KHOA = taoKhoaThu(), NGAY = 86400;
const MAY = b64(crypto.randomBytes(16));
const protect = s => { const k = Buffer.alloc(32, 7), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv); const d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]); };
const unprotect = b => { const k = Buffer.alloc(32, 7), d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };
const CTY = {A: '4001234567', B: '0401447476', C: '0312345678'};

/* Ba công ty trên cùng một máy, cùng thư mục cấu hình, cùng đồng hồ. A hết hạn sau 10 ngày, B sau 60, C sau 90 (tính từ T0 của đồng hồ ảo). */
async function dungMay(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lc35x-')); t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const st = {ms: Date.now()};
  const T0 = Math.floor(st.ms / 1000);
  const clock = new LicenseClock({dir, protect, unprotect, now: () => st.ms});
  const tao = (k, c = clock) => new GiayPhep({dir, product: PRODUCT, tenHienThi: 'HAKQN', issuer: KHOA.publicKey, protect, unprotect, clock: c, now: () => st.ms,
    layMaMay: async () => MAY, fileName: 'license-' + CTY[k] + '.haklic'});
  const han = {A: T0 + 10 * NGAY, B: T0 + 60 * NGAY, C: T0 + 90 * NGAY};
  for (const k of ['A', 'B', 'C']) {
    const g = tao(k); const {wire} = await g.taoYeuCau();
    const r = await g.nhan(maPhanHoi(wire, KHOA), taoFile(wire, KHOA, {expiresAt: han[k], config: {TenCty: k, MST: CTY[k]}}));
    assert.equal(r.ok, true, k + ': ' + JSON.stringify(r));
  }
  const file = k => path.join(dir, 'license-' + CTY[k] + '.haklic');
  const bytes = Object.fromEntries(['A', 'B', 'C'].map(k => [k, fs.readFileSync(file(k))]));
  return {dir, st, clock, tao, han, file, bytes};
}
const ngayCon = (han, ms) => Math.max(0, Math.ceil((han * 1000 - ms) / 86400000));   // công thức hiển thị của sản phẩm (giayphep.status)

test('LC-35 biên ±1 giây: A hợp lệ đến hết giây trước hạn, hết hạn đúng tại hạn; B và C hợp lệ ở mọi thời điểm, số ngày còn lại đúng tuyệt đối', async t => {
  const m = await dungMay(t);
  const g = {A: m.tao('A'), B: m.tao('B'), C: m.tao('C')};
  for (const k of ['A', 'B', 'C']) assert.equal((await g[k].kiemTra()).valid, true, k);
  const E = m.han.A * 1000;
  for (const [ms, aHopLe] of [[E - 1000, true], [E - 1, true], [E, false], [E + 1, false], [E + 1000, false]]) {
    m.st.ms = ms;
    assert.equal(g.A.valid, aHopLe, 'A tại hạn' + (ms - E >= 0 ? '+' : '') + (ms - E) + 'ms');
    if (!aHopLe) assert.equal(g.A.status().code, 'EXPIRED');
    for (const k of ['B', 'C']) {
      assert.equal(g[k].valid, true, k + ' tại hạn A ' + (ms - E) + 'ms');
      const s = g[k].status();
      assert.equal(s.code, null); assert.equal(s.daysRemaining, ngayCon(m.han[k], ms), k + ' số ngày còn lại');
      assert.deepEqual(g[k].trangThai.config, {TenCty: k, MST: CTY[k]});
    }
  }
  // A đã hết hạn không "sống lại" khi đọc lại nhiều lần; trạng thái bộ nhớ của B, C không bị chạm
  for (let i = 0; i < 5; i++) { assert.equal(g.A.valid, false); assert.equal(g.B.valid, true); assert.equal(g.C.valid, true); }
  for (const k of ['A', 'B', 'C']) assert.deepEqual(fs.readFileSync(m.file(k)), m.bytes[k], 'file ' + k + ' không đổi');
});

test('LC-35 đóng/mở lại B (và C) sau khi A hết hạn: đối tượng mới đọc từ file vẫn hợp lệ, A mở lại vẫn EXPIRED', async t => {
  const m = await dungMay(t);
  m.st.ms = m.han.A * 1000 + 3 * 86400000;
  const A = m.tao('A'); assert.equal((await A.kiemTra()).valid, false); assert.equal(A.status().code, 'EXPIRED');
  for (let lan = 0; lan < 3; lan++) {   // mô phỏng đóng app rồi mở lại, mỗi lần một đồng hồ mới nạp từ đĩa
    const clock = new LicenseClock({dir: m.dir, protect, unprotect, now: () => m.st.ms});
    for (const k of ['B', 'C']) {
      const g = m.tao(k, clock); const r = await g.kiemTra();
      assert.equal(r.valid, true, k + ' lần mở ' + lan + ': ' + JSON.stringify(r));
      assert.equal(g.status().daysRemaining, ngayCon(m.han[k], m.st.ms));
    }
    const A2 = m.tao('A', clock); assert.equal((await A2.kiemTra()).valid, false); assert.equal(A2.status().code, 'EXPIRED');
    m.st.ms += 60 * 1000;
  }
  for (const k of ['A', 'B', 'C']) assert.deepEqual(fs.readFileSync(m.file(k)), m.bytes[k]);
});

test('LC-35 chuyển công ty A→B→C→A (trước và sau hạn A): mỗi lần chuyển đọc đúng file của công ty đó, không mang trạng thái sang công ty khác', async t => {
  const m = await dungMay(t);
  const kq = [];
  const chuyen = async k => { const g = m.tao(k); const r = await g.kiemTra(); kq.push(k + ':' + (r.valid ? 'OK' : r.code)); return g; };
  for (const k of ['A', 'B', 'C', 'A']) await chuyen(k);                 // trước hạn A
  m.st.ms = m.han.A * 1000;                                               // đúng thời điểm A hết hạn
  for (const k of ['A', 'B', 'C', 'A']) await chuyen(k);
  m.st.ms = m.han.B * 1000;                                               // B hết hạn: C vẫn còn
  for (const k of ['A', 'B', 'C', 'A']) await chuyen(k);
  assert.deepEqual(kq, ['A:OK', 'B:OK', 'C:OK', 'A:OK', 'A:EXPIRED', 'B:OK', 'C:OK', 'A:EXPIRED', 'A:EXPIRED', 'B:EXPIRED', 'C:OK', 'A:EXPIRED']);
  for (const k of ['A', 'B', 'C']) assert.deepEqual(fs.readFileSync(m.file(k)), m.bytes[k]);
});

test('LC-35 nhiều công ty kiểm tra đồng thời (Promise.all, nhiều vòng) quanh hạn A: kết quả nhất quán, không chéo trạng thái', async t => {
  const m = await dungMay(t);
  const E = m.han.A * 1000;
  for (const ms of [E - 1000, E - 1, E, E + 1, E + 1000]) {
    m.st.ms = ms;
    for (let vong = 0; vong < 5; vong++) {
      const ds = ['A', 'B', 'C', 'B', 'A', 'C'].map(k => [k, m.tao(k)]);
      const r = await Promise.all(ds.map(([, g]) => g.kiemTra()));
      ds.forEach(([k], i) => {
        const mong = k === 'A' ? ms < E : true;
        assert.equal(r[i].valid, mong, k + ' tại ' + (ms - E) + 'ms vòng ' + vong);
        if (r[i].valid) assert.deepEqual(r[i].config, {TenCty: k, MST: CTY[k]});
        else assert.equal(r[i].code, 'EXPIRED');
      });
    }
  }
});

test('LC-35 lùi đồng hồ sau khi A hết hạn không làm A sống lại; chống lùi giờ là cơ chế chung (B cũng bị chặn), tiến giờ lại thì B hợp lệ ngay', async t => {
  const m = await dungMay(t);
  m.st.ms = m.han.A * 1000 + 1000;
  const A = m.tao('A'), B = m.tao('B');
  assert.equal((await A.kiemTra()).valid, false); assert.equal((await B.kiemTra()).valid, true);
  m.st.ms = m.han.A * 1000 - 86400000;   // lùi 1 ngày (vượt dung sai 120 s)
  const A2 = m.tao('A'), B2 = m.tao('B');
  const rA = await A2.kiemTra(), rB = await B2.kiemTra();
  assert.equal(rA.valid, false); assert.equal(rA.code, 'CLOCK_ROLLBACK');
  assert.equal(rB.valid, false); assert.equal(rB.code, 'CLOCK_ROLLBACK', 'lùi giờ chặn mọi công ty — do lùi giờ, không phải do A hết hạn');
  m.st.ms = m.han.A * 1000 + 2000;       // trả đồng hồ về đúng
  const A3 = m.tao('A'), B3 = m.tao('B');
  assert.equal((await A3.kiemTra()).code, 'EXPIRED');
  assert.equal((await B3.kiemTra()).valid, true);
  assert.deepEqual(fs.readFileSync(m.file('B')), m.bytes.B);
});
