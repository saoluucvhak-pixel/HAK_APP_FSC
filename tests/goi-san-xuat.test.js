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

/* TC-10: hook HAKQN_TEST_NO_EXTERNAL_OWNER (hasExternalOwner=false qua IPC thật) chỉ dành cho kiểm thử, gói phát hành phải bỏ nó */
const chayKhoiDau = (isPackaged, env) => {   // chạy ĐÚNG hai câu lệnh thật trong main.js (khai báo TEST_ONLY_ENV + bước xóa) với app/process giả
  const decl = MAIN.match(/const TEST_ONLY_ENV = \[[^\]]*\];/), del = MAIN.match(/if \(app\.isPackaged\) TEST_ONLY_ENV\.forEach\(k => \{ delete process\.env\[k\]; \}\);/);
  assert.ok(decl && del, 'không thấy khai báo TEST_ONLY_ENV / bước xóa trong main.js');
  const process_ = {env: {...env}};
  new Function('app', 'process', decl[0] + '\n' + del[0])({isPackaged}, process_);
  return process_.env;
};
test('TC-10: gói phát hành XÓA HAKQN_TEST_NO_EXTERNAL_OWNER khỏi môi trường; chạy từ mã nguồn thì giữ', () => {
  assert.equal(chayKhoiDau(true, {HAKQN_TEST_NO_EXTERNAL_OWNER: '1', HAKQN_USERDATA: 'x'}).HAKQN_TEST_NO_EXTERNAL_OWNER, undefined);
  assert.equal(chayKhoiDau(true, {HAKQN_TEST_NO_EXTERNAL_OWNER: '1', HAKQN_USERDATA: 'x'}).HAKQN_USERDATA, 'x');   // biến khói bản cài không bị xóa
  assert.equal(chayKhoiDau(false, {HAKQN_TEST_NO_EXTERNAL_OWNER: '1'}).HAKQN_TEST_NO_EXTERNAL_OWNER, '1');
});
test('TC-10: kiểm gói chặn khi hook hasExternalOwner=false thiếu cổng !app.isPackaged hoặc không nằm trong TEST_ONLY_ENV', () => {
  assert.match(MAIN, /HAKQN_TEST_NO_EXTERNAL_OWNER/);
  assert.ok(kiemNoiDung(SACH, POL, MAIN.replace("!app.isPackaged && process.env.HAKQN_TEST_NO_EXTERNAL_OWNER === '1'", "process.env.HAKQN_TEST_NO_EXTERNAL_OWNER === '1'")).some(l => /hasExternalOwner/.test(l)));
  assert.ok(kiemNoiDung(SACH, POL, MAIN.replace(", 'HAKQN_TEST_NO_EXTERNAL_OWNER'];", '];')).some(l => /TEST_ONLY_ENV/.test(l)));
});

test('TEST_ONLY_ENV xóa HAKQN_DS_LOI khỏi mọi bản đóng gói; HAKQN_SMOKE chỉ chạy trên mã nguồn hoặc bản QA', () => {
  const declaration = MAIN.match(/const TEST_ONLY_ENV = \[([^\]]*)\];/);
  assert.ok(declaration && declaration[1].includes('HAKQN_DS_LOI'));
  assert.match(MAIN, /if \(app\.isPackaged\) TEST_ONLY_ENV\.forEach\(k => \{ delete process\.env\[k\]; \}\);/);
  assert.match(MAIN, /if \(app\.isPackaged && LICENSE_POLICY\.qa !== true\) for \(const k of \['HAKQN_SMOKE', 'HAKQN_SMOKE_PHASE', 'HAKQN_SMOKE_DIR'\]\) delete process\.env\[k\];/);
  assert.match(MAIN, /if \(\(!app\.isPackaged \|\| LICENSE_POLICY\.qa === true\) && process\.env\.HAKQN_SMOKE\)/);
});
