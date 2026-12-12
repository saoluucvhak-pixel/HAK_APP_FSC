'use strict';
/* Đợt 8 — phía ISSUER (License Center RC2 mở trong Chromium thật, khóa/kho THỬ tạo riêng mỗi lần chạy; HAKR1/HAKRA1 production không dùng):
 *   LC-04 product ngoài danh mục (sai định dạng HAK hoặc đúng định dạng nhưng không đăng ký): không ký, không file, không ghi sổ;
 *   LC-05 MST 10 số / 13 số (dạng liền và có gạch) giữ nguyên số 0 đầu trong cấu hình đã ký, ghi sổ dạng canonical, app đọc ra cùng MST; 9/11/12 số, chữ: từ chối;
 *   LC-08 đổi tên cùng MST: danh bạ giữ MST (không nhân bản), sổ phát hành giữ cả lần cấp tên cũ lẫn tên mới;
 *   LC-02 (phía issuer) mã yêu cầu HAK4 sai từng trường (product/machine/nonce/key: thiếu, sai độ dài, sai Base64URL, kiểu sai, trường lạ, quá dài): không ký.
 * Không có trình duyệt thì BỎ QUA (như tests/license-center-lc.test.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const CP = require('../src/capphep');
const CT = require('../src/congtygp');
const {chromium} = require('playwright-core');

const HTML = fs.readFileSync(path.join(__dirname, '..', '10_LICENSE_CENTER', 'HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html'));
const PASS = 'Mat khau kho khoa chi dung de thu nghiem 2026';
const PROFILES = 'hak-company-profiles-v1', LEDGER = 'hak-issuance-ledger-v2-rc1', VAULT = 'hak-ed25519-issuer-v1';
const RONG = {TenCty: '', DiaChi: '', MST: '', SDT: '', DiaChiThuMua: '', MaHS: '', NhaMay: '', PhieuCan: '', DNTT: '', HDNCC: '', Hosokeo: '', XuatHang: ''};
const CTY = {...RONG, TenCty: 'CÔNG TY THỬ A', DiaChi: 'Địa chỉ thử', MST: '4001234567', SDT: '0901234567'};
const FSC = 'com.hakgroup.hakqn';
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
async function trang(env) {
  const ctx = await env.browser.newContext({acceptDownloads: true});
  const p = await ctx.newPage();
  p.loi = []; p.on('pageerror', e => p.loi.push(e.message));
  await p.goto(env.url);
  await p.locator('aside a[href="#issuerTitle"]').click();
  if (!await p.locator('#issuerDetails').evaluate(d => d.open)) await p.locator('#issuerDetails summary').click();
  await p.locator('#newIssuerPassword').fill(PASS); await p.locator('#repeatIssuerPassword').fill(PASS);
  const dl = p.waitForEvent('download', {timeout: 10000});
  await p.locator('#initializeIssuer button').click(); await dl;
  p.publicKey = await p.evaluate(k => JSON.parse(localStorage.getItem(k)).publicKey.x, VAULT);
  return {p, ctx};
}
const raw = (p, k) => p.evaluate(k => localStorage.getItem(k), k);
const ledger = async p => JSON.parse(await raw(p, LEDGER) || '[]');
const trangThai = async p => (await p.locator('#issueStatus').textContent()).trim();
async function vaoCapPhep(p) { await p.locator('aside a[href="#issue-title"]').click(); }
async function dienCongTy(p, ct) {
  if (!await p.locator('#companyDetails').evaluate(d => d.open)) await p.locator('#companyDetails summary').click();
  for (const [k, v] of Object.entries({...RONG, ...ct})) await p.locator('#' + k).fill(v);
}
/* wire: mã yêu cầu HAK4 đã dựng (hợp lệ hoặc cố ý sai) */
async function capPhepWire(p, wire, ct, {kind = 'activation', note = 'QA thử'} = {}) {
  await vaoCapPhep(p);
  await p.locator('#requestCode').fill(wire);
  await dienCongTy(p, ct);
  await p.locator('#issueKind').selectOption(kind);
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
  let file = null; if (d) file = fs.readFileSync(await d.path());
  return {status, reply, file, soBanGhi: (await ledger(p)).length};
}
const capPhep = async (p, product, ct, o) => { const machine = b64(crypto.randomBytes(16)), session = CP.phienMoi(product, machine); const r = await capPhepWire(p, session.wire, ct, o); return {...r, session, machine, product}; };
const biTuChoi = (r, ten) => { assert.equal(r.reply, '', ten + ': không có mã phản hồi'); assert.equal(r.file, null, ten + ': không tải file .haksetup'); assert.ok(/./.test(r.status), ten + ': có thông báo lý do'); };
const motDoc = (p, r) => CP.moFile(r.file, {issuer: p.publicKey, session: r.session, machine: r.machine, product: r.product});

test('LC-06/LC-07: đối chiếu danh bạ v1, giữ nguồn và tách toàn bộ hồ sơ trùng hoặc sai MST', async t => {
  const env = await khoiDong(t); if (!env) return;
  const {p, ctx} = await trang(env); t.after(() => ctx.close());
  await vaoCapPhep(p);
  await p.locator('summary', {hasText: 'Sao lưu danh sách công ty'}).click();
  const profiles = {
    format: PROFILES,
    companies: [
      {TenCty: 'Chi nhánh A', MST: '0123456789-001', DiaChi: 'Bản A'},
      {TenCty: 'Chi nhánh B', MST: '0123456789001', DiaChi: 'Bản B'},
      {TenCty: 'Công ty thiếu MST', MST: ''},
      {TenCty: 'Công ty sai MST', MST: '12345'},
      {TenCty: 'Công ty hợp lệ', MST: '0234567890'}
    ]
  };
  const original = JSON.stringify(profiles), beforeLedger = await raw(p, LEDGER);
  await p.evaluate(([key, value]) => localStorage.setItem(key, value), [PROFILES, original]);
  await p.locator('#reviewStoredCompanies').click();
  assert.match(await p.locator('#companyReviewStatus').textContent(), /1 hồ sơ đủ điều kiện, 4 hồ sơ cần đối chiếu/);
  async function downloaded(selector) {
    const pending = p.waitForEvent('download');
    await p.locator(selector).click();
    return JSON.parse(fs.readFileSync(await (await pending).path(), 'utf8'));
  }
  const blocked = await downloaded('#exportCompanyConflicts');
  assert.deepEqual(blocked.conflicts.map(row => row.company), profiles.companies.slice(0, 4));
  assert.deepEqual(blocked.conflicts.map(row => row.row), [1, 2, 3, 4]);
  assert.match(blocked.conflicts[0].reason, /MST trùng/);
  assert.match(blocked.conflicts[2].reason, /Thiếu MST hợp lệ/);
  const clean = await downloaded('#exportReviewedCompanies');
  assert.deepEqual(clean.companies.map(row => row.MST), ['0234567890']);
  assert.equal(await raw(p, PROFILES), original);
  assert.equal(await raw(p, LEDGER), beforeLedger);

  await p.locator('#reviewCompanyFile').setInputFiles({
    name: 'cu.json', mimeType: 'application/json', buffer: Buffer.from(original)
  });
  await p.locator('#exportCompanyConflicts:not([hidden])').waitFor();
  assert.deepEqual(await downloaded('#exportCompanyConflicts'), blocked);
  await p.locator('#reviewCompanyFile').setInputFiles({
    name: 'hong.json', mimeType: 'application/json', buffer: Buffer.from('{')
  });
  await p.locator('#companyReviewStatus.error').waitFor();
  assert.equal(await p.locator('#exportCompanyConflicts').isVisible(), false);
  assert.equal(await raw(p, PROFILES), original);
  assert.deepEqual(p.loi, []);
});

test('LC-37: hướng dẫn RC2 hiển thị phạm vi thu hồi giấy phép FSC offline', async t => {
  const env = await khoiDong(t); if (!env) return;
  const p = await env.browser.newPage(); t.after(() => p.close());
  await p.goto(env.url);
  await p.locator('aside a[href="#issuerGuide"]').click();
  const scope = p.locator('#offlineRevocationScope');
  // The guide becomes visible after the asynchronous hashchange handler runs.
  await scope.waitFor({state: 'visible'});
  assert.match(await scope.textContent(), /không thể thu hồi từ xa/);
});

test('LC-04: product ngoài danh mục (sai định dạng hoặc đúng định dạng HAK nhưng chưa đăng ký) bị issuer từ chối: không HAKA4, không .haksetup, sổ phát hành không thêm bản ghi; product trong danh mục vẫn cấp được', async t => {
  const env = await khoiDong(t); if (!env) return;
  const {p, ctx} = await trang(env); t.after(() => ctx.close());
  const machine = b64(crypto.randomBytes(16));
  // wire đúng cấu trúc nhưng product không đăng ký, dựng bằng phiên thật rồi đổi product (chữ ký không áp dụng cho HAK4)
  const dung = CP.phienMoi(FSC, machine);
  const dungReq = JSON.parse(Buffer.from(dung.wire.slice(5), 'base64url').toString('utf8'));
  const wireVoiProduct = product => 'HAK4.' + b64(JSON.stringify({...dungReq, product}));
  for (const product of ['com.hakgroup.khongdangky', 'com.hakgroup.luong', 'com.hakgroup.hakqn2', 'com.hakgroup.', 'com.evil.hakqn', 'HAKQN', '', 'com.hakgroup.hakqn\n']) {
    const r = await capPhepWire(p, wireVoiProduct(product), CTY);
    biTuChoi(r, 'product ' + JSON.stringify(product));
    assert.equal(r.soBanGhi, 0, 'product ' + JSON.stringify(product) + ': không ghi sổ');
  }
  const ok = await capPhep(p, FSC, CTY);
  assert.match(ok.status, /Đã cấp cho/); assert.equal(ok.soBanGhi, 1); assert.equal(motDoc(p, ok).config.MST, '4001234567');
  assert.deepEqual(p.loi, []);
});

test('LC-05: MST 10 số / 13 số (liền và có gạch) giữ số 0 đầu trong cấu hình đã ký + sổ; app chuẩn hóa ra cùng MST; khoảng trắng bị chuẩn hóa; 9/11/12 số, chữ: từ chối', async t => {
  const env = await khoiDong(t); if (!env) return;
  const {p, ctx} = await trang(env); t.after(() => ctx.close());
  const hopLe = [['0123456789', '0123456789'], ['0401447476-001', '0401447476001'], ['0401447476001', '0401447476001'], ['0000000001', '0000000001'], ['4001234567', '4001234567'], ['0401447476 001', '0401447476001'], [' 0123456789', '0123456789'], ['0123456789 ', '0123456789']];   // khoảng trắng được issuer chuẩn hóa bỏ đi
  let n = 0;
  for (const [mst, chuan] of hopLe) {
    const r = await capPhep(p, FSC, {...CTY, MST: mst, TenCty: 'Công ty ' + mst});
    assert.match(r.status, /Đã cấp cho/, 'MST ' + mst); n++; assert.equal(r.soBanGhi, n);
    const cfg = motDoc(p, r).config;
    assert.equal(typeof cfg.MST, 'string', 'MST là chuỗi (không bị ép thành số làm mất số 0 đầu)');
    // dạng lưu của issuer: 10 số liền; 13 số luôn dạng 10-3 (có gạch); số 0 đầu được giữ
    assert.equal(cfg.MST, chuan.length === 13 ? chuan.slice(0, 10) + '-' + chuan.slice(10) : chuan, 'cấu hình đã ký ghi MST canonical, giữ số 0 đầu');
    assert.equal(CT.chuanMst(cfg.MST), chuan, 'app chuẩn hóa ' + mst + ' → ' + chuan);
    assert.equal(CT.docCauHinh(cfg).mst, chuan);
    const so = await ledger(p); assert.equal(so[so.length - 1].mst, cfg.MST, 'sổ phát hành ghi đúng MST đã ký');
    assert.equal(so[so.length - 1].mst.replace(/\D/g, ''), chuan); assert.ok(so[so.length - 1].mst[0] === chuan[0], 'sổ giữ số 0 đầu');
  }
  const truoc = (await ledger(p)).length;
  for (const mst of ['012345678', '01234567890', '012345678901', '01234567890123', '0401447476-01', '0123456789.0', '1e9999999', 'ABCDEFGHIJ', '04014474760012']) {
    const r = await capPhep(p, FSC, {...CTY, MST: mst});
    biTuChoi(r, 'MST ' + JSON.stringify(mst)); assert.equal(r.soBanGhi, truoc, 'MST ' + JSON.stringify(mst) + ': sổ không thêm');
  }
  assert.deepEqual(p.loi, []);
});

test('LC-08: đổi tên công ty cùng MST — danh bạ không nhân bản (cùng MST), sổ phát hành giữ cả hai lần cấp (tên cũ, tên mới); cấu hình đã ký phản ánh đúng từng tên; MST đổi hồ sơ có sẵn bị chặn', async t => {
  const env = await khoiDong(t); if (!env) return;
  const {p, ctx} = await trang(env); t.after(() => ctx.close());
  await vaoCapPhep(p);
  await p.evaluate(() => { document.getElementById('issueStatus').textContent = ''; });
  await dienCongTy(p, CTY); await p.locator('#saveCompany').click();
  await p.waitForFunction(() => document.getElementById('issueStatus').textContent.trim() !== '');
  const dsA = JSON.parse(await raw(p, PROFILES)).companies;
  assert.equal(dsA.length, 1); assert.equal(dsA[0].TenCty, 'CÔNG TY THỬ A');
  const r1 = await capPhep(p, FSC, CTY); assert.match(r1.status, /Đã cấp cho/);
  // đổi tên cùng MST: chọn hồ sơ đã lưu, sửa tên, lưu
  await vaoCapPhep(p);
  await p.locator('#savedCompany').selectOption('4001234567');
  await p.evaluate(() => { document.getElementById('issueStatus').textContent = ''; });
  await dienCongTy(p, {...CTY, TenCty: 'CÔNG TY THỬ A (TÊN MỚI)'}); await p.locator('#saveCompany').click();
  await p.waitForFunction(() => document.getElementById('issueStatus').textContent.trim() !== '');
  const dsB = JSON.parse(await raw(p, PROFILES)).companies;
  assert.equal(dsB.length, 1, 'cùng MST: không nhân bản hồ sơ'); assert.equal(dsB[0].MST, '4001234567'); assert.equal(dsB[0].TenCty, 'CÔNG TY THỬ A (TÊN MỚI)');
  const r2 = await capPhep(p, FSC, {...CTY, TenCty: 'CÔNG TY THỬ A (TÊN MỚI)'}); assert.match(r2.status, /Đã cấp cho/);
  const cfg1 = motDoc(p, r1).config, cfg2 = motDoc(p, r2).config;
  assert.equal(cfg1.TenCty, 'CÔNG TY THỬ A'); assert.equal(cfg2.TenCty, 'CÔNG TY THỬ A (TÊN MỚI)'); assert.equal(cfg1.MST, cfg2.MST);
  const so = await ledger(p);
  assert.equal(so.length, 2, 'sổ giữ cả hai lần cấp (lịch sử không bị ghi đè)');
  assert.ok(so.every(r => r.mst === '4001234567'));
  assert.deepEqual(so.map(r => r.companyName), ['CÔNG TY THỬ A', 'CÔNG TY THỬ A (TÊN MỚI)'], 'sổ phát hành giữ tên đúng tại từng lần cấp');
  assert.ok(so.every(r => Object.keys(r).filter(k => /ten|name/i.test(k)).join(',') === 'companyName'), 'chỉ lưu tên công ty, không lưu tên người hay dữ liệu ngoài ý muốn');
  assert.notEqual(so[0].id, so[1].id, 'hai bản ghi riêng biệt');
  const hangLichSu = await p.locator('#historyRows tr').allTextContents();
  assert.equal(hangLichSu.length, 2);
  assert.ok(hangLichSu[0].includes('CÔNG TY THỬ A (TÊN MỚI)') && hangLichSu[1].includes('CÔNG TY THỬ A'), 'giao diện hiện tên tại từng lần cấp');
  await p.locator('aside a[href="#history"]').click();
  const taiJson = p.waitForEvent('download'); await p.locator('#exportHistory').click();
  const jsonPath = await (await taiJson).path();
  const jsonExport = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  assert.deepEqual(jsonExport.records.map(r => r.companyName), ['CÔNG TY THỬ A', 'CÔNG TY THỬ A (TÊN MỚI)'], 'JSON export giữ tên lịch sử');
  const taiCsv = p.waitForEvent('download'); await p.locator('#exportCsv').click();
  const csvPath = await (await taiCsv).path();
  const csvExport = fs.readFileSync(csvPath, 'utf8');
  assert.ok(csvExport.includes('companyName') && csvExport.includes('CÔNG TY THỬ A (TÊN MỚI)'), 'CSV export giữ tên lịch sử');
  // phía app: giấy phép tên mới cùng MST được nhận dạng cùng công ty (cùng MST chuẩn)
  assert.equal(CT.docCauHinh(cfg1).mst, CT.docCauHinh(cfg2).mst);
  assert.notEqual(CT.docCauHinh(cfg1).congTy.ten, CT.docCauHinh(cfg2).congTy.ten);
  // đổi MST của hồ sơ có sẵn: bị chặn (không thành công ty khác ngầm)
  await vaoCapPhep(p);
  await p.locator('#savedCompany').selectOption('4001234567');
  await p.evaluate(() => { document.getElementById('issueStatus').textContent = ''; });
  await dienCongTy(p, {...CTY, MST: '0309999999', TenCty: 'CÔNG TY THỬ A (TÊN MỚI)'}); await p.locator('#saveCompany').click();
  await p.waitForFunction(() => /Không thay MST/.test(document.getElementById('issueStatus').textContent));
  assert.equal(JSON.parse(await raw(p, PROFILES)).companies.length, 1);
  assert.deepEqual(p.loi, []);
});

test('LC-02 (phía issuer): mã yêu cầu HAK4 sai từng trường (thiếu/thừa/sai độ dài/sai Base64URL/sai kiểu/quá dài/JSON hỏng) không bao giờ được ký; mã hợp lệ vẫn được ký', async t => {
  const env = await khoiDong(t); if (!env) return;
  const {p, ctx} = await trang(env); t.after(() => ctx.close());
  const machine = b64(crypto.randomBytes(16)), dung = CP.phienMoi(FSC, machine);
  const req = JSON.parse(Buffer.from(dung.wire.slice(5), 'base64url').toString('utf8'));
  const wire = o => 'HAK4.' + b64(JSON.stringify(o));
  const bien = {};
  for (const k of ['product', 'machine', 'nonce', 'key']) {
    const {[k]: _, ...thieu} = req; bien['thiếu ' + k] = wire(thieu);
    bien[k + ' là số'] = wire({...req, [k]: 12345});
    bien[k + ' rỗng'] = wire({...req, [k]: ''});
    bien[k + ' là mảng'] = wire({...req, [k]: [req[k]]});
    if (k !== 'product') {
      bien[k + ' ngắn một byte'] = wire({...req, [k]: req[k].slice(0, -2)});
      bien[k + ' dài thêm'] = wire({...req, [k]: req[k] + 'AA'});
      bien[k + ' có "=" đệm'] = wire({...req, [k]: req[k] + '=='});
      bien[k + ' có ký tự + /'] = wire({...req, [k]: req[k].slice(0, -1) + '+'});
      bien[k + ' có khoảng trắng'] = wire({...req, [k]: req[k] + ' '});
    }
  }
  bien['thêm trường lạ'] = wire({...req, admin: true});
  bien['JSON hỏng'] = 'HAK4.' + b64('{"product":');
  bien['sai tiền tố HAK3'] = 'HAK3.' + dung.wire.slice(5);
  bien['không tiền tố'] = dung.wire.slice(5);
  bien['quá dài'] = 'HAK4.' + 'A'.repeat(1100);
  bien['rỗng'] = '';
  const chapNhan = [];
  for (const [ten, w] of Object.entries(bien)) {
    const r = await capPhepWire(p, w, CTY);
    biTuChoi(r, ten); assert.equal(r.soBanGhi, 0, ten + ': sổ không thêm');
  }
  const ok = await capPhepWire(p, dung.wire, CTY);
  assert.match(ok.status, /Đã cấp cho/); assert.equal(ok.soBanGhi, 1);
  assert.deepEqual(p.loi, []);
});
