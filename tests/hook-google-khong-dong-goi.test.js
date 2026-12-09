'use strict';
/* Bảo mật hook kiểm thử Google: máy chủ giả và biến HAKQN_TEST_GOOGLE_BASE không được vào bộ cài production. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');

test('cấu hình đóng gói production không đưa tests/ hay máy chủ giả vào bộ cài', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const pattern of pkg.build.files) assert.doesNotMatch(pattern, /^tests|google-gia-lap/, 'build.files không được chứa tests/ hay máy giả: ' + pattern);
  assert.equal(fs.existsSync(path.join(root, 'tests', 'helpers', 'google-gia-lap.js')), true);
  assert.ok(!pkg.build.files.some(p => p.includes('helpers')));
});

test('biến HAKQN_TEST_GOOGLE_BASE bị xóa khi đóng gói và chỉ có tác dụng khi không đóng gói', () => {
  const src = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');
  const m = /const TEST_ONLY_ENV = \[([^\]]*)\]/.exec(src);
  assert.ok(m && m[1].includes("'HAKQN_TEST_GOOGLE_BASE'"), 'TEST_ONLY_ENV phải chứa HAKQN_TEST_GOOGLE_BASE');
  assert.match(src, /if \(app\.isPackaged\) TEST_ONLY_ENV\.forEach/);
  assert.match(src, /const gBase = !app\.isPackaged && process\.env\.HAKQN_TEST_GOOGLE_BASE/);
});

test('mã nguồn không ghi token hoặc mật khẩu Google ra log', () => {
  const g = fs.readFileSync(path.join(root, 'src', 'google-auth.js'), 'utf8');
  assert.doesNotMatch(g, /log\([^)]*(access_token|refresh_token|client_secret)/);
});
