'use strict';
/* Logic so sánh của scripts/ci-compare-asar.js. Việc đọc gói asar thật chạy ở bước "Đóng gói lại bản PHÁT HÀNH" trên CI Windows
   (tạo gói asar trong bài đơn vị không ổn định giữa các môi trường nên không dùng ở đây). */
const test = require('node:test'), assert = require('node:assert');
const {compare} = require('../scripts/ci-compare-asar');
const M = o => new Map(Object.entries(o));

test('chỉ khác license-policy.json thì đạt', () => {
  assert.deepStrictEqual(compare(M({'src/main.js': 'x', 'src/license-policy.json': '1'}), M({'src/main.js': 'x', 'src/license-policy.json': '2'})), []);
});
test('khác file khác, thiếu hoặc thừa file thì báo lỗi', () => {
  assert.deepStrictEqual(compare(M({'src/main.js': 'x', 'src/a.js': '1'}), M({'src/main.js': 'y', 'src/b.js': '1'})).sort(),
    ['khác nội dung: src/main.js', 'thiếu ở bản phát hành: src/a.js', 'thừa ở bản phát hành: src/b.js']);
});
test('thiếu hoặc thừa src/license-policy.json vẫn báo lỗi', () => {
  assert.strictEqual(compare(M({'src/license-policy.json': '1'}), M({})).length, 1);
});
