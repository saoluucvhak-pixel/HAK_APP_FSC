'use strict';
/* TC-26 — dữ liệu LEGACY và migration: cấu hình tra cứu (lk:sheetUrl, lk:tabmap) của CSDL bản cũ (v1.0.0 schema 2, v1.4 schema 3)
 * được giữ nguyên khi Store nâng schema lên bản hiện tại, chỉ thuộc đúng CSDL đó; công ty tạo sau không thừa hưởng; đổi ở một công ty không lan sang công ty kia. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');
const {Store, SCHEMA_VERSION} = require('../src/store');
const {Lookup} = require('../src/lookup');

const URL_CU = 'https://docs.google.com/spreadsheets/d/LEGACY123/edit';
const TABMAP_CU = {'excel:tra-cuu-cu.xlsx': {HoSoKeo: 'Keo 2025', HoSoRung: 'Rung', ToaDoRung: 'ToaDo'}};

for (const [ten, fx, verCu] of [['v1.0.0', 'hakqn_v1_0_0.sqlite', 2], ['v1.4', 'hakqn_v1_4.sqlite', 3]]) {
  test('TC-26 legacy ' + ten + ' (schema ' + verCu + '): sheetUrl/tabmap cũ còn nguyên sau nâng schema, chỉ ở CSDL đó; công ty mới không thừa hưởng; A↔B độc lập sau khởi động lại', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc26-legacy-')); t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const fA = path.join(dir, 'A.sqlite'), fB = path.join(dir, 'B.sqlite');
    fs.copyFileSync(path.join(__dirname, 'fixtures', fx), fA);
    { // bản cũ đã lưu cấu hình tra cứu (đúng định dạng của Lookup.setMeta: khóa lk:*, giá trị JSON)
      const d = new Database(fA);
      assert.equal(d.pragma('user_version', {simple: true}), verCu);
      const up = d.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
      up.run('lk:sheetUrl', JSON.stringify(URL_CU)); up.run('lk:tabmap', JSON.stringify(TABMAP_CU));
      d.close();
    }
    let A = new Store(fA);                                 // nâng schema bản cũ -> hiện tại
    assert.equal(A.db.pragma('user_version', {simple: true}), SCHEMA_VERSION);
    let LA = new Lookup(A);
    assert.equal(LA.getMeta('sheetUrl'), URL_CU);
    assert.deepEqual(LA.getMeta('tabmap'), TABMAP_CU);

    let B = new Store(fB), LB = new Lookup(B);           // công ty tạo sau trên cùng máy
    assert.equal(LB.getMeta('sheetUrl'), null, 'công ty mới không thừa hưởng sheetUrl của dữ liệu cũ');
    assert.equal(LB.getMeta('tabmap'), null);
    LB.setMeta('sheetUrl', 'https://docs.google.com/spreadsheets/d/BBB/edit'); LB.setMeta('tabmap', {'excel:b.xlsx': {HoSoKeo: 'B'}});
    assert.equal(LA.getMeta('sheetUrl'), URL_CU); assert.deepEqual(LA.getMeta('tabmap'), TABMAP_CU);
    A.close(); B.close();
    const bytesA = fs.readFileSync(fA);

    // khởi động lại, mở B rồi đổi B lần nữa: tệp A (đang đóng) không đổi byte
    B = new Store(fB); LB = new Lookup(B); LB.setMeta('sheetUrl', 'https://docs.google.com/spreadsheets/d/BBB2/edit'); B.close();
    assert.deepEqual(fs.readFileSync(fA), bytesA);
    A = new Store(fA); LA = new Lookup(A);
    assert.equal(LA.getMeta('sheetUrl'), URL_CU); assert.deepEqual(LA.getMeta('tabmap'), TABMAP_CU);
    A.close();
    B = new Store(fB); LB = new Lookup(B);
    assert.equal(LB.getMeta('sheetUrl'), 'https://docs.google.com/spreadsheets/d/BBB2/edit');
    assert.deepEqual(LB.getMeta('tabmap'), {'excel:b.xlsx': {HoSoKeo: 'B'}});
    B.close();
  });
}
