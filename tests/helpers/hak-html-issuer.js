'use strict';
/* Cấp phép bằng CHÍNH HTML quản trị của HAK (tests/fixtures/hak-capphep/HAK-CapPhep.html) chạy trong Chromium: tạo khóa THỬ trong trình duyệt
 * (mật khẩu thử, localStorage riêng của lần chạy), dán mã HAK4., bấm "Tạo mã và file HAK", lấy mã HAKA4. và file .haksetup tải về.
 * Dùng cho kiểm thử tương thích giao thức v4 giữa app và HTML quản trị (không dùng khóa thật của HAK). */
const path = require('node:path');
const fs = require('node:fs');

const HTML = process.env.HAK_CAPPHEP_HTML || path.join(__dirname, '..', 'fixtures', 'hak-capphep', 'HAK-CapPhep.html');   // HAK_CAPPHEP_HTML: thử với một bản HTML khác
/* Cấu hình công ty mẫu (đúng tên trường của HTML HAK). Link Google Sheets bắt buộc của HTML hiện tại; app HAKQN chỉ dùng TenCty, DiaChi, MST, SDT. */
const CONG_TY_MAU = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Thôn 1, xã Quế Sơn, tỉnh Quảng Nam', MST: '4001234567', SDT: '0901234567',
  PhieuCan: 'https://docs.google.com/spreadsheets/d/e/mau/pub?output=csv', DNTT: 'https://docs.google.com/spreadsheets/d/e/mau/pub?output=csv'};
/* HTML thật của HAK hiện chỉ nhúng thông tin công ty cho app Báo cáo ngày. Để thử đúng mô hình "giấy phép HAKQN mang thông tin công ty" mà HAK sẽ bật,
 * bản sao dùng khi kiểm thử được vá trong bộ nhớ: coi com.hakgroup.hakqn như app có hồ sơ công ty. File gốc trong fixtures KHÔNG bị sửa. */
function taoBanVa() {
  const goc = fs.readFileSync(HTML, 'utf8');
  const va = goc.split('request.product === reportingProduct').join("(request.product === reportingProduct || request.product === 'com.hakgroup.hakqn')");
  if (va === goc) throw new Error('HTML cấp phép không còn dòng reportingProduct như dự kiến: cập nhật bản vá kiểm thử.');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'hak-html-va-')); const f = path.join(dir, 'HAK-CapPhep.html');
  fs.writeFileSync(f, va); return f;
}
const PASSWORD = 'mat-khau-thu-nghiem-123456';

async function moTrinhDuyet() {
  const {chromium} = require('playwright-core');
  /* Thử lần lượt: đường dẫn do môi trường chỉ định, Chromium cài sẵn của Playwright, Chromium mặc định, rồi Chrome / Edge cài trong máy (runner Windows của CI). */
  const candidates = [process.env.PW_CHROMIUM && {executablePath: process.env.PW_CHROMIUM}, {executablePath: '/opt/pw-browsers/chromium'}, {}, {channel: 'chrome'}, {channel: 'msedge'}].filter(Boolean);
  let lastError;
  for (const c of candidates) {
    try { return await chromium.launch({...c, args: ['--no-sandbox'], headless: true}); } catch (e) { lastError = e; }
  }
  throw lastError;
}

class HtmlQuanTri {
  /* opts.hakqnCoCongTy (mặc định true): dùng bản vá để HTML nhúng thông tin công ty cho HAKQN; false = đúng HTML gốc (HAKQN nhận cấu hình rỗng). */
  static async khoiTao(opts = {}) {
    const h = new HtmlQuanTri();
    const trang = (opts.hakqnCoCongTy === false || process.env.HAK_HTML_GOC === '1') ? HTML : taoBanVa();   // HAK_HTML_GOC=1: dùng đúng HTML, không vá
    h.browser = await moTrinhDuyet();
    const context = await h.browser.newContext({acceptDownloads: true});
    h.page = await context.newPage();
    h.loi = [];
    h.page.on('pageerror', e => h.loi.push(e.message));
    await h.page.goto(require('node:url').pathToFileURL(trang).href);
    await h.page.evaluate(() => crypto.subtle.generateKey('Ed25519', false, ['sign']).then(() => true));   // Chromium phải có WebCrypto Ed25519
    await h.page.click('#issuerDetails > summary');
    await h.page.fill('#newIssuerPassword', PASSWORD);
    await h.page.fill('#repeatIssuerPassword', PASSWORD);
    await h.page.click('#initializeIssuer button[type=submit]');
    await h.page.waitForFunction(() => !!localStorage.getItem('hak-ed25519-issuer-v1'), null, {timeout: 20000});
    h.publicKey = await h.page.evaluate(() => JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1')).publicKey.x);
    return h;
  }

  /* Cấp phản hồi cho mã HAK4.; expiry dạng yyyy-mm-dd (mặc định của HTML: +90 ngày). Trả {summary, reply, file (Buffer), status}. */
  async capPhep(wire, {expiry, congTy} = {}) {
    const p = this.page;
    await p.fill('#requestCode', wire);
    if (congTy !== null && await p.evaluate(() => !document.getElementById('companyDetails').hidden)) {   // mặc định điền công ty mẫu; congTy: null = để trống
      await p.evaluate(() => { const d = document.getElementById('companyDetails'); if (d) d.open = true; });
      for (const [k, v] of Object.entries(congTy || CONG_TY_MAU)) await p.fill('#' + k, v);
    }
    const summary = await p.evaluate(() => { const s = document.getElementById('requestSummary'); return s.hidden ? null : s.textContent; });
    if (expiry) await p.fill('#expiry', expiry);
    await p.evaluate(() => { document.getElementById('replyCode').value = ''; document.getElementById('issueStatus').textContent = ''; });
    const download = p.waitForEvent('download', {timeout: 20000}).catch(() => null);
    await p.click('#issueForm button[type=submit]');
    const d = await download;
    const status = await p.evaluate(() => document.getElementById('issueStatus').textContent);
    if (!d) return {summary, status, reply: null, file: null};
    const tmp = path.join(require('node:os').tmpdir(), 'hak-dl-' + process.pid + '-' + Date.now() + '.haksetup');
    await d.saveAs(tmp);
    const file = fs.readFileSync(tmp); fs.rmSync(tmp, {force: true});
    const reply = await p.inputValue('#replyCode');
    return {summary, status, reply, file, filename: d.suggestedFilename()};
  }

  async dong() { try { await this.browser.close(); } catch (e) { /* đã đóng */ } }
}

module.exports = {HtmlQuanTri, CONG_TY_MAU};
