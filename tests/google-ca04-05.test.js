'use strict';
/* OAuth Ca 04 (kho phiên lỗi/hỏng/không đủ quyền ghi) và Ca 05 (Google không phản hồi, hủy xác thực, mất kết nối).
 * Google giả lập trong đơn vị test: chỉ kiểm logic; Electron và Google thật được kiểm riêng. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {GoogleAuth, GoogleError} = require('../src/google-auth');
const fakeSafe = {isEncryptionAvailable: () => true, encryptString: s => Buffer.from(s), decryptString: b => b.toString()};
function fixture(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-ca0405-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const ctx = {product: 'com.hakgroup.hakqn', installation: dir, companyId: '4001234567', databaseId: 'db-a', accountId: 'owner:a'};
  return (patch = {}, opts = {}) => new GoogleAuth({dir, context: {...ctx, ...patch}, safeStorage: fakeSafe, env: {HAKQN_GOOGLE_CLIENT_ID: 'fixture-client'}, ...extra, ...opts});
}

test('Ca 04: kho phiên bị hỏng (nội dung rác): mở lại không đọc được, không dùng token cũ, không lỗi không kiểm soát', t => {
  const make = fixture(t);
  const a = make(); a.saveRefresh('fixture-a');
  fs.writeFileSync(a.tokenFile, Buffer.from('rác không phải phiên'));
  assert.equal(make().loadRefresh(), null);
  assert.equal(make().status().signedIn, false);
});

test('Ca 04: không đủ quyền ghi kho phiên: báo lỗi (không báo đã lưu), không để lại token', t => {
  const make = fixture(t);
  const a = make();
  const real = fs.openSync;
  const m = t.mock.method(fs, 'openSync', (file, flag, mode) => {
    if (flag === 'wx' && String(file).startsWith(a.tokenFile + '.')) throw Object.assign(Error('EACCES fixture'), {code: 'EACCES'});
    return real(file, flag, mode);
  });
  assert.throws(() => a.saveRefresh('fixture-a'), {code: 'EACCES'}, 'lỗi ghi phải được báo, không im lặng');
  m.mock.restore();
  assert.equal(make().loadRefresh(), null);
});

test('Ca 04: kho phiên làm rỗng (0 byte) không bị nạp như phiên hợp lệ', t => {
  const make = fixture(t);
  const a = make(); a.saveRefresh('fixture-a');
  fs.truncateSync(a.tokenFile, 0);
  assert.equal(make().loadRefresh(), null);
});

test('Ca 05: người dùng hủy/đóng cửa sổ OAuth: báo lỗi, không lưu token, phiên không đổi', async t => {
  const make = fixture(t, {openExternal: async () => { throw new Error('user closed window'); }});
  const a = make();
  await assert.rejects(a.login(2000), err => err instanceof GoogleError);
  assert.equal(a.status().signedIn, false);
  assert.equal(make().loadRefresh(), null);
});

test('Ca 05: Google không phản hồi khi đổi mã: báo lỗi có thời hạn, không treo, không lưu token', async t => {
  const giuVong = setInterval(() => {}, 1000); t.after(() => clearInterval(giuVong));   // AbortSignal.timeout không giữ event loop
  // Google không trả lời: fetch chỉ kết thúc khi bị hủy bởi thời hạn chờ
  const make = fixture(t, {requestTimeoutMs: 50, fetch: (u, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(Error('aborted'), {name: 'AbortError'}))))});
  const a = make();
  a.mem = null;
  await assert.rejects(a.tokenRequest({grant_type: 'refresh_token', refresh_token: 'x'}), err => err.code === 'timeout');
  assert.equal(make().loadRefresh(), null);
});

test('Ca 05: mất mạng khi tải Sheets: báo lỗi mạng, không xóa phiên đã lưu', async t => {
  const giuVong = setInterval(() => {}, 1000); t.after(() => clearInterval(giuVong));
  const make = fixture(t, {fetch: async () => { throw new TypeError('fetch failed'); }});
  const a = make(); a.saveRefresh('fixture-a'); a.resumeAllowed = true;
  a.mem = {access: 'fixture-access', exp: Date.now() + 60000, refresh: 'fixture-a'};
  await assert.rejects(a.exportXlsx('file-1'), err => err.code === 'network');
  assert.equal(a.loadRefresh(), 'fixture-a', 'phiên vẫn còn: lỗi mạng không được xóa phiên');
});
