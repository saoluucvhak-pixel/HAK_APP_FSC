'use strict';
/* TC-68 (khoảng trống): journal company-journal quá giới hạn và journal trỏ ra ngoài thư mục cho phép phải FAIL CLOSED:
 * ném lỗi, không ghi/xóa file nào (kể cả file ngoài thư mục), journal gốc còn nguyên byte làm bằng chứng, cấu hình và license không đổi.
 * Giới hạn trong src/company-journal.js: MAX = 16 MiB; read(): raw.length > MAX*5 -> 'Journal too large'; readSnapshot(): > MAX -> 'Snapshot too large'. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const J = require('../src/company-journal');

const MAX = 16 * 1024 * 1024;
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const shaStr = s => crypto.createHash('sha256').update(s).digest('hex');

/* root/ud = thư mục người dùng (được phép); root/outside = thư mục NGOÀI allowlist chứa file nạn nhân */
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc68-'));
  t.after(() => { try { fs.rmSync(root, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}); } catch (_) { /* thư mục tạm */ } });
  const dir = path.join(root, 'ud'), outside = path.join(root, 'outside');
  fs.mkdirSync(dir); fs.mkdirSync(outside);
  fs.writeFileSync(path.join(dir, 'companies.json'), '{"active":"4001234567"}');
  fs.writeFileSync(path.join(dir, 'settings.json'), '{"dataDir":"old"}');
  fs.writeFileSync(path.join(dir, 'hakqn.sqlite'), 'du-lieu-goc');
  const victim = path.join(outside, 'victim.txt');
  fs.writeFileSync(victim, 'khong-duoc-dung-vao');
  return {root, dir, outside, victim, file: path.join(dir, J.FILE)};
}
/* Dấu vết toàn bộ thư mục: tên + băm từng file (so trước/sau) */
function trace(...dirs) {
  const out = {};
  for (const d of dirs) for (const n of fs.readdirSync(d).sort()) {
    const p = path.join(d, n), st = fs.lstatSync(p);
    out[p] = st.isFile() ? sha(p) : st.isSymbolicLink() ? 'link:' + fs.readlinkSync(p) : 'dir';
  }
  return out;
}
/* Dựng journal có checksum HỢP LỆ từ thân tùy ý (giả lập journal bị sửa có chủ ý, không phải hỏng ngẫu nhiên) */
const forge = body => { const b = JSON.stringify(body); return JSON.stringify({body: b, sha256: shaStr(b)}); };
const before3 = () => [null, null, null];
const sparse = (file, size) => { fs.writeFileSync(file, ''); fs.truncateSync(file, size); };

test('TC-68 journal vượt MAX*5 ký tự: rollback/commit/begin đều từ chối, journal và mọi file cấu hình nguyên byte', t => {
  const f = fixture(t);
  sparse(f.file, MAX * 5 + 1);
  const snap = trace(f.dir, f.outside);
  assert.throws(() => J.rollback(f.dir), /Journal too large/);
  assert.throws(() => J.commit(f.dir), /Journal too large/);
  assert.throws(() => J.begin(f.dir, '0309999999'), /Unresolved company transaction/);
  assert.deepEqual(trace(f.dir, f.outside), snap, 'không file nào bị ghi/xóa; journal quá lớn được giữ làm bằng chứng');
  assert.equal(fs.statSync(f.file).size, MAX * 5 + 1);
  assert.equal(fs.readFileSync(path.join(f.dir, 'settings.json'), 'utf8'), '{"dataDir":"old"}');
});

test('TC-68 biên giới hạn journal: đúng MAX*5 ký tự KHÔNG bị chặn bởi giới hạn kích thước (lỗi khác, không đổi dữ liệu), MAX*5+1 bị chặn', t => {
  const f = fixture(t);
  fs.writeFileSync(f.file, 'x'.repeat(MAX * 5));
  const snap = trace(f.dir, f.outside);
  assert.throws(() => J.rollback(f.dir), e => !/Journal too large/.test(e.message), 'đúng bằng giới hạn thì qua bước kích thước rồi hỏng ở bước JSON');
  assert.deepEqual(trace(f.dir, f.outside), snap);
  fs.writeFileSync(f.file, 'x'.repeat(MAX * 5 + 1));
  assert.throws(() => J.rollback(f.dir), /Journal too large/);
});

test('TC-68 snapshot quá MAX: prepare/begin từ chối cho companies.json, settings.json và license; không tạo journal, không đổi file', t => {
  for (const name of ['companies.json', 'settings.json', 'license-0309999999.haklic']) {
    const f = fixture(t);
    sparse(path.join(f.dir, name), MAX + 1);
    const snap = trace(f.dir, f.outside);
    const opts = name.endsWith('.haklic') ? {includeLicense: true} : {};
    assert.throws(() => J.prepare(f.dir, '0309999999', opts), new RegExp('Snapshot too large: ' + name.replace('.', '\\.')));
    assert.throws(() => J.begin(f.dir, '0309999999', opts), /Snapshot too large/);
    assert.equal(fs.existsSync(f.file), false, 'không để lại journal nửa vời: ' + name);
    assert.deepEqual(trace(f.dir, f.outside), snap, name);
    assert.deepEqual(fs.readdirSync(f.dir).filter(n => /\.tmp$/.test(n)), [], 'không còn file tạm: ' + name);
  }
});

test('TC-68 biên snapshot: đúng MAX byte vẫn được ghi journal và rollback khôi phục đúng byte', t => {
  const f = fixture(t), big = path.join(f.dir, 'settings.json');
  sparse(big, MAX);
  const original = sha(big);
  J.begin(f.dir, '0309999999');
  fs.writeFileSync(big, 'da-bi-ghi-de');
  assert.equal(J.rollback(f.dir), true);
  assert.equal(sha(big), original, 'khôi phục đúng từng byte');
  assert.equal(fs.existsSync(f.file), false);
});

test('TC-68 journal có checksum hợp lệ nhưng snapshot bên trong > MAX: bị từ chối (Invalid journal snapshot), không ghi gì', t => {
  const f = fixture(t);
  const huge = Buffer.alloc(MAX + 1).toString('base64');
  fs.writeFileSync(f.file, forge({version: 2, mst: '0309999999', includeLicense: false, before: [huge, null]}));
  const snap = trace(f.dir, f.outside);
  assert.throws(() => J.rollback(f.dir), /Invalid journal snapshot/);
  assert.throws(() => J.commit(f.dir), /Invalid journal snapshot/);
  assert.deepEqual(trace(f.dir, f.outside), snap, 'companies.json/settings.json không bị ghi đè bởi snapshot quá lớn; journal giữ nguyên');
});

test('TC-68 journal trỏ ra ngoài thư mục (mst chứa ../): rollback/commit từ chối, file nạn nhân ngoài thư mục không bị ghi hay xóa', t => {
  const f = fixture(t);
  // Nếu mst không bị chặn, license-<mst>.haklic sẽ phân giải thành <root>/outside/victim.txt.haklic... nên dựng đúng tên đó để bắt lỗi ghi/xóa ngoài phạm vi
  const evilMsts = ['1234567890/../../outside/victim.txt', '1234567890\\..\\..\\outside\\victim.txt', '../../outside/x', '1234567890/..', '1234567890\n', '123456789\u0000', ' 1234567890'];
  fs.writeFileSync(path.join(f.outside, 'victim.txt.haklic'), 'nan-nhan-haklic');
  for (const mst of evilMsts) {
    fs.writeFileSync(f.file, forge({version: 2, mst, includeLicense: true, before: before3()}));
    const snap = trace(f.dir, f.outside);
    assert.throws(() => J.rollback(f.dir), /Invalid company journal/, JSON.stringify(mst));
    assert.throws(() => J.commit(f.dir), /Invalid company journal/, JSON.stringify(mst));
    assert.deepEqual(trace(f.dir, f.outside), snap, 'không đụng vào file nào: ' + JSON.stringify(mst));
    fs.rmSync(f.file);
  }
  assert.equal(fs.readFileSync(f.victim, 'utf8'), 'khong-duoc-dung-vao');
  assert.equal(fs.readFileSync(path.join(f.outside, 'victim.txt.haklic'), 'utf8'), 'nan-nhan-haklic');
});

test('TC-68 journal hợp lệ về checksum nhưng sai cấu trúc/tên file không nằm trong danh sách cho phép: từ chối, giữ nguyên dữ liệu', t => {
  const f = fixture(t);
  const bad = [
    [{version: 3, mst: '0309999999', includeLicense: false, before: [null, null]}, /Invalid company journal/],
    [{version: 2, mst: '0309999999', includeLicense: false, before: [null]}, /Invalid company journal/],
    [{version: 2, mst: '0309999999', includeLicense: false, before: [null, null, null]}, /Invalid company journal/],
    [{version: 2, mst: '0309999999', includeLicense: 'true', before: [null, null]}, /Invalid company journal/],
    [{version: 2, mst: '0309999999', includeLicense: true, before: [null, null]}, /Invalid company journal/],
    [{version: 2, mst: '0309999999', includeLicense: true, databaseReplacement: true, before: [null, null, null]}, /Invalid database replacement journal/],
    [{version: 1, mst: '0309999999', databaseReplacement: true, before: [null, null]}, /Invalid database replacement journal/]
  ];
  for (const [b, expect] of bad) {
    fs.writeFileSync(f.file, forge(b));
    const snap = trace(f.dir, f.outside);
    assert.throws(() => J.rollback(f.dir), expect, JSON.stringify(b));
    assert.deepEqual(trace(f.dir, f.outside), snap);
    fs.rmSync(f.file);
  }
  // before[] chứa base64 sai chuẩn (có thể giải mã thành đường dẫn/nội dung lạ) cũng bị từ chối
  fs.writeFileSync(f.file, forge({version: 2, mst: '0309999999', includeLicense: false, before: ['@@@khong-phai-base64', null]}));
  const snap = trace(f.dir, f.outside);
  assert.throws(() => J.rollback(f.dir), /Invalid journal snapshot/);
  assert.deepEqual(trace(f.dir, f.outside), snap);
});

test('TC-68 prepare/begin với MST chứa đường dẫn bị từ chối trước khi đọc hay ghi bất kỳ file nào', t => {
  const f = fixture(t);
  const snap = trace(f.dir, f.outside);
  for (const mst of ['../../outside/victim', '1234567890/../x', '', '12345', '0309999999\n', null, undefined, {}]) {
    assert.throws(() => J.prepare(f.dir, mst, {includeLicense: true}), /Invalid target MST/, JSON.stringify(mst));
    assert.throws(() => J.begin(f.dir, mst), /Invalid target MST/);
  }
  assert.deepEqual(trace(f.dir, f.outside), snap);
  assert.equal(fs.existsSync(f.file), false);
});

/* Windows: symlink tệp cần quyền SeCreateSymbolicLink (runner CI chạy quyền quản trị nên có); chỉ bỏ qua khi hệ thống thật sự từ chối (EPERM),
 * và ca liên kết CỨNG bên dưới (NTFS không cần quyền) chạy trên mọi nền tảng. */
test('TC-68 companies.json là symlink ra ngoài thư mục: rollback không ghi/xóa file đích ở ngoài', t => {
  const f = fixture(t), link = path.join(f.dir, 'companies.json');
  fs.rmSync(link);
  try { fs.symlinkSync(f.victim, link, 'file'); }
  catch (e) { if (process.platform === 'win32' && e.code === 'EPERM') { t.skip('Windows từ chối tạo symlink (thiếu SeCreateSymbolicLink); ca liên kết cứng bên dưới vẫn chạy'); return; } throw e; }
  assert.ok(fs.lstatSync(link).isSymbolicLink());
  J.begin(f.dir, '0309999999');
  // thay đổi "cấu hình" rồi hoàn tác: việc ghi lại phải thay chính liên kết, không ghi xuyên qua nó
  fs.rmSync(link); fs.writeFileSync(link, 'cau-hinh-moi');
  const victimBefore = sha(f.victim);
  assert.equal(J.rollback(f.dir), true);
  assert.equal(sha(f.victim), victimBefore, 'file ngoài thư mục không bị ghi đè');
  assert.equal(fs.readFileSync(f.victim, 'utf8'), 'khong-duoc-dung-vao');
  assert.equal(fs.existsSync(f.file), false);
});

test('TC-68 symlink còn nguyên lúc rollback: thay chính liên kết, KHÔNG ghi xuyên tới tệp ngoài', t => {
  const f = fixture(t), link = path.join(f.dir, 'companies.json');
  fs.rmSync(link);
  try { fs.symlinkSync(f.victim, link, 'file'); }
  catch (e) { if (process.platform === 'win32' && e.code === 'EPERM') { t.skip('Windows từ chối tạo symlink (thiếu SeCreateSymbolicLink); ca liên kết cứng vẫn chạy'); return; } throw e; }
  J.begin(f.dir, '0309999999');
  fs.appendFileSync(f.victim, '-bi-doi-ngoai');
  const victimBefore = sha(f.victim);
  assert.equal(J.rollback(f.dir), true);
  assert.equal(sha(f.victim), victimBefore, 'tệp ngoài thư mục không bị ghi lại');
  assert.ok(!fs.lstatSync(link).isSymbolicLink(), 'companies.json là tệp thường sau rollback');
  assert.equal(fs.readFileSync(link, 'utf8'), 'khong-duoc-dung-vao');
});
test('TC-68 companies.json là liên kết CỨNG tới tệp ngoài thư mục (NTFS/ext4, không cần quyền): rollback không ghi xuyên vào tệp ngoài', t => {
  const f = fixture(t), link = path.join(f.dir, 'companies.json');
  fs.rmSync(link);
  fs.linkSync(f.victim, link);
  assert.equal(fs.statSync(link).nlink, 2, 'đúng là liên kết cứng');
  J.begin(f.dir, '0309999999');
  fs.rmSync(link); fs.writeFileSync(link, 'cau-hinh-moi');
  const victimBefore = sha(f.victim);
  assert.equal(J.rollback(f.dir), true);
  assert.equal(sha(f.victim), victimBefore, 'file ngoài thư mục không bị ghi đè');
  assert.equal(fs.readFileSync(f.victim, 'utf8'), 'khong-duoc-dung-vao');
  assert.equal(fs.existsSync(f.file), false);
});
test('TC-68 liên kết cứng còn nguyên lúc rollback (chưa bị thay): ghi lại bằng tệp tạm + đổi tên, KHÔNG ghi xuyên liên kết', t => {
  const f = fixture(t), link = path.join(f.dir, 'companies.json');
  fs.rmSync(link);
  fs.linkSync(f.victim, link);
  J.begin(f.dir, '0309999999');
  fs.appendFileSync(f.victim, '-bi-doi-ngoai');   // nội dung thay đổi qua chính liên kết: rollback phải khôi phục companies.json mà không chạm tệp ngoài
  const victimBefore = sha(f.victim);
  assert.equal(J.rollback(f.dir), true);
  assert.equal(sha(f.victim), victimBefore, 'tệp ngoài thư mục không bị ghi lại');
  assert.equal(fs.readFileSync(link, 'utf8'), 'khong-duoc-dung-vao', 'companies.json về đúng nội dung lúc begin');
  assert.equal(fs.statSync(link).nlink, 1, 'companies.json đã tách khỏi tệp ngoài');
});

/* ===== TC-68: journal THAY THẾ DATABASE (.hakreplace-journal): quá giới hạn và tên tệp ngoài danh sách cho phép ===== */
{
  const {createHash} = require('crypto');
  const DM = require('../src/datamove');
  const Settings = require('../src/settings');
  const hs = b => createHash('sha256').update(b).digest('hex');
  const TOKEN = '0123456789abcdef', UUID = '11111111-2222-4333-8444-555555555555';
  const journal = (over = {}) => ({v: 2, token: TOKEN, target: Settings.DB_NAME, stage: Settings.DB_NAME + '.replace-stage-' + TOKEN,
    committed: false, databaseIdChanged: false, mst: '0123456789', newDatabaseId: UUID, oldDatabaseId: null, companyJournalSha256: null,
    stageSha256: hs('stage'), oldSha256: null, retired: [], ...over});
  const dongGoi = j => { const body = JSON.stringify(j); return JSON.stringify({body, sha256: hs(body)}); };
  function hienTruong(t, noiDung) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc68r-'));
    t.after(() => { try { fs.rmSync(root, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}); } catch (_) { /* thư mục tạm */ } });
    const dir = path.join(root, 'data'), ngoai = path.join(root, 'ngoai');
    fs.mkdirSync(dir); fs.mkdirSync(ngoai);
    const nan = path.join(ngoai, 'nan-nhan.txt'); fs.writeFileSync(nan, 'khong-duoc-dong-vao');
    const db = path.join(dir, Settings.DB_NAME); fs.writeFileSync(db, 'du-lieu-goc');
    fs.writeFileSync(db + '.hakreplace-journal', noiDung);
    const chup = () => ({db: hs(fs.readFileSync(db)), nan: hs(fs.readFileSync(nan)), journal: hs(fs.readFileSync(db + '.hakreplace-journal')),
      dir: fs.readdirSync(dir).filter(f => !/hak-writer-lock/.test(f)).sort(), ngoai: fs.readdirSync(ngoai).sort()});
    return {dir, chup};
  }
  const tuChoi = (t, noiDung, mo) => {
    const h = hienTruong(t, noiDung), truoc = h.chup();
    assert.throws(() => DM.recoverInterrupted(h.dir), {code: 'CORRUPT_JOURNAL'}, mo);
    assert.deepEqual(h.chup(), truoc, mo + ': không tệp nào đổi, journal được giữ');
  };
  test('TC-68 journal thay thế database vượt giới hạn 16 KiB: từ chối, giữ nguyên tệp', t => {
    tuChoi(t, dongGoi(journal({retired: [], note: 'x'.repeat(17 * 1024)})), 'journal 17 KiB');
  });
  test('TC-68 journal thay thế database hợp lệ về checksum nhưng retired/stage trỏ ra ngoài danh sách cho phép: từ chối, không đụng tệp ngoài', t => {
    tuChoi(t, dongGoi(journal({retired: ['../ngoai/nan-nhan.txt']})), 'retired ../');
    tuChoi(t, dongGoi(journal({retired: ['..\\ngoai\\nan-nhan.txt']})), 'retired ..\\');
    tuChoi(t, dongGoi(journal({retired: [Settings.DB_NAME + '.thay-ffffffffffffffff']})), 'retired token lạ');
    tuChoi(t, dongGoi(journal({stage: '../ngoai/nan-nhan.txt'})), 'stage ra ngoài');
    tuChoi(t, dongGoi(journal({target: '../ngoai/nan-nhan.txt'})), 'target ra ngoài');
  });
  test('TC-68 journal thay thế database sai checksum hoặc sai kiểu: từ chối', t => {
    const body = JSON.stringify(journal());
    tuChoi(t, JSON.stringify({body, sha256: hs('khac')}), 'checksum sai');
    tuChoi(t, dongGoi(journal({committed: 'yes'})), 'committed sai kiểu');
    tuChoi(t, dongGoi(journal({mst: '../../x'})), 'mst chứa đường dẫn');
  });
}
