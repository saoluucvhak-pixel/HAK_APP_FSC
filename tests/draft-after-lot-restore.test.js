'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const HAKNhap = require('../src/nhap');
const HAKDelta = require('../src/delta');
const HAKStage = require('../src/stage');
const src = fs.readFileSync(path.join(__dirname, '../ui/app/20-nhap-tu-danh-muc.js'), 'utf8');
const recovery = src.slice(src.indexOf('const NHAP_TAM_KEY'), src.indexOf('/* ========== Tạo lô từ lô cũ'));
const key = 'hakqn.nhapTam.v1';

function session(db, storage, st = HAKNhap.tao(HAKDelta.snapshot(db))) {
  const stages = {}, notes = [], questions = [], badges = new Set();
  const ctx = vm.createContext({
    db, stages, savedSnap: st.snap, HAKStage, HAKDelta, HAKNhap, HB: null, dbInfo: null,
    localStorage: {getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k)},
    loCanSaoLuuSheets: badges, nhapTT: () => st, dbGhi: () => HAKNhap.dbGhi(db, st),
    stDirtyList: () => [...new Set([...Object.keys(stages), ...[...st.loDirty].map(id => 'o|' + id)])],
    setInterval() {}, setTimeout() {}, doiDuLieu() {}, render() {}, persist() {},
    window: {}, confirm: msg => { questions.push(msg); return true; }, note: msg => notes.push(msg), pushNote: msg => notes.push(msg)
  });
  vm.runInContext(recovery, ctx);
  return {stages, st, notes, questions, badges, ctx, run: code => vm.runInContext(code, ctx)};
}

const data = (area, slip) => ({rs: {o: {id: 'o', forests: {
  a: {id: 'a', info: {maRung: 'Lô A', dienTich: area}, pc: [{soPhieu: slip}]},
  b: {id: 'b', info: {maRung: 'Lô B', dienTich: 5}, pc: []}
}}}});

test('bản nháp sót lại sau khi khôi phục lô A không ghi đè diện tích hoặc phiếu cân của A; nháp B vẫn khôi phục', () => {
  const storage = new Map(), before = data(9, 'PHIEU-CU');
  const old = session(before, storage);
  for (const id of ['a', 'b']) {
    const f = before.rs.o.forests[id], k = 'o|' + id;
    old.stages[k] = HAKStage.create(f);
    HAKStage.addRow(old.stages[k], 'dx', {bienSo: '77C00001'});
    old.badges.add(id);
  }
  before.rs.o.forests.a.info.dienTich = 10;
  old.st.loDirty.add('a');
  old.run('nhapTamGhi()');
  const stale = storage.get(key);
  assert.ok(JSON.parse(stale).bases['o|a']);

  const restored = data(20, 'PHIEU-MOI'), reopened = session(restored, storage);
  reopened.run('nhapTamKhoiPhuc()');
  assert.equal(restored.rs.o.forests.a.info.dienTich, 20);
  assert.equal(restored.rs.o.forests.a.pc[0].soPhieu, 'PHIEU-MOI');
  assert.equal(reopened.st.loDirty.has('a'), false);
  assert.equal(reopened.stages['o|a'], undefined);
  assert.equal(reopened.badges.has('a'), false);
  assert.equal(reopened.stages['o|b'].cur.dx[0].bienSo, '77C00001');
  assert.equal(reopened.badges.has('b'), true);
  assert.match(reopened.questions[0], /Lô B/);
  assert.doesNotMatch(reopened.questions[0], /Lô A/);
  assert.equal([...storage].find(([k]) => k.includes('.conflict.'))[1], stale);
  assert.deepEqual(Object.keys(JSON.parse(storage.get(key)).stages), ['o|b']);
});

test('bản nháp cũ thiếu mốc so sánh được giữ riêng và không đi vào lô hiện tại', () => {
  const legacy = JSON.stringify({lots: {'o|a': data(9, 'CU').rs.o.forests.a}, stages: {}});
  const storage = new Map([[key, legacy]]), db = data(20, 'MOI'), reopened = session(db, storage);
  reopened.run('nhapTamKhoiPhuc()');
  assert.equal(db.rs.o.forests.a.info.dienTich, 20);
  assert.deepEqual(reopened.questions, []);
  assert.equal(storage.has(key), false);
  assert.equal([...storage.values()][0], legacy);
});

test('gián đoạn khi đang hỏi mở bản nháp B: giữ bản tự lưu để lần sau khôi phục B', () => {
  const storage = new Map(), old = data(9, 'CU'), active = session(old, storage);
  for (const id of ['a', 'b']) {
    active.st.loDirty.add(id);
    old.rs.o.forests[id].info.dienTich++;
  }
  active.run('nhapTamGhi()');
  const original = storage.get(key);
  const interrupted = session(data(20, 'MOI'), storage);
  interrupted.ctx.confirm = () => {
    assert.equal(storage.get(key), original);
    assert.ok([...storage.keys()].some(k => k.includes('.conflict.')));
    throw Error('mô phỏng tiến trình dừng khi đang hỏi');
  };
  assert.throws(() => interrupted.run('nhapTamKhoiPhuc()'), /tiến trình dừng/);
  const db = data(20, 'MOI'), next = session(db, storage);
  next.run('nhapTamKhoiPhuc()');
  assert.match(next.questions[0], /Lô B/);
  assert.doesNotMatch(next.questions[0], /Lô A/);
  assert.equal(db.rs.o.forests.a.info.dienTich, 20);
  assert.equal(db.rs.o.forests.b.info.dienTich, 6);
  assert.deepEqual(Object.keys(JSON.parse(storage.get(key)).lots), ['o|b']);
});
