'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const Database = require('better-sqlite3');
const {Store} = require('../src/store');
const AB = require('../src/autobackup');
const CT = require('../src/congtygp');
const bind = s => CT.ganVaoStore(s,CT.docCauHinh({TenCty:'Test company',DiaChi:'Test address',MST:'0401234567'}));
const {docBanSqlite} = require('../src/khosaoluu');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-ab-'));
const withData = f => { const s = new Store(f); s.save({v: 2, rs: {o1: {id: 'o1', info: {ten: 'CHỦ A', cccd: '049000000001'}, forests: {f1: {id: 'f1', info: {maRung: 'R1'}, nc: [], dx: [], pc: [{soPhieu: 'P1', kl: 10}]}}}}}); return s; };
const day = (y, m, d) => () => new Date(y, m - 1, d, 8, 0, 0);
const names = dir => fs.readdirSync(dir).filter(n => !n.startsWith('.')).sort();

test('tự sao lưu: mỗi ngày một bản, đọc lại đủ dữ liệu (kể cả giao dịch còn trong WAL), không để file tạm', async () => {
  const d = tmp(), bk = path.join(d, 'bk'), s = withData(path.join(d, 'a.sqlite'));
  const r = await AB.daily(s, {dir: bk, now: day(2026, 11, 14)});
  assert.ok(r.ok && !r.skipped, JSON.stringify(r));
  assert.strictEqual(path.basename(r.file), 'tu-dong-2026-11-14.sqlite');
  assert.strictEqual(docBanSqlite(r.file).data.rs.o1.forests.f1.pc[0].soPhieu, 'P1');
  const r2 = await AB.daily(s, {dir: bk, now: day(2026, 11, 14)});
  assert.ok(r2.ok && r2.skipped && r2.reason === 'today');
  assert.deepStrictEqual(names(bk), ['tu-dong-2026-11-14.sqlite']);
  s.close();
});

test('tự sao lưu: xoay vòng chỉ giữ N bản gần nhất, không xóa bản sao lưu loại khác', async () => {
  const d = tmp(), bk = path.join(d, 'bk'), s = withData(path.join(d, 'a.sqlite'));
  bind(s);
  fs.mkdirSync(bk); ['truoc-nang-cap-v2-len-v3-x.sqlite', 'hakqn-sao-luu-2026.json', 'tu-dong-ghi-chu.txt'].forEach(n => fs.writeFileSync(path.join(bk, n), 'x'));
  for (let i = 1; i <= 10; i++) await AB.daily(s, {dir: bk, keep: 3, now: day(2026, 11, i)});
  assert.deepStrictEqual(AB.list(bk).map(b => b.day), ['2026-11-10', '2026-11-09', '2026-11-08']);
  for (const n of ['truoc-nang-cap-v2-len-v3-x.sqlite', 'hakqn-sao-luu-2026.json', 'tu-dong-ghi-chu.txt']) assert.ok(fs.existsSync(path.join(bk, n)), n);
  s.close();
});

test('tự sao lưu: bỏ qua cơ sở dữ liệu trống và bộ nhớ; lỗi ghi không ném, không để file dở', async () => {
  const d = tmp(), bk = path.join(d, 'bk');
  const e = new Store(path.join(d, 'trong.sqlite'));
  assert.strictEqual((await AB.daily(e, {dir: bk, now: day(2026, 1, 1)})).reason, 'empty'); e.close();
  assert.strictEqual((await AB.daily(new Store(':memory:'), {dir: bk})).reason, 'memory');
  const s = withData(path.join(d, 'a.sqlite'));
  fs.writeFileSync(path.join(d, 'la-file'), 'x');                      // "thư mục" sao lưu thực ra là một file: không tạo được
  const r = await AB.daily(s, {dir: path.join(d, 'la-file'), now: day(2026, 1, 2)});
  assert.ok(!r.ok && r.error);
  assert.deepStrictEqual(fs.readdirSync(d).filter(n => /\.tmp-/.test(n)), []);
  s.close();
});

test('tự sao lưu: ngày theo giờ máy (không theo UTC)', () => {
  assert.strictEqual(AB.dayOf(new Date(2026, 0, 1, 0, 30)), '2026-01-01');
  assert.strictEqual(AB.dayOf(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('thư mục sao lưu thứ hai: chép bản tự động sang, chỉ giữ N bản, đọc lại đủ dữ liệu; thư mục không tạo được thì báo lỗi, không ném', async () => {
  const d = tmp(), bk = path.join(d, 'bk'), b2 = path.join(d, 'usb', 'hak'), s = withData(path.join(d, 'a.sqlite'));
  bind(s);
  for (const dd of [12, 13, 14]) { const r = await AB.daily(s, {dir: bk, now: day(2026, 11, dd)}); const c = AB.copyTo(r.file, b2, 2); assert.ok(c.ok && c.file, JSON.stringify(c)); }
  assert.deepStrictEqual(AB.list(b2).map(b=>b.name).sort(), ['tu-dong-2026-11-13.sqlite', 'tu-dong-2026-11-14.sqlite'], 'giữ 2 bản gần nhất ở thư mục thứ hai');
  const back = new Store(path.join(b2, 'tu-dong-2026-11-14.sqlite')); assert.strictEqual(back.load().rs.o1.forests.f1.pc[0].soPhieu, 'P1'); back.close();
  assert.deepStrictEqual(AB.list(bk).length, 3, 'thư mục chính không bị đụng');
  fs.writeFileSync(path.join(d, 'chan'), 'x'); const bad = AB.copyTo(path.join(bk, 'tu-dong-2026-11-14.sqlite'), path.join(d, 'chan', 'con'), 2);
  assert.strictEqual(bad.ok, false); assert.ok(bad.error);
  assert.deepStrictEqual(AB.copyTo('', b2, 2), {ok: true, skipped: true}); s.close();
});

test('Lô 6 (T-10): cleanStaleTmp xóa file .tmp-<pid> quá 1 ngày, giữ file mới và file chính', () => {
  const d = tmp();
  const oldTmp = path.join(d, 'tu-dong-2026-11-10.sqlite.tmp-1234');
  const newTmp = path.join(d, 'tu-dong-2026-11-14.sqlite.tmp-5678');
  const keepFile = path.join(d, 'tu-dong-2026-11-14.sqlite');
  fs.writeFileSync(oldTmp, 'x');
  fs.writeFileSync(newTmp, 'x');
  fs.writeFileSync(keepFile, 'x');
  const twoDaysAgo = new Date(Date.now() - 2 * 86400000);
  fs.utimesSync(oldTmp, twoDaysAgo, twoDaysAgo);
  const removed = AB.cleanStaleTmp(d);
  assert.strictEqual(removed, 1);
  assert.ok(!fs.existsSync(oldTmp));
  assert.ok(fs.existsSync(newTmp));
  assert.ok(fs.existsSync(keepFile));
});

test('bound automatic backup publishes manifest, preserves it on second drive and refreshes safely',async()=>{
  const CT=require('../src/congtygp'), M=require('../src/backup-manifest'),d=tmp(),s=withData(path.join(d,'a.sqlite')),bk=path.join(d,'bk'),b2=path.join(d,'b2');
  try {
    CT.ganVaoStore(s,CT.docCauHinh({TenCty:'Test company',DiaChi:'Test address',MST:'0401234567'}));
    const opts={dir:bk,now:day(2026,11,14)}, binding=CT.docTuDb(s.db);
    const first=await AB.daily(s,opts);assert.ok(first.ok,first.error);assert.ok(M.verify(first.file,binding));
    const copy=AB.copyTo(first.file,b2,2);assert.ok(copy.ok,copy.error);assert.ok(M.verify(copy.file,binding));
    const next=s.load();next.rs.o1.info.ten='Updated';s.save(next);
    const refreshed=await AB.daily(s,{...opts,refresh:true});assert.ok(refreshed.ok,refreshed.error);assert.ok(M.verify(refreshed.file,binding));
    fs.appendFileSync(refreshed.file,'tamper');assert.strictEqual((await AB.daily(s,opts)).ok,false);
  }finally{s.close();fs.rmSync(d,{recursive:true,force:true});}
});

test('retention keeps legacy and other databases in the same folder',async t=>{
  const d=tmp(),bk=path.join(d,'bk'),a=withData(path.join(d,'a.sqlite')),b=withData(path.join(d,'b.sqlite'));
  t.after(()=>{a.close();b.close();fs.rmSync(d,{recursive:true,force:true});});
  bind(a);bind(b);
  const old=await AB.daily(a,{dir:bk,now:day(2026,11,12)});
  const other=await AB.daily(b,{dir:bk,now:day(2026,11,13)});
  assert.ok(old.ok&&other.ok);
  const legacy=path.join(bk,'tu-dong-2026-11-11.sqlite');
  fs.copyFileSync(old.file,legacy);
  const newest=await AB.daily(a,{dir:bk,keep:1,now:day(2026,11,14)});
  assert.deepStrictEqual(newest.removed,[path.basename(old.file)]);
  assert.ok(fs.existsSync(other.file)&&fs.existsSync(legacy));
});
