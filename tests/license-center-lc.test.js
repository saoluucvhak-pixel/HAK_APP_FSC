'use strict';
/* License Center RC2 (10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html) mở trong Chromium thật, khóa/kho THỬ tạo riêng mỗi lần chạy:
 *   LC-06 danh bạ công ty định dạng v1 trùng MST khác tên: không mất dữ liệu; LC-07 MST sai/thiếu/xung đột: cách ly, xử lý thủ công;
 *   LC-10 Báo cáo ngày thiếu trường bắt buộc: từ chối; LC-11 Xuất hàng thiếu/sai MaHS: từ chối; LC-17 cấp lại từng hồ sơ, lỗi một không chặn hồ sơ khác.
 * Không có trình duyệt thì BỎ QUA (như tests/recovery-license-center-e2e.test.js). Dùng được trên Linux và Windows CI (Chrome/Edge cài sẵn). */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const CP = require('../src/capphep');
const {chromium} = require('playwright-core');

const HTML = fs.readFileSync(path.join(__dirname, '..', '10_LICENSE_CENTER', 'HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html'));
const PASS = 'Mat khau kho khoa chi dung de thu nghiem 2026';
const PROFILES = 'hak-company-profiles-v1', LEDGER = 'hak-issuance-ledger-v2-rc1', VAULT = 'hak-ed25519-issuer-v1';
const RONG = {TenCty: '', DiaChi: '', MST: '', SDT: '', DiaChiThuMua: '', MaHS: '', NhaMay: '', PhieuCan: '', DNTT: '', HDNCC: '', Hosokeo: '', XuatHang: ''};
const SHEET = 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit#gid=0';
const CTY = {...RONG, TenCty: 'CÔNG TY THỬ A', DiaChi: 'Địa chỉ thử', MST: '4001234567', SDT: '0901234567'};
const BC_DAY_DU = {...CTY, DiaChiThuMua: 'Kho thu mua thử', MaHS: '4401220090', PhieuCan: SHEET, DNTT: SHEET};
const b64 = b => Buffer.from(b).toString('base64url');

function findBrowser() {
  return [process.env.HAK_RC2_CHROMIUM, process.env.PW_CHROMIUM, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium', '/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].filter(Boolean).find(p => fs.existsSync(p));
}

async function khoiDong(t) {
  const exe = findBrowser();
  if (!exe) { t.skip('Không có Chromium/Chrome/Edge'); return null; }
  const server = http.createServer((q, r) => { r.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}); r.end(HTML); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  const browser = await chromium.launch({executablePath: exe, headless: true, args: ['--no-sandbox']});
  t.after(() => browser.close());
  return {browser, url: 'http://127.0.0.1:' + server.address().port + '/'};
}

/* Trang mới (profile trình duyệt riêng). seed: nội dung thô của danh bạ công ty nạp sẵn vào localStorage trước khi trang chạy. */
async function trang(env, {seed, vault = false} = {}) {
  const ctx = await env.browser.newContext({acceptDownloads: true});
  const p = await ctx.newPage();
  p.loi = []; p.on('pageerror', e => p.loi.push(e.message));
  if (seed !== undefined) await p.addInitScript(([k, v]) => { if (!sessionStorage.getItem('hak-seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('hak-seeded', '1'); } }, [PROFILES, seed]);
  await p.goto(env.url);
  if (vault) {
    await p.locator('aside a[href="#issuerTitle"]').click();
    if (!await p.locator('#issuerDetails').evaluate(d => d.open)) await p.locator('#issuerDetails summary').click();
    await p.locator('#newIssuerPassword').fill(PASS); await p.locator('#repeatIssuerPassword').fill(PASS);
    const dl = p.waitForEvent('download', {timeout: 10000});
    await p.locator('#initializeIssuer button').click(); await dl;
    p.publicKey = await p.evaluate(k => JSON.parse(localStorage.getItem(k)).publicKey.x, VAULT);
  }
  return {p, ctx};
}
const raw = (p, k) => p.evaluate(k => localStorage.getItem(k), k);
const ledger = async p => JSON.parse(await raw(p, LEDGER) || '[]');
const v1 = (...companies) => JSON.stringify({format: PROFILES, companies});
const hoSo = (ten, mst, extra = {}) => ({TenCty: ten, DiaChi: 'Địa chỉ ' + ten, MST: mst, SDT: '0901234567', ...extra});
const trangThai = async p => (await p.locator('#issueStatus').textContent()).trim();
const tuiTen = async p => p.$$eval('#savedCompany option', o => o.map(x => x.textContent).filter(x => x !== 'Chọn công ty'));
async function vaoCapPhep(p) { await p.locator('aside a[href="#issue-title"]').click(); }
async function dienCongTy(p, ct) {
  if (!await p.locator('#companyDetails').evaluate(d => d.open)) await p.locator('#companyDetails summary').click();
  for (const [k, v] of Object.entries({...RONG, ...ct})) await p.locator('#' + k).fill(v);
}

/* Cấp phép qua form: trả {status, reply, file, session, soBanGhi}. wire do app sinh (phienMoi) nên kiểm tra được giải mã bằng khóa công khai của kho thử. */
async function capPhep(p, product, ct, {kind = 'activation', note = 'QA thử', expiry} = {}) {
  const machine = b64(crypto.randomBytes(16)), session = CP.phienMoi(product, machine);
  await vaoCapPhep(p);
  await p.locator('#requestCode').fill(session.wire);
  await dienCongTy(p, ct);
  await p.locator('#issueKind').selectOption(kind);
  if (expiry) await p.locator('#expiry').fill(expiry);
  await p.locator('#issueNote').fill(note);
  await p.locator('#issueConfirm').check();
  await p.locator('#unlockIssuerPassword').fill(PASS);
  await p.evaluate(() => { document.getElementById('issueStatus').textContent = ''; document.getElementById('replyCode').value = ''; });
  const dl = p.waitForEvent('download', {timeout: 15000}).catch(() => null);
  await p.locator('#issueForm button[type=submit]').click();
  await p.waitForFunction(() => document.getElementById('issueStatus').textContent.trim() !== '', null, {timeout: 15000});
  const loi = await p.locator('#issueStatus').evaluate(e => e.classList.contains('error'));
  const d = loi ? null : await dl;
  const status = await trangThai(p), reply = await p.locator('#replyCode').inputValue();
  let file = null;
  if (d) file = fs.readFileSync(await d.path());
  return {status, reply, file, session, machine, soBanGhi: (await ledger(p)).length, product};
}
const biTuChoi = (r, re) => { assert.match(r.status, re); assert.equal(r.reply, ''); assert.equal(r.file, null, 'không được tải file .haksetup'); };
const motDoc = (p, r) => CP.moFile(r.file, {issuer: p.publicKey, session: r.session, machine: r.machine, product: r.product});

test('LC-06: danh bạ v1 có hai hồ sơ cùng MST khác tên — bị chặn nguyên vẹn, không ghi đè, không xóa, không tự gộp; dữ liệu gốc còn nguyên để xử lý thủ công', async t => {
  const env = await khoiDong(t); if (!env) return;
  const seed = v1(hoSo('Công ty Cũ A', '4001234567'), hoSo('Công ty Cũ A (tên mới)', '4001234567', {SDT: '0901234568'}), hoSo('Công ty B', '0401447476-001', {SDT: '0255388888'}));
  const {p, ctx} = await trang(env, {seed}); t.after(() => ctx.close());
  await vaoCapPhep(p);
  assert.match(await trangThai(p), /Chưa đọc được danh sách công ty/);
  assert.deepEqual(await tuiTen(p), [], 'không hiển thị danh sách một phần (tránh chọn nhầm hồ sơ)');
  assert.equal(await raw(p, PROFILES), seed, 'dữ liệu v1 gốc còn nguyên từng byte');
  // lưu hồ sơ mới: bị chặn, không ghi đè danh bạ
  await p.locator('#newCompany').click(); await dienCongTy(p, {...CTY, MST: '0309999999', TenCty: 'Công ty C'}); await p.locator('#saveCompany').click();
  await p.waitForFunction(() => /MST trùng/.test(document.getElementById('issueStatus').textContent));
  assert.match(await trangThai(p), /MST trùng; cần đối chiếu thủ công, không ghi đè/);
  assert.equal(await raw(p, PROFILES), seed);
  // nạp danh sách khác: cũng bị chặn, dữ liệu giữ nguyên
  await p.locator('#importCompanies').setInputFiles({name: 'ds.json', mimeType: 'application/json', buffer: Buffer.from(v1(hoSo('Công ty D', '0100109106')))});
  await p.waitForTimeout(300);
  assert.equal(await raw(p, PROFILES), seed);
  assert.deepEqual(p.loi, []);
});

test('LC-06: danh bạ v1 cũ chỉ có 4 trường (không có trường mới) và khác MST vẫn đọc được đủ; nạp file có hai tên cùng MST bị từ chối toàn bộ (không nạp một nửa); MST đã có giữ dữ liệu đang lưu', async t => {
  const env = await khoiDong(t); if (!env) return;
  const A = hoSo('Công ty A', '4001234567'), B = hoSo('Công ty B', '0401447476-001', {SDT: '0255388888'});
  const {p, ctx} = await trang(env, {seed: v1(A, B)}); t.after(() => ctx.close());
  await vaoCapPhep(p);
  assert.deepEqual((await tuiTen(p)).sort(), ['Công ty A · 4001234567', 'Công ty B · 0401447476-001']);
  const truoc = await raw(p, PROFILES);
  // file nạp: một MST đã có (tên khác) + hai hồ sơ mới trùng MST nhau
  await p.locator('#importCompanies').setInputFiles({name: 'trung.json', mimeType: 'application/json',
    buffer: Buffer.from(v1(hoSo('Công ty X', '0309999999'), hoSo('Công ty X đổi tên', '0309999999')))});
  await p.waitForFunction(() => /MST trùng/.test(document.getElementById('issueStatus').textContent));
  assert.equal(await raw(p, PROFILES), truoc, 'nạp bị từ chối toàn bộ, danh bạ không đổi');
  // file nạp hợp lệ có MST đã tồn tại với tên khác: giữ hồ sơ đang lưu, chỉ thêm hồ sơ mới
  await p.locator('#importCompanies').setInputFiles({name: 'ok.json', mimeType: 'application/json',
    buffer: Buffer.from(v1(hoSo('Công ty A đổi tên', '4001234567', {SDT: '0999999999'}), hoSo('Công ty E', '0100109106')))});
  await p.waitForFunction(() => /Đã thêm/.test(document.getElementById('issueStatus').textContent));
  assert.match(await trangThai(p), /Đã thêm 1 công ty.*trùng MST giữ dữ liệu đang lưu/);
  const sau = JSON.parse(await raw(p, PROFILES)).companies;
  assert.equal(sau.length, 3);
  assert.deepEqual(sau.find(c => c.MST === '4001234567'), {...RONG, ...A}, 'hồ sơ A giữ nguyên, không bị tên/SDT trong file nạp ghi đè');
  assert.deepEqual(sau.find(c => c.MST === '0401447476-001'), {...RONG, ...B});
});

test('LC-07: MST thiếu/sai bị cách ly — hồ sơ cũ thiếu MST chặn danh bạ; lưu MST sai, MST trùng, đổi MST hồ sơ có sẵn đều bị từ chối và không đổi danh bạ', async t => {
  const env = await khoiDong(t); if (!env) return;
  // hồ sơ cũ thiếu MST hoặc MST sai định dạng: chặn đọc, giữ nguyên nguồn
  for (const xau of ['', '12345', '40012345678']) {
    const seed = v1(hoSo('Công ty Thiếu MST', xau), hoSo('Công ty Tốt', '4001234567'));
    const {p, ctx} = await trang(env, {seed});
    await vaoCapPhep(p);
    assert.match(await trangThai(p), /Chưa đọc được danh sách công ty/, 'MST ' + JSON.stringify(xau));
    assert.deepEqual(await tuiTen(p), []);
    assert.equal(await raw(p, PROFILES), seed);
    await ctx.close();
  }
  // danh bạ sạch: các tình huống lưu
  const A = hoSo('Công ty A', '4001234567');
  const {p, ctx} = await trang(env, {seed: v1(A)}); t.after(() => ctx.close());
  await vaoCapPhep(p);
  const truoc = await raw(p, PROFILES);
  const luu = async (ct, chon = '') => {
    await p.locator('#savedCompany').selectOption(chon); if (!chon) await p.locator('#newCompany').click();
    await p.evaluate(() => { document.getElementById('issueStatus').textContent = ''; });
    await dienCongTy(p, ct); await p.locator('#saveCompany').click();
    await p.waitForFunction(() => document.getElementById('issueStatus').textContent.trim() !== '');
    return trangThai(p);
  };
  assert.match(await luu({...CTY, TenCty: 'MST rỗng', MST: ''}), /Nhập Mã số thuế/);
  assert.match(await luu({...CTY, TenCty: 'MST sai', MST: '123'}), /Mã số thuế không đúng định dạng/);
  assert.match(await luu({...CTY, TenCty: 'MST chữ', MST: '40012A4567'}), /Mã số thuế không đúng định dạng/);
  assert.match(await luu({...CTY, TenCty: 'MST trùng với A', MST: '4001234567'}), /MST này đã tồn tại/);
  assert.equal(await raw(p, PROFILES), truoc, 'mọi lần lưu lỗi đều không đổi danh bạ');
  assert.match(await luu({...A, MST: '0309999999'}, '4001234567'), /Không thay MST hồ sơ hiện có/);
  assert.equal(await raw(p, PROFILES), truoc);
  assert.deepEqual(p.loi, []);
});

test('LC-07: cấp phép với MST thiếu hoặc sai bị từ chối trước khi ký — không có mã HAKA4, không có file, sổ phát hành không thêm bản ghi', async t => {
  const env = await khoiDong(t); if (!env) return;
  const {p, ctx} = await trang(env, {vault: true}); t.after(() => ctx.close());
  for (const mst of ['', '1234', '4001234567-12', 'ABCDEFGHIJ']) {
    const r = await capPhep(p, 'com.hakgroup.hakqn', {...CTY, MST: mst});
    biTuChoi(r, mst === '' ? /Nhập Mã số thuế/ : /Mã số thuế không đúng định dạng/);
    assert.equal(r.soBanGhi, 0, 'MST ' + JSON.stringify(mst));
  }
  const ok = await capPhep(p, 'com.hakgroup.hakqn', {...CTY, MST: '4001234567-001'});
  assert.match(ok.status, /Đã cấp cho/); assert.equal(motDoc(p, ok).config.MST, '4001234567-001'); assert.equal(ok.soBanGhi, 1);
  assert.deepEqual(p.loi, []);
});

test('LC-10: Báo cáo ngày thiếu từng trường bắt buộc (tên, địa chỉ, MST, SĐT, địa chỉ thu mua, Mã HS, phiếu cân, đề nghị thanh toán) hoặc link không phải Google Sheets: từ chối, không ký, không ghi sổ', async t => {
  const env = await khoiDong(t); if (!env) return;
  const {p, ctx} = await trang(env, {vault: true}); t.after(() => ctx.close());
  const BC = 'com.hakgroup.baocaongay';
  const bat = {TenCty: /Nhập tên công ty/, DiaChi: /Nhập Địa chỉ công ty/, MST: /Nhập Mã số thuế/, SDT: /Nhập Số điện thoại/, DiaChiThuMua: /Nhập Địa chỉ thu mua/, MaHS: /Nhập Mã HS/,
    PhieuCan: /Nhập liên kết Google Sheets/, DNTT: /Nhập liên kết Google Sheets/};
  for (const [truong, re] of Object.entries(bat)) {
    const r = await capPhep(p, BC, {...BC_DAY_DU, [truong]: ''});
    biTuChoi(r, re); assert.equal(r.soBanGhi, 0, 'thiếu ' + truong);
  }
  biTuChoi(await capPhep(p, BC, {...BC_DAY_DU, PhieuCan: 'https://example.com/spreadsheets/d/abc/edit#gid=0'}), /Chỉ dùng liên kết Google Sheets/);
  biTuChoi(await capPhep(p, BC, {...BC_DAY_DU, DNTT: 'không phải đường dẫn'}), /Nhập liên kết Google Sheets/);
  assert.equal((await ledger(p)).length, 0);
  // hồ sơ đầy đủ được cấp; link Google Sheets được chuẩn hóa sang dạng xuất CSV trong cấu hình đã ký
  const ok = await capPhep(p, BC, BC_DAY_DU);
  assert.match(ok.status, /Đã cấp cho/); assert.match(ok.reply, /^HAKA4\./);
  const cfg = motDoc(p, ok).config;
  assert.equal(cfg.DiaChiThuMua, 'Kho thu mua thử'); assert.equal(cfg.MaHS, '4401220090');
  assert.match(cfg.PhieuCan, /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[^/]+\/export\?format=csv&gid=0$/);
  assert.equal(ok.soBanGhi, 1);
  assert.deepEqual(p.loi, []);
});

test('LC-11: Quản lý xuất hàng thiếu hoặc sai định dạng Mã HS: từ chối; đủ 10 số (kể cả có dấu chấm/khoảng trắng) được cấp và chuẩn hóa; sản phẩm không dùng Mã HS không bắt buộc', async t => {
  const env = await khoiDong(t); if (!env) return;
  const {p, ctx} = await trang(env, {vault: true}); t.after(() => ctx.close());
  const XH = 'com.hakgroup.xuathang';
  biTuChoi(await capPhep(p, XH, {...CTY, MaHS: ''}), /Nhập Mã HS/);
  for (const sai of ['44012200', '44012200901', 'ABCDEFGHIJ', '4401-22-00-90', '44 01 22 00 9x']) {
    const r = await capPhep(p, XH, {...CTY, MaHS: sai});
    biTuChoi(r, /Mã HS không đúng định dạng/); assert.equal(r.soBanGhi, 0, 'Mã HS ' + sai);
  }
  assert.equal((await ledger(p)).length, 0);
  for (const [vao, ra] of [['4401220090', '4401220090'], ['4401.22.00.90', '4401220090'], ['4401 22 00 90', '4401220090']]) {
    const r = await capPhep(p, XH, {...CTY, MaHS: vao});
    assert.match(r.status, /Đã cấp cho/, vao); assert.equal(motDoc(p, r).config.MaHS, ra);
  }
  assert.equal((await ledger(p)).length, 3);
  const fsc = await capPhep(p, 'com.hakgroup.hakqn', {...CTY, MaHS: ''});
  assert.match(fsc.status, /Đã cấp cho/, 'Hồ sơ FSC không bắt buộc Mã HS');
  assert.deepEqual(p.loi, []);
});

test('LC-17: cấp lại từng hồ sơ — hồ sơ A lỗi (thiếu Mã HS) không chặn hồ sơ B; mỗi lần cấp lại ghi một bản ghi riêng loại "reissue"; không có thao tác cấp hàng loạt', async t => {
  const env = await khoiDong(t); if (!env) return;
  const {p, ctx} = await trang(env, {vault: true}); t.after(() => ctx.close());
  const XH = 'com.hakgroup.xuathang', A = {...CTY, TenCty: 'Cty A', MST: '4001234567', MaHS: '4401220090'}, B = {...CTY, TenCty: 'Cty B', MST: '0401447476-001', MaHS: '4401220090'};
  const a0 = await capPhep(p, XH, A, {kind: 'activation'}), b0 = await capPhep(p, XH, B, {kind: 'activation'});
  assert.match(a0.status, /Đã cấp cho/); assert.match(b0.status, /Đã cấp cho/);
  // cấp lại A nhưng hồ sơ A thiếu Mã HS: lỗi, không ghi sổ
  const aLoi = await capPhep(p, XH, {...A, MaHS: ''}, {kind: 'reissue', note: 'Cấp lại A'});
  biTuChoi(aLoi, /Nhập Mã HS/); assert.equal(aLoi.soBanGhi, 2);
  // ngay sau đó cấp lại B vẫn thành công
  const bLai = await capPhep(p, XH, B, {kind: 'reissue', note: 'Cấp lại B'});
  assert.match(bLai.status, /Đã cấp cho/); assert.equal(bLai.soBanGhi, 3);
  assert.equal(motDoc(p, bLai).config.MST, '0401447476-001');
  // rồi cấp lại A sau khi sửa
  const aLai = await capPhep(p, XH, A, {kind: 'reissue', note: 'Cấp lại A sau sửa'});
  assert.match(aLai.status, /Đã cấp cho/);
  const so = await ledger(p);
  assert.deepEqual(so.map(r => [r.mst, r.kind, r.state]), [['4001234567', 'activation', 'generated'], ['0401447476-001', 'activation', 'generated'], ['0401447476-001', 'reissue', 'generated'], ['4001234567', 'reissue', 'generated']]);
  assert.equal(new Set(so.map(r => r.requestHash)).size, 4, 'mỗi lần cấp gắn với một mã yêu cầu riêng');
  // phản hồi cũ của A không dùng được cho yêu cầu cấp lại của A (mỗi hồ sơ một phiên)
  assert.throws(() => CP.moFile(a0.file, {issuer: p.publicKey, session: aLai.session, machine: aLai.machine, product: XH}), e => e.code === 'OTHER_REQUEST');
  // không có chức năng hàng loạt trong giao diện (P2, chưa được phê duyệt)
  const nut = await p.locator('button').allTextContents();
  assert.equal(nut.some(x => /hàng loạt|batch/i.test(x)), false);
  assert.deepEqual(p.loi, []);
});

const VN_HOM_NAY = (cong = 0) => new Date(Date.now() + 7 * 3600e3 + cong * 86400e3).toISOString().slice(0, 10);   // ngày theo giờ Việt Nam (UTC+7)

test('LC-09: nạp danh bạ lần hai không nhân bản; file hỏng, sai định dạng hoặc quá 5 MB bị từ chối và không ghi đè danh bạ đang có', async t => {
  const env = await khoiDong(t); if (!env) return;
  const A = hoSo('Công ty A', '4001234567'), B = hoSo('Công ty B', '0401447476-001', {SDT: '0255388888'});
  const {p, ctx} = await trang(env, {seed: v1(A)}); t.after(() => ctx.close());
  await vaoCapPhep(p);
  const nap = async (buffer, cho) => {
    await p.evaluate(() => { document.getElementById('issueStatus').textContent = ''; });
    await p.locator('#importCompanies').setInputFiles({name: 'ds.json', mimeType: 'application/json', buffer});
    await p.waitForFunction(() => document.getElementById('issueStatus').textContent.trim() !== '', null, {timeout: 15000});
    const tt = await trangThai(p); assert.match(tt, cho); return tt;
  };
  const file = Buffer.from(v1(A, B));
  await nap(file, /Đã thêm 1 công ty/);
  const sau1 = await raw(p, PROFILES);
  assert.equal(JSON.parse(sau1).companies.length, 2);
  await nap(file, /Đã thêm 0 công ty/);                                                      // lần hai: không nhân bản
  await nap(file, /Đã thêm 0 công ty/);
  assert.equal(await raw(p, PROFILES), sau1, 'danh bạ không đổi sau nạp lại');
  assert.equal((await tuiTen(p)).length, 2);
  for (const [buf, re] of [[Buffer.from('{ không phải JSON'), /./], [Buffer.from(JSON.stringify({format: 'sai', companies: []})), /file danh sách công ty HAK/],
    [Buffer.from(JSON.stringify({format: PROFILES, companies: 'x'})), /file danh sách công ty HAK/], [Buffer.from(v1({TenCty: 'thiếu trường'}, 5)), /./],
    [Buffer.alloc(5 * 1024 * 1024 + 1, 0x20), /vượt quá 5 MB/]]) {
    await nap(buf, re);
    assert.equal(await raw(p, PROFILES), sau1, 'danh bạ không bị ghi đè');
  }
  assert.deepEqual(p.loi, []);
});

test('LC-12: link Google Sheets sai origin, đường dẫn, userinfo hoặc thiếu gid bị từ chối khi cấp phép; link hợp lệ được chuẩn hóa sang xuất CSV có gid; link XUATHANG phải là cả file', async t => {
  const env = await khoiDong(t); if (!env) return;
  const {p, ctx} = await trang(env, {vault: true}); t.after(() => ctx.close());
  const BC = 'com.hakgroup.baocaongay', ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789';
  const sai = [
    ['http://docs.google.com/spreadsheets/d/' + ID + '/edit#gid=0', /Chỉ dùng liên kết Google Sheets/],           // http
    ['https://evil.example/spreadsheets/d/' + ID + '/edit#gid=0', /Chỉ dùng liên kết Google Sheets/],             // origin lạ
    ['https://docs.google.com.evil.example/spreadsheets/d/' + ID + '/edit#gid=0', /Chỉ dùng liên kết Google Sheets/],
    ['https://user:pw@docs.google.com/spreadsheets/d/' + ID + '/edit#gid=0', /Chỉ dùng liên kết Google Sheets/],  // userinfo
    ['https://docs.google.com/spreadsheets/d/' + ID + '/edit#gid=0"x', /Chỉ dùng liên kết Google Sheets/],      // ký tự nguy hiểm
    ['https://docs.google.com/document/d/' + ID + '/edit#gid=0', /Dùng link Google Sheets \/edit hoặc link xuất CSV/],   // sai đường dẫn
    ['https://docs.google.com/spreadsheets/d/' + ID + '/edit', /mở đúng tab rồi sao chép link có gid/],            // thiếu gid
    ['https://docs.google.com/spreadsheets/d/' + ID + '/edit#gid=abc', /mở đúng tab rồi sao chép link có gid/],   // gid không phải số
    ['https://docs.google.com/spreadsheets/d/e/edit#gid=0', /Dùng link Google Sheets \/edit hoặc link xuất CSV/]]; // id giả "e"
  for (const [url, re] of sai) {
    const r = await capPhep(p, BC, {...BC_DAY_DU, PhieuCan: url});
    biTuChoi(r, re); assert.equal(r.soBanGhi, 0, url);
  }
  // hợp lệ: /edit có gid → chuẩn hóa export CSV; link xuất CSV và link publish CSV giữ nguyên
  const csv = 'https://docs.google.com/spreadsheets/d/' + ID + '/export?format=csv&gid=7';
  const pub = 'https://docs.google.com/spreadsheets/d/e/2PACX-abc123/pub?output=csv';
  const r = await capPhep(p, BC, {...BC_DAY_DU, PhieuCan: 'https://docs.google.com/spreadsheets/d/' + ID + '/edit?usp=sharing#gid=5', DNTT: csv, HDNCC: pub});
  assert.match(r.status, /Đã cấp cho/);
  const cfg = motDoc(p, r).config;
  assert.equal(cfg.PhieuCan, 'https://docs.google.com/spreadsheets/d/' + ID + '/export?format=csv&gid=5');
  assert.equal(cfg.DNTT, csv); assert.equal(cfg.HDNCC, pub);
  // XUATHANG: phải là cả file /spreadsheets/d/<id>/..., không nhận id "e" hoặc đường dẫn khác
  const XH = 'com.hakgroup.xuathang', base = {...CTY, MaHS: '4401220090'};
  biTuChoi(await capPhep(p, XH, {...base, XuatHang: 'https://docs.google.com/spreadsheets/d/e/pub?output=csv'}), /link của cả file Google Sheet XUATHANG/);
  biTuChoi(await capPhep(p, XH, {...base, XuatHang: 'https://docs.google.com/document/d/' + ID + '/edit'}), /link của cả file Google Sheet XUATHANG/);
  biTuChoi(await capPhep(p, XH, {...base, XuatHang: 'https://evil.example/spreadsheets/d/' + ID + '/edit'}), /Chỉ dùng liên kết Google Sheets/);
  const okXh = await capPhep(p, XH, {...base, XuatHang: 'https://docs.google.com/spreadsheets/d/' + ID + '/edit'});
  assert.match(okXh.status, /Đã cấp cho/); assert.equal(motDoc(p, okXh).config.XuatHang, 'https://docs.google.com/spreadsheets/d/' + ID + '/edit');
  assert.equal((await ledger(p)).length, 2);
  assert.deepEqual(p.loi, []);
});

test('LC-13: hạn dùng tính theo giờ Việt Nam (hết ngày 23:59:59 UTC+7, không phụ thuộc múi giờ trình duyệt); ngày trong quá khứ bị chặn trước khi ký; mặc định khoảng 90 ngày', async t => {
  const env = await khoiDong(t); if (!env) return;
  // múi giờ trình duyệt lệch hẳn Việt Nam để chứng minh hạn không phụ thuộc máy cấp phép
  for (const tz of ['America/Los_Angeles', 'Asia/Ho_Chi_Minh']) {
    const ctx = await env.browser.newContext({acceptDownloads: true, timezoneId: tz});
    t.after(() => ctx.close());
    const p = await ctx.newPage(); p.loi = []; p.on('pageerror', e => p.loi.push(e.message));
    await p.goto(env.url);
    await p.locator('aside a[href="#issuerTitle"]').click();
    if (!await p.locator('#issuerDetails').evaluate(d => d.open)) await p.locator('#issuerDetails summary').click();
    await p.locator('#newIssuerPassword').fill(PASS); await p.locator('#repeatIssuerPassword').fill(PASS);
    const dl = p.waitForEvent('download', {timeout: 10000}); await p.locator('#initializeIssuer button').click(); await dl;
    p.publicKey = await p.evaluate(k => JSON.parse(localStorage.getItem(k)).publicKey.x, VAULT);
    await vaoCapPhep(p);
    const macDinh = Date.parse(await p.locator('#expiry').inputValue() + 'T00:00:00Z') / 86400e3, homNay = Date.parse(VN_HOM_NAY() + 'T00:00:00Z') / 86400e3;
    assert.equal(macDinh - homNay, 90, tz + ': hạn mặc định cách hôm nay (giờ VN) 90 ngày');
    const ngay = VN_HOM_NAY(30), r = await capPhep(p, 'com.hakgroup.hakqn', CTY, {expiry: ngay});
    assert.match(r.status, /Đã cấp cho/, tz);
    assert.equal(motDoc(p, r).expiresAt, Date.parse(ngay + 'T23:59:59+07:00') / 1000, tz + ': hết hạn đúng 23:59:59 giờ Việt Nam');
    // ngày hôm nay (giờ VN) vẫn còn hạn đến hết ngày; hôm qua và quá khứ xa bị chặn
    const homNayOk = await capPhep(p, 'com.hakgroup.hakqn', CTY, {expiry: VN_HOM_NAY()});
    assert.match(homNayOk.status, /Đã cấp cho/, tz + ': hôm nay còn hợp lệ đến hết ngày giờ VN');
    const truoc = (await ledger(p)).length;
    for (const cu of [VN_HOM_NAY(-1), VN_HOM_NAY(-400), '1999-12-31']) {
      const x = await capPhep(p, 'com.hakgroup.hakqn', CTY, {expiry: cu});
      biTuChoi(x, /Ngày hết hạn phải ở trong tương lai/); assert.equal(x.soBanGhi, truoc, tz + ' ' + cu);
    }
    assert.deepEqual(p.loi, []);
  }
});
