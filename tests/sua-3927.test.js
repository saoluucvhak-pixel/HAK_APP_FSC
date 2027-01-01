'use strict';
/* 3.9.27: bốn lỗi của báo cáo rà 3.9.26 (lưu và dọn hồ sơ).
 *  1. (Cao) Lưu hồ sơ B trên ảnh chụp cũ từng đè thay đổi mới hơn của A: saveDelta gặp STALE thì lưu toàn bộ mà không kiểm phiên bản.
 *     Nay lưu toàn bộ gửi expectRev; lệch thì STALE, không ghi; giao diện đọc lại, đối chiếu ba phía, chỉ ghi phần đã đối chiếu; bản xung đột được cất để khôi phục.
 *  2. Nạp tất cả hồ sơ còn trên máy: nạp thiếu (ok=false hoặc lệnh ném lỗi) phải báo số đã nạp / tổng, giữ danh sách lỗi, thử lại không đè hồ sơ đã nạp.
 *  3. Dọn hồ sơ: số đã xóa theo số dòng thật (0 là 0), báo riêng hồ sơ không còn trên máy.
 *  4. Ô lọc Dọn dẹp hồ sơ: gõ chỉ vẽ lại thân bảng, không đọc lại SQLite, ô nhập giữ nguyên. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const D = require('../src/delta'), {Store} = require('../src/store'), M = require('../src/model');
const app = f => fs.readFileSync(path.join(__dirname, '..', 'ui', 'app', f), 'utf8');
const ham = (file, ten) => { const s = app(file), i = s.indexOf(ten); assert.ok(i >= 0, 'không thấy ' + ten); const j = s.indexOf('\n}\n', i); assert.ok(j > i); return s.slice(i, j + 3); };
const SAVE_ONCE = ham('02-luu-tru-trang-thai.js', 'async function saveOnce()'), DOI_CHIEU = app('02-m-doi-chieu-khi-luu.js');

/* cơ sở dữ liệu thật trong RAM; A, B là hai chủ rừng, B có một lô */
function moDb() {
  const s = new Store(':memory:');
  const db = M.ensureDb({v: 2, rs: {a: {id: 'a', info: {ma: 'A', ten: 'Cu'}, forests: {}}, b: {id: 'b', info: {ma: 'B', ten: 'B'}, forests: {l1: {id: 'l1', info: {maRung: 'L1', tenRung: 'Rừng gốc'}}}}}});
  const rev = s.save(db).rev;
  return {s, db: s.load(), rev};
}
/* giao diện giả lập: saveOnce thật và module đối chiếu thật trong cùng một phạm vi, cầu nối gọi Store như tiến trình chính (wrap: lỗi thành kết quả) */
function giaoDien(s, db, rev, opt = {}) {
  const wrap = fn => { try { return {ok: true, ...fn()}; } catch (e) { return {ok: false, code: e.code, error: e.message}; } };
  const goi = {save: [], load: 0};
  const HB = {
    saveDelta: d => wrap(() => s.saveDelta(d)),
    save: (w, o) => { goi.save.push(o); return wrap(() => s.save(w, o)); },
    loadSync: opt.khongDoc ? undefined : () => { goi.load++; return opt.loiDoc ? {ok: false, error: 'giả lập lỗi đọc'} : {ok: true, db: s.load(), rev: s.rev, file: opt.fileMoi || ':memory:'}; }
  };
  const ctx = vm.createContext({HB, HAKDelta: D, JSON, Object, Set, Map, Array, String, Promise, Error, Math, Date, setTimeout: f => f(), console, window: {}, CONG_KT: {saveStats: {delta: 0, full: 0, fallback: 0}},
    trim: v => String(v == null ? '' : v).trim(), esc: v => String(v), notes: [], goi});
  const snap = D.snapshot(db);
  ctx.__khoi = {db, saveCache: {rev, snap}, savedSnap: snap, dbInfo: {rev, file: ':memory:'}};
  vm.runInContext(`var db = __khoi.db, saveCache = __khoi.saveCache, savedSnap = __khoi.savedSnap, dbInfo = __khoi.dbInfo, daLuuLan = 0, dbEpoch = 0, dataVer = 0;
    var loDirty = new Set(), chuNhap = new Map(), aliasNhap = new Map(), NAV = {cur: null, curF: null};
    function dbGhi() { return HAKNhapGhi(db); } function HAKNhapGhi(d) { if (!loDirty.size) return d; const out = Object.assign({}, d, {rs: {}});
      Object.entries(d.rs).forEach(([oid, o]) => { const fs = {}; Object.entries(o.forests || {}).forEach(([k, f]) => { const b = loDirty.has(f.id || k) && savedSnap.forests.get(f.id || k); fs[k] = b ? JSON.parse(b.json) : f; }); out.rs[oid] = Object.assign({}, o, {forests: fs}); }); return out; }
    function chuanHoaDb() {} function loKhoaViPham() { return []; } function nhapChotSo() {} function withDefaults(o) { return o; } function doiDuLieu() { dataVer++; }
    function pushNote(t, k) { notes.push([k, t]); } function note(t, k) { notes.push([k, t]); } function render() {} function confirm() { return true; }
    var persist = () => saveOnce();
    ${SAVE_ONCE}
    ${DOI_CHIEU}
    var __x = {xdDung, xdBo, xdThongBaoHtml};`, ctx);
  return ctx;
}
const ten = (s, id) => s.load().rs[id].info.ten;

test('tầng lưu: lưu toàn bộ có expectRev lệch → STALE, không ghi dòng nào; khớp thì ghi; không gửi expectRev thì như cũ', () => {
  const {s, db, rev} = moDb();
  const khac = s.load(); khac.rs.a.info.ten = 'Moi'; s.save(khac);
  db.rs.b.info.ten = 'B2';
  assert.throws(() => s.save(db, {preserveMissingOwners: true, expectRev: rev}), e => e.code === 'STALE');
  assert.equal(ten(s, 'a'), 'Moi'); assert.equal(ten(s, 'b'), 'B');
  const r = s.save(s.load(), {preserveMissingOwners: true, expectRev: s.rev}); assert.equal(r.mode, 'full');
  assert.ok(s.save(db).rev, 'chỗ gọi nội bộ không gửi expectRev: không đổi hành vi');
});

test('lỗi 1: A đổi Cu → Moi ở nơi khác, giao diện sửa B trên ảnh chụp cũ: A giữ Moi, B2 được lưu (đối chiếu, không xung đột)', async () => {
  const {s, db, rev} = moDb();
  const khac = s.load(); khac.rs.a.info.ten = 'Moi'; s.save(khac);
  const ui = giaoDien(s, db, rev); ui.db.rs.b.info.ten = 'B2';
  const r = await vm.runInContext('saveOnce()', ui);
  assert.ok(r.ok && r.doiChieu, JSON.stringify(r));
  assert.equal(ten(s, 'a'), 'Moi', 'bản mới của A được giữ'); assert.equal(ten(s, 'b'), 'B2', 'thay đổi của B được lưu');
  assert.equal(ui.db.rs.a.info.ten, 'Moi', 'bộ nhớ nhận bản mới của A');
  assert.equal(ui.saveCache.rev, s.rev); assert.equal(ui.dbInfo.rev, s.rev);
  assert.equal(ui.goi.save[0].expectRev, rev, 'lưu toàn bộ gửi phiên bản dự kiến'); assert.equal(ui.goi.save.length, 2, 'một lần bị từ chối, một lần ghi phần đã đối chiếu');
  assert.ok(!s.load().xungDotLuu);
  const r2 = await vm.runInContext('saveOnce()', ui); assert.ok(r2.ok && r2.mode === 'delta', 'lần lưu sau đi đường thường');
});

test('lỗi 1: cả hai cùng sửa A → giữ bản trên máy, bản của người dùng cất lại và khôi phục được', async () => {
  const {s, db, rev} = moDb();
  const khac = s.load(); khac.rs.a.info.ten = 'Moi'; s.save(khac);
  const ui = giaoDien(s, db, rev); ui.db.rs.a.info.ten = 'Toi'; ui.db.rs.b.info.ten = 'B2';
  const r = await vm.runInContext('saveOnce()', ui);
  assert.ok(r.ok && r.xungDot === 1, JSON.stringify(r));
  assert.equal(ten(s, 'a'), 'Moi'); assert.equal(ten(s, 'b'), 'B2');
  const xd = s.load().xungDotLuu; assert.equal(xd.length, 1); assert.equal(xd[0].loai, 'chu'); assert.equal(JSON.parse(xd[0].cuaBan).info.ten, 'Toi');
  assert.equal(ui.db.rs.a.info.ten, 'Moi'); assert.ok(ui.notes.some(([k, t]) => k === 'warn' && /cùng sửa/.test(t)));
  assert.match(vm.runInContext('__x.xdThongBaoHtml()', ui), /Dùng bản của tôi/);
  await vm.runInContext('__x.xdDung(0)', ui);
  assert.equal(ten(s, 'a'), 'Toi', 'khôi phục bản của người dùng (ghi đè có chủ đích)'); assert.ok(!s.load().xungDotLuu, 'mục đã khôi phục được bỏ khỏi danh sách');
});

test('lỗi 1: cả hai cùng sửa một lô → bản trên máy được ghi, bản của người dùng ở lại làm bản nháp của lô và được cất', async () => {
  const {s, db, rev} = moDb();
  const khac = s.load(); khac.rs.b.forests.l1.info.tenRung = 'Rừng máy'; s.save(khac);
  const ui = giaoDien(s, db, rev); ui.db.rs.b.forests.l1.info.tenRung = 'Rừng tôi';
  const r = await vm.runInContext('saveOnce()', ui);
  assert.ok(r.ok && r.xungDot === 1);
  assert.equal(s.load().rs.b.forests.l1.info.tenRung, 'Rừng máy');
  assert.ok(ui.loDirty.has('l1'), 'lô vào trạng thái Chưa lưu'); assert.equal(ui.db.rs.b.forests.l1.info.tenRung, 'Rừng tôi', 'bộ nhớ giữ bản của người dùng');
  assert.equal(JSON.parse(ui.savedSnap.forests.get('l1').json).info.tenRung, 'Rừng máy', 'bản đã lưu của lô là bản trên máy (Bỏ thay đổi về bản này)');
  const r2 = await vm.runInContext('saveOnce()', ui); assert.ok(r2.ok);
  assert.equal(s.load().rs.b.forests.l1.info.tenRung, 'Rừng máy', 'lần lưu tự động sau không đè: lô nháp ghi theo bản đã lưu');
});

test('lỗi 1: không tự thử lại bằng dữ liệu cũ — đọc lại lỗi thì không ghi gì, lần lưu sau vẫn từ chối; cầu nối không đọc được thì trả STALE', async () => {
  const {s, db, rev} = moDb();
  const khac = s.load(); khac.rs.a.info.ten = 'Moi'; s.save(khac);
  const ui = giaoDien(s, db, rev, {loiDoc: true}); ui.db.rs.b.info.ten = 'B2';
  let r = await vm.runInContext('saveOnce()', ui);
  assert.equal(r.code, 'STALE'); assert.match(r.error, /còn nguyên/); assert.equal(ten(s, 'a'), 'Moi'); assert.equal(ten(s, 'b'), 'B');
  r = await vm.runInContext('saveOnce()', ui); assert.equal(r.code, 'STALE'); assert.equal(ten(s, 'a'), 'Moi');
  assert.ok(ui.goi.save.every(o => o.expectRev === rev));
  const ui2 = giaoDien(s, s.load(), rev, {khongDoc: true}); ui2.db.rs.b.info.ten = 'B3';
  r = await vm.runInContext('saveOnce()', ui2); assert.equal(r.code, 'STALE'); assert.equal(ten(s, 'a'), 'Moi');
});

test('lỗi 1: kiểm lại sau khôi phục, xóa hồ sơ và đổi thư mục dữ liệu', async () => {
  // khôi phục: giao diện nhận db + rev mới (dbThayToanBo) → lưu đi thẳng, không đối chiếu
  let {s, db, rev} = moDb();
  const ui = giaoDien(s, db, rev);
  const kp = s.load(); kp.rs.a.info.ten = 'Khoi phuc'; s.save(kp);
  vm.runInContext('db = __moi.db; dbInfo.rev = __moi.rev; savedSnap = HAKDelta.snapshot(db);', Object.assign(ui, {__moi: {db: s.load(), rev: s.rev}}));
  ui.db.rs.b.info.ten = 'Sau khoi phuc';
  let r = await vm.runInContext('saveOnce()', ui);
  assert.ok(r.ok && !r.doiChieu, JSON.stringify(r)); assert.equal(ten(s, 'a'), 'Khoi phuc'); assert.equal(ten(s, 'b'), 'Sau khoi phuc');
  assert.equal(ui.CONG_KT.saveStats.fallback, 1, 'ảnh chụp cũ hết hiệu lực: STALE ở lưu theo phần thay đổi rồi lưu toàn bộ đúng phiên bản');
  // xóa hồ sơ qua lệnh riêng: cập nhật phiên bản như donHsDel → lưu kế tiếp không bị từ chối
  const x = s.xoaChuRong('a'); vm.runInContext('delete db.rs.a; dbInfo.rev = __rev;', Object.assign(ui, {__rev: x.rev}));
  ui.db.rs.b.info.ten = 'Sau xoa';
  r = await vm.runInContext('saveOnce()', ui); assert.ok(r.ok && !r.doiChieu); assert.ok(!s.load().rs.a); assert.equal(ten(s, 'b'), 'Sau xoa');
  // xóa hồ sơ mà giao diện không biết phiên bản mới (cửa sổ khác): đối chiếu, hồ sơ đã xóa không bị ghi lại
  ({s, db, rev} = moDb());
  const ui3 = giaoDien(s, db, rev); s.xoaChuRong('a'); ui3.db.rs.b.info.ten = 'B4';
  r = await vm.runInContext('saveOnce()', ui3); assert.ok(r.ok && r.doiChieu); assert.ok(!s.load().rs.a, 'không hồi sinh hồ sơ đã xóa'); assert.ok(!ui3.db.rs.a); assert.equal(ten(s, 'b'), 'B4');
  // đổi thư mục: cơ sở dữ liệu khác → không ghi bản đang sửa vào đó
  ({s, db, rev} = moDb());
  const ui4 = giaoDien(s, db, rev, {fileMoi: '/khac/hakqn.sqlite'}); const k = s.load(); k.rs.a.info.ten = 'Thu muc moi'; s.save(k); ui4.db.rs.b.info.ten = 'Khong ghi';
  r = await vm.runInContext('saveOnce()', ui4); assert.equal(r.code, 'STALE'); assert.match(r.error, /Thư mục dữ liệu vừa đổi/); assert.equal(ten(s, 'b'), 'B');
});

test('đối chiếu ba phía: hồ sơ chỉ có trên máy không kéo vào; lô mới trên máy của chủ đang làm việc được lấy; xóa một bên được giữ', () => {
  const goc = D.snapshot({rs: {a: {id: 'a', info: {ten: 'A'}, forests: {x: {id: 'x', n: 1}}}, b: {id: 'b', info: {ten: 'B'}, forests: {}}}});
  const cuaBan = D.snapshot({rs: {a: {id: 'a', info: {ten: 'A'}, forests: {}}, b: {id: 'b', info: {ten: 'B'}, forests: {}}}});   // người dùng xóa lô x
  const may = D.snapshot({rs: {a: {id: 'a', info: {ten: 'A'}, forests: {x: {id: 'x', n: 1}, y: {id: 'y', n: 2}}}, b: {id: 'b', info: {ten: 'B'}, forests: {}}, c: {id: 'c', info: {ten: 'C'}, forests: {z: {id: 'z'}}}}});
  const kq = D.doiChieu(goc, cuaBan, may);
  assert.ok(!kq.forests.has('x'), 'lô người dùng xóa (máy không đổi) bị xóa'); assert.ok(kq.forests.has('y'), 'lô mới trên máy được lấy');
  assert.ok(!kq.owners.has('c') && !kq.forests.has('z'), 'chủ rừng chưa nạp không kéo vào'); assert.equal(kq.xungDot.length, 0);
  const db = D.dungDb(kq, {v: 2}); assert.deepEqual(Object.keys(db.rs).sort(), ['a', 'b']); assert.deepEqual(Object.keys(db.rs.a.forests), ['y']);
  const danhMuc = D.doiChieu(D.snapshot({rs: {}, dmXe: [{id: 1}]}), D.snapshot({rs: {}, dmXe: [{id: 1}, {id: 2}]}), D.snapshot({rs: {}, dmXe: [{id: 1}], ghiChu: 'may'}));
  assert.deepEqual(D.dungDb(danhMuc, {}).dmXe, [{id: 1}, {id: 2}]); assert.equal(D.dungDb(danhMuc, {}).ghiChu, 'may');
});

/* lỗi 2, 3: hàm giao diện thật với cầu nối giả lập */
function donDep(owners, get, extra = {}) {
  const ctx = vm.createContext(Object.assign({HB: {owners: {get, list: async () => ({ok: true, owners}), purgeUnlisted: extra.purge}}, db: {rs: extra.rs || {}}, setdon: {owners, loading: false, filter: ''}, window: {__hakPreservedOwners: owners.map(o => ({id: o.id}))},
    dem: 0, doiDuLieu() { ctx.dem++; }, renderSide() {}, setDonLoad() {}, confirm: () => true, note() {}, dbInfo: {rev: 'r0'}, Math, Set, Object}, extra.ctx || {}));
  vm.runInContext(ham('15-du-lieu-cai-dat-sao-luu-lo.js', 'async function donHsLoadAll()') + ham('15-du-lieu-cai-dat-sao-luu-lo.js', 'async function donHsPurgeUnlisted()'), ctx);
  return ctx;
}
test('lỗi 2: nạp tất cả — ok=false và lệnh ném lỗi đều báo số đã nạp / tổng, giữ danh sách lỗi và cảnh báo hồ sơ trên máy', async () => {
  for (const kieu of ['ok=false', 'throw']) {
    const owners = [{id: 'a', ten: 'An'}, {id: 'b', ten: 'Bình'}, {id: 'c', ten: 'Cúc'}];
    const ui = donDep(owners, async id => { if (id === 'b') { if (kieu === 'throw') throw new Error('mất kết nối'); return {ok: false, error: 'hỏng dòng'}; } return {ok: true, owner: {id, info: {ten: id}}}; });
    await vm.runInContext('donHsLoadAll()', ui);
    assert.match(ui.setdon.msg[0], /2\/3/, kieu); assert.equal(ui.setdon.msg[1], 'warn'); assert.deepEqual(Array.from(ui.setdon.loi, x => x.id), ['b']);
    assert.ok(ui.db.rs.a && ui.db.rs.c && !ui.db.rs.b, 'phần đã nạp vẫn vào danh sách dù lỗi giữa vòng lặp');
    assert.ok(ui.window.__hakPreservedOwners?.length, 'không xóa cảnh báo hồ sơ còn trên máy'); assert.equal(ui.dem, 1);
    // thử lại: hồ sơ A đang sửa trong bộ nhớ không bị ghi đè; B nạp được
    ui.db.rs.a.info.ten = 'Đang sửa'; ui.HB.owners.get = async id => ({ok: true, owner: {id, info: {ten: 'từ máy'}}});
    ui.setdon.owners = owners;
    await vm.runInContext('donHsLoadAll()', ui);
    assert.equal(ui.db.rs.a.info.ten, 'Đang sửa'); assert.equal(ui.db.rs.b.info.ten, 'từ máy'); assert.match(ui.setdon.msg[0], /1\/1/); assert.equal(ui.setdon.loi.length, 0);
  }
});
test('lỗi 2: setDonLoad dựng lại danh sách hồ sơ còn trên máy (không chỉ xóa khi hết)', () => {
  const s = ham('15-du-lieu-cai-dat-sao-luu-lo.js', 'async function setDonLoad()');
  assert.match(s, /window\.__hakPreservedOwners = unlisted\.length \? unlisted\.map/);
});
test('lỗi 3: dọn hồ sơ đếm đúng số dòng đã xóa: 0, 1, nhiều; hồ sơ không còn trên máy báo riêng', async () => {
  const s = new Store(':memory:');
  s.save(M.ensureDb({v: 2, rs: {a: {id: 'a', info: {ma: 'A'}, forests: {}}, b: {id: 'b', info: {ma: 'B'}, forests: {}}, c: {id: 'c', info: {ma: 'C'}, forests: {}}}}));
  const chay = async (ids, rs) => {
    const ui = donDep(ids.map(id => ({id})), async () => ({ok: false}), {rs, purge: async x => { try { return {ok: true, ...s.donDepChuRong(x)}; } catch (e) { return {ok: false, error: e.message}; } }});
    await vm.runInContext('donHsPurgeUnlisted()', ui); return ui;
  };
  let ui = await chay(['x'], {}); assert.match(ui.setdon.msg[0], /Không xóa hồ sơ nào: 1 hồ sơ/); assert.equal(ui.setdon.msg[1], 'warn');
  ui = await chay(['a'], {}); assert.equal(ui.setdon.msg[0], 'Đã xóa 1 hồ sơ khỏi cơ sở dữ liệu.'); assert.equal(ui.dbInfo.rev, s.rev);
  ui = await chay(['b', 'c', 'a'], {}); assert.match(ui.setdon.msg[0], /Đã xóa 2\/3 hồ sơ .*1 hồ sơ không còn trên máy/);
  assert.equal(Object.keys(s.load().rs).length, 0);
  assert.match(ham('15-du-lieu-cai-dat-sao-luu-lo.js', 'async function donHsPurgeUnlisted()'), /r\.deleted \?\? ids\.length/);
});
test('lỗi 4: gõ ô lọc chỉ thay thân bảng (ô nhập giữ nguyên), không đọc lại SQLite; mở màn lần đầu mới đọc', () => {
  const ev = app('18-su-kien.js'), i = ev.indexOf("if (t && t.id === 'setDonSearch')"), khoi = ev.slice(i, ev.indexOf('return;', i));
  assert.ok(/donCapNhatBang\(\)/.test(khoi) && !/render\(\)|setDonLoad/.test(khoi), khoi);
  assert.match(app('09-tong-quan-giao-dien.js'), /panelSetDon\(\)\); if \(setdon\.owners === null\) setDonLoad\(\); return; \}/);
  const src = app('15-du-lieu-cai-dat-sao-luu-lo.js');
  const tbody = {innerHTML: ''}, input = {id: 'setDonSearch', value: 'bì'}, ctx = vm.createContext({document: {getElementById: id => ({setDonBody: tbody, setDonSearch: input})[id] || null}, render() { throw new Error('không được vẽ lại cả màn'); },
    db: {rs: {a: {}}}, setdon: {owners: [{id: 'a', ten: 'An'}, {id: 'b', ten: 'Bình'}], filter: 'bì'}, trim: v => String(v == null ? '' : v).trim(), esc: v => String(v), Set, Object});
  vm.runInContext(['function donLoc', 'function donHangHtml', 'function donCapNhatBang'].map(t => ham('15-du-lieu-cai-dat-sao-luu-lo.js', t)).join(''), ctx);
  vm.runInContext('donCapNhatBang()', ctx);
  assert.match(tbody.innerHTML, /Bình/); assert.doesNotMatch(tbody.innerHTML, /An</); assert.equal(input.value, 'bì', 'ô nhập không bị thay');
  assert.match(src, /'<tbody id="setDonBody">' \+ donHangHtml\(filtered, curIds\)/);
});
