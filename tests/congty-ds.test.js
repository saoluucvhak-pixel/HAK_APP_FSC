'use strict';
/* Danh sách công ty trên máy (src/congty-ds.js): companies.json, chống trùng MST/thư mục. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const DS = require('../src/congty-ds');

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-ds-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const muc = (mst, dataDir, extra) => ({mst, ten: 'Cty ' + mst, dataDir, licenseFile: DS.tenFileGiayPhep(mst), ...extra});
const loiCode = (fn, code) => assert.throws(fn, e => e.code === code);

test('docDs: thư mục trống → danh sách rỗng, không hỏng', t => {
  const r = DS.docDs(tmp(t));
  assert.deepEqual({items: r.items, active: r.active, hong: r.hong}, {items: [], active: '', hong: false});
});

test('ghiDs rồi docDs trả lại đúng, không để file .tmp', t => {
  const d = tmp(t);
  const ds = DS.datHoatDong(DS.them({v: 1, active: '', items: []}, muc('4001234567', 'D:\\A', {caiDat: {backupDirSql: 'x', backupDirJson: 'y', backupDir2: 'z'}})), '4001234567', '2026-11-30T01:00:00.000Z');
  DS.ghiDs(d, ds);
  const r = DS.docDs(d);
  assert.equal(r.hong, false); assert.equal(r.active, '4001234567'); assert.deepEqual(r.items, ds.items);
  assert.equal(r.items[0].lastUsed, '2026-11-30T01:00:00.000Z'); assert.equal(r.items[0].caiDat.backupDir2, 'z');
  assert.deepEqual(fs.readdirSync(d), [DS.FILE]);
});

test('them: trùng MST (kể cả viết khác), trùng thư mục, thư mục mặc định', () => {
  const rong = {v: 1, active: '', items: []};
  const a = DS.them(rong, muc('4001234567', 'D:\\A'));
  assert.equal(rong.items.length, 0, 'không đổi ds gốc');
  loiCode(() => DS.them(a, muc(' 400 123 4567 ', 'D:\\B')), 'TRUNG_MST');
  loiCode(() => DS.them(a, muc('4009999999', 'D:\\A')), 'TRUNG_THU_MUC');
  const m = DS.them(rong, muc('4001234567', ''));
  loiCode(() => DS.them(m, muc('4009999999', '')), 'TRUNG_THU_MUC');
  assert.throws(() => DS.them(rong, {mst: '12345', ten: 'x', dataDir: 'D:\\C', licenseFile: 'l'}));
});

test('them: MST được chuẩn hóa, caiDat mặc định rỗng; tim theo MST bất kể cách viết', () => {
  const ds = DS.them({v: 1, active: '', items: []}, {mst: '4001234567-001', ten: 'A', dataDir: '', licenseFile: 'l'});
  assert.equal(ds.items[0].mst, '4001234567001');
  assert.deepEqual(ds.items[0].caiDat, {backupDirSql: '', backupDirJson: '', backupDir2: '', lastBackup: ''});
  assert.equal(DS.tim(ds, '4001234567-001').ten, 'A'); assert.equal(DS.tim(ds, '999'), null);
});

test('capNhat: đổi tên; đổi dataDir trùng mục khác bị chặn; không chặn chính nó', () => {
  let ds = DS.them({v: 1, active: '', items: []}, muc('4001234567', 'D:\\A'));
  ds = DS.them(ds, muc('4009999999', 'D:\\B'));
  const moi = DS.capNhat(ds, '4001234567', {ten: 'Mới', dataDir: 'D:\\A'});
  assert.equal(DS.tim(moi, '4001234567').ten, 'Mới'); assert.equal(DS.tim(ds, '4001234567').ten, 'Cty 4001234567');
  loiCode(() => DS.capNhat(ds, '4001234567', {dataDir: 'D:\\B'}), 'TRUNG_THU_MUC');
});

test('tenFileGiayPhep: chuẩn hóa MST; sai thì ném lỗi', () => {
  assert.equal(DS.tenFileGiayPhep('4001234567-001'), 'license-4001234567001.haklic');
  assert.throws(() => DS.tenFileGiayPhep('12345'));
});

test('docDs: JSON hỏng → hong, giữ .bad, lần hai không ghi đè .bad', t => {
  const d = tmp(t), f = path.join(d, DS.FILE);
  fs.writeFileSync(f, '{"v":1,');
  const r = DS.docDs(d);
  assert.equal(r.hong, true); assert.deepEqual(r.items, []);
  assert.equal(fs.readFileSync(f + '.bad', 'utf8'), '{"v":1,');
  fs.writeFileSync(f, '{"v":2,');
  DS.docDs(d);
  assert.equal(fs.readFileSync(f + '.bad', 'utf8'), '{"v":1,');
});

test('trangThai: thiếu thư mục / thiếu file dữ liệu / thiếu giấy phép', t => {
  const d = tmp(t), dl = path.join(d, 'dl');
  const it = muc('4001234567', dl);
  assert.deepEqual(DS.trangThai(it, d), {thuMuc: 'THIEU_THU_MUC', giayPhep: 'THIEU'});
  fs.mkdirSync(dl);
  assert.equal(DS.trangThai(it, d).thuMuc, 'THIEU_FILE');
  fs.writeFileSync(path.join(dl, 'hakqn.sqlite'), '');
  fs.writeFileSync(path.join(d, it.licenseFile), 'x');
  assert.deepEqual(DS.trangThai(it, d), {thuMuc: 'ok', giayPhep: 'ok'});
  assert.equal(DS.trangThai(muc('4009999999', ''), d).thuMuc, 'THIEU_FILE', 'dataDir rỗng = userData');
});

test('datHoatDong: đặt active và lastUsed, không đổi ds đầu vào', () => {
  const ds = DS.them({v: 1, active: '', items: []}, muc('4001234567', 'D:\\A'));
  const truoc = JSON.parse(JSON.stringify(ds));
  const moi = DS.datHoatDong(ds, '4001234567', '2026-11-30T00:00:00.000Z');
  assert.deepEqual(ds, truoc);
  assert.equal(moi.active, '4001234567'); assert.equal(moi.items[0].lastUsed, '2026-11-30T00:00:00.000Z');
});

/* ---- Đợt sửa cuối (final review) ---- */
test('I1 docDs: lỗi đọc khác ENOENT (companies.json là thư mục) → loi, không hong; ghiDs từ chối, file giữ nguyên', t => {
  const d = tmp(t), f = path.join(d, DS.FILE);
  fs.mkdirSync(f);
  const r = DS.docDs(d);
  assert.equal(r.hong, false); assert.deepEqual(r.items, []); assert.ok(r.loi, 'có mã lỗi đọc');
  loiCode(() => DS.ghiDs(d, r), 'DS_LOI');
  loiCode(() => DS.ghiDs(d, DS.them(r, muc('4001234567', ''))), 'DS_LOI');
  loiCode(() => DS.ghiDs(d, DS.datHoatDong(DS.them(r, muc('4001234567', '')), '4001234567', 'x')), 'DS_LOI');
  assert.ok(fs.statSync(f).isDirectory(), 'không ghi đè');
  assert.ok(!fs.existsSync(f + '.bad'), 'lỗi đọc không phải file hỏng: không tạo .bad');
  const m = DS.moTaLoiDoc(d, r);
  assert.ok(m.includes(f) && m.includes(r.loi), m);
});

test('I1 docDs: file không đọc được (chmod 000) → loi; ghiDs từ chối', {skip: process.platform === 'win32' || (process.getuid && process.getuid() === 0) ? 'chmod không chặn được (Windows/root)' : false}, t => {
  const d = tmp(t), f = path.join(d, DS.FILE);
  DS.ghiDs(d, DS.them({v: 1, active: '', items: []}, muc('4001234567', '')));
  fs.chmodSync(f, 0o000); t.after(() => { try { fs.chmodSync(f, 0o600); } catch (e) { /* đã xóa */ } });
  const r = DS.docDs(d);
  assert.equal(r.loi, 'EACCES'); assert.equal(r.hong, false);
  loiCode(() => DS.ghiDs(d, DS.them(r, muc('0309999999', '/x'))), 'DS_LOI');
});

test('M3 chuanMuc: licenseFile sai dạng → tên theo MST; tên hợp lệ (kể cả license.haklic) giữ nguyên', t => {
  const d = tmp(t);
  fs.writeFileSync(path.join(d, DS.FILE), JSON.stringify({v: 1, active: '', items: [
    {mst: '4001234567', ten: 'A', dataDir: '/a', licenseFile: '../../evil.haklic'},
    {mst: '0309999999', ten: 'B', dataDir: '/b', licenseFile: 'license.haklic'},
    {mst: '0301111111', ten: 'C', dataDir: '/c', licenseFile: 'license-0301111111.haklic'},
    {mst: '0302222222', ten: 'D', dataDir: '/d', licenseFile: 'license-moi.haklic'},
    {mst: '4001234567001', ten: 'E', dataDir: '/e', licenseFile: 'license-4001234567001.haklic'}]}));
  const r = DS.docDs(d);
  assert.deepEqual(r.items.map(x => x.licenseFile), ['license-4001234567.haklic', 'license.haklic', 'license-0301111111.haklic', 'license-0302222222.haklic', 'license-4001234567001.haklic']);
});

test('I5 chuaRoThuMuc: không coi là trùng thư mục; trangThai CHUA_RO; capNhat dataDir bỏ cờ', t => {
  const d = tmp(t);
  let ds = DS.them({v: 1, active: '', items: []}, muc('4001234567', '', {chuaRoThuMuc: true}));
  ds = DS.them(ds, muc('0309999999', '', {chuaRoThuMuc: true}));
  ds = DS.them(ds, muc('0301111111', ''));
  assert.equal(DS.tim(ds, '4001234567').chuaRoThuMuc, true);
  assert.equal(DS.trangThai(DS.tim(ds, '4001234567'), d).thuMuc, 'CHUA_RO');
  const moi = DS.capNhat(ds, '4001234567', {dataDir: '/x/a', chuaRoThuMuc: false});
  assert.equal(DS.tim(moi, '4001234567').chuaRoThuMuc, undefined);
  assert.equal(DS.tim(moi, '4001234567').dataDir, '/x/a');
  loiCode(() => DS.capNhat(ds, '4001234567', {dataDir: '', chuaRoThuMuc: false}), 'TRUNG_THU_MUC');
  DS.ghiDs(d, ds);
  assert.equal(DS.tim(DS.docDs(d), '0309999999').chuaRoThuMuc, true, 'qua ghi/đọc');
  assert.equal('chuaRoThuMuc' in DS.tim(DS.docDs(d), '0301111111'), false, 'mục thường không có trường này');
});


test('explicit company paths: reject overlapping directories and aliases', t => {
  const root = tmp(t), a = path.join(root, 'a'), alias = path.join(root, 'alias');
  fs.mkdirSync(a);
  const ds = DS.them({v:1, active:'', items:[]}, muc('4001234567', a));
  loiCode(() => DS.them(ds, muc('0309999999', path.join(a, 'child'))), 'TRUNG_THU_MUC');
  loiCode(() => DS.them(ds, muc('0309999999', root)), 'TRUNG_THU_MUC');
  assert.equal(DS.them(ds, muc('0309999999', path.join(root, 'ab'))).items.length, 2);
  fs.symlinkSync(a, alias, process.platform === 'win32' ? 'junction' : 'dir');
  loiCode(() => DS.them(ds, muc('0309999999', alias)), 'TRUNG_THU_MUC');
  loiCode(() => DS.them(ds, muc('0309999999', path.join(alias, 'new'))), 'TRUNG_THU_MUC');
});


test('detach and reattach preserve database, license, accounts and reserved paths', t => {
  const root=tmp(t), a=path.join(root,'a'), b=path.join(root,'b');
  const A='4001234567', B='0309999999';
  fs.mkdirSync(a); fs.mkdirSync(b);
  const files=[path.join(b,'hakqn.sqlite'),path.join(root,DS.tenFileGiayPhep(B)),path.join(b,'account.json'),path.join(b,'backup.sqlite')];
  files.forEach((f,i)=>fs.writeFileSync(f,'original-'+i));
  let ds=DS.them({v:1,active:'',items:[]},muc(A,a));
  ds=DS.them(ds,muc(B,b,{caiDat:{backupDirSql:path.join(b,'backups')}}));
  ds=DS.datHoatDong(ds,A,'2026-11-30T00:00:00Z');
  loiCode(()=>DS.goCongTy(ds,A,'now'),'CONG_TY_DANG_DUNG');
  const removed=DS.goCongTy(ds,B,'2026-11-30T01:00:00Z');
  assert.equal(DS.tim(ds,B).removed,undefined);
  assert.equal(DS.tim(removed,B).removed,true);
  assert.equal(DS.tim(removed,B).removedAt,'2026-11-30T01:00:00Z');
  DS.ghiDs(root,removed);
  const reopened=DS.docDs(root);
  assert.equal(DS.tim(reopened,B).removed,true);
  loiCode(()=>DS.datHoatDong(reopened,B,'now'),'CONG_TY_DA_GO');
  loiCode(()=>DS.them(reopened,muc(B,path.join(root,'c'))),'TRUNG_MST');
  loiCode(()=>DS.them(reopened,muc('0301111111',path.join(b,'child'))),'TRUNG_THU_MUC');
  loiCode(()=>DS.ketNoiLai(reopened,B,A),'GP_LECH_MST');
  const attached=DS.ketNoiLai(reopened,B,B);
  assert.equal(DS.tim(attached,B).removed,undefined);
  assert.deepEqual(DS.tim(attached,B),DS.tim(ds,B));
  files.forEach((f,i)=>assert.equal(fs.readFileSync(f,'utf8'),'original-'+i));
  DS.ghiDs(root,attached);
  assert.equal(DS.tim(DS.docDs(root),B).removed,undefined);
});

test('registry semantic conflicts fail closed and preserve original bytes', t => {
  const d=tmp(t), f=path.join(d,DS.FILE);
  const a=muc('0401234567001','/a'), b=muc('0401234567002','/b');
  for (const [doc,code] of [
    [{v:2,active:'',items:[a]},'DS_SCHEMA'],
    [{v:1,active:'',items:[a,{...a,mst:'0401234567-001',removed:true}]},'DS_IDENTITY'],
    [{v:1,active:'',items:[{...a,licenseFile:b.licenseFile}]},'DS_IDENTITY'],
    [{v:1,active:'',items:[{...a,licenseFile:'license.haklic'},{...b,licenseFile:'license.haklic'}]},'DS_IDENTITY'],
    [{v:1,active:'',items:[null]},'DS_IDENTITY']
  ]) {
    const raw=JSON.stringify(doc);
    fs.writeFileSync(f,raw);
    const result=DS.docDs(d);
    assert.equal(result.loi,code);
    assert.equal(result.hong,false);
    loiCode(()=>DS.ghiDs(d,{v:1,active:'',items:[a]}),'DS_LOI');
    assert.equal(fs.readFileSync(f,'utf8'),raw);
  }
});
test('registry mutations reject a valid filename belonging to another MST',t=>{
  const d=tmp(t), a=muc('0401234567001','/a'), b=muc('0401234567002','/b');
  const ds=DS.them({v:1,active:'',items:[]},a);
  loiCode(()=>DS.them(ds,{...b,licenseFile:a.licenseFile}),'DS_IDENTITY');
  loiCode(()=>DS.capNhat(ds,a.mst,{licenseFile:b.licenseFile}),'DS_IDENTITY');
  DS.ghiDs(d,DS.them(ds,b));
  assert.deepEqual(DS.docDs(d).items.map(i=>i.mst),[a.mst,b.mst]);
});

test('registry database identity is persistent, unique and immutable once pinned',t=>{
  const d=tmp(t), id='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222';
  const a=muc('0401234567','/a',{databaseId:id});
  const ds=DS.them({v:1,active:'',items:[]},a);
  DS.ghiDs(d,ds);
  const item=DS.tim(DS.docDs(d),a.mst);
  assert.equal(item.databaseId,id);
  const binding={marker:a.mst,productId:'com.hakgroup.hakqn',databaseId:id};
  assert.doesNotThrow(()=>DS.kiemTraDatabaseId(item,binding));
  for(const bad of [{...binding,databaseId:other},{...binding,productId:'other'},{...binding,marker:'0309999999'},{marker:a.mst}]) loiCode(()=>DS.kiemTraDatabaseId(item,bad),'DB_ID_MISMATCH');
  loiCode(()=>DS.capNhat(ds,a.mst,{databaseId:other}),'DB_ID_MISMATCH');
  loiCode(()=>DS.them(ds,muc('0309999999','/b',{databaseId:id})),'DS_IDENTITY');
  assert.equal(DS.capNhat(ds,a.mst,{ten:'Updated'}).items[0].databaseId,id);
});

test('legacy default layout permits separate MST child but rejects reserved and foreign backup paths',t=>{
  const root=tmp(t), a='0401234567', b='0309999999';
  const ds=DS.them({v:1,active:'',items:[]},muc(a,''));
  assert.doesNotThrow(()=>DS.kiemTraVungDuLieu(ds,root,b,path.join(root,b)));
  for(const name of ['company-accounts','company-auth','install-admin','license','logs','backups'])
    loiCode(()=>DS.kiemTraVungDuLieu(ds,root,b,path.join(root,name,b)),'PATH_RESERVED');
  loiCode(()=>DS.kiemTraVungDuLieu(ds,root,b,path.join(root,'other')),'TRUNG_THU_MUC');
  loiCode(()=>DS.kiemTraVungDuLieu(ds,root,b,root),'TRUNG_THU_MUC');
});
