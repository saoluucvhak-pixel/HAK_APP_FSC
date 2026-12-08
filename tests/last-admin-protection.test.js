'use strict';
/* TC-10 — bảo vệ quản trị viên cuối cùng: kiểm thử âm theo MỌI đường ghi tài khoản (module, trạng thái đồng thời, dữ liệu hỏng,
 * danh mục IPC, khôi phục/nhập dữ liệu không chạm tài khoản). Không có thao tác xóa tài khoản: chứng minh bằng danh mục + kiểm thử âm. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const {CompanyUsers} = require('../src/company-users');
const {LocalAccount} = require('../src/local-account');

const root = path.join(__dirname, '..');
const mkdir = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-lastadmin-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const cred = (user, role = 'admin') => ({user, role, password: 'Test-password-A1', confirm: 'Test-password-A1'});
const dangHoatDong = u => u.users.filter(x => x.role === 'admin' && !x.disabled).length;
const moi = (dir, extra = {}) => new CompanyUsers(dir, {hasExternalOwner: false, ...extra});   // chế độ KHÔNG có chủ hồ sơ ngoài: quản trị viên cuối cùng phải được bảo vệ

async function bangBaQuanTri(t) {
  const dir = mkdir(t), u = moi(dir);
  for (const n of ['QT1', 'QT2', 'QT3']) assert.equal((await u.add('admin', cred(n), 'owner')).ok, true);
  return {dir, u};
}

test('TC-10 L1: vô hiệu hóa lần lượt — hai quản trị đầu được, quản trị cuối bị từ chối, tệp không đổi một byte', async t => {
  const {dir, u} = await bangBaQuanTri(t), file = path.join(dir, 'company-users.json');
  assert.equal(u.setDisabled('admin', 'QT1', true).ok, true);
  assert.equal(u.setDisabled('admin', 'QT2', true).ok, true);
  const truoc = sha(file);
  const r = u.setDisabled('admin', 'QT3', true);
  assert.equal(r.ok, false); assert.match(r.error, /cuối cùng/);
  assert.equal(dangHoatDong(u.list()), 1);
  assert.equal(sha(file), truoc, 'từ chối không được ghi gì');
  assert.equal(dangHoatDong(new CompanyUsers(dir).list()), 1, 'mở lại vẫn còn quản trị hoạt động');
});

test('TC-10 L2: hạ quyền — quản trị cuối cùng không hạ được xuống entry/view; quản trị đã vô hiệu không được tính là quản trị', async t => {
  const {dir, u} = await bangBaQuanTri(t), file = path.join(dir, 'company-users.json');
  assert.equal(u.setDisabled('admin', 'QT1', true).ok, true);
  assert.equal(u.setRole('admin', 'QT1', 'view').ok, true, 'quản trị đã vô hiệu hạ quyền không ảnh hưởng số quản trị hoạt động');
  assert.equal(u.setRole('admin', 'QT2', 'entry').ok, true);
  const truoc = sha(file);
  for (const role of ['entry', 'view']) { const r = u.setRole('admin', 'QT3', role); assert.equal(r.ok, false); assert.match(r.error, /cuối cùng/); }
  assert.equal(sha(file), truoc);
  assert.equal(u.setRole('admin', 'QT3', 'admin').ok, true, 'đặt lại đúng vai trò hiện tại vẫn hợp lệ');
});

test('TC-10 L3: tên biến thể (hoa/thường, NFKC, khoảng trắng đầu/cuối) trỏ về CÙNG tài khoản nên không vượt được bảo vệ', async t => {
  const dir = mkdir(t), u = moi(dir);
  assert.equal((await u.add('admin', cred('Quản'), 'owner')).ok, true);
  for (const bien of ['quản', 'QUẢN', ' Quản ', 'Quản'.normalize('NFD')]) {
    assert.equal(u.setDisabled('admin', bien, true).ok, false, 'biến thể ' + JSON.stringify(bien));
    assert.equal(u.setRole('admin', bien, 'view').ok, false, 'biến thể ' + JSON.stringify(bien));
  }
  assert.equal(dangHoatDong(u.list()), 1);
});

test('TC-10 L4: người gọi không phải admin, vai trò/giá trị sai kiểu bị từ chối trước khi chạm dữ liệu', async t => {
  const {dir, u} = await bangBaQuanTri(t), file = path.join(dir, 'company-users.json'), truoc = sha(file);
  for (const actor of ['entry', 'view', '', undefined, null, {role: 'admin'}]) {
    assert.equal(u.setDisabled(actor, 'QT1', true).ok, false);
    assert.equal(u.setRole(actor, 'QT1', 'view').ok, false);
    assert.equal((await u.add(actor, cred('X9'), 'o')).ok, false);
    assert.equal((await u.changePassword(actor, 'QT1', {password: 'Test-password-B2', confirm: 'Test-password-B2'})).ok, false);
  }
  for (const bad of ['true', 1, null, undefined, {}]) assert.equal(u.setDisabled('admin', 'QT1', bad).ok, false);
  for (const bad of ['root', 'ADMIN', '', null, 5, ['admin'], {toString: () => 'admin'}]) assert.equal(u.setRole('admin', 'QT1', bad).ok, bad === 'admin' ? true : false);
  assert.equal(u.setRole('admin', 'không-có', 'view').ok, false);
  assert.equal(sha(file), truoc);
});

test('TC-10 L5: lỗi ghi giữa chừng (đầy đĩa/khóa tệp) — không đổi trạng thái trong bộ nhớ, không để lại tệp tạm, quản trị cuối vẫn còn', async t => {
  const {dir, u} = await bangBaQuanTri(t), file = path.join(dir, 'company-users.json'), truoc = sha(file);
  const m = t.mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('đĩa đầy giả lập'), {code: 'ENOSPC'}); });
  assert.equal(u.setDisabled('admin', 'QT1', true).ok, false);
  assert.equal(u.setRole('admin', 'QT2', 'view').ok, false);
  m.mock.restore();
  assert.equal(dangHoatDong(u.list()), 3, 'bộ nhớ không đổi khi ghi lỗi');
  assert.equal(sha(file), truoc);
  assert.deepEqual(fs.readdirSync(dir).filter(n => n.endsWith('.tmp')), [], 'không để lại tệp tạm');
});

test('TC-10 L6: thao tác dồn dập — mọi thứ tự vô hiệu/hạ quyền luôn để lại ít nhất một quản trị hoạt động', async t => {
  const {u} = await bangBaQuanTri(t);
  const ops = [];
  for (const n of ['QT1', 'QT2', 'QT3']) { ops.push(async () => u.setDisabled('admin', n, true)); ops.push(async () => u.setRole('admin', n, 'view')); }
  for (let i = ops.length - 1; i > 0; i--) { const j = (i * 7 + 3) % (i + 1); [ops[i], ops[j]] = [ops[j], ops[i]]; }
  await Promise.all(ops.map(f => f()));
  assert.ok(dangHoatDong(u.list()) >= 1, 'sau chuỗi thao tác phải còn quản trị hoạt động');
});

test('TC-10 L7: hai tiến trình/đối tượng đọc cùng tệp — quản trị cuối cùng vẫn không bị cả hai cùng vô hiệu từ bộ nhớ cũ', async t => {
  const {dir} = await bangBaQuanTri(t);
  const a = moi(dir), b = moi(dir);
  a.setDisabled('admin', 'QT1', true); a.setDisabled('admin', 'QT2', true);         // a: chỉ còn QT3
  const r = b.setDisabled('admin', 'QT3', true);                                      // b còn bộ nhớ cũ (3 admin) nên có thể thành công…
  const cuoi = new CompanyUsers(dir).list();
  // …nhưng bảo vệ phải dựa trên trạng thái trên đĩa: nếu ghi thành công thì không được để 0 quản trị hoạt động.
  assert.ok(dangHoatDong(cuoi) >= 1, 'đối tượng bộ nhớ cũ không được làm mất quản trị cuối cùng trên đĩa; r=' + JSON.stringify(r));
});

test('TC-10 L8: dữ liệu hỏng/giả mạo — fail-closed, mọi thao tác ghi bị từ chối và tệp giữ nguyên', async t => {
  const hop = {user: 'QT1', role: 'admin', disabled: false, salt: 'a'.repeat(64), hash: 'b'.repeat(64)};
  const cases = {
    'JSON cụt': '{"version":1,"users":[',
    'sai version': JSON.stringify({version: 2, users: [hop]}),
    'vai trò lạ': JSON.stringify({version: 1, users: [{...hop, role: 'root'}]}),
    'trùng tên khác hoa/thường': JSON.stringify({version: 1, users: [hop, {...hop, user: 'qt1'}]}),
    'disabled sai kiểu': JSON.stringify({version: 1, users: [{...hop, disabled: 'false'}]}),
    'salt/hash sai định dạng': JSON.stringify({version: 1, users: [{...hop, salt: 'zz'}]}),
    'lockout hỏng': JSON.stringify({version: 1, users: [hop], lockout: {failures: 99, retryAt: -1}}),
    'users không phải mảng': JSON.stringify({version: 1, users: {}})
  };
  for (const [ten, noiDung] of Object.entries(cases)) {
    const dir = mkdir(t), file = path.join(dir, 'company-users.json');
    fs.writeFileSync(file, noiDung);
    const u = moi(dir), truoc = sha(file);
    assert.equal(u.available, false, ten);
    assert.equal(u.list().ok, false, ten);
    assert.equal(u.setDisabled('admin', 'QT1', true).ok, false, ten);
    assert.equal(u.setRole('admin', 'QT1', 'view').ok, false, ten);
    assert.equal((await u.add('admin', cred('Moi1'), 'o')).ok, false, ten);
    assert.equal((await u.authenticate({user: 'QT1', password: 'x'.repeat(10)})).ok, false, ten);
    assert.equal(sha(file), truoc, 'không ghi đè tệp hỏng: ' + ten);
  }
});

test('TC-10 L9: chủ hồ sơ (LocalAccount) và danh mục đường gọi — không có API xóa/vô hiệu/hạ quyền tài khoản chủ', () => {
  const proto = Object.getOwnPropertyNames(LocalAccount.prototype).filter(n => n !== 'constructor').sort();
  assert.deepEqual(proto, ['configureSingle', 'persist', 'reload', 'request', 'resetPassword', 'status', 'verifyAdmin', 'verifySingle'], 'LocalAccount không có hành vi xóa/vô hiệu/hạ quyền; thêm hành vi mới phải cập nhật danh mục và test này');
  const cu = Object.getOwnPropertyNames(CompanyUsers.prototype).filter(n => n !== 'constructor').sort();
  assert.deepEqual(cu, ['add', 'authenticate', 'changePassword', 'list', 'persist', 'setDisabled', 'setRole'], 'CompanyUsers không có thao tác xóa; chỉ setDisabled/setRole là hạ quyền');
  const main = require('./helpers/nguon-main').nguonChinh();   // main.js + module tách (src/ipc, src/main-*)
  const handlers = [...main.matchAll(/handle\('((?:users|account|installAdmin)[:\w]*)'/g)].map(m => m[1]).sort();
  const nguyHiem = handlers.filter(h => /remove|delete|disable|purge|setRole|demote/i.test(h));
  assert.deepEqual(nguyHiem, ['users:setDisabled', 'users:setRole'], 'chỉ hai kênh IPC thay đổi trạng thái tài khoản; cả hai qua CompanyUsers và ownerOnly()');
  for (const ch of ['users:setDisabled', 'users:setRole', 'users:add', 'users:changePassword', 'users:list'])
    assert.match(main, new RegExp("handle\\('" + ch + "', \\(e?,? ?[^)]*\\) => ownerOnly\\(\\)"), ch + ' phải bọc ownerOnly()');
});

test('TC-10 L10: khôi phục/nhập/di chuyển dữ liệu không ghi vào thư mục tài khoản (company-users.json, local-account.json)', () => {
  for (const f of ['datamove.js', 'store.js', 'khosaoluu.js', 'company-journal.js', 'database-lease.js'].filter(n => fs.existsSync(path.join(root, 'src', n)))) {
    const code = fs.readFileSync(path.join(root, 'src', f), 'utf8');
    assert.doesNotMatch(code, /company-users|local-account|company-account/, f + ' không được đọc/ghi tài khoản');
  }
});
