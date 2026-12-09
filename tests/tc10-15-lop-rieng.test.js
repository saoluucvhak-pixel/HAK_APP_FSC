'use strict';
/* TC-10 (Disable/xóa/hạ quyền admin cuối): kiểm thử RIÊNG từng lớp trong 15 lớp bảo vệ, mức mô-đun.
 * Mỗi test đứng độc lập: nó phải FAIL khi CHỈ lớp tương ứng bị vô hiệu (đột biến đơn), kể cả khi lớp khác vẫn còn.
 * Bảng đối chiếu lớp - test - đột biến: docs/EVIDENCE_TC10.md. Các lớp trong src/main.js không xuất được ra mô-đun
 * (biến trạng thái riêng của tiến trình chính) nên: (a) được kiểm bằng hành vi qua IPC thật ở scripts/e2e-admin-cuoi-lop.js
 * và scripts/e2e-admin-cuoi-ipc-that.js khi có thể tách lớp; (b) khi một lớp luôn bị lớp khác che (phòng thủ chồng) thì
 * ở đây CHẠY ĐÚNG biểu thức điều kiện thật trích từ main.js (bảng chân trị), đánh dấu rõ "PHỤ THUỘC ĐỌC MÃ NGUỒN". */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {CompanyUsers} = require('../src/company-users');
const {LocalAccount} = require('../src/local-account');
const {allows} = require('../src/account-permissions');
const MAIN = require('./helpers/nguon-main').nguonChinh();   // main.js + module tách (src/ipc, src/main-*)
const CH = ['users:list', 'users:add', 'users:setDisabled', 'users:setRole', 'users:changePassword'];
const mk = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tc10-lop-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const cred = (user, role) => ({user, role, password: 'Password123!', confirm: 'Password123!'});
const raw = dir => { try { return fs.readFileSync(path.join(dir, 'company-users.json'), 'utf8'); } catch (e) { return null; } };

/* ---------- L6: bảng quyền account-permissions (hành vi, gọi trực tiếp) ---------- */
test('L6 bảng quyền: không vai trò nào (kể cả admin thành viên) được cấp kênh users:*', () => {
  for (const role of ['admin', 'entry', 'view', 'install-admin', null, undefined]) for (const c of CH) assert.equal(allows(role, c), false, role + ' ' + c);
  // đối chứng dương để test không rỗng: admin vẫn được các kênh quản trị nghiệp vụ
  assert.equal(allows('admin', 'bk:list'), true);
  assert.equal(allows('entry', 'bk:list'), false);
  assert.equal(allows('view', 'db:save'), false);
});

/* ---------- L12: CompanyUsers — chỉ actor 'admin' (từng phương thức riêng) ---------- */
test('L12 actor admin: add từ chối actor khác admin, không ghi gì', async t => {
  const d = mk(t), u = new CompanyUsers(d);
  for (const a of ['entry', 'view', '', undefined, 'ADMIN', 'owner']) assert.equal((await u.add(a, cred('x1', 'admin'), 'owner')).ok, false, String(a));
  assert.equal(raw(d), null);
  assert.equal((await u.add('admin', cred('x1', 'admin'), 'owner')).ok, true);
});
test('L12 actor admin: changePassword từ chối actor khác admin, băm mật khẩu không đổi', async t => {
  const d = mk(t), u = new CompanyUsers(d);
  assert.ok((await u.add('admin', cred('a1', 'admin'), 'owner')).ok);
  const before = raw(d);
  for (const a of ['entry', 'view', '', undefined]) assert.equal((await u.changePassword(a, 'a1', {password: 'Khac-Mat-Khau-9', confirm: 'Khac-Mat-Khau-9'})).ok, false, String(a));
  assert.equal(raw(d), before);
});
test('L12 actor admin: setDisabled từ chối actor khác admin ngay cả với admin không phải cuối', async t => {
  const d = mk(t), u = new CompanyUsers(d, {hasExternalOwner: false});
  for (const c of [cred('a1', 'admin'), cred('a2', 'admin')]) assert.ok((await u.add('admin', c, 'owner')).ok);
  const before = raw(d);
  for (const a of ['entry', 'view', '', undefined]) assert.equal(u.setDisabled(a, 'a1', true).ok, false, String(a));
  assert.equal(raw(d), before);
});
test('L12 actor admin: setRole từ chối actor khác admin ngay cả với admin không phải cuối', async t => {
  const d = mk(t), u = new CompanyUsers(d, {hasExternalOwner: false});
  for (const c of [cred('a1', 'admin'), cred('a2', 'admin')]) assert.ok((await u.add('admin', c, 'owner')).ok);
  const before = raw(d);
  for (const a of ['entry', 'view', '', undefined]) assert.equal(u.setRole(a, 'a1', 'view').ok, false, String(a));
  assert.equal(raw(d), before);
});

/* ---------- L13: hasExternalOwner=false — quản trị cuối (setDisabled và setRole tách riêng) ---------- */
test('L13 setDisabled: quản trị hoạt động cuối không bị khóa; còn 2 thì khóa được 1; quản trị đã khóa không tính', async t => {
  const d = mk(t), u = new CompanyUsers(d, {hasExternalOwner: false});
  for (const c of [cred('a1', 'admin'), cred('a2', 'admin'), cred('e1', 'entry')]) assert.ok((await u.add('admin', c, 'owner')).ok);
  assert.ok(u.setDisabled('admin', 'a1', true).ok, 'còn 2 admin: khóa 1 được');
  const before = raw(d);
  const r = u.setDisabled('admin', ' A2 ', true);
  assert.equal(r.ok, false); assert.match(r.error, /quản trị viên cuối/);
  assert.equal(raw(d), before, 'tệp không đổi sau khi từ chối');
  assert.ok(u.setDisabled('admin', 'e1', true).ok, 'khóa nhân viên không bị chặn');
  assert.ok(u.setDisabled('admin', 'a1', false).ok, 'kích hoạt lại luôn được');
  assert.ok(u.setDisabled('admin', 'a2', true).ok, 'khi a1 hoạt động lại, a2 không còn là cuối');
});
test('L13 setRole: quản trị hoạt động cuối không bị hạ quyền; admin->admin hợp lệ; admin đã khóa hạ quyền được', async t => {
  const d = mk(t), u = new CompanyUsers(d, {hasExternalOwner: false});
  for (const c of [cred('a1', 'admin'), cred('a2', 'admin')]) assert.ok((await u.add('admin', c, 'owner')).ok);
  assert.ok(u.setDisabled('admin', 'a1', true).ok);
  const before = raw(d);
  for (const role of ['entry', 'view']) { const r = u.setRole('admin', 'a2', role); assert.equal(r.ok, false, role); assert.match(r.error, /quản trị viên cuối/); }
  assert.equal(raw(d), before);
  assert.ok(u.setRole('admin', 'a2', 'admin').ok);
  assert.ok(u.setRole('admin', 'a1', 'entry').ok, 'a1 đã khóa không tính là admin hoạt động');
  assert.equal(new CompanyUsers(d, {hasExternalOwner: false}).setRole('admin', 'a2', 'view').ok, false, 'mở lại từ tệp vẫn giữ');
});
test('L13 đối chứng: mặc định hasExternalOwner=true (như sản phẩm) — admin thành viên duy nhất khóa/hạ quyền được vì chủ là admin ngoài', async t => {
  const u = new CompanyUsers(mk(t));
  assert.ok((await u.add('admin', cred('only', 'admin'), 'owner')).ok);
  assert.ok(u.setDisabled('admin', 'only', true).ok);
  assert.ok(u.setRole('admin', 'only', 'view').ok);
});

/* ---------- L14: tên chủ được giữ chỗ ---------- */
test('L14 reservedName: không tạo thành viên trùng tên chủ (hoa/thường, khoảng trắng, NFKC) và không ghi tệp', async t => {
  const d = mk(t), u = new CompanyUsers(d);
  for (const n of ['owner', 'OWNER', ' Owner ', 'ｏｗｎｅｒ']) { const r = await u.add('admin', cred(n, 'admin'), 'owner'); assert.equal(r.ok, false, n); assert.match(r.error, /đã tồn tại/); }
  assert.equal(raw(d), null);
  assert.ok((await u.add('admin', cred('owner2', 'admin'), 'owner')).ok, 'tên khác vẫn tạo được');
});

/* ---------- L15 và L11 (mức mô-đun LocalAccount) ---------- */
test('L15 mật khẩu khi disable: sai mật khẩu hoặc sai tên bị từ chối, tệp không đổi; đúng mới chuyển single', async t => {
  const d = mk(t), a = new LocalAccount(d);
  const c = {user: 'chu', password: 'Mat-Khau-Chu-1', confirm: 'Mat-Khau-Chu-1'};
  assert.equal((await a.request('create', c)).ok, true);
  const f = path.join(d, 'local-account.json'), before = fs.readFileSync(f, 'utf8');
  assert.equal((await a.request('disable', {user: 'chu', password: 'sai-mat-khau-1'})).ok, false);
  assert.equal((await a.request('disable', {user: 'chu', password: ''})).ok, false);
  assert.equal((await a.request('disable', {user: 'nguoi-khac', password: c.password})).ok, false);
  assert.equal(a.mode, 'account');
  const after = JSON.parse(fs.readFileSync(f, 'utf8')), b = JSON.parse(before);
  assert.equal(after.mode, 'account'); assert.equal(after.hash, b.hash); assert.equal(after.user, b.user);
  assert.equal((await a.request('disable', {user: 'chu', password: c.password})).ok, true);
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).mode, 'single');
});
test('L11 bằng chứng tương đương: ở chế độ single, LocalAccount.request("disable") tự nó không khả dụng và không đổi tệp (nên singleSensitive account:disable chỉ thêm hộp xác thực, không đổi dữ liệu)', async t => {
  const d = mk(t), a = new LocalAccount(d);
  const c = {user: 'chu', password: 'Mat-Khau-Chu-1', confirm: 'Mat-Khau-Chu-1'};
  assert.equal((await a.request('create', c)).ok, true);
  assert.equal((await a.request('disable', c)).ok, true);   // sang single
  const f = path.join(d, 'local-account.json'), before = fs.readFileSync(f, 'utf8');
  const single = new LocalAccount(d);
  assert.equal(single.mode, 'single');
  for (const pw of [c.password, 'sai']) assert.equal((await single.request('disable', {user: 'chu', password: pw})).ok, false);
  assert.equal(fs.readFileSync(f, 'utf8'), before);
});

/* ---------- Lớp trong main.js: PHỤ THUỘC ĐỌC MÃ NGUỒN (chạy đúng biểu thức thật, không chỉ ghim chuỗi) ----------
 * Chỉ dùng cho lớp luôn bị lớp khác che nên e2e không tách riêng được (L3 bị L8/L4 che, L4 bị L3+L6+L7 che, L5 là cờ thoáng qua, L9 bị L7/L10/LocalAccount che). */
const trichBieuThuc = (re, nhan) => { const m = MAIN.match(re); assert.ok(m, 'không thấy ' + nhan + ' trong src/main.js (nếu đã đổi mã, cập nhật cách trích)'); return m[1]; };
const chay = (expr, vars) => new Function(...Object.keys(vars), 'return !!(' + expr + ');')(...Object.values(vars));
const OWNER_EXPR = trichBieuThuc(/const ownerOnly = \(\) => ([^;\n]+);/, 'ownerOnly');
const owner = over => chay(OWNER_EXPR, {companyUsers: {}, localAccount: {mode: 'account', unlocked: true}, memberSession: null, dangDoi: false, ...over});
test('ownerOnly (chạy biểu thức thật) — nền: chủ đã mở khóa, chế độ account, có công ty → được', () => { assert.equal(owner({}), true); });
test('L1 ownerOnly.companyUsers: không có sổ thành viên công ty → từ chối [PHỤ THUỘC ĐỌC MÃ NGUỒN; có thêm e2e-admin-cuoi-lop]', () => { assert.equal(owner({companyUsers: null}), false); });
test('L2 ownerOnly.mode account: chế độ single/setup → từ chối [PHỤ THUỘC ĐỌC MÃ NGUỒN; có thêm e2e]', () => { for (const mode of ['single', 'setup', 'unavailable']) assert.equal(owner({localAccount: {mode, unlocked: true}}), false, mode); });
test('L3 ownerOnly.unlocked: phiên chủ chưa mở khóa → từ chối [PHỤ THUỘC ĐỌC MÃ NGUỒN; ở IPC bị L8 che (phiên khóa) và L4/L6/L7 che (phiên thành viên)]', () => { assert.equal(owner({localAccount: {mode: 'account', unlocked: false}}), false); });
test('L4 ownerOnly.!memberSession: phiên thành viên (kể cả admin) → từ chối [PHỤ THUỘC ĐỌC MÃ NGUỒN; bị L6+L7 che ở IPC]', () => { for (const role of ['admin', 'entry', 'view']) assert.equal(owner({memberSession: {user: 'x', role}}), false, role); });
test('L5 ownerOnly.!dangDoi: đang đổi/mở công ty → từ chối [PHỤ THUỘC ĐỌC MÃ NGUỒN; cờ thoáng qua không dựng được ổn định ở e2e]', () => { assert.equal(owner({dangDoi: true}), false); });

/* L9: vòng account:login/create/disable từ chối memberSession / bận */
const L9_EXPR = trichBieuThuc(/if \((memberSession \|\| account\.busy \|\| \(companyUsers && companyUsers\.busy\))\) return forbidden\(\);/, 'điều kiện L9 trong vòng account:*');
const l9 = over => chay(L9_EXPR, {memberSession: null, account: {busy: false}, companyUsers: {busy: false}, ...over});
test('L9 vòng account:*: từ chối khi có phiên thành viên hoặc đang bận; cho qua khi sạch [PHỤ THUỘC ĐỌC MÃ NGUỒN; hành vi bị L7/L10 che]', () => {
  assert.equal(l9({}), false);
  for (const role of ['admin', 'entry', 'view']) assert.equal(l9({memberSession: {user: 'x', role}}), true, role);
  assert.equal(l9({account: {busy: true}}), true);
  assert.equal(l9({companyUsers: {busy: true}}), true);
  assert.equal(l9({companyUsers: null}), false);
});
