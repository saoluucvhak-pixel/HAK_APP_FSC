'use strict';
/* SIGKILL THẬT (kernel giết tiến trình, không finally/cleanup) tại MỌI pha của DM.replaceDatabase (restore thay SQLite vật lý), rồi replay bằng
 * recoverInterrupted như lúc khởi động ứng dụng. Hai kịch bản: (A) cùng databaseId (khôi phục bản sao lưu cùng DB), (B) đổi databaseId có xác thực + Registry.
 * Kiểm sau replay: DB là bản cũ nguyên nội dung (kể cả nhật ký truy xuất nhatKy) hoặc bản mới hoàn chỉnh; databaseId trong SQLite = Registry; integrity_check ok;
 * giấy phép/tài khoản/đồng hồ trong userDir nguyên byte; không còn journal/stage/.thay- mồ côi; replay lần hai không làm gì; mở lại Store dùng được.
 * Bổ sung cho physical-replace-and-recovery.test.js (SIGKILL thật chỉ 2/11 pha) bằng hai vòng quét: theo tên pha và theo từng thao tác ghi tệp. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Store, SCHEMA_VERSION} = require('../src/store');
const DM = require('../src/datamove');
const CT = require('../src/congtygp');
const Manifest = require('../src/backup-manifest');
const DsCongTy = require('../src/congty-ds');
const CompanyJournal = require('../src/company-journal');
const H = require('./helpers/dot8-hien-truong');
const {chay} = require('./helpers/sigkill-quet');

const MST = '0400000001';
const AUTH = ['local-account.json', 'company-users.json', 'license-clock.bin', 'license-' + MST + '.haklic', 'license.haklic'];
const CHILD = `
const DM = require(process.argv[1]);
const {Store, SCHEMA_VERSION} = require(process.argv[2]);
const [src, target, bk, userDir, mst, doiId, phase] = process.argv.slice(3);
await DM.replaceDatabase({sourceFile: src, targetFile: target, backupDir: bk, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f), userDir, mst,
  allowDatabaseIdChange: doiId === '1', authorized: doiId === '1',
  hooks: {step: n => { if (phase && n === phase) { process.kill(process.pid, 'SIGKILL'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000); } }}});
`;
const dataNhatKy = tag => {
  const d = H.duLieu(tag, 1);
  for (const o of Object.values(d.rs)) for (const f of Object.values(o.forests)) f.nhatKy = [{at: '2026-12-01T01:00:00.000Z', hanh: 'tao'}, {at: '2026-12-02T02:00:00.000Z', hanh: 'sua'}];
  return d;
};

async function hienTruong(t, doiId) {
  const d = H.dich(t, {mst: MST, tag: 'A'});
  d.s.save(dataNhatKy('A'), {allowBulkDelete: true});
  const cu = JSON.stringify(d.s.load()), idCu = CT.docTuDb(d.s.db).databaseId;
  const auth = H.ghiXacThuc(d.userDir, MST);
  let nguon, moi;
  if (!doiId) {
    nguon = await H.banCungUuid(t, d, 'N', 2);
    d.s.close();
  } else {
    d.s.close();
    const r = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-rsk-src-')); t.after(() => H.rmq(r));
    nguon = path.join(r, 'nguon.sqlite');
    const s2 = new Store(nguon); CT.ganVaoStore(s2, H.gp(MST, 'Công ty A')); s2.save(H.duLieu('N', 2));
    const b = CT.docTuDb(s2.db), v = s2.db.pragma('user_version', {simple: true}); s2.close();
    Manifest.write(nguon, b, v, new Date().toISOString(), '3.9.1', 'manual');
    assert.notEqual(b.databaseId, idCu);
  }
  const cp = path.join(path.dirname(nguon), 'doc-thu.sqlite'); fs.copyFileSync(nguon, cp);
  const bs = new Store(cp, {}); moi = JSON.stringify(bs.load()); const idMoi = CT.docTuDb(bs.db).databaseId; bs.close();
  const backupDir = path.join(d.root, 'rb');
  return {...d, nguon, backupDir, cu, moi, idCu, idMoi, auth, args: [require.resolve('../src/datamove'), require.resolve('../src/store'), nguon, d.s.file, backupDir, d.userDir, MST, doiId ? '1' : '0']};
}

function kiemSauReplay(f, {chap = 'cu|moi', choPhep = /^$/} = {}) {
  const dir = path.dirname(f.s.file);
  const r1 = DM.recoverInterrupted(dir, undefined, {userDir: f.userDir});
  assert.deepEqual(DM.recoverInterrupted(dir, undefined, {userDir: f.userDir}), [], 'replay lần hai không làm gì');
  const s = new Store(f.s.file);
  try {
    assert.deepEqual(s.db.pragma('integrity_check').map(x => x.integrity_check), ['ok']);
    const load = JSON.stringify(s.load()), id = CT.docTuDb(s.db).databaseId;
    const laCu = load === f.cu && id === f.idCu, laMoi = load === f.moi && id === f.idMoi;
    assert.ok(laCu || laMoi, 'DB phải là bản cũ nguyên nội dung (kể cả nhatKy) hoặc bản mới hoàn chỉnh; không lẫn');
    if (!chap.includes('moi')) assert.ok(laCu, 'chưa commit thì phải là bản cũ');
    assert.equal(DsCongTy.tim(DsCongTy.docDs(f.userDir), MST).databaseId, id, 'Registry khớp databaseId trong SQLite');
    assert.deepEqual(H.bamXacThuc(f.userDir, AUTH), f.auth, 'giấy phép/tài khoản/đồng hồ nguyên byte');
    assert.equal(fs.existsSync(path.join(f.userDir, CompanyJournal.FILE)), false, 'không còn journal Registry');
    const du = fs.readdirSync(dir).filter(n => /\.hakreplace-journal|\.replace-stage-|\.thay-|\.tmp-/.test(n) && !choPhep.test(n));
    assert.deepEqual(du, [], 'không còn tệp dở dang: ' + du.join(','));
    for (const n of fs.existsSync(f.backupDir) ? fs.readdirSync(f.backupDir) : []) {
      if (/\.sqlite$/.test(n) && fs.existsSync(Manifest.sidecar(path.join(f.backupDir, n)))) assert.ok(Manifest.verify(path.join(f.backupDir, n)), 'bản dự phòng ' + n + ' phải xác minh được');
    }
    return {laCu, laMoi, r1};
  } finally { s.close(); }
}

const PHA = ['precheck', 'stage', 'verify', 'snapshot', 'before-journal', 'before-registry-journal', 'after-journal', 'before-close', 'after-retire-main', 'after-replace', 'after-registry', 'postcheck', 'before-cleanup', 'after-commit'];
for (const [ten, doiId] of [['cùng databaseId', false], ['đổi databaseId + Registry', true]]) {
  for (const pha of PHA) {
    if (!doiId && (pha === 'before-registry-journal' || pha === 'after-registry')) {
      // vẫn chạy: bước tồn tại hay không, nếu không tới được thì tiến trình thoát 0 và kết quả phải là bản mới hoàn chỉnh
    }
    test('SIGKILL thật tại pha ' + pha + ' (' + ten + '): replay về bản cũ nguyên vẹn hoặc bản mới hoàn chỉnh, Registry/giấy phép/nhật ký bảo toàn', {timeout: 60000}, async t => {
      const f = await hienTruong(t, doiId);
      const r = chay(CHILD, f.args.concat([pha]), 0);
      assert.ok(r.status === 0 || r.signal === 'SIGKILL', r.stderr);
      const k = kiemSauReplay(f, {chap: pha === 'after-commit' || r.status === 0 ? 'cu|moi' : 'cu'});
      if (pha === 'after-commit') assert.ok(k.laMoi, 'đã qua dấu commit thì phải ra bản mới');
    });
  }
}

for (const doiId of [true, false]) test('SIGKILL trước từng thao tác ghi tệp của replaceDatabase (' + (doiId ? 'đổi databaseId + Registry' : 'cùng databaseId') + '): mọi điểm đều replay về cũ hoặc mới nhất quán', {timeout: 600000}, async t => {
  const dry = await hienTruong(t, doiId);
  const d0 = chay(CHILD, dry.args.concat(['']), 0);
  assert.equal(d0.status, 0, d0.stderr);
  const N = d0.ops;
  assert.ok(N >= 30, 'đếm được ' + N + ' thao tác');
  let cu = 0, moi = 0;
  const mocoi = [];
  for (let k = 1; k <= N + 1; k++) {
    const f = await hienTruong(t, doiId);
    const r = chay(CHILD, f.args.concat(['']), k);
    if (k <= N) assert.equal(r.signal, 'SIGKILL', 'k=' + k + ': ' + r.stderr); else assert.equal(r.status, 0, r.stderr);
    let kq;
    try { kq = kiemSauReplay(f, {choPhep: /^$/}); }
    catch (e) { e.message = 'k=' + k + ' (N=' + N + '): ' + e.message; throw e; }
    if (kq.laMoi) moi++; else cu++;
    for (const n of fs.readdirSync(path.dirname(f.s.file))) if (/\.hakreplace-journal\.start-/.test(n)) mocoi.push(k);
    if (k === N + 1) assert.ok(kq.laMoi, 'không bị giết thì ra bản mới');
  }
  assert.ok(cu >= 10 && moi >= 1, 'cũ ' + cu + ', mới ' + moi);
  t.diagnostic('N=' + N + ' thao tác; cũ=' + cu + ' mới=' + moi + '; điểm giết để lại journal .start- mồ côi: ' + mocoi.join(','));
});
