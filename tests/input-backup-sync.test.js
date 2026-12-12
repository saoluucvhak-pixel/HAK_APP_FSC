'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const HAKStage = require('../src/stage');
const {afterAutoBackup} = require('../src/ipc/after-auto-backup');
const {Store} = require('../src/store');

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return {promise, resolve, reject};
};

function ipcFixture(t) {
  const trace = [], handlers = new Map();
  const load = Module._load;
  const mock = t.mock.method(Module, '_load', function (request, ...args) {
    if (request === 'electron') return {app: {getPath: () => ''}, dialog: {}};
    return load.call(this, request, ...args);
  });
  const ipc = {handle: (name, handler) => handlers.set(name, handler), on: () => {}};
  const chinh = {
    sessionUnlocked: () => true, licenseOk: () => true, afterReloc: fn => fn, checkModel: () => {},
    wrap: fn => () => ({ok: true, ...fn()}), auditKhoa: r => r,
    store: {
      snapshotFile: tag => { trace.push(['snapshot', tag]); return 'backup.sqlite'; },
      xoaChuRong: id => { trace.push(['owner', id]); },
      xoaLoRung: (oid, fid) => { trace.push(['lot', oid, fid]); },
      save: db => { trace.push(['save', db]); },
      saveDelta: delta => { trace.push(['delta', delta]); }
    }
  };
  try {
    require('../src/ipc/backup-ipc')(chinh, ipc);
    require('../src/ipc/data-ipc')(chinh, ipc);
  } finally {
    mock.mock.restore();
  }
  return {chinh, call: (name, ...args) => handlers.get(name)({}, ...args), trace};
}

test('Sheets snapshot, deletes and both saves wait for the current auto-backup queue', async t => {
  const {chinh, call, trace} = ipcFixture(t);
  const first = deferred(), tail = deferred();
  chinh.autoBkP = first.promise;
  const editOnly = {rev: 2, upF: {f: {}}};
  assert.equal((await call('db:saveDelta', editOnly)).ok, true);
  assert.deepEqual(trace.splice(0), [['delta', editOnly]]);
  const deletion = {rev: 3, delF: ['1']};
  const changes = [
    call('bk:truocSheets'), call('owners:remove', 'A'), call('lot:remove', 'A', '1'),
    call('db:save', {rs: {}}), call('db:saveDelta', deletion)
  ];
  assert.deepEqual(trace, []);
  chinh.autoBkP = tail.promise;
  first.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(trace, []);
  chinh.autoBkP = null;
  tail.resolve();
  assert.ok((await Promise.all(changes)).every(r => r.ok));
  assert.deepEqual(trace, [
    ['snapshot', 'truoc-cap-nhat-sheets'], ['owner', 'A'], ['lot', 'A', '1'],
    ['save', {rs: {}}], ['delta', deletion]
  ]);
});

test('auto-backup wait has a deadline and rejects a changed session without writing', async t => {
  const {chinh, trace} = ipcFixture(t);
  const run = afterAutoBackup(chinh, () => trace.push('write'), 10);
  chinh.autoBkP = deferred().promise;
  assert.equal((await run()).code, 'BACKUP_BUSY');
  const next = deferred();
  chinh.autoBkP = next.promise;
  const waiting = run();
  chinh.localAccount = {};
  next.resolve();
  assert.equal((await waiting).code, 'ACCOUNT_LOCKED');
  assert.deepEqual(trace, []);
});

test('SQLite Store sets busy_timeout to 10000 milliseconds', () => {
  const store = new Store(':memory:');
  try { assert.equal(store.db.pragma('busy_timeout', {simple: true}), 10000); }
  finally { store.close(); }
});

function rendererFixture(forest) {
  const listeners = {}, elements = {forestHint: {}, dmNote: {}, tgDmNote: {}}, events = [], messages = [], loDirty = new Set();
  const stage = HAKStage.create(forest);
  let yes = true, confirmations = 0, renders = 0;
  const context = vm.createContext({
    HB: null, pendingNotice: null, HAKStage, HAKDates: {parse: key => ({key}), format: p => p.key, isValid: Boolean},
    HAKDinhMuc: {keoPick: () => ({}), tgPick: () => ({}), soNgay: () => 3, ngayKetThuc: () => '04/02/2026'},
    document: {
      documentElement: {dataset: {}},
      addEventListener: (kind, fn) => (listeners[kind] ??= []).push(fn),
      getElementById: id => elements[id] || (['sideQ', 'sideSf', 'sideSfXoa'].includes(id) ? {addEventListener() {}} : null)
    },
    FormData: class { constructor(form) { this.form = form; } get(name) { return this.form.elements[name]?.value ?? ''; } },
    Event: class { constructor(type, options) { this.type = type; this.bubbles = options.bubbles; } },
    displayInputDate: String, readInputDate: String, readInputNumber: x => x === '' ? null : Number(x),
    trim: x => String(x ?? '').trim(), toDec: () => null, db: {},
    curForest: () => forest, loKhoa: () => false, stSaving: false, fInfo: f => f.info, forestErrors: () => [],
    saveDoi() {}, saveHd() {}, saveHdVb() {},
    HAKModel: {DOI_INFO: []}, ghiDoi: () => {}, nDoiOf: () => 1, ngayHaEff: () => ({v: 1}), haDoi: () => 3,
    soDoiNote: () => '', tgDuKienHtml: () => '', normCccd: x => x, bienKey: HAKStage.bienKey,
    persistLo: () => { if (!vm.runInContext('nhapKhung ? (nhapKhung.can = true) : false', context)) loDirty.add(forest.id); },
    luuLo: async () => { events.push('save'); return {ok: true}; },
    stGet: () => stage, ST_LABEL: {nc: 'nhân công', pc: 'phiếu cân', dx: 'xe'},
    note: msg => messages.push(msg), pushNote: msg => messages.push(msg),
    render: () => { renders++; }, doiDuLieu: () => {}, nhapTamGhi: () => {},
    confirm: () => { confirmations++; return yes; }
  });
  vm.runInContext('let nhapKhung = null, stErrList, loSaveIssue;', context);
  for (const name of ['14-thao-tac', '18-su-kien']) {
    const file = path.join(__dirname, '../ui/app', name + '.js');
    vm.runInContext(fs.readFileSync(file, 'utf8'), context, {filename: file});
  }
  renders = 0;
  // Use the delegated app handler and the actual form change/submit handler.
  const click = (act, kind, extra = {}) => {
    const el = {dataset: {act, kind}, ...extra};
    return listeners.click[0]({target: {closest: key => key === '[data-act]' ? el : null}});
  };
  const dispatch = (input, event) => {
    assert.equal(event.bubbles, true);
    events.push(event.type);
    if (event.type === 'change') listeners.change[0]({target: input});
  };
  return {elements, events, messages, loDirty, stage, click, dispatch, listeners,
    decline: () => { yes = false; }, accept: () => { yes = true; },
    stats: () => ({confirmations, renders})};
}

test('forestFill dispatches input then change, updates the lot draft and leaves form submit available', async () => {
  const forest = {id: 'f', info: {maRung: 'R1'}, pc: [{ngay: '01/02/2026'}, {ngay: '03/02/2026'}]};
  const fx = rendererFixture(forest);
  const form = {id: 'forestForm', elements: {}, querySelector: () => null, requestSubmit() {
    fx.listeners.submit[0]({target: this, preventDefault() {}});
  }};
  for (const [name, value] of Object.entries({maRung: 'R1', tuNgay: '', denNgay: '', dinhMucTanHa: '70', dinhMucNgayHa: '8', soDoi: '3'})) {
    const input = form.elements[name] = {name, value, form};
    input.dispatchEvent = e => fx.dispatch(input, e);
  }
  fx.elements.forestForm = form;
  for (const [action, prop, expected] of [
    ['fillTu', 'tuNgay', '01/02/2026'], ['fillDen', 'denNgay', '03/02/2026'],
    ['fillDenDk', 'denNgay', '04/02/2026'], ['dmDefault', 'dinhMucTanHa', null],
    ['tgDefault', 'dinhMucNgayHa', null], ['soDoiAuto', 'soDoi', undefined]
  ]) {
    fx.events.length = 0;
    await fx.click(action);
    assert.deepEqual(fx.events, ['input', 'change'], action);
    assert.equal(forest.info[prop], expected, action);
  }
  assert.ok(fx.loDirty.has('f'));
  form.requestSubmit();
  assert.equal(fx.events.at(-1), 'save');
});

test('delGiay updates the lot draft immediately without submitting SQLite', async () => {
  const forest = {id: 'f', info: {giayTo: [{loai: 'Biên bản'}]}};
  const fx = rendererFixture(forest);
  const rows = [];
  const row = {remove() { rows.splice(0, 1); }};
  rows.push(row);
  const form = {querySelectorAll: () => rows, querySelector: () => null};
  await fx.click('delGiay', undefined, {closest: key => key === '#giayForm' ? form : row});
  assert.equal(forest.info.giayTo.length, 0);
  assert.ok(fx.loDirty.has('f'));
  assert.deepEqual(fx.events, []);
});

test('clear protects linked vehicles, confirms changes, and keeps the saved rows available for undo', async () => {
  const forest = {id: 'f', dx: [{id: 'xr1', bienSo: '92C-12345'}], pc: [{soPhieu: 'P1', xeRowId: 'xr1'}]};
  const fx = rendererFixture(forest);
  await fx.click('clear', 'dx');
  assert.match(fx.messages.at(-1), /phiếu cân liên kết/);
  assert.equal(fx.stage.cur.dx.length, 1);
  fx.decline();
  await fx.click('clear', 'pc');
  assert.equal(fx.stage.cur.pc.length, 1);
  fx.accept();
  await fx.click('clear', 'pc');
  await fx.click('clear', 'dx');
  assert.equal(fx.stats().renders, 2);
  assert.equal(fx.stats().confirmations, 3);
  assert.equal(forest.dx.length, 1);
  assert.equal(forest.pc.length, 1);
  assert.equal(HAKStage.commit(fx.stage).lists.dx.length, 0);
  assert.equal(HAKStage.commit(fx.stage).lists.pc.length, 0);
  for (const kind of ['dx', 'pc']) assert.ok(HAKStage.restoreRow(fx.stage, kind, fx.stage.base[kind][0]._id));
  assert.equal(HAKStage.dirty(fx.stage), false);
});
