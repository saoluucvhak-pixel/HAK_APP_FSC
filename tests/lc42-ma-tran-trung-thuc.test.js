'use strict';
/* LC-42 — "Không có chức năng chưa hỗ trợ được báo PASS giả": kiểm TỔNG QUÁT ma trận nghiệm thu HAK_ACCEPTANCE_MATRIX.md.
 * Định nghĩa của chính ma trận: PASS = có assertion trực tiếp, đã chạy đạt, không còn khoảng trống đã biết. Các luật:
 *  1. Đủ 210 hàng, 12 cột, ID duy nhất, trạng thái thuộc tập cho phép.
 *  2. Hàng PASS: cột Giới hạn không tự nêu khoảng trống chưa đóng (chưa có assertion/test/ca, không tìm thấy ca, bị SKIP, chưa được xác nhận,
 *     không phải bằng chứng, không fault injection, chưa so sánh…).
 *     (Cột Điều kiện đóng là lời KCS, không kiểm ở đây — chủ sở hữu chọn phương án (a) ngày 08/12/2026.)
 *  3. Hàng PASS: cột Actual không phải câu mẫu "Chưa có assertion trực tiếp"; không hai hàng PASS dùng chung một câu Actual.
 *  4. Mọi tệp test được dẫn ở cột Test tồn tại; với hàng PASS, mỗi dẫn chứng "tệp :: tên" chỉ vào tệp có chứa tên/ID đó.
 *  5. Hàng PASS không dẫn test bị bỏ qua vô điều kiện trên Windows (nền đích) — SKIP chưa xử lý không được tính PASS.
 *  6. TC-71 không được PASS khi chủ sở hữu chưa quyết định chính sách (chỉ đạo P0-02).
 * Đối chứng: mỗi luật được chạy trên một hàng giả vi phạm để chứng minh bộ kiểm bắt được. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const TRANG_THAI = new Set(['PASS', 'PARTIAL', 'BLOCKED', 'NO_EVIDENCE']);
const KHOANG_TRONG = /(chưa|không) có (assertion|assert|test|ca )|không tìm thấy ca|bị SKIP|SKIP trên|chưa được xác nhận|không phải bằng chứng|không fault injection|chưa so sánh|chưa nghiệm thu|chưa có test gọi/i;
const TEP = /^([\w./-]+\.(?:js|cjs|mjs|html))(?:\s*::\s*(.+))?$/;

function docMaTran(text = fs.readFileSync(path.join(ROOT, 'HAK_ACCEPTANCE_MATRIX.md'), 'utf8')) {
  return text.split('\n').filter(l => /^\| [A-Z]+-\d+ \|/.test(l)).map(l => {
    const c = l.replace(/^\| /, '').replace(/ \|$/, '').split(' | ').map(x => x.trim());
    return {id: c[0], tieuChi: c[1], trangThai: c[2], test: c[4], actual: c[7], gioiHan: c[10], dong: c[11], soCot: c.length};
  });
}
const danChung = h => h.test.split(/;\s*(?=[\w./-]+\.(?:js|cjs|mjs|html)\b)/).map(x => x.trim().match(TEP)).filter(Boolean).map(m => ({tep: m[1], ten: (m[2] || '').trim()}));

// Các test bỏ qua vô điều kiện trên Windows: {tep, ten}
function testBoQuaWindows() {
  const out = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'tests')).filter(x => x.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(ROOT, 'tests', f), 'utf8');
    for (const m of src.matchAll(/test\((['`])(.+?)\1\s*,\s*\{\s*skip:\s*process\.platform === 'win32'\s*[},]/g)) out.push({tep: 'tests/' + f, ten: m[2]});
  }
  return out;
}

function loi(hangs) {
  const v = [];
  const ids = new Set();
  const boQua = testBoQuaWindows();
  const actualPass = new Map();
  for (const h of hangs) {
    if (h.soCot !== 12) v.push(h.id + ': ' + h.soCot + ' cột');
    if (ids.has(h.id)) v.push(h.id + ': trùng ID'); ids.add(h.id);
    if (!TRANG_THAI.has(h.trangThai)) v.push(h.id + ': trạng thái lạ ' + h.trangThai);
    for (const d of danChung(h)) if (!fs.existsSync(path.join(ROOT, d.tep))) v.push(h.id + ': không có tệp ' + d.tep);
    if (h.trangThai !== 'PASS') continue;
    const k = h.gioiHan.match(KHOANG_TRONG);
    if (k) v.push(h.id + ': PASS nhưng Giới hạn nêu khoảng trống "' + k[0] + '"');
    if (!h.actual || /^Chưa có assertion trực tiếp/.test(h.actual) || h.actual === '—') v.push(h.id + ': PASS với Actual mẫu/rỗng');
    if (actualPass.has(h.actual)) v.push(h.id + ': Actual trùng hàng ' + actualPass.get(h.actual)); else actualPass.set(h.actual, h.id);
    for (const d of danChung(h)) {
      if (!d.ten || !fs.existsSync(path.join(ROOT, d.tep))) continue;
      const src = fs.readFileSync(path.join(ROOT, d.tep), 'utf8');
      const idsTen = d.ten.match(/\b(?:TC|RC|LC|FSC)-\d+\b/g) || [];
      if (!src.includes(d.ten.slice(0, 20)) && !idsTen.some(i => src.includes(i)) && !src.includes(h.id)) v.push(h.id + ': dẫn chứng không thấy trong ' + d.tep + ' :: ' + d.ten.slice(0, 50));
      const sk = boQua.find(b => b.tep === d.tep && (d.ten.startsWith(b.ten.slice(0, 30)) || b.ten.startsWith(d.ten.slice(0, 30))));
      if (sk) v.push(h.id + ': PASS dẫn test bị bỏ qua trên Windows: ' + sk.ten.slice(0, 60));
    }
    if (h.id === 'TC-71') v.push('TC-71: không được PASS khi chủ sở hữu chưa quyết định chính sách');
  }
  return v;
}

test('LC-42: ma trận có đủ 210 tiêu chí, 12 cột, ID duy nhất, trạng thái hợp lệ', () => {
  const h = docMaTran();
  assert.equal(h.length, 210);
  assert.deepEqual(h.filter(x => x.soCot !== 12).map(x => x.id), []);
  assert.equal(new Set(h.map(x => x.id)).size, 210);
  assert.deepEqual(h.filter(x => !TRANG_THAI.has(x.trangThai)).map(x => x.id + ':' + x.trangThai), []);
});

test('LC-42: không hàng PASS nào tự nêu khoảng trống, dùng Actual mẫu, dẫn tệp không có hoặc test bị SKIP trên Windows; TC-71 không PASS', () => {
  assert.deepEqual(loi(docMaTran()), []);
});

test('LC-42 đối chứng: bộ kiểm bắt được từng kiểu vi phạm trên hàng giả', () => {
  const goc = docMaTran().find(h => h.trangThai === 'PASS');
  const gia = sua => ({...goc, ...sua});
  const ca = [
    [{gioiHan: 'Chưa có assertion cho nhánh lỗi.'}, /Giới hạn nêu khoảng trống/],
    [{gioiHan: 'Ca symlink bị SKIP trên Windows.'}, /Giới hạn nêu khoảng trống/],
    [{actual: 'Chưa có assertion trực tiếp'}, /Actual mẫu/],
    [{test: 'tests/khong-ton-tai.test.js :: ca bất kỳ'}, /không có tệp/],
    [{test: 'tests/database-lease.test.js :: từ chối sidecar là symlink đứt'}, /bị bỏ qua trên Windows/],
    [{id: 'TC-71'}, /TC-71/],
    [{trangThai: 'DAT'}, /trạng thái lạ/]
  ];
  for (const [sua, re] of ca) {
    const v = loi([gia(sua)]);
    assert.ok(v.some(x => re.test(x)), 'không bắt được: ' + JSON.stringify(sua) + ' → ' + JSON.stringify(v));
  }
  const hai = loi([goc, {...goc, id: 'ZZ-1'}]);
  assert.ok(hai.some(x => /Actual trùng/.test(x)), 'không bắt được Actual trùng');
});
