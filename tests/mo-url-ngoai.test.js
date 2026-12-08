'use strict';
const test = require('node:test');
const assert = require('node:assert');
const {kiemUrlGoogle, moGoogleAnToan} = require('../src/mo-url-ngoai');

test('chấp nhận URL đăng nhập Google hợp lệ', async () => {
  const u = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=x&redirect_uri=http%3A%2F%2F127.0.0.1%3A5000';
  assert.strictEqual(kiemUrlGoogle(u), '');
  const goi = []; const logs = [];
  await moGoogleAnToan(x => { goi.push(x); return 'ok'; }, (...a) => logs.push(a))(u);
  assert.deepStrictEqual(goi, [u]); assert.strictEqual(logs.length, 0);
});

for (const [ten, u] of [
  ['http', 'http://accounts.google.com/o/oauth2/v2/auth'],
  ['host giả mạo hậu tố', 'https://accounts.google.com.evil.com/o/oauth2'],
  ['host khác', 'https://evil.com/?https://accounts.google.com/'],
  ['userinfo', 'https://accounts.google.com@evil.com/'],
  ['userinfo trên đúng host', 'https://u:p@accounts.google.com/'],
  ['cổng lạ', 'https://accounts.google.com:8443/'],
  ['file', 'file:///C:/Windows/System32/calc.exe'],
  ['javascript', 'javascript:alert(1)'],
  ['rác', 'không phải url'],
  ['rỗng', ''],
]) {
  test('từ chối ' + ten, async () => {
    assert.notStrictEqual(kiemUrlGoogle(u), '');
    const goi = []; const logs = [];
    await assert.rejects(moGoogleAnToan(x => goi.push(x), (...a) => logs.push(a))(u), /Đã chặn mở địa chỉ/);
    assert.strictEqual(goi.length, 0, 'không được gọi shell.openExternal');
    assert.strictEqual(logs.length, 1); assert.strictEqual(logs[0][0], 'WARN');
    assert.match(logs[0][1], /^OPEN_EXTERNAL_DENIED google-auth: /);
  });
}
