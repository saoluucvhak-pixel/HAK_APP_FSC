'use strict';
/* Hợp đồng ngầm tiến trình chính ↔ giao diện: mọi window.__x mà src/*.js gọi qua executeJavaScript
   phải được định nghĩa trong ui/app (đổi tên một bên là hỏng im lặng). */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = d => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(root, d, f), 'utf8')).join('\n');

test('mọi window.__* mà src/ gọi đều được gán trong ui/app', () => {
  const used = new Set((read('src').match(/window\.__[A-Za-z0-9_]+/g) || []));
  const ui = read('ui/app');
  assert.ok(used.size > 0, 'không tìm thấy window.__* nào trong src/ (mẫu tìm có thể đã lỗi thời)');
  const thieu = [...used].filter(n => !new RegExp(n.replace(/\./g, '\\.') + '\\s*=[^=]').test(ui));
  assert.deepStrictEqual(thieu, [], 'giao diện thiếu: ' + thieu.join(', '));
});
