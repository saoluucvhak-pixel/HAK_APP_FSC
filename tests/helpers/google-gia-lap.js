'use strict';
/* Google GIẢ LẬP cho kiểm thử E2E (chỉ trong bộ kiểm thử, không đóng gói vào bộ cài).
 * Đếm: số lần app mở đăng nhập (authPrompts), số lần đổi mã (tokenRequests), số lần xuất Sheets (exports).
 * Đây là số đo của GIẢ LẬP, không phải số lần Google thật hỏi mật khẩu/quyền. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const XLSX = path.join(__dirname, '..', 'fixtures', 'gia_lap_chuan.xlsx');

class GoogleGiaLap {
  constructor() {
    this.authPrompts = 0; this.tokenRequests = 0; this.exports = 0; this.exportsStarted = 0; this.exportDelayMs = 0; this.codes = 0;
    this.server = null; this.base = '';
  }
  start() {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => this._handle(req, res));
      this.server.on('error', reject);
      this.server.listen(0, '127.0.0.1', () => { this.base = 'http://127.0.0.1:' + this.server.address().port; resolve(this.base); });
    });
  }
  stop() { return new Promise(r => this.server ? this.server.close(() => r()) : r()); }
  _json(res, code, obj) { res.writeHead(code, {'content-type': 'application/json'}); res.end(JSON.stringify(obj)); }
  _handle(req, res) {
    const u = new URL(req.url, this.base);
    let body = ''; req.on('data', c => { body += c; });
    req.on('end', () => {
      if (u.pathname === '/auth') {   // màn đồng ý giả: cấp mã và chuyển về cổng cục bộ của app
        this.authPrompts++;
        const redirect = u.searchParams.get('redirect_uri'), state = u.searchParams.get('state');
        const code = 'fake-code-' + (++this.codes);
        res.writeHead(302, {location: redirect + '?' + new URLSearchParams({code, state})}); res.end(); return;
      }
      if (u.pathname === '/token') {
        this.tokenRequests++;
        const params = new URLSearchParams(body);
        if (params.get('grant_type') === 'authorization_code' && !/^fake-code-/.test(params.get('code') || '')) return this._json(res, 400, {error: 'invalid_grant'});
        return this._json(res, 200, {access_token: 'fake-access-' + this.tokenRequests, refresh_token: 'fake-refresh-' + this.tokenRequests, expires_in: 3600});
      }
      if (u.pathname === '/drive/v3/about') return this._json(res, 200, {user: {emailAddress: 'tai-khoan-thu@example.test'}});
      if (/^\/drive\/v3\/files\/[^/]+\/export$/.test(u.pathname)) {
        if (!String(req.headers.authorization || '').startsWith('Bearer fake-access-')) return this._json(res, 401, {error: {message: 'unauthorized'}});
        this.exportsStarted++;
        const gui = () => { this.exports++; res.writeHead(200, {'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}); res.end(fs.readFileSync(XLSX)); };
        if (this.exportDelayMs > 0) setTimeout(gui, this.exportDelayMs); else gui();   // phản hồi đến muộn (Ca 06)
        return;
      }
      this._json(res, 404, {error: 'not found'});
    });
  }
}
module.exports = {GoogleGiaLap};
