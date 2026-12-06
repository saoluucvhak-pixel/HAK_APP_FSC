'use strict';
/* Sao lưu toàn bộ (JSON + SQLite) và ghi file sao lưu lô an toàn (src/backup.js), kể cả lỗi giả lập: hết dung lượng, mất kết nối giữa chừng. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const {Store} = require('../src/store');
const B = require('../src/backup');
const DM = require('../src/datamove');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-bk-'));
const data = () => ({v: 2, rs: {o1: {id: 'o1', info: {ma: 'A', ten: 'X', cccd: '049000000001'}, forests: {f1: {id: 'f1', info: {maRung: 'R1', tenRung: 'R'}, nc: [], dx: [], pc: [], exp: {}}}}}});
const store = () => { const d = tmp(), s = new Store(path.join(d, 'a.sqlite')); s.save(data()); return s; };
const NOW = new Date(2026, 10, 13, 9, 30, 15, 123);
const files = d => fs.readdirSync(d).sort();
const ioWith = over => ({...fs, writeFileSync: fs.writeFileSync, readFileSync: fs.readFileSync, renameSync: fs.renameSync, unlinkSync: fs.unlinkSync, existsSync: fs.existsSync, ...over});

test('sao lưu thành công: cả JSON và SQLite qua kiểm tra, không còn file tạm', async () => {
  const s = store(), out = tmp();
  const r = await B.backupAll({db: s.db, data: s.load(), outDir: out, dbBytes: 1000, now: () => NOW});
  try {
    assert.strictEqual(r.ok, true, r.message); assert.ok(r.json.ok && r.sqlite.ok);
    assert.deepStrictEqual(files(out).map(f => path.extname(f)), ['.json', '.sqlite']);
    assert.strictEqual(DM.inspect(r.sqlite.file).ok, true); assert.ok(JSON.parse(fs.readFileSync(r.json.file, 'utf8')).rs.o1);
  } finally { s.close(); }
});

test('bấm hai lần liên tiếp (cùng một thời điểm): không ghi đè, lần hai có hậu tố _2', async () => {
  const s = store(), out = tmp();
  try {
    const a = await B.backupAll({db: s.db, data: s.load(), outDir: out, now: () => NOW});
    const before = fs.readFileSync(a.json.file, 'utf8');
    s.save({v: 2, rs: {}});   // dữ liệu đổi giữa hai lần bấm
    const b = await B.backupAll({db: s.db, data: s.load(), outDir: out, now: () => NOW});
    assert.ok(a.ok && b.ok); assert.notStrictEqual(a.json.file, b.json.file); assert.ok(/_2\.json$/.test(b.json.file));
    assert.strictEqual(fs.readFileSync(a.json.file, 'utf8'), before, 'bản đầu không bị ghi đè');
    assert.strictEqual(DM.inspect(a.sqlite.file).counts.owners, 1); assert.strictEqual(DM.inspect(b.sqlite.file).counts.owners, 0);
    assert.strictEqual(files(out).filter(n => /\.(json|sqlite)$/.test(n)).length, 4);
  } finally { s.close(); }
});

test('hết dung lượng khi ghi JSON: SQLite vẫn dùng được và được báo rõ; ok=false (không cập nhật mốc); không còn file tạm', async () => {
  const s = store(), out = tmp();
  try {
    const io = ioWith({writeFileSync: (f, t) => { if (/\.json\.tmp/.test(f)) { fs.writeFileSync(f, String(t).slice(0, 20)); throw Object.assign(new Error('no space'), {code: 'ENOSPC'}); } return fs.writeFileSync(f, t); }});
    const r = await B.backupAll({db: s.db, data: s.load(), outDir: out, now: () => NOW, io});
    assert.strictEqual(r.ok, false); assert.strictEqual(r.json.ok, false); assert.strictEqual(r.sqlite.ok, true);
    assert.ok(/hết dung lượng/.test(r.json.error), r.json.error); assert.ok(/File dùng được: SQLite/.test(r.message), r.message);
    assert.deepStrictEqual(files(out).map(f => path.extname(f)), ['.sqlite']);
  } finally { s.close(); }
});

test('lỗi khi sao lưu SQLite (mất kết nối giữa chừng): JSON dùng được; file tạm SQLite và phần phụ bị dọn', async () => {
  const s = store(), out = tmp();
  try {
    const r = await B.backupAll({db: s.db, data: s.load(), outDir: out, now: () => NOW, hooks: {afterSqliteCopy: f => { fs.writeFileSync(f + '-wal', 'x'); throw Object.assign(new Error('mất kết nối'), {code: 'EIO'}); }}});
    assert.strictEqual(r.ok, false); assert.strictEqual(r.json.ok, true); assert.strictEqual(r.sqlite.ok, false);
    assert.ok(/mất kết nối ổ/.test(r.sqlite.error), r.sqlite.error); assert.ok(/File dùng được: JSON/.test(r.message));
    assert.deepStrictEqual(files(out).map(f => path.extname(f)), ['.json']);
  } finally { s.close(); }
});

test('ghi dở JSON rồi mất kết nối: file tạm bị xóa, không để lại file JSON hỏng', async () => {
  const s = store(), out = tmp();
  try {
    const io = ioWith({renameSync: (a, b) => { if (/\.json/.test(b)) throw Object.assign(new Error('đĩa bị rút'), {code: 'EIO'}); return fs.renameSync(a, b); }});
    const r = await B.backupAll({db: s.db, data: s.load(), outDir: out, now: () => NOW, io});
    assert.strictEqual(r.json.ok, false); assert.strictEqual(r.ok, false);
    assert.ok(!files(out).some(f => /\.json/.test(f)), files(out).join(','));
  } finally { s.close(); }
});

test('không đủ chỗ cho SQLite: JSON vẫn được tạo và kiểm tra', async () => {
  const s = store(), out = tmp();
  try {
    const r = await B.backupAll({db: s.db, data: s.load(), outDir: out, dbBytes: 50 * 1048576, now: () => NOW, hooks: {freeBytes: 10 * 1048576}});
    assert.strictEqual(r.ok, false); assert.match(r.sqlite.error, /không đủ chỗ trống/);
    assert.ok(r.json.ok);
    assert.deepStrictEqual(files(out).map(f => path.extname(f)), ['.json']);
  } finally { s.close(); }
});

test('lỗi một thư mục sao lưu: định dạng còn lại vẫn được ghi', async () => {
  const s = store(), out = tmp(), blocked = path.join(out, 'tep-chan');
  fs.writeFileSync(blocked, '');
  try {
    for (const kind of ['json', 'sqlite']) {
      const r = await B.backupAll({db: s.db, data: s.load(), createDirs: true,
        outDir: kind === 'sqlite' ? blocked : out, outDirJson: kind === 'json' ? blocked : out});
      assert.equal(r.ok, false);
      assert.equal(r[kind].ok, false);
      assert.match(r[kind].error, /không dùng được/);
      assert.ok(r[kind === 'json' ? 'sqlite' : 'json'].ok, r.message);
    }
  } finally { s.close(); }
});

test('không đọc được dữ liệu để xuất JSON: SQLite vẫn được sao lưu', async () => {
  const s = store();
  try {
    const r = await B.backupAll({db: s.db, outDir: tmp(), data: () => { throw new Error('Lỗi đọc dữ liệu JSON'); }});
    assert.match(r.json.error, /Lỗi đọc dữ liệu JSON/);
    assert.ok(r.sqlite.ok, r.message);
  } finally { s.close(); }
});

test('ghi file sao lưu lô: qua tên tạm, đọc lại kiểm tra; tên tự chọn không ghi đè bản có sẵn', () => {
  const out = tmp(), f = path.join(out, 'HAKQN_LoRung_R1.json');
  const a = B.saveLotFile({file: f, text: '{"a":1}', unique: true}), b = B.saveLotFile({file: f, text: '{"a":2}', unique: true});
  assert.notStrictEqual(a, b); assert.strictEqual(fs.readFileSync(a, 'utf8'), '{"a":1}'); assert.ok(/_2\.json$/.test(b));
  assert.throws(() => B.saveLotFile({file: path.join(out, 'x.json'), text: '{}', verify: () => { throw new Error('gói lô sai mã kiểm tra'); }}), /gói lô sai/);
  assert.ok(!files(out).some(n => /x\.json/.test(n)), 'không để lại file hỏng hoặc file tạm');
  assert.throws(() => B.saveLotFile({file: path.join(out, 'y.json'), text: '{}', io: ioWith({renameSync: () => { throw Object.assign(new Error('x'), {code: 'ENOSPC'}); }})}), /hết dung lượng/);
  assert.ok(!files(out).some(n => /y\.json/.test(n)));
});

test('Lô 6 (T-08): dữ liệu thay đổi giữa chừng khi đang sao lưu — JSON và SQLite vẫn đồng bộ, không báo lỗi lệch đếm', async () => {
  const s = store(), out = tmp();
  try {
    const dataBefore = s.load();
    const r = await B.backupAll({
      db: s.db,
      data: dataBefore,
      outDir: out,
      now: () => NOW,
      hooks: {
        afterSqliteCopy: () => {
          const next = s.load();
          next.rs.o2 = {id: 'o2', info: {ma: 'B', ten: 'Y', cccd: '049000000002'}, forests: {}};
          s.save(next);
        }
      }
    });
    assert.strictEqual(r.ok, true, r.message);
    assert.strictEqual(r.sqlite.ok, true);
    assert.strictEqual(r.json.ok, true);
    const sqlCounts = DM.inspect(r.sqlite.file).counts;
    const jsonData = JSON.parse(fs.readFileSync(r.json.file, 'utf8'));
    assert.strictEqual(Object.keys(jsonData.rs || {}).length, sqlCounts.owners);
  } finally { s.close(); }
});

test('đích sao lưu chặn SQLite đang mở sau khi thêm đuôi và qua đường dẫn khác', () => {
  const dir = tmp(), live = path.join(dir, 'active.sqlite'), alias = path.join(dir, 'alias.sqlite');
  try {
    fs.writeFileSync(live, 'giả lập');
    let hasLink = false;
    try { fs.linkSync(live, alias); hasLink = true; } catch {}
    const targets = [live, path.join(dir, 'active')];
    if (hasLink) targets.push(alias);
    for (const target of targets) {
      assert.throws(() => B.backupDestination(target, live), /cơ sở dữ liệu đang mở/);
    }
    assert.equal(B.backupDestination(path.join(dir, 'backup'), live), path.join(dir, 'backup.sqlite'));
    assert.equal(B.backupDestination(path.join(dir, 'backup.json'), live), path.join(dir, 'backup.json'));
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('bound manual backup carries verified manifests and rejects tampering',async()=>{
  const CT=require('../src/congtygp'), M=require('../src/backup-manifest'), K=require('../src/khosaoluu'), s=store(), out=tmp();
  try {
    CT.ganVaoStore(s,CT.docCauHinh({TenCty:'Test company',DiaChi:'Test address',MST:'0401234567'}));
    const r=await B.backupAll({db:s.db,data:s.load(),outDir:out,now:()=>NOW});
    assert.ok(r.ok,r.message); assert.strictEqual(r.manifests.length,2);
    const binding=CT.docTuDb(s.db), doc=M.verify(r.sqlite.file,binding);
    assert.strictEqual(doc.databaseId,binding.databaseId);
    assert.strictEqual(doc.backupFormatVersion,2);
    assert.strictEqual(doc.scope,'business');
    assert.strictEqual(doc.origin,'manual');
    const meta=M.sidecar(r.sqlite.file);
    const {scope,origin,...v1}=doc;
    fs.writeFileSync(meta,JSON.stringify({...v1,backupFormatVersion:1}));
    assert.strictEqual(M.verify(r.sqlite.file,binding).backupFormatVersion,1);
    fs.writeFileSync(meta,JSON.stringify({...doc,schemaVersion:doc.schemaVersion-1}));
    assert.throws(()=>K.docBanSqlite(r.sqlite.file),/Schema/);
    for(const delta of [{scope:'credentials'},{productId:'other-app'},{origin:'unknown'}]) {
      fs.writeFileSync(meta,JSON.stringify({...doc,...delta}));
      assert.throws(()=>M.verify(r.sqlite.file,binding));
    }
    assert.strictEqual(M.verify(r.json.file,binding).backupFormatVersion,2);
    fs.appendFileSync(r.json.file,' '); assert.strictEqual(K.kiemTra(r.json.file).ok,false);
  } finally {s.close();fs.rmSync(out,{recursive:true,force:true});}
});
test('manual backup synchronizes same-count changes from SQLite snapshot',async()=>{
  const s=store(), out=tmp();
  try {
    const before=s.load();const next=s.load();next.rs.o1.info.ten='Changed';
    const r=await B.backupAll({db:s.db,data:before,outDir:out,hooks:{beforeSqlite:()=>s.save(next)}});
    assert.ok(r.ok,r.message);assert.strictEqual(JSON.parse(fs.readFileSync(r.json.file,'utf8')).rs.o1.info.ten,'Changed');
  } finally {s.close();fs.rmSync(out,{recursive:true,force:true});}
});
