'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const {kiemNoiDung} = require('../scripts/ci-kiem-goi-san-xuat');
const MAIN = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
const SACH = ['src/main.js', 'src/license-policy.json', 'renderer/index.html', 'node_modules/x/index.js'];
const POL = {publicKey: 'x', qa: false, batBuocCongTy: false};
test('gói phát hành sạch (main.js thật, chính sách chính thức) → không lỗi', () => { assert.deepEqual(kiemNoiDung(SACH, POL, MAIN), []); });
test('gói có máy Google giả, tests/, fixtures, bộ phát hành thử hoặc *.test.js bị chặn', () => {
  for (const f of ['tests/helpers/google-gia-lap.js', 'tests/fixtures/gia_lap_chuan.xlsx', 'src/hak-issuer.js', 'x/a.test.js', 'scripts/e2e-google-ca06.js'])
    assert.ok(kiemNoiDung(SACH.concat(f), POL, MAIN).length >= 1, f);
});
test('gói qa=true hoặc bật HAKR1/HAKRA1 bị chặn', () => {
  assert.ok(kiemNoiDung(SACH, {...POL, qa: true}, MAIN).some(l => /qa/.test(l)));
  assert.ok(kiemNoiDung(SACH, {...POL, hakr1Enabled: true}, MAIN).some(l => /recovery/.test(l)));
  assert.ok(kiemNoiDung(SACH, {...POL, hakr1PublicKey: 'k'}, MAIN).some(l => /recovery/.test(l)));
});
test('thiếu cổng !app.isPackaged hoặc bước xóa biến thử → bị chặn', () => {
  assert.ok(kiemNoiDung(SACH, POL, MAIN.replace('const gBase = !app.isPackaged &&', 'const gBase =')).some(l => /isPackaged/.test(l)));
  assert.ok(kiemNoiDung(SACH, POL, MAIN.replace('if (app.isPackaged) TEST_ONLY_ENV.forEach', 'if (false) TEST_ONLY_ENV.forEach')).some(l => /xóa biến/.test(l)));
});
test('gói rỗng bị chặn', () => { assert.deepEqual(kiemNoiDung([], POL, MAIN), ['app.asar rỗng']); });
