'use strict';
/* Đăng nhập Google cho bảng tính giới hạn quyền xem — luồng "ứng dụng máy tính" (OAuth 2.0 + PKCE, chuyển hướng về 127.0.0.1).
 * - Chỉ xin quyền chỉ đọc: https://www.googleapis.com/auth/drive.readonly (cần để xuất bảng tính ra .xlsx).
 * - Không lưu mật khẩu. Mã làm mới (refresh token) chỉ lưu khi hệ điều hành mã hóa được (Electron safeStorage / Windows DPAPI).
 * - Token store được cô lập theo context (product, installation, companyId, databaseId, accountId) và ghi nguyên tử.
 * - Cấu hình OAuth (client id/secret kiểu "Desktop app") đọc từ biến môi trường HAKQN_GOOGLE_CLIENT_ID / HAKQN_GOOGLE_CLIENT_SECRET
 *   hoặc file google-oauth.json trong thư mục dữ liệu người dùng. Không đưa vào mã nguồn.
 * Mọi địa chỉ máy chủ có thể thay (cfg.authUrl, cfg.tokenUrl, cfg.driveBase) để kiểm thử bằng máy chủ giả trên localhost. */
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const DEFAULTS = {authUrl: 'https://accounts.google.com/o/oauth2/v2/auth', tokenUrl: 'https://oauth2.googleapis.com/token', driveBase: 'https://www.googleapis.com/drive/v3'};
const TRUSTED_ORIGINS = new Set(['https://accounts.google.com', 'https://oauth2.googleapis.com', 'https://www.googleapis.com']);
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

class GoogleError extends Error { constructor(code, message) { super(message); this.code = code; } }
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function isTrustedEndpoint(rawUrl, allowUntrusted = false) {
  try {
    const u = new URL(rawUrl);
    if (TRUSTED_ORIGINS.has(u.origin)) return true;
    if (allowUntrusted) return true;
    return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  } catch (_) { return false; }
}

/* Mã tệp từ liên kết Google Sheets — chỉ chấp nhận https://docs.google.com/spreadsheets/d/<id> */
const fileIdOf = link => {
  if (typeof link !== 'string' || !link) return null;
  try {
    const u = new URL(link.trim());
    if (u.protocol !== 'https:' || u.hostname !== 'docs.google.com') return null;
    const m = /^\/spreadsheets\/d\/([A-Za-z0-9_-]+)(?:\/|$)/.exec(u.pathname);
    return m ? m[1] : null;
  } catch (_) { return null; }
};

function normalizeContext(ctx) {
  if (!ctx || typeof ctx !== 'object') return null;
  return {
    product: String(ctx.product || ''),
    installation: String(ctx.installation || ''),
    companyId: String(ctx.companyId || ''),
    databaseId: String(ctx.databaseId || ''),
    accountId: String(ctx.accountId || '')
  };
}

function sameContext(a, b) {
  if (!a || !b) return false;
  return a.product === b.product && a.installation === b.installation && a.companyId === b.companyId &&
    a.databaseId === b.databaseId && a.accountId === b.accountId;
}

function contextKey(ctx) {
  return crypto.createHash('sha256').update(JSON.stringify([
    ctx.product, ctx.installation, ctx.companyId, ctx.databaseId, ctx.accountId
  ])).digest('hex');
}

function atomicWrite(file, buf) {
  fs.mkdirSync(path.dirname(file), {recursive: true, mode: 0o700});
  const tmp = file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
  try {
    fs.writeFileSync(tmp, buf, {flag: 'wx', mode: 0o600});
    fs.renameSync(tmp, file);
  } finally {
    try { fs.rmSync(tmp, {force: true}); } catch (_) {}
  }
}

class GoogleAuth {
  /* opts: {dir (thư mục dữ liệu), configDir?, context?: {product, installation, companyId, databaseId, accountId}, fetch, openExternal(url), safeStorage (tùy chọn), env, now, ...DEFAULTS} */
  constructor(opts) {
    this.o = Object.assign({}, DEFAULTS, opts);
    this.fetch = this.o.fetch || globalThis.fetch;
    this.context = normalizeContext(this.o.context);
    this.mem = null; // {access, exp, refresh?, email?}
    this.aborted = false;
    this.generation = 0;
    this.refreshBlocked = false;
    // Không tự nối lại phiên Google khi mở lại app: token đã lưu chỉ được nạp sau khi người dùng đăng nhập Google trong tiến trình này.
    this.resumeAllowed = false;
    this._activeLogin = null;
    this.tokenFile = this.context
      ? path.join(this.o.dir, 'google-tokens', contextKey(this.context) + '.bin')
      : path.join(this.o.dir, 'google-token.bin');
    this.logoutFile = this.tokenFile + '.logout-pending';
  }

  config() {
    const env = this.o.env || process.env;
    let id = env.HAKQN_GOOGLE_CLIENT_ID, secret = env.HAKQN_GOOGLE_CLIENT_SECRET;
    if (!id) {
      try { const c = JSON.parse(fs.readFileSync(path.join(this.o.configDir || this.o.dir, 'google-oauth.json'), 'utf8')); id = c.clientId; secret = c.clientSecret; } catch (e) { /* chưa cấu hình */ }
    }
    return id ? {clientId: id, clientSecret: secret || ''} : null;
  }

  canPersist() { const s = this.o.safeStorage; return !!(s && s.isEncryptionAvailable && s.isEncryptionAvailable()); }
  isCurrent(gen = this.generation) {
    return !this.aborted && gen === this.generation && (!this.o.isCurrent || this.o.isCurrent());
  }
  logoutPending() {
    if (this.refreshBlocked) return true;
    try { fs.lstatSync(this.logoutFile); return true; }
    catch (e) { return e.code !== 'ENOENT'; }
  }
  loadRefresh() {
    if (!this.resumeAllowed || !this.isCurrent() || this.logoutPending() || !this.canPersist()) return null;
    try {
      const plain = this.o.safeStorage.decryptString(fs.readFileSync(this.tokenFile));
      if (!this.context) return plain || null;
      const parsed = JSON.parse(plain);
      if (!parsed || parsed.v !== 1 || !sameContext(parsed.context, this.context) || typeof parsed.refresh !== 'string' || !parsed.refresh) return null;
      return parsed.refresh;
    } catch (e) { return null; }
  }
  saveRefresh(t) {
    if (!this.isCurrent() || this.logoutPending() || !this.canPersist() || !t) return false;
    const payload = this.context ? JSON.stringify({v: 1, context: this.context, refresh: t}) : t;
    atomicWrite(this.tokenFile, this.o.safeStorage.encryptString(payload));
    return true;
  }
  clearRefresh() {
    if (!this.isCurrent()) throw new GoogleError('aborted', 'Phiên làm việc đã đóng.');
    const unlinkIfPresent = file => {
      try { fs.unlinkSync(file); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    };
    try {
      let present = false;
      try { fs.lstatSync(this.tokenFile); present = true; }
      catch (e) { if (e.code !== 'ENOENT') throw e; }
      if (present) {
        // Presence alone is a denial marker. Write it before attempting deletion,
        // so another instance cannot load a retained token after a failed logout.
        let marked = true;
        try { fs.writeFileSync(this.logoutFile, 'logout-pending\n', {flag:'wx', mode:0o600, flush:true}); }
        catch (e) { if (e.code !== 'EEXIST') marked = false; }
        // Không ghi được dấu chặn: vẫn thử xóa token. Xóa được thì không còn token nào để nạp lại sau khi mở app; không xóa được thì báo lỗi.
        if (!marked) {
          try { unlinkIfPresent(this.tokenFile); }
          catch (e) {
            // Không có dấu chặn và không xóa được token: cắt token về 0 byte để không còn nạp lại được sau khi mở app (cắt không cần thêm dung lượng).
            try { fs.truncateSync(this.tokenFile, 0); } catch (_) { /* không cắt được: báo lỗi bên dưới */ }
            throw e;
          }
          return;
        }
        unlinkIfPresent(this.tokenFile);
      }
      unlinkIfPresent(this.logoutFile);
    } catch (_) {
      throw new GoogleError('token_storage', 'Không xóa được phiên Google đã lưu. Kiểm tra quyền hoặc tệp đang bị khóa rồi đăng xuất lại.');
    }
  }

  abort() {
    this.aborted = true;
    this.generation++;
    this.mem = null;
    if (this._activeLogin) {
      try { this._activeLogin.abort(); } catch (_) {}
      this._activeLogin = null;
    }
  }

  revokeSession() { this.abort(); }

  // Mọi yêu cầu tới Google có thời hạn: Google không phản hồi không được làm treo thao tác (và khóa bận của Google).
  _timeoutSignal() { return AbortSignal.timeout(this.o.requestTimeoutMs || 30000); }

  _assertEndpoints() {
    const allow = !!this.o.allowUntrustedEndpoints;
    for (const u of [this.o.authUrl, this.o.tokenUrl, this.o.driveBase]) {
      if (!isTrustedEndpoint(u, allow)) throw new GoogleError('untrusted_endpoint', 'Địa chỉ máy chủ Google không đáng tin cậy.');
    }
  }

  status() {
    if (!this.isCurrent()) return {configured: false, signedIn: false, email: '', persistent: this.canPersist(), scope: SCOPE};
    const cfg = this.config();
    if (this.logoutPending()) return {configured: !!cfg, signedIn: false, email: '', persistent: this.canPersist(), scope: SCOPE, logoutPending: true};
    const refresh = (this.mem && this.mem.refresh) || this.loadRefresh();
    return {configured: !!cfg, signedIn: !!(this.mem && this.mem.access) || !!refresh, email: (this.mem && this.mem.email) || '', persistent: this.canPersist(), scope: SCOPE};
  }

  async tokenRequest(params) {
    this._assertEndpoints();
    const cfg = this.config();
    const body = new URLSearchParams(Object.assign({client_id: cfg.clientId}, cfg.clientSecret ? {client_secret: cfg.clientSecret} : {}, params));
    let res;
    try { res = await this.fetch(this.o.tokenUrl, {method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'}, body, redirect: 'manual', signal: this._timeoutSignal()}); }
    catch (e) { throw e.name === 'AbortError' || e.name === 'TimeoutError' ? new GoogleError('timeout', 'Google không phản hồi kịp thời. Thử lại sau.') : new GoogleError('network', 'Không kết nối được máy chủ Google (' + e.message + ')'); }
    if (res.status >= 300 && res.status < 400) throw new GoogleError('untrusted_endpoint', 'Máy chủ token chuyển hướng không hợp lệ.');
    let j = {}; try { j = await res.json(); } catch (e) { /* không phải JSON */ }
    if (!res.ok) {
      if (j.error === 'invalid_grant') throw new GoogleError('expired', 'Phiên đăng nhập Google đã hết hạn hoặc bị thu hồi. Hãy đăng nhập lại.');
      throw new GoogleError('token', 'Google từ chối yêu cầu đăng nhập (' + (j.error_description || j.error || 'HTTP ' + res.status) + ')');
    }
    return j;
  }

  /* Đăng nhập: mở trình duyệt, chờ mã về 127.0.0.1, đổi lấy token */
  async login(timeoutMs = 180000) {
    if (!this.isCurrent()) throw new GoogleError('aborted', 'Phiên làm việc đã đóng.');
    if (this.logoutPending()) throw new GoogleError('token_storage', 'Cần hoàn tất đăng xuất Google trước khi đăng nhập lại.');
    this._assertEndpoints();
    const cfg = this.config();
    if (!cfg) throw new GoogleError('no_config', 'Chưa cấu hình OAuth Google. Cần tạo "OAuth client ID" loại Desktop app và đặt client id/secret (xem docs/GOOGLE_OAUTH.md).');
    const gen = this.generation;
    const verifier = b64u(crypto.randomBytes(32)), challenge = b64u(crypto.createHash('sha256').update(verifier).digest()), state = b64u(crypto.randomBytes(16));
    const code = await new Promise((resolve, reject) => {
      let done = false;
      const finish = (fn, v) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (this._activeLogin && this._activeLogin.finish === finish) this._activeLogin = null;
        try { srv.close(); srv.closeAllConnections(); } catch (_) {}
        fn(v);
      };
      const srv = http.createServer((req, res) => {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (u.pathname !== '/cb') { res.writeHead(404).end(); return; }
        if (!this.isCurrent(gen)) {
          res.writeHead(410, {'content-type': 'text/html; charset=utf-8'}).end('<p>Phiên đăng nhập không còn hiệu lực.</p>');
          finish(reject, new GoogleError('aborted', 'Phiên đăng nhập Google đã bị hủy do đổi công ty hoặc đóng phiên.'));
          return;
        }
        const err = u.searchParams.get('error'), c = u.searchParams.get('code');
        res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
        if (u.searchParams.get('state') !== state) { res.end('<p>Yêu cầu không hợp lệ.</p>'); return; } // bỏ qua, chờ đúng yêu cầu
        res.end('<p>' + (err ? 'Chưa đăng nhập được.' : 'Đã đăng nhập xong. Bạn có thể đóng cửa sổ này và quay lại HAKQN.') + '</p>');
        if (err) finish(reject, new GoogleError(err === 'access_denied' ? 'denied' : 'token', err === 'access_denied' ? 'Bạn đã từ chối cấp quyền đọc bảng tính.' : 'Google báo lỗi: ' + err));
        else if (c) finish(resolve, c);
      });
      const timer = setTimeout(() => finish(reject, new GoogleError('timeout', 'Hết thời gian chờ đăng nhập Google.')), timeoutMs);
      this._activeLogin = {finish, abort: () => finish(reject, new GoogleError('aborted', 'Phiên đăng nhập Google đã bị hủy.'))};
      srv.on('error', e => finish(reject, new GoogleError('network', 'Không mở được cổng nhận kết quả đăng nhập: ' + e.message)));
      srv.listen(0, '127.0.0.1', () => {
        if (!this.isCurrent(gen)) {
          finish(reject, new GoogleError('aborted', 'Phiên đăng nhập Google đã bị hủy.'));
          return;
        }
        this.redirect = 'http://127.0.0.1:' + srv.address().port + '/cb';
        const url = this.o.authUrl + '?' + new URLSearchParams({client_id: cfg.clientId, redirect_uri: this.redirect, response_type: 'code', scope: SCOPE,
          code_challenge: challenge, code_challenge_method: 'S256', state, access_type: 'offline', prompt: 'consent'});
        Promise.resolve(this.o.openExternal(url)).catch(e => finish(reject, new GoogleError('browser', 'Không mở được trình duyệt: ' + e.message)));
      });
    });
    if (!this.isCurrent(gen)) throw new GoogleError('aborted', 'Phiên làm việc đã thay đổi; hủy lưu token.');
    const t = await this.tokenRequest({grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: this.redirect});
    if (!this.isCurrent(gen)) throw new GoogleError('aborted', 'Phiên làm việc đã thay đổi; hủy lưu token.');
    this.mem = {access: t.access_token, exp: (this.o.now ? this.o.now() : Date.now()) + (t.expires_in || 3600) * 1000 - 60000, refresh: t.refresh_token || (this.mem && this.mem.refresh), email: ''};
    this.resumeAllowed = true;   // đăng nhập thành công trong tiến trình này: được dùng và lưu token
    this.saveRefresh(this.mem.refresh);
    await this.fetchEmail(gen);
    if (!this.isCurrent(gen)) throw new GoogleError('aborted', 'Phiên làm việc đã thay đổi.');
    return this.status();
  }

  async fetchEmail(gen = this.generation) {
    try {
      if (!this.isCurrent(gen) || !this.mem) return;
      const r = await this.fetch(this.o.driveBase + '/about?fields=user(emailAddress)', {headers: {authorization: 'Bearer ' + this.mem.access}, redirect: 'manual', signal: this._timeoutSignal()});
      if (!r.ok) return;
      const body = await r.json();
      if (this.isCurrent(gen) && this.mem) this.mem.email = body.user?.emailAddress || '';
    } catch (e) { /* không bắt buộc */ }
  }

  logout() {
    if (!this.isCurrent()) throw new GoogleError('aborted', 'Phiên làm việc đã đóng.');
    this.generation++;
    if (this._activeLogin) { try { this._activeLogin.abort(); } catch (_) {} this._activeLogin = null; }
    this.mem = null;
    this.refreshBlocked = true;
    this.clearRefresh();
    this.refreshBlocked = false;
    return this.status();
  }

  async accessToken(force) {
    if (!this.isCurrent()) throw new GoogleError('aborted', 'Phiên làm việc đã đóng.');
    if (this.logoutPending()) throw new GoogleError('token_storage', 'Chưa hoàn tất đăng xuất Google.');
    this._assertEndpoints();
    const gen = this.generation;
    const now = this.o.now ? this.o.now() : Date.now();
    if (!force && this.mem && this.mem.access && this.mem.exp > now) return this.mem.access;
    const refresh = (this.mem && this.mem.refresh) || this.loadRefresh();
    if (!refresh) throw new GoogleError('not_signed_in', 'Chưa đăng nhập Google (hoặc phiên đăng nhập không được lưu). Bấm "Đăng nhập Google".');
    if (!this.config()) throw new GoogleError('no_config', 'Chưa cấu hình OAuth Google.');
    try {
      const t = await this.tokenRequest({grant_type: 'refresh_token', refresh_token: refresh});
      if (!this.isCurrent(gen)) throw new GoogleError('aborted', 'Phiên làm việc đã thay đổi.');
      this.mem = Object.assign({email: ''}, this.mem, {access: t.access_token, exp: now + (t.expires_in || 3600) * 1000 - 60000, refresh});
    } catch (e) { if (e.code === 'expired' && this.isCurrent(gen)) this.logout(); throw e; }
    return this.mem.access;
  }

  /* Tải bảng tính dạng .xlsx qua Drive API (chỉ đọc). Trả về Buffer. */
  async exportXlsx(fileId, signal) {
    if (!this.isCurrent()) throw new GoogleError('aborted', 'Phiên làm việc đã đóng.');
    this._assertEndpoints();
    if (!fileId) throw new GoogleError('bad_link', 'Liên kết Google Sheets không hợp lệ');
    const gen = this.generation;
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await this.accessToken(attempt > 0);
      if (!this.isCurrent(gen)) throw new GoogleError('aborted', 'Phiên làm việc đã thay đổi.');
      let res;
      const targetUrl = this.o.driveBase + '/files/' + encodeURIComponent(fileId) + '/export?mimeType=' + encodeURIComponent(XLSX_MIME);
      try { res = await this.fetch(targetUrl, {headers: {authorization: 'Bearer ' + token}, redirect: 'manual', signal}); }
      catch (e) { throw new GoogleError(e.name === 'AbortError' ? 'timeout' : 'network', e.name === 'AbortError' ? 'Hết thời gian chờ kết nối' : 'Không kết nối được (' + e.message + ')'); }
      if (!this.isCurrent(gen)) throw new GoogleError('aborted', 'Phiên làm việc đã thay đổi.');
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers && typeof res.headers.get === 'function' ? res.headers.get('location') : '';
        if (!loc || !isTrustedEndpoint(loc, !!this.o.allowUntrustedEndpoints)) {
          throw new GoogleError('untrusted_endpoint', 'Máy chủ chuyển hướng sang địa chỉ không đáng tin cậy.');
        }
        try { res = await this.fetch(loc, {headers: {authorization: 'Bearer ' + token}, redirect: 'manual', signal}); }
        catch (e) { throw new GoogleError(e.name === 'AbortError' ? 'timeout' : 'network', e.name === 'AbortError' ? 'Hết thời gian chờ kết nối' : 'Không kết nối được (' + e.message + ')'); }
      }
      if (!this.isCurrent(gen)) throw new GoogleError('aborted', 'Phiên làm việc đã thay đổi.');
      if (res.status === 401 && attempt === 0) continue; // token hết hạn giữa chừng: làm mới rồi thử lại một lần
      if (res.status === 401) throw new GoogleError('expired', 'Phiên đăng nhập Google không còn hiệu lực. Hãy đăng nhập lại.');
      if (res.status === 403) {
        let why = ''; try { why = (((await res.json()).error || {}).errors || [{}])[0].reason || ''; } catch (e) { /* bỏ qua */ }
        throw new GoogleError(/rateLimit|quota/i.test(why) ? 'quota' : 'forbidden', /rateLimit|quota/i.test(why) ? 'Google tạm giới hạn lượt tải, hãy thử lại sau ít phút.' : 'Tài khoản đang đăng nhập chưa được cấp quyền xem bảng tính này (hoặc Drive API chưa được bật cho ứng dụng).');
      }
      if (res.status === 404) throw new GoogleError('not_found', 'Không tìm thấy bảng tính hoặc tài khoản đang đăng nhập không có quyền truy cập.');
      if (!res.ok) throw new GoogleError('http', 'Máy chủ Google trả lỗi HTTP ' + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      if (!this.isCurrent(gen)) throw new GoogleError('aborted', 'Phiên làm việc đã thay đổi.');
      if (buf.slice(0, 2).toString() !== 'PK') throw new GoogleError('format', 'Nội dung tải về không phải bảng tính.');
      return buf;
    }
  }
}

/* Di chuyển token legacy (google-token.bin ở userData) chỉ khi đã xác minh chủ sở hữu; dùng marker để không bao giờ chia sẻ cho nhiều công ty. */
GoogleAuth.migrateLegacyToken = function ({legacyDir, targetAuth, verifiedOwner}) {
  if (!verifiedOwner || !targetAuth || !targetAuth.context || !targetAuth.canPersist()) return {migrated: false, reason: 'unverified'};
  if (!targetAuth.isCurrent() || targetAuth.logoutPending()) return {migrated: false, reason: 'inactive'};
  const legacyFile = path.join(legacyDir, 'google-token.bin');
  if (!fs.existsSync(legacyFile)) return {migrated: false, reason: 'missing'};
  const marker = path.join(legacyDir, 'google-token-migration.json');
  let claimed;
  try { claimed = JSON.parse(fs.readFileSync(marker, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (claimed) {
    const same = claimed.v === 1 && sameContext(claimed.context, targetAuth.context);
    return {migrated: false, reason: same ? 'already_claimed' : 'claimed_other'};
  }
  if (fs.existsSync(targetAuth.tokenFile)) return {migrated: false, reason: 'exists'};
  let refresh;
  try { refresh = targetAuth.o.safeStorage.decryptString(fs.readFileSync(legacyFile)); }
  catch (_) { return {migrated: false, reason: 'decrypt_failed'}; }
  if (!refresh) return {migrated: false, reason: 'empty'};
  // A claim is single-use, including after logout or invalid_grant removes the scoped copy.
  // If saving the scoped copy fails, keep the legacy file and require a new Google login.
  fs.mkdirSync(path.dirname(marker), {recursive: true, mode: 0o700});
  fs.writeFileSync(marker, JSON.stringify({v: 1, context: targetAuth.context}) + '\n', {flag: 'wx', mode: 0o600});
  return targetAuth.saveRefresh(refresh) ? {migrated: true} : {migrated: false, reason: 'inactive'};
};

module.exports = {GoogleAuth, GoogleError, fileIdOf, isTrustedEndpoint, SCOPE, XLSX_MIME};
