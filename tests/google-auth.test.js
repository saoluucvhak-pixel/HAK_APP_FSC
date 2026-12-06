'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const {GoogleAuth, GoogleError, fileIdOf} = require('../src/google-auth');
// Các test này kiểm cô lập token, đăng xuất và lỗi mạng trong MỘT tiến trình, nên coi như đã đăng nhập Google trong tiến trình đó.
// Chính sách "mở lại app không tự nối lại phiên" được kiểm riêng trong tests/google-auth-session.test.js.
class GoogleAuthDaDangNhap extends GoogleAuth { constructor(o) { super(o); this.resumeAllowed = true; } }
const {Store} = require('../src/store');
const {Lookup} = require('../src/lookup');
const {build} = require('./fixtures/make-lookup');

/* Máy chủ Google giả (localhost): /token, /about, /files/:id/export. Dữ liệu giả lập, không có thông tin thật. */
async function fakeGoogle(opts = {}) {
  const st = {codes: {}, refreshUses: 0, exports: 0, challenge: null, accessN: 0, validAccess: new Set(), xlsx: opts.xlsx || build(), exportStatus: opts.exportStatus || 200, revoked: false};
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', c => body += c); req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const json = (code, o) => { res.writeHead(code, {'content-type': 'application/json'}); res.end(JSON.stringify(o)); };
      if (u.pathname === '/token') {
        const p = new URLSearchParams(body);
        if (p.get('grant_type') === 'authorization_code') {
          const okPkce = st.codes[p.get('code')] && crypto.createHash('sha256').update(p.get('code_verifier')).digest('base64url') === st.challenge;
          if (!okPkce) return json(400, {error: 'invalid_grant'});
          const a = 'access-' + (++st.accessN); st.validAccess.add(a); return json(200, {access_token: a, refresh_token: 'refresh-1', expires_in: 3600});
        }
        st.refreshUses++;
        if (st.revoked || p.get('refresh_token') !== 'refresh-1') return json(400, {error: 'invalid_grant', error_description: 'Token has been expired or revoked.'});
        const a = 'access-' + (++st.accessN); st.validAccess.add(a); return json(200, {access_token: a, expires_in: 3600});
      }
      const tok = (req.headers.authorization || '').replace('Bearer ', '');
      if (u.pathname === '/drive/v3/about') return st.validAccess.has(tok) ? json(200, {user: {emailAddress: 'tester@example.test'}}) : json(401, {});
      if (/\/drive\/v3\/files\/.+\/export/.test(u.pathname)) {
        st.exports++;
        if (opts.expireFirst && st.exports === 1) { st.validAccess.delete(tok); }
        if (!st.validAccess.has(tok)) return json(401, {error: {code: 401}});
        if (st.exportStatus !== 200) return json(st.exportStatus, {error: {errors: [{reason: opts.reason || 'forbidden'}]}});
        res.writeHead(200, {'content-type': 'application/octet-stream'}); return res.end(st.xlsx);
      }
      res.writeHead(404).end();
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  return {st, base, close: () => new Promise(r => { srv.close(r); srv.closeAllConnections(); })};
}
const fakeSafe = {isEncryptionAvailable: () => true, encryptString: s => Buffer.from('ENC:' + s), decryptString: b => { const t = b.toString(); if (!t.startsWith('ENC:')) throw new Error('bad'); return t.slice(4); }};
const mk = (g, extra = {}) => {
  const dir = extra.dir || fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-ga-'));
  // "Trình duyệt" giả: lấy redirect_uri + state từ URL xin quyền rồi gọi về, kèm mã hợp lệ (hoặc lỗi)
  const openExternal = async url => {
    const u = new URL(url); g.st.challenge = u.searchParams.get('code_challenge');
    assert.strictEqual(u.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.readonly'); // chỉ đọc
    assert.strictEqual(u.searchParams.get('code_challenge_method'), 'S256');
    const back = new URL(u.searchParams.get('redirect_uri'));
    if (extra.badStateFirst) { await fetch(back + '?code=evil&state=wrong'); }
    if (extra.deny) back.searchParams.set('error', 'access_denied'); else { g.st.codes['good-code'] = true; back.searchParams.set('code', 'good-code'); }
    back.searchParams.set('state', u.searchParams.get('state'));
    if (!extra.noCallback) fetch(back).catch(() => {});
  };
  const a = new GoogleAuthDaDangNhap({dir, fetch, openExternal, safeStorage: extra.safe === undefined ? fakeSafe : extra.safe, allowUntrustedEndpoints: true, authUrl: g.base + '/auth', tokenUrl: g.base + '/token', driveBase: g.base + '/drive/v3',
    env: extra.env || {HAKQN_GOOGLE_CLIENT_ID: 'test-client', HAKQN_GOOGLE_CLIENT_SECRET: 'test-secret'}});
  return {a, dir};
};

test('liên kết -> mã tệp', () => {
  assert.strictEqual(fileIdOf('https://docs.google.com/spreadsheets/d/AbC_123-x/edit?usp=sharing'), 'AbC_123-x');
  assert.strictEqual(fileIdOf('https://example.com/'), null);
});

test('chưa cấu hình OAuth: báo rõ, không mở trình duyệt', async () => {
  const g = await fakeGoogle(); const {a} = mk(g, {env: {}});
  assert.strictEqual(a.status().configured, false);
  await assert.rejects(a.login(), e => e.code === 'no_config' && /OAuth/.test(e.message));
  await g.close();
});

test('đăng nhập PKCE chỉ đọc: lưu mã làm mới đã mã hóa, tải .xlsx, nạp đủ 3 tab vào bản tra cứu', async () => {
  const g = await fakeGoogle(); const {a, dir} = mk(g);
  const s = await a.login(5000);
  assert.deepStrictEqual([s.signedIn, s.email, s.persistent], [true, 'tester@example.test', true]);
  assert.ok(fs.readFileSync(path.join(dir, 'google-token.bin')).toString().startsWith('ENC:')); // không lưu dạng chữ rõ
  const buf = await a.exportXlsx('FILE1');
  const L = new Lookup(new Store(':memory:')); const r = L.load(buf, 'google', 'x');
  assert.ok(r.ok); assert.deepStrictEqual(r.counts, {HoSoKeo_QC: 8, HoSoRung_QC: 5, ToaDoRung_QC: 7});
  await g.close();
});

test('khởi động lại: dùng mã làm mới đã lưu; đăng xuất xóa mã', async () => {
  const g = await fakeGoogle(); const first = mk(g); await first.a.login(5000);
  const second = mk(g, {dir: first.dir});             // phiên mới, bộ nhớ trống
  assert.strictEqual(second.a.status().signedIn, true);
  assert.ok((await second.a.exportXlsx('F')).length > 100); assert.strictEqual(g.st.refreshUses, 1);
  second.a.logout(); assert.strictEqual(fs.existsSync(path.join(first.dir, 'google-token.bin')), false);
  await assert.rejects(second.a.exportXlsx('F'), e => e.code === 'not_signed_in');
  await g.close();
});

test('không mã hóa được: chỉ giữ trong bộ nhớ, không ghi mã ra đĩa', async () => {
  const g = await fakeGoogle(); const {a, dir} = mk(g, {safe: null});
  const s = await a.login(5000); assert.deepStrictEqual([s.signedIn, s.persistent], [true, false]);
  assert.strictEqual(fs.existsSync(path.join(dir, 'google-token.bin')), false);
  await g.close();
});

test('từ chối cấp quyền, trả sai state, hết thời gian chờ', async () => {
  const g = await fakeGoogle();
  await assert.rejects(mk(g, {deny: true}).a.login(5000), e => e.code === 'denied');
  const ok = await mk(g, {badStateFirst: true}).a.login(5000); assert.strictEqual(ok.signedIn, true); // yêu cầu sai state bị bỏ qua
  await assert.rejects(mk(g, {noCallback: true}).a.login(300), e => e.code === 'timeout');
  await g.close();
});

test('lỗi tải: token hết hạn giữa chừng tự làm mới 1 lần; thiếu quyền; sai id; vượt hạn mức', async () => {
  let g = await fakeGoogle({expireFirst: true}); let {a} = mk(g); await a.login(5000);
  assert.ok((await a.exportXlsx('F')).length > 100); assert.strictEqual(g.st.refreshUses, 1); await g.close();
  for (const [status, code, re, reason] of [[403, 'forbidden', /chưa được cấp quyền/, 'forbidden'], [404, 'not_found', /không có quyền/, ''], [403, 'quota', /giới hạn lượt tải/, 'rateLimitExceeded'], [500, 'http', /HTTP 500/, '']]) {
    g = await fakeGoogle({exportStatus: status, reason}); ({a} = mk(g)); await a.login(5000);
    await assert.rejects(a.exportXlsx('F'), e => e.code === code && re.test(e.message), status + ' ' + code); await g.close();
  }
});

test('hết phiên (bị thu hồi): báo yêu cầu đăng nhập lại và xóa mã; mất mạng: báo lỗi mạng', async () => {
  let g = await fakeGoogle(); let {a, dir} = mk(g); await a.login(5000);
  const b = mk(g, {dir}); g.st.revoked = true;
  await assert.rejects(b.a.exportXlsx('F'), e => e.code === 'expired' && /đăng nhập lại/.test(e.message));
  assert.strictEqual(fs.existsSync(path.join(dir, 'google-token.bin')), false); await g.close();
  g = await fakeGoogle(); ({a, dir} = mk(g)); await a.login(5000); const c = mk(g, {dir}); await g.close(); // máy chủ tắt
  c.a.mem = null; await assert.rejects(c.a.exportXlsx('F'), e => e.code === 'network');
});

test('tải về không phải bảng tính hoặc thiếu tab: không thay bản tra cứu cũ', async () => {
  const g = await fakeGoogle({xlsx: Buffer.from('PK-not-a-workbook')}); const {a} = mk(g); await a.login(5000);
  const buf = await a.exportXlsx('F');
  const L = new Lookup(new Store(':memory:')); L.load(build(), 'excel', 'cu.xlsx');
  const r = L.load(buf, 'google', 'x'); assert.strictEqual(r.ok, false); assert.strictEqual(L.status().active.detail, 'cu.xlsx');
  assert.strictEqual(L.search('', '').total, 20);
  await g.close();
});


test('company OAuth: shared client configuration, isolated tokens and logout', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-google-company-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.writeFileSync(path.join(root, 'google-oauth.json'), JSON.stringify({clientId: 'test-client', clientSecret: 'test-secret'}));
  const make = mst => new GoogleAuthDaDangNhap({dir: path.join(root, 'company-auth', mst), configDir: root, env: {}, safeStorage: fakeSafe});
  const a = make('4001234567'), b = make('0309999999');
  assert.deepStrictEqual(a.config(), b.config());
  assert.strictEqual(a.status().configured, true);
  a.saveRefresh('test-refresh-A');
  assert.strictEqual(make('4001234567').loadRefresh(), 'test-refresh-A');
  assert.strictEqual(b.loadRefresh(), null);
  b.saveRefresh('test-refresh-B');
  a.logout();
  assert.strictEqual(a.loadRefresh(), null);
  assert.strictEqual(b.loadRefresh(), 'test-refresh-B');
});

test('URL Google Sheets: kiểm tra đúng origin và path', () => {
  assert.strictEqual(fileIdOf('https://docs.google.com/spreadsheets/d/AbC_123-x/edit?usp=sharing'), 'AbC_123-x');
  assert.strictEqual(fileIdOf('http://docs.google.com/spreadsheets/d/AbC_123-x/edit'), null);
  assert.strictEqual(fileIdOf('https://evil.com/spreadsheets/d/AbC_123-x/edit'), null);
  assert.strictEqual(fileIdOf('https://docs.google.com/document/d/AbC_123-x/edit'), null);
});

test('context-scoped token store: cô lập theo product, installation, companyId, databaseId, accountId', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-google-ctx-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const baseCtx = {product: 'com.hakgroup.hakqn', installation: 'inst-1', companyId: '4001234567', databaseId: 'db-1', accountId: 'owner:admin'};
  const makeCtx = patch => new GoogleAuthDaDangNhap({dir: root, env: {}, safeStorage: fakeSafe, context: {...baseCtx, ...patch}});
  const a = makeCtx({});
  a.saveRefresh('refresh-A');
  assert.strictEqual(fs.readdirSync(path.join(root, 'google-tokens')).filter(n => n.endsWith('.tmp')).length, 0);
  assert.strictEqual(makeCtx({}).loadRefresh(), 'refresh-A');
  // Đổi bất kỳ trường nào trong 5 trường đều không đọc được token của context khác
  for (const patch of [{product: 'other'}, {installation: 'inst-2'}, {companyId: '0309999999'}, {databaseId: 'db-2'}, {accountId: 'member:u2'}]) {
    assert.strictEqual(makeCtx(patch).loadRefresh(), null);
  }
  // Cùng công ty, khác tài khoản: đăng xuất tài khoản A không ảnh hưởng tài khoản B
  const b = makeCtx({accountId: 'member:u2'});
  b.saveRefresh('refresh-B');
  a.logout();
  assert.strictEqual(a.loadRefresh(), null);
  assert.strictEqual(b.loadRefresh(), 'refresh-B');
  // Chép file token sang context khác vẫn bị từ chối khi giải mã kiểm tra context
  fs.copyFileSync(b.tokenFile, a.tokenFile);
  assert.strictEqual(a.loadRefresh(), null);
});

test('abort() hủy OAuth đang chờ, thu hồi RAM và chặn callback cũ sau chuyển công ty', async t => {
  const g = await fakeGoogle();
  t.after(() => g.close());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-google-abort-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  let capturedRedirect = null;
  const ctx = {product: 'com.hakgroup.hakqn', installation: 'inst-1', companyId: '4001234567', databaseId: 'db-1', accountId: 'single'};
  const auth = new GoogleAuthDaDangNhap({
    dir, context: ctx, fetch, safeStorage: fakeSafe, allowUntrustedEndpoints: true,
    authUrl: g.base + '/auth', tokenUrl: g.base + '/token', driveBase: g.base + '/drive/v3',
    env: {HAKQN_GOOGLE_CLIENT_ID: 'test-client', HAKQN_GOOGLE_CLIENT_SECRET: 'test-secret'},
    openExternal: url => { capturedRedirect = new URL(new URL(url).searchParams.get('redirect_uri')); }
  });
  const loginPromise = auth.login(5000);
  while (!capturedRedirect) await new Promise(r => setTimeout(r, 10));
  auth.abort();
  await assert.rejects(loginPromise, e => e.code === 'aborted');
  assert.strictEqual(auth.mem, null);
  assert.strictEqual(auth.status().signedIn, false);
  assert.strictEqual(fs.existsSync(auth.tokenFile), false);
});

test('không lưu đăng nhập Google nếu phiên mất hiệu lực khi đang đổi mã PKCE', async t => {
  const g = await fakeGoogle();
  t.after(() => g.close());
  const {a, dir} = mk(g);
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  let live = true, finishExchange, startedExchange;
  const exchangeStarted = new Promise(resolve => { startedExchange = resolve; });
  a.o.isCurrent = () => live;
  a.fetch = async (url, options) => {
    const response = await fetch(url, options);
    if (url !== g.base + '/token') return response;
    return new Promise(resolve => {
      finishExchange = () => resolve(response);
      startedExchange(true);
    });
  };
  const login = a.login(5000);
  const started = await Promise.race([exchangeStarted, login.then(() => false)]);
  assert.strictEqual(started, true);
  live = false;
  finishExchange();
  await assert.rejects(login, e => e.code === 'aborted');
  assert.strictEqual(a.mem, null);
  assert.strictEqual(a.status().signedIn, false);
  assert.strictEqual(fs.existsSync(a.tokenFile), false);
});

test('từ chối endpoint không đáng tin cậy', async () => {
  const auth = new GoogleAuthDaDangNhap({
    dir: os.tmpdir(), safeStorage: fakeSafe,
    authUrl: 'https://evil.example.com/auth', tokenUrl: 'https://oauth2.googleapis.com/token', driveBase: 'https://www.googleapis.com/drive/v3',
    env: {HAKQN_GOOGLE_CLIENT_ID: 'c', HAKQN_GOOGLE_CLIENT_SECRET: 's'},
    openExternal: () => {}
  });
  await assert.rejects(auth.login(1000), e => e.code === 'untrusted_endpoint');
});

test('token legacy google-token.bin KHÔNG bao giờ được nạp, chuyển, xóa hay hồi sinh (A→B→C→A, đăng xuất, mở lại)', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-google-legacy-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const legacy = path.join(root, 'google-token.bin');
  fs.writeFileSync(legacy, fakeSafe.encryptString('legacy-refresh-token'));
  const bytes = fs.readFileSync(legacy);
  assert.strictEqual(GoogleAuth.migrateLegacyToken, undefined, 'không còn đường di chuyển token legacy');
  const ctx = id => ({product: 'com.hakgroup.hakqn', installation: root, companyId: id, databaseId: 'db-' + id, accountId: 'owner:admin'});
  const mkAuth = id => new GoogleAuthDaDangNhap({dir: path.join(root, 'company-auth', id), context: ctx(id), safeStorage: fakeSafe});
  for (const id of ['4001234567', '0309999999', '0107777777', '4001234567']) {   // A→B→C→A
    const a = mkAuth(id);
    assert.strictEqual(a.loadRefresh(), null, 'công ty ' + id + ' không nạp token legacy');
    assert.strictEqual(a.status().signedIn, false);
    assert.ok(!fs.existsSync(a.tokenFile), 'không ghi bản sao token cho ' + id);
    a.logout();
  }
  assert.ok(fs.readFileSync(legacy).equals(bytes), 'tệp legacy giữ nguyên từng byte, không bị xóa hay ghi đè');
  assert.deepStrictEqual(fs.readdirSync(root).filter(f => f !== 'company-auth').sort(), ['google-token.bin']);   // không có marker/bản sao
  const dsAuth = path.join(root, 'company-auth');
  if (fs.existsSync(dsAuth)) for (const d of fs.readdirSync(dsAuth)) assert.deepStrictEqual(fs.readdirSync(path.join(dsAuth, d)).filter(f => !/\.logout-pending$/.test(f)), [], 'không có tệp token trong ' + d);
});

test('token legacy trong userData (configDir đúng như main.js truyền) và ở các thư mục lân cận không bao giờ được nạp', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-google-legacy-cfg-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const dir = path.join(root, 'company-auth', '4001234567');
  fs.mkdirSync(dir, {recursive: true});
  const viTri = [path.join(root, 'google-token.bin'), path.join(dir, 'google-token.bin'), path.join(root, 'company-auth', 'google-token.bin')];
  const bytes = fakeSafe.encryptString('legacy-refresh-token');
  for (const f of viTri) fs.writeFileSync(f, bytes);
  const ctx = {product: 'com.hakgroup.hakqn', installation: root, companyId: '4001234567', databaseId: 'db-1', accountId: 'owner:admin'};
  // Dựng đúng như main.js: dir = company-auth/<mst>, configDir = userData
  const auth = new GoogleAuthDaDangNhap({dir, configDir: root, context: ctx, safeStorage: fakeSafe,
    env: {HAKQN_GOOGLE_CLIENT_ID: 'c', HAKQN_GOOGLE_CLIENT_SECRET: 's'}});
  assert.strictEqual(auth.loadRefresh(), null, 'không nạp token legacy ở bất kỳ vị trí nào');
  assert.strictEqual(auth.status().signedIn, false);
  assert.ok(!fs.existsSync(path.join(dir, 'google-tokens')), 'không tạo kho token từ legacy');
  for (const f of viTri) assert.ok(fs.readFileSync(f).equals(bytes), 'tệp legacy giữ nguyên: ' + f);
  assert.ok(!fs.existsSync(path.join(root, 'google-token-migration.json')), 'không có marker di chuyển');
});

test('main.js không còn gọi di chuyển token legacy', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'src', 'google-auth.js'), 'utf8');
  assert.ok(!/migrateLegacyToken/.test(src));
});

test('endpoint Google: localhost/127.0.0.1 KHÔNG mặc định tin cậy; chỉ Google; máy giả cần bật rõ ràng', async () => {
  const {isTrustedEndpoint} = require('../src/google-auth');
  for (const u of ['http://127.0.0.1:5000/token', 'http://localhost:5000/auth', 'https://127.0.0.1/token', 'http://[::1]:1/x', 'https://evil.example.com/token', 'https://oauth2.googleapis.com.evil.com/token', 'not a url'])
    assert.strictEqual(isTrustedEndpoint(u), false, u);
  for (const u of ['https://accounts.google.com/o/oauth2/v2/auth', 'https://oauth2.googleapis.com/token', 'https://www.googleapis.com/drive/v3'])
    assert.strictEqual(isTrustedEndpoint(u), true, u);
  assert.strictEqual(isTrustedEndpoint('http://127.0.0.1:5000/token', true), true, 'chỉ khi mã nguồn bật máy giả kiểm thử');
  const env = {HAKQN_GOOGLE_CLIENT_ID: 'c', HAKQN_GOOGLE_CLIENT_SECRET: 's'};
  for (const o of [{authUrl: 'http://127.0.0.1:9/auth'}, {tokenUrl: 'http://localhost:9/token'}, {driveBase: 'http://127.0.0.1:9/drive/v3'}]) {
    const auth = new GoogleAuthDaDangNhap({dir: os.tmpdir(), safeStorage: fakeSafe, env, openExternal: () => { throw new Error('không được mở trình duyệt'); }, ...o});
    await assert.rejects(auth.login(500), e => e.code === 'untrusted_endpoint', JSON.stringify(o));
  }
});

test('OAuth production hợp lệ vẫn dùng đúng endpoint Google và callback loopback 127.0.0.1 theo PKCE', async () => {
  let url = null;
  const auth = new GoogleAuthDaDangNhap({dir: os.tmpdir(), safeStorage: fakeSafe, env: {HAKQN_GOOGLE_CLIENT_ID: 'c', HAKQN_GOOGLE_CLIENT_SECRET: 's'},
    openExternal: u => { url = new URL(u); } });
  const p = auth.login(800).catch(e => e);
  for (let i = 0; i < 40 && !url; i++) await new Promise(r => setTimeout(r, 25));
  assert.ok(url, 'đã tạo URL xin quyền');
  assert.strictEqual(url.origin, 'https://accounts.google.com');
  assert.strictEqual(url.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(url.searchParams.get('state').length >= 16);
  const back = new URL(url.searchParams.get('redirect_uri'));
  assert.strictEqual(back.protocol + '//' + back.hostname, 'http://127.0.0.1');   // callback loopback, không phải máy chủ token
  assert.ok(Number(back.port) > 0);
  await p;
});
