'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const JSZip = require('jszip');
const Stage = require('../src/stage');

const source = name => fs.readFileSync(path.join(__dirname, '../ui/app', name + '.js'), 'utf8');
const esc = value => String(value ?? '');

test('ZIP: hai mã lô khác nhau có cùng tên thư mục sau chuẩn hóa vẫn có đủ hồ sơ', async () => {
  const lotA = {id: 'a', ma: 'R-A'}, lotB = {id: 'b', ma: 'R_A'};
  const notifications = [], downloads = [];
  const ctx = vm.createContext({
    window: {}, JSZip, trim: value => value.trim(), NAV: {}, docMode: 'day',
    db: {rs: {o: {id: 'o', forests: {a: lotA, b: lotB}}}},
    curRec: () => ({info: {ten: 'Chủ rừng'}, lot: ctx.NAV.curF}),
    buildFiles: rec => [{path: 'BM-01.docx', blocks: rec.lot}],
    makeDocx: async blocks => blocks, docOpts: () => ({}),
    mucLucDocx: async rec => rec.lot, chuaGanCuaLo: () => false,
    note: message => notifications.push(message),
    download: (blob, name) => { downloads.push({blob, name}); return 'completed'; }
  });
  const slug = source('01-cau-hinh-tien-ich').split('\n').find(line => line.startsWith('const slug ='));
  vm.runInContext(slug, ctx);
  const exp = source('08-in-ho-so-dot-2');
  vm.runInContext(exp.slice(exp.indexOf('async function luuZipHoSo'), exp.indexOf('window.__tnl')), ctx);
  await vm.runInContext("tnlTinhTrang = (_, f) => ({san: true, ma: f.ma}); taiNhieuLo(['o|a', 'o|b']);", ctx);
  assert.equal(downloads.length, 1);
  const zip = await JSZip.loadAsync(await downloads[0].blob.arrayBuffer());
  const files = Object.keys(zip.files).filter(name => !zip.files[name].dir);
  const forms = files.filter(name => name.endsWith('/BM-01.docx'));
  assert.equal(files.length, 4);
  assert.equal(forms.length, 2);
  assert.deepEqual((await Promise.all(forms.map(name => zip.file(name).async('string')))).sort(), ['a', 'b']);
  assert.match(notifications[0], /Đã tải hồ sơ 2 lô/);
});

test('Excel: nạp và nạp lại hai chuyến cùng số phiếu khác ngày không tạo thêm bản sao', () => {
  const rows = [
    {soPhieu: 'P101', ngay: '01/12/2026', bienSo: '77C11111', kl: 12},
    {soPhieu: 'P101', ngay: '02/12/2026', bienSo: '77C11111', kl: 14}
  ];
  const st = Stage.create({});
  const first = Stage.merge(st, 'pc', rows, {source: 'Excel: test.xlsx'});
  assert.deepEqual([first.add, first.pending], [2, 0]);
  const reopened = Stage.create(Stage.commit(st).lists);
  const second = Stage.merge(reopened, 'pc', rows.slice().reverse(), {source: 'Excel: test.xlsx'});
  assert.deepEqual([second.add, second.pending, second.same, reopened.cur.pc.length], [0, 0, 2, 2]);
  assert.equal(Stage.dirty(reopened), false);
});

test('Sheets: đổi biển đúng ID và ngày cân, không sửa nhầm hoặc thêm bản ghi khi đích đã đổi', () => {
  const st = Stage.create({pc: [
    {_id: 'a', soPhieu: 'P101', ngay: '01/12/2026', bienSo: '77C11111', kl: 12},
    {_id: 'b', soPhieu: 'P101', ngay: '02/12/2026', bienSo: '77C11111', kl: 14}
  ]});
  const row = {targetId: 'b', soPhieu: 'P101', ngay: '02/12/2026', bienSo: '77C22222'};
  assert.throws(() => Stage.mergePlates(st, [{...row, targetId: 'a'}]), /đối chiếu lại/);
  assert.throws(() => Stage.mergePlates(st, [{...row, ngay: '03/12/2026'}]), /đối chiếu lại/);
  assert.equal(Stage.dirty(st), false);
  assert.equal(Stage.mergePlates(st, [row]).upd, 1);
  assert.deepEqual(st.cur.pc.map(p => [p._id, p.bienSo, p.kl]), [['a', '77C11111', 12], ['b', '77C22222', 14]]);
  assert.equal(Stage.commit(st).bienLog[0].ngay, row.ngay);
});

function contract(lots, selections, docs = []) {
  const o = {id: 'o', info: {cccd: '012345678901'}, forests: Object.fromEntries(lots.map(f => [f.id, f]))};
  const eff = lots.map((f, k) => ({k, code: f.info.maRung, f, X: {fields: [], area: [], docs: docs[k] || [], ref: []}}));
  const rows = selections.flat();
  const m = {
    d: {canhBaoNang: [], hd: 'HD01', owner: {fields: [], ref: []}}, sel: eff.map(e => ({on: [!!e.X.docs.length, false, true], docs: e.X.docs.map(() => true)})),
    own: {}, as: {}, sp: Object.fromEntries(rows.map(row => [row.key, true])), alias: {}, tay: new Set()
  };
  const stages = Object.fromEntries(lots.map(f => ['o|' + f.id, Stage.create(f)]));
  const saved = [], persisted = [], loCanSaoLuuSheets = new Set();
  const ctx = vm.createContext({
    window: {}, document: {addEventListener() {}}, gs: {m}, gsEff: () => eff, gsRows: () => rows,
    gsOwnerCheck: () => ({o}), gsCount: e => ({f: 0, g: 0, p: selections[e.k].length, d: e.X.docs.length}),
    gsTarget: ({f}) => ({o, f, dx: f.dx, exists: true}), loKhoa: f => !!f.dung, gsRender() {}, gsDigits: esc,
    savedSnap: {}, loDirty: new Set(), loMoi: new Set(), chuNhap: new Map(), aliasNhap: new Map(), stages,
    stKeyOf: (o, f) => o + '|' + f, lk: {}, db: {rs: {o}}, gsWriteRows: (_, e) => selections[e.k],
    HAKStage: Stage, HAKPhieuCan: {chuanHoaNgay2: row => row}, normPC: row => row, NAV: {},
    loCanSaoLuuSheets, nhapTamGhi() {}, gsAlloc() {}, gsDefaults() {}, render() {}, note() {},
    persistLo: f => persisted.push(f.id), withDefaults: x => x, doiDuLieu() {},
    stSave() {
      const fid = ctx.NAV.curF;
      if (stages['o|' + fid].pending.length) return {ok: false, error: 'Cần đối chiếu'};
      saved.push(fid);
      return {ok: true};
    }
  });
  const lookup = source('17-d-xem-truoc');
  vm.runInContext(lookup.slice(lookup.indexOf('function lkGiayDaCo'), lookup.indexOf('function lkInitSel')) +
    source('17-h-hop-dong-cap-nhat'), ctx);
  return {m, stages, saved, persisted, loCanSaoLuuSheets, run: () => vm.runInContext('gsApply(true)', ctx)};
}

const lot = (id, dung) => ({
  id, dung, info: {maRung: id.toUpperCase()},
  dx: [{bienSo: '77C11111'}],
  pc: [{_id: id + '1', soPhieu: 'P1', ngay: '01/12/2026', bienSo: '77C11111', kl: 12}]
});
const sheetRow = (key, st, kl, soPhieu) => ({
  key, st, bien: '77C11111', p: {row: 2, soPhieu, ngay: '01/12/2026', kl}
});

test('Google Sheets: lô đã dừng giữ nguyên khi lô mở trong cùng hợp đồng được lưu', async () => {
  const a = lot('a', true), b = lot('b', false), aBefore = JSON.stringify(a);
  const h = contract([a, b], [[sheetRow('1', 'new', 12, 'P2')], [sheetRow('2', 'new', 12, 'P3')]]);
  await h.run();
  assert.equal(h.m.msg, null, h.m.msg?.text);
  assert.equal(JSON.stringify(a), aBefore);
  assert.equal(Stage.dirty(h.stages['o|a']), false);
  assert.deepEqual(h.persisted, ['b']);
  assert.deepEqual(h.saved, ['b']);
  assert.match(h.m.sum.join('\n'), /Lô A đã dừng/);
});

test('Google Sheets: lô chỉ chờ đối chiếu có nút mở lô và giữ cờ sao lưu, lô khác vẫn lưu', async () => {
  const h = contract([lot('a', false), lot('b', false)], [[sheetRow('1', 'upd', 13, 'P1')], [sheetRow('2', 'new', 12, 'P2')]]);
  await h.run();
  assert.equal(h.m.msg, null, h.m.msg?.text);
  assert.equal(h.stages['o|a'].pending.length, 1);
  assert.equal(h.loCanSaoLuuSheets.has('a'), true);
  assert.equal(h.m.sumLo.length, 1);
  assert.equal(h.m.sumLo[0].f, 'a');
  assert.match(h.m.sum.join('\n'), /CẦN ĐỐI CHIẾU 1/);
  assert.deepEqual(h.persisted, ['b']);
  assert.deepEqual(h.saved, ['b']);
});

test('phân trang Sheets: trang 2 tự về trang 1 khi danh sách co lại còn một phiếu', () => {
  const m = {sel: [{on: [true, true, true]}], as: {}, sp: {}, pcF: 'all', pcQ: '', page: 1};
  const rows = Array.from({length: 13}, (_, i) => ({key: String(i), st: 'same', p: {soPhieu: 'P' + i, kl: 1}}));
  const ctx = vm.createContext({
    gs: {m}, foldVi: String, esc, numTxt: String, gsTarget: () => ({dx: []}), gsUsed: () => ({}),
    e: {k: 0, F: {}}, rows
  });
  vm.runInContext(source('17-g-hop-dong-hop-thoai'), ctx);
  const render = () => vm.runInContext('gsTabPc(e, [e], rows)', ctx);
  assert.match(render(), /13 phiếu · trang 2\/2/);
  rows.splice(1);
  const html = render();
  assert.match(html, /1 phiếu · trang 1\/1/);
  assert.match(html, /data-gssp="0"/);
});

test('Google Sheets: phiếu đích mơ hồ ở lô B không ngăn lưu lô A', async () => {
  const a = lot('a', false), b = lot('b', false);
  b.dx.push({bienSo: '77C22222'});
  b.pc.push({...b.pc[0], _id: 'b2'});
  const row = {...sheetRow('2', 'upd', 12, 'P1'), bien: '77C22222', bienDoi: true, exLot: {p: b.pc[0]}};
  const h = contract([a, b], [[sheetRow('1', 'new', 12, 'P2')], [row]]);
  await h.run();
  assert.deepEqual(h.saved, ['a']);
  assert.deepEqual(h.stages['o|b'].cur.pc, b.pc);
  assert.match(h.m.sum.join(' '), /Lô B: Không xác định được đúng phiếu P1/);
});

test('nhập theo hợp đồng sử dụng cùng quy tắc lọc giấy tờ đã có và giấy trùng trong nguồn', async () => {
  const f = lot('a'), doc = {loai: 'Giấy chứng nhận QSDĐ', so: 'GCN-01'};
  f.info.giayTo = [doc];
  const h = contract([f], [[]], [[{...doc}, {...doc, so:'GCN-02'}, {...doc, so:'gcn-02'}]]);
  await h.run();
  assert.deepEqual(f.info.giayTo.map(g => g.so), ['GCN-01', 'GCN-02']);
  assert.deepEqual(h.saved, ['a']);
});
