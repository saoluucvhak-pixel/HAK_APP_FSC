'use strict';
/* Cấp phép bằng CHÍNH HTML quản trị của HAK (tests/fixtures/hak-capphep/HAK-CapPhep.html) chạy trong Chromium: tạo khóa THỬ trong trình duyệt
 * (mật khẩu thử, localStorage riêng của lần chạy), dán mã HAK4., bấm "Tạo mã và file HAK", lấy mã HAKA4. và file .haksetup tải về.
 * Dùng cho kiểm thử tương thích giao thức v4 giữa app và HTML quản trị (không dùng khóa thật của HAK). */
const path = require('node:path');
const fs = require('node:fs');

const HTML = process.env.HAK_CAPPHEP_HTML || path.join(__dirname, '..', 'fixtures', 'hak-capphep', 'HAK-CapPhep.html');   // HAK_CAPPHEP_HTML: thử với một bản HTML khác
/* Cấu hình công ty mẫu (đúng tên trường của HTML HAK). App này chỉ dùng TenCty, DiaChi, MST, SDT (HTML bắt buộc cả bốn). */
const CONG_TY_MAU = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Thôn 1, xã Quế Sơn, tỉnh Quảng Nam', MST: '4001234567', SDT: '0901234567'};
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
  static async khoiTao() {
    const h = new HtmlQuanTri();
    const trang = HTML;
    /* Chỉ lỗi MÔI TRƯỜNG (không mở được trình duyệt, trình duyệt thiếu WebCrypto Ed25519) mang mã NO_BROWSER để bên gọi được BỎ QUA.
     * Mọi lỗi sau đó (trang không tải, nút/ô của HTML đổi tên, chờ quá giờ…) là lỗi thật của HTML quản trị và phải làm bộ kiểm thử thất bại. */
    const moiTruong = e => Object.assign(e instanceof Error ? e : new Error(String(e)), {code: 'NO_BROWSER'});
    try { h.browser = await moTrinhDuyet(); } catch (e) { throw moiTruong(e); }
    try {
      const context = await h.browser.newContext({acceptDownloads: true});
      h.page = await context.newPage();
      h.loi = [];
      h.page.on('pageerror', e => h.loi.push(e.message));
      await h.page.goto(require('node:url').pathToFileURL(trang).href);
      try { await h.page.evaluate(() => crypto.subtle.generateKey('Ed25519', false, ['sign']).then(() => true)); }   // Chromium phải có WebCrypto Ed25519
      catch (e) { throw moiTruong(e); }
      await HtmlQuanTri._taoKhoa(h);
    } catch (e) { await h.browser.close().catch(() => {}); throw e; }
    return h;
  }

  static async _taoKhoa(h) {
    await h.page.click('#issuerDetails > summary');
    await h.page.fill('#newIssuerPassword', PASSWORD);
    await h.page.fill('#repeatIssuerPassword', PASSWORD);
    // HTML tải HAK-KhoaChung.hakkey ngay sau khi tạo khóa; chờ hẳn lần tải này để nó không lọt vào lần cấp phép đầu tiên
    // (nguyên nhân lỗi chập chờn e2e-datlai-mat-khau, runs 47860446924 và 47873061107: capPhep bắt nhầm file .hakkey).
    const taiKhoa = h.page.waitForEvent('download', {timeout: 20000, predicate: d => /\.hakkey$/i.test(d.suggestedFilename())}).catch(() => null);   // HTML khác (HAK_CAPPHEP_HTML) có thể không tải
    await h.page.click('#initializeIssuer button[type=submit]');
    await h.page.waitForFunction(() => !!localStorage.getItem('hak-ed25519-issuer-v1'), null, {timeout: 20000});
    { const k = await taiKhoa; if (k) await k.cancel().catch(() => {}); }
    h.publicKey = await h.page.evaluate(() => JSON.parse(localStorage.getItem('hak-ed25519-issuer-v1')).publicKey.x);
  }

  /* Cấp phản hồi cho mã HAK4.; expiry dạng yyyy-mm-dd (mặc định của HTML: +90 ngày). Trả {summary, reply, file (Buffer), status}.
   * lechGio (giây, mặc định 0): giả lập đồng hồ máy cấp phép đi trước (+) hoặc chậm hơn (-) máy người dùng — HTML ghi issuedAt = Date.now() của trình duyệt,
   * nên chỉ lệch Date.now() của TRANG HTML trong lúc bấm cấp (không đụng HTML, không đụng đồng hồ app). */
  async capPhep(wire, {expiry, congTy, lechGio = 0} = {}) {
    const p = this.page;
    await p.evaluate(off => { if (!window.__realNow) window.__realNow = Date.now; Date.now = () => window.__realNow.call(Date) + off * 1000; }, lechGio);
    try { return await this._capPhep(p, wire, {expiry, congTy}); }
    finally { await p.evaluate(() => { if (window.__realNow) Date.now = window.__realNow; }); }
  }

  async _capPhep(p, wire, {expiry, congTy}) {
    await p.fill('#requestCode', wire);
    if (congTy !== null && await p.evaluate(() => !document.getElementById('companyDetails').hidden)) {   // mặc định điền công ty mẫu; congTy: null = để trống
      await p.evaluate(() => { const d = document.getElementById('companyDetails'); if (d) d.open = true; });
      for (const [k, v] of Object.entries(congTy || CONG_TY_MAU)) await p.fill('#' + k, v);
    }
    const summary = await p.evaluate(() => { const s = document.getElementById('requestSummary'); return s.hidden ? null : s.textContent; });
    if (expiry) await p.fill('#expiry', expiry);
    await p.evaluate(() => { document.getElementById('replyCode').value = ''; document.getElementById('issueStatus').textContent = ''; });
    const download = p.waitForEvent('download', {timeout: 20000, predicate: d => /\.haksetup$/i.test(d.suggestedFilename())}).catch(() => null);   // chỉ nhận file cài đặt, bỏ mọi lần tải khác
    await p.click('#issueForm button[type=submit]');
    const d = await download;
    const status = await p.evaluate(() => document.getElementById('issueStatus').textContent);
    if (!d) return {summary, status, reply: null, file: null};
    const tmp = path.join(require('node:os').tmpdir(), 'hak-dl-' + process.pid + '-' + Date.now() + '.haksetup');
    await d.saveAs(tmp);
    const file = fs.readFileSync(tmp); fs.rmSync(tmp, {force: true});
    // Chẩn đoán harness (lỗi chập chờn run 47860446924): file tải về phải là phong bì .haksetup JSON {format, body, signature}.
    // Nếu không, báo rõ ở đây thay vì để app trả "Chọn file .haksetup..." gây hiểu nhầm là lỗi sản phẩm.
    let env = null; try { env = JSON.parse(file.toString('utf8')); } catch (_) { /* không phải JSON */ }
    if (!env || typeof env !== 'object' || typeof env.body !== 'string' || !env.body || typeof env.signature !== 'string' || !env.format)
      throw new Error('HTML cấp phép: file tải về không phải phong bì .haksetup (harness) — tên ' + d.suggestedFilename() + ', ' + file.length +
        ' byte, đầu: ' + JSON.stringify(file.subarray(0, 80).toString('utf8')) + ', trạng thái HTML: ' + JSON.stringify(status));
    const reply = await p.inputValue('#replyCode');
    return {summary, status, reply, file, filename: d.suggestedFilename()};
  }

  async dong() { try { await this.browser.close(); } catch (e) { /* đã đóng */ } }
}

module.exports = {HtmlQuanTri, CONG_TY_MAU};
