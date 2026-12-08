'use strict';
/* KCS độc lập — bổ sung TC-10: bắt TỪNG lớp bảo vệ quản trị cuối riêng lẻ (không sửa assertion cũ).
 * Lý do: e2e-admin-cuoi + 2 test mô-đun cũ chỉ bắt được một số lớp vì các lớp khác dư thừa che. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const {CompanyUsers} = require('../src/company-users');
const {allows} = require('../src/account-permissions');
const MAIN = require('./helpers/nguon-main').nguonChinh();   // main.js + module tách (src/ipc, src/main-*)
const CH = ['users:list', 'users:add', 'users:setDisabled', 'users:setRole', 'users:changePassword'];
const mk = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tc10-bs-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const cred = (user, role) => ({user, role, password: 'Password123!', confirm: 'Password123!'});

/* Lớp: bảng quyền (account-permissions) — bắt M6 riêng lẻ */
test('TC-10 bổ sung: không vai trò nào (kể cả admin thành viên) được cấp kênh users:*', () => {
  for (const role of ['admin', 'entry', 'view', 'install-admin', null]) for (const c of CH) assert.strictEqual(allows(role, c), false, role + ' ' + c);
});

/* Lớp: ownerOnly trong main.js — ghim từng điều kiện (bắt M1..M5 riêng lẻ) và việc 5 handler đều đi qua ownerOnly */
test('TC-10 bổ sung: ownerOnly giữ đủ 6 điều kiện và mọi handler users:* dùng nó', () => {
  const m = MAIN.match(/const ownerOnly = \(\) => ([^;]+);/);
  assert.ok(m, 'không thấy ownerOnly');
  for (const part of ['companyUsers', "localAccount.mode === 'account'", 'localAccount.unlocked', '!memberSession', '!dangDoi'])
    assert.ok(m[1].includes(part), 'ownerOnly thiếu điều kiện: ' + part);
  for (const c of CH) assert.match(MAIN, new RegExp("handle\\('" + c + "',[^\\n]*ownerOnly\\(\\) \\?[^\\n]*: forbidden\\(\\)"), c + ' phải qua ownerOnly');
});

/* Lớp: cổng chung của handle() — ghim (bắt M9, M11 riêng lẻ) */
test('TC-10 bổ sung: cổng chung handle() chặn phiên khóa và kiểm quyền vai trò thành viên', () => {
  assert.match(MAIN, /if \(!sessionUnlocked\(\) && !accountChannels\.has\(channel\)\) return locked\(\);/);
  assert.match(MAIN, /if \(memberSession && !allows\(sessionRole\(\), channel\)\) return forbidden\(\);/);
});

/* Lớp: account:disable (M7, M8) */
test('TC-10 bổ sung: account:* từ chối phiên thành viên và account:disable bị chặn khi còn thành viên', () => {
  assert.match(MAIN, /if \(memberSession \|\| account\.busy \|\| \(companyUsers && companyUsers\.busy\)\) return forbidden\(\);/);
  assert.match(MAIN, /if \(action === 'disable' && companyUsers && \(!companyUsers\.available \|\| companyUsers\.users\.length\)\) return forbidden\(\);/);
});

/* Lớp: CompanyUsers.hasExternalOwner=false — kịch bản nhiều quản trị, đếm đúng, từng nhánh (bắt M13a, M13b, đột biến ngưỡng <=1) */
test('TC-10 bổ sung: hasExternalOwner=false — quản trị cuối bị giữ, quản trị khác/đã khóa tính đúng', async t => {
  const u = new CompanyUsers(mk(t), {hasExternalOwner: false});
  for (const c of [cred('a1', 'admin'), cred('a2', 'admin'), cred('e1', 'entry')]) assert.ok((await u.add('admin', c, 'owner')).ok);
  assert.ok(u.setDisabled('admin', 'a1', true).ok, 'còn 2 admin: khóa 1 được');
  assert.strictEqual(u.setDisabled('admin', 'A2', true).ok, false, 'admin cuối (khác hoa/thường) không khóa được');
  assert.strictEqual(u.setRole('admin', 'a2', 'entry').ok, false, 'admin cuối không hạ quyền được');
  assert.strictEqual(u.setRole('admin', 'a2', 'view').ok, false);
  assert.ok(u.setRole('admin', 'a2', 'admin').ok, 'đặt admin->admin là hợp lệ');
  assert.ok(u.setRole('admin', 'a1', 'entry').ok, 'a1 đã khóa không tính là admin hoạt động nên hạ quyền được');
  assert.ok(u.setDisabled('admin', 'a1', false).ok, 'kích hoạt lại luôn được');
  assert.ok(u.setDisabled('admin', 'e1', true).ok, 'khóa nhân viên không bị chặn');
  assert.ok(u.list().users.find(x => x.user === 'a2' && x.role === 'admin' && !x.disabled));
  // actor không phải admin bị từ chối ngay cả với admin không phải cuối
  assert.strictEqual(u.setDisabled('entry', 'e1', false).ok, false);
  assert.strictEqual(u.setRole('entry', 'e1', 'view').ok, false);
  // tệp được ghi lại giữ đúng sau khi mở lại
  const again = new CompanyUsers(path.dirname(u.file), {hasExternalOwner: false});
  assert.strictEqual(again.setDisabled('admin', 'a2', true).ok, false);
});
test('TC-10 bổ sung: hasExternalOwner mặc định (true) như sản phẩm — admin thành viên duy nhất khóa được (chủ là admin ngoài)', async t => {
  const u = new CompanyUsers(mk(t));
  assert.ok((await u.add('admin', cred('only', 'admin'), 'owner')).ok);
  assert.ok(u.setDisabled('admin', 'only', true).ok);
  assert.ok(u.setRole('admin', 'only', 'view').ok);
});
test('TC-10 bổ sung: tên chủ được giữ chỗ — không tạo thành viên trùng tên chủ (M14, hoa/thường, NFKC)', async t => {
  const u = new CompanyUsers(mk(t));
  for (const n of ['owner', 'OWNER', ' Owner ']) assert.strictEqual((await u.add('admin', cred(n, 'admin'), 'owner')).ok, false, n);
});
