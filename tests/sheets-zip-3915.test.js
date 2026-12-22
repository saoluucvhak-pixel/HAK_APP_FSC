'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const JSZip = require('jszip');
const Bks = require('../src/bks');
const Stage = require('../src/stage');
const src = name => fs.readFileSync(path.join(__dirname, '../ui/app', name + '.js'), 'utf8');
const esc = value => String(value ?? '');
const base = {soPhieu: 'P101', ngay: '01/12/2026', kl: 12, klKg: 12000, bienRaw: '77C11111', isPlate: true, assignable: true};

function lookup({dirty = false, phieu = [], fields = [], area = [], backup = null} = {}) {
  const old = {_id: 'p1', soPhieu: base.soPhieu, ngay: base.ngay, kl: 12, bienSo: '77C11111'};
  const f = {id: 'f', info: {maRung: 'R1', dienTich: 12}, pc: [old], dx: []};
  const o = {id: 'o', info: {ten: 'Chủ rừng'}, forests: {f}};
  const loDirty = new Set(dirty ? ['f'] : []), loCanSaoLuuSheets = new Set(), stages = {}, writes = [];
  const lk = {mode: 'fill', fi: 0, cand: {owner: {fields: [], ref: []}, forests: [{fields, phieu, ref: [], gps: [], docs: [], area}]},
    sel: {owner: {}, area: area.length ? 0 : null, forest: Object.fromEntries(fields.map(x => [x.key, 'new'])), docs: {}, plateOnly: true}};
  const events = [];
  const HB = backup ? {saoLuu: {truocSheets: async () => { events.push('backup'); return backup(f); }}} : null;
  const ctx = vm.createContext({
    HAKBks: Bks, HB, dataVer: 0, bienKey: Bks.khoa, stKeyOf: (o, f) => o + '|' + f, stDirtyOf: key => loDirty.has('f') || Stage.dirty(stages[key]),
    db: {rs: {o}}, lk, NAV: {}, loDirty, loCanSaoLuuSheets, stages, loMoi: new Set(), chuNhap: new Map(), aliasNhap: new Map(),
    loKhoa: () => false, savedSnap: {}, nhapChup: () => ({}), pcGanBao: null,
    write: async () => { events.push('write'); writes.push({...f.info}); return {ok: true}; }, persistLo: () => loDirty.add('f'),
    nhapTamGhi() {}, lkClose() {}, lkRender() {}, note() {}, withDefaults: x => x, nhapKhoiPhuc() {}, esc,
    HAKStage: Stage, HAKPhieuCan: {chuanHoaNgay2: row => row}, normPC: row => row,
    target: {o, f, pc: f.pc, dx: f.dx, giay: [], oi: o.info, fi: f.info}
  });
  const apply = src('17-e-ghi-vao-ho-so');
  vm.runInContext(src('17-d-xem-truoc') + '\nlkTarget = () => target; lkRender = () => {}; lkClose = () => {};', ctx);
  vm.runInContext(apply.slice(0, apply.indexOf("document.addEventListener('click'")), ctx);
  const run = code => vm.runInContext(code, ctx);
  run('persistNow = write; lkPhieuDefaults()');
  return {f, o, lk, run, writes, events, loDirty, loCanSaoLuuSheets, stages};
}

test('tra cứu Sheets giữ phần đang sửa dở ở bản nháp dù bấm chỉ ghi hoặc ghi và lưu', async () => {
  const empty = lookup({dirty: true});
  await empty.run('lkApplySelection(false)');
  assert.equal(empty.lk.msg, undefined, empty.lk.msg?.text);
  assert.deepEqual(empty.writes, []);
  assert.equal(empty.loDirty.has('f'), true);
  const field = {key: 'diaDiem', value: 'Địa điểm từ Sheets', src: {row: 7}};
  const h = lookup({dirty: true, fields: [field], phieu: [{...base, row: 8, bienRaw: '77C22222'}]});
  const result = await h.run('lkApplySelection(true)');
  assert.equal(result?.truoc, true, h.lk.msg?.text);
  assert.deepEqual(h.writes, []);
  assert.equal(h.f.info.dienTich, 12);
  assert.equal(h.f.info.diaDiem, field.value);
  assert.equal(h.stages['o|f'].cur.pc[0].bienSo, '77C22222');
  assert.equal(h.loDirty.has('f'), true);
  assert.equal(h.loCanSaoLuuSheets.has('f'), true);
  const clean = lookup({fields: [field]});
  await clean.run('lkApplySelection(false)');
  assert.equal(clean.lk.msg, undefined, clean.lk.msg?.text);
  assert.equal(clean.writes.length, 1);
  assert.equal(clean.writes[0].diaDiem, field.value);
  const tables = lookup({fields: [field], phieu: [{...base, row: 8, bienRaw: '77C22222'}]});
  const oldStage = tables.stages['o|f'] = Stage.create(tables.f);
  Stage.addRow(oldStage, 'dx', {bienSo: '77C00001'});
  const withTables = await tables.run('lkApplySelection(true)');
  assert.equal(withTables.truoc, true);
  assert.equal(tables.writes.length, 1);
  assert.equal(tables.f.dx.length, 0);
  assert.equal(tables.stages['o|f'].cur.dx[0].bienSo, '77C00001');

});

test('Sheets sao lưu ngay trước lần ghi thật đầu tiên, còn tra cứu không đổi thì không sao lưu', async () => {
  const field = {key: 'diaDiem', value: 'Địa điểm mới', src: {row: 7}};
  const noop = lookup({backup: () => ({ok: false})});
  noop.loCanSaoLuuSheets.add('f');
  const draft = noop.stages['o|f'] = Stage.create(noop.f);
  Stage.addRow(draft, 'dx', {bienSo: '77C00001'});
  await noop.run('lkApplySelection(false)');
  assert.deepEqual(noop.events, []);
  assert.equal(noop.stages['o|f'], draft);
  assert.equal(noop.loCanSaoLuuSheets.has('f'), true);

  const clean = lookup({fields: [field], backup: f => {
    assert.equal(f.info.diaDiem, undefined);
    return {ok: true};
  }});
  await clean.run('lkApplySelection(false)');
  assert.deepEqual(clean.events, ['backup', 'write']);
  assert.equal(clean.f.info.diaDiem, field.value);

  const blocked = lookup({fields: [field], backup: () => ({ok: false, error: 'Hết chỗ'})});
  const current = blocked.stages['o|f'] = Stage.create(blocked.f);
  Stage.addRow(current, 'dx', {bienSo: '77C00001'});
  await blocked.run('lkApplySelection(false)');
  assert.deepEqual(blocked.events, ['backup']);
  assert.equal(blocked.lk.msg.code, 'BACKUP_SHEETS');
  assert.match(blocked.lk.msg.text, /Hết chỗ/);
  assert.equal(blocked.stages['o|f'], current);
  assert.equal(blocked.f.info.diaDiem, undefined);
});

test('Sheets ghi riêng diện tích được chọn và diện tích GPS sau khi đã sao lưu', async () => {
  const area = [
    {value: 13, src: {tab: 'HoSoRung_QC'}},
    {value: 12.5, src: {tab: 'ToaDoRung_QC'}}
  ];
  const h = lookup({area, backup: () => ({ok: true})});
  await h.run('lkApplySelection(false)');
  assert.deepEqual(h.events, ['backup', 'write']);
  assert.equal(h.writes[0].dienTich, 13);
  assert.equal(h.writes[0].dienTichGps, 12.5);
  assert.equal(h.f.src.dienTichGps.tab, 'ToaDoRung_QC');
});

test('Sheets chỉ chuẩn bị phiếu cân vào bản nháp thì chờ đến lúc lưu lô mới sao lưu', async () => {
  const h = lookup({phieu: [{...base, row: 8, bienRaw: '77C22222'}], backup: () => ({ok: true})});
  await h.run('lkApplySelection(false)');
  assert.deepEqual(h.events, []);
  assert.equal(h.loCanSaoLuuSheets.has('f'), true);
  assert.equal(h.stages['o|f'].cur.pc[0].bienSo, '77C22222');
  await h.run("saoLuuTruocKhiLuuLo('f')");
  assert.deepEqual(h.events, ['backup']);
});

test('hai biển số nguồn xung đột phải chọn đúng một dòng, sửa biển từng dòng độc lập', async () => {
  const h = lookup({phieu: [{...base, row: 20, bienRaw: '77C22222'}, {...base, row: 21, bienRaw: '77C33333'}]});
  const rows = h.run('lkPhieuRows()');
  assert.notEqual(rows[0]._lkKey, rows[1]._lkKey);
  assert.equal(h.run('lkChosenPhieu().length'), 0);
  h.run("lk.plateOv = {[lkPhieuRows()[0]._lkKey]: '77C44444'}");
  assert.equal(h.run('lkPhieuRows()[1].bien'), '77C33333');
  for (const row of rows) h.lk.sel.phieu[row._lkKey] = true;
  await h.run('lkApplySelection(false)');
  assert.match(h.lk.msg.text, /dòng 20 và 21/);
  assert.deepEqual(h.stages, {});
  assert.deepEqual(h.writes, []);
  const st = Stage.create(h.f);
  const inputs = rows.map(r => ({...r, bienSo: r.bien}));
  assert.throws(() => Stage.mergePlates(st, inputs), /đối chiếu lại/);
  assert.equal(st.cur.pc[0].bienSo, '77C11111');
  h.lk.sel.phieu[rows[1]._lkKey] = false;
  await h.run('lkApplySelection(false)');
  assert.equal(h.stages['o|f']?.cur.pc[0].bienSo, '77C44444', h.lk.msg?.text);
});

test('dòng sai CCCD hoặc lỗi không chiếm khóa phiếu, hai dòng hợp lệ khác dữ liệu được đưa ra đối chiếu', () => {
  const m = {d: {phieu: [{...base, row: 9, lechCccd: true}, {...base, row: 10, issue: 'Sai khối lượng'}, {...base, row: 11}]}, alias: {}};
  const ctx = vm.createContext({HAKBks: Bks, HAKDates: require('../src/dates'), HAKDoiSo: require('../src/doiso'), gs: {m}, db: {}});
  vm.runInContext(src('17-g-hop-dong-hop-thoai') + '\ngsEff=()=>[]; gsLots=()=>[];', ctx);
  const classify = () => Array.from(vm.runInContext('gsRows()', ctx), r => r.st);
  assert.deepEqual(classify(), ['lech', 'issue', 'new']);
  m.d.phieu.push({...base, row: 12, bienRaw: '77C22222'});
  assert.deepEqual(classify(), ['lech', 'issue', 'issue', 'issue']);
  m.d.phieu[3].bienRaw = base.bienRaw;
  assert.deepEqual(classify(), ['lech', 'issue', 'new', 'dup']);
});

test('ZIP giữ hồ sơ lô A và C khi lô B lỗi ở biểu mẫu thứ hai, không chứa thư mục dở dang', async () => {
  const forests = Object.fromEntries(['A', 'B', 'C'].map(id => [id, {id}]));
  const downloads = [], notes = [];
  const ctx = vm.createContext({
    JSZip, docMode: 'day', NAV: {curF: 'ban-dau'}, db: {rs: {o: {id: 'o', forests}}}, slug: String,
    curRec: () => ({info: {ten: 'Chu'}, lot: ctx.NAV.curF}),
    buildFiles: rec => [1, 2].map(i => ({path: 'BM-' + i + '.docx', blocks: rec.lot + i})),
    makeDocx: async x => { if (x === 'B2') throw Error('DOCX lỗi'); ctx.NAV.curF = 'dieu-huong-moi'; return x; },
    docOpts: () => ({}), mucLucDocx: async rec => rec.lot, chuaGanCuaLo: () => false,
    download: blob => { downloads.push(blob); return 'completed'; }, note: s => notes.push(s)
  });
  const exp = src('08-in-ho-so-dot-2');
  vm.runInContext(exp.slice(exp.indexOf('async function luuZipHoSo'), exp.indexOf('window.__tnl')), ctx);
  await vm.runInContext("tnlTinhTrang=(_,f)=>({san:true,ma:f.id}); taiNhieuLo(['o|A','o|B','o|C']);", ctx);
  assert.equal(downloads.length, 1);
  const zip = await JSZip.loadAsync(await downloads[0].arrayBuffer());
  assert.deepEqual(Object.keys(zip.files).filter(name => zip.files[name].dir), ['A_Chu/', 'C_Chu/']);
  assert.equal(await zip.file('C_Chu/BM-2.docx').async('string'), 'C2');
  assert.match(notes[0], /Đã tải hồ sơ 2 lô.*\n.*B \(lỗi tạo hồ sơ: DOCX lỗi\)/);
  assert.equal(ctx.NAV.curF, 'dieu-huong-moi');
});

test('ZIP chờ kết quả lưu và báo hủy hoặc lỗi cho đúng lần tải', async () => {
  const exp = src('08-in-ho-so-dot-2');
  const code = exp.slice(exp.indexOf('async function luuZipHoSo'), exp.indexOf('let tnlDang'));
  const notes = [];
  let result;
  const ctx = vm.createContext({download: () => new Promise(resolve => { result = resolve; }), note: (text, kind) => notes.push({text, kind})});
  vm.runInContext(code, ctx);
  for (const [state, kind, pattern] of [
    ['cancelled', 'warn', /Đã hủy lưu ZIP/], ['interrupted', 'err', /Chưa lưu được ZIP/],
    ['dispatched', 'warn', /Kiểm tra mục tải xuống/], ['completed', null, null]
  ]) {
    notes.length = 0;
    const pending = vm.runInContext("luuZipHoSo({}, 'lo.zip')", ctx);
    assert.deepEqual(notes, []);
    result(state);
    assert.equal(await pending, state === 'completed');
    if (kind) {
      assert.equal(notes[0].kind, kind);
      assert.match(notes[0].text, pattern);
    } else assert.deepEqual(notes, []);
  }
});

test('Sheets không thêm lại giấy đã có và gộp giấy trùng trong một lần nhập', async () => {
  const h = lookup({backup: () => ({ok: true})});
  const d = {loai: 'Giấy chứng nhận QSDĐ', so: 'GCN-01', ngayCap: '01/12/2026'};
  h.f.info.giayTo = [d];
  h.run('target.giay = target.f.info.giayTo');
  const F = h.lk.cand.forests[0];
  F.docs = [{...d, so: '  gcn-01  '}];
  h.lk.sel.docs[0] = true;
  await h.run('lkApplySelection(false)');
  assert.equal(h.f.info.giayTo.length, 1);
  assert.deepEqual(h.events, []);

  F.docs.push({...d, so: 'GCN-02'}, {...d, so: 'gcn-02'});
  h.lk.sel.docs[1] = h.lk.sel.docs[2] = true;
  await h.run('lkApplySelection(false)');
  assert.deepEqual(h.f.info.giayTo.map(g => g.so), ['GCN-01', 'GCN-02']);
  assert.deepEqual(h.events, ['backup', 'write']);
});
