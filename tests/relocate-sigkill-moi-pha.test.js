'use strict';
/* SIGKILL THẬT khi đổi/di chuyển thư mục dữ liệu (DM.relocate) ở mọi pha có hook và ở TỪNG thao tác ghi tệp, rồi replay (recoverInterrupted) như lúc mở lại ứng dụng.
 * Bất biến: (1) dữ liệu nguồn đang dùng không bao giờ bị đổi; (2) cấu hình đường dẫn chỉ trỏ sang đích khi đích đã qua kiểm tra và đọc lại được
 * (không có "trạng thái thành công" sớm); (3) dữ liệu cũ của đích (chế độ ghi đè) luôn còn ở đâu đó đọc được: đích, tệp .thay- hoặc bản truoc-ghi-de;
 * (4) sau replay không còn tệp tạm .tmp-; databaseId/MST của nguồn và đích giữ nguyên. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Store, SCHEMA_VERSION} = require('../src/store');
const DM = require('../src/datamove');
const CT = require('../src/congtygp');
const H = require('./helpers/dot8-hien-truong');
const {chay} = require('./helpers/sigkill-quet');

const CHILD = `
const fs = require('node:fs');
const DM = require(process.argv[1]);
const {Store, SCHEMA_VERSION} = require(process.argv[2]);
const [srcFile, destDir, backupDir, cfg, choice, phase] = process.argv.slice(3);
const s = new Store(srcFile);
await DM.relocate({srcDb: s.db, srcFile, destDir, choice: choice || undefined, backupDir, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f),
  commitConfig: () => { fs.writeFileSync(cfg + '.tmp', JSON.stringify({dataDir: destDir})); fs.renameSync(cfg + '.tmp', cfg); },
  hooks: {step: n => { if (phase && n === phase) { process.kill(process.pid, 'SIGKILL'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000); } }}});
s.close();
`;
const docLoad = f => { const c = path.join(path.dirname(f), 'doc-' + path.basename(f)); fs.copyFileSync(f, c); const x = new Store(c); try { return {load: JSON.stringify(x.load()), id: CT.docTuDb(x.db).databaseId, counts: Object.keys(x.load().rs).length}; } finally { x.close(); fs.rmSync(c, {force: true}); fs.rmSync(c + '-wal', {force: true}); fs.rmSync(c + '-shm', {force: true}); } };

async function hienTruong(t, choice) {
  const d = H.dich(t, {mst: '0400000001', tag: 'A'});
  d.s.db.pragma('wal_checkpoint(TRUNCATE)');
  const destDir = path.join(d.root, 'dich'); fs.mkdirSync(destDir);
  const destFile = path.join(destDir, 'hakqn.sqlite');
  if (choice === 'overwrite') {
    await d.s.db.backup(destFile);
    const x = new Store(destFile); x.save(H.duLieu('Z', 4), {allowBulkDelete: true}); x.db.pragma('wal_checkpoint(TRUNCATE)'); x.close();
    for (const e of ['-wal', '-shm']) fs.rmSync(destFile + e, {force: true});
  }
  const nguonCuoi = docLoad(d.s.file);
  d.s.close();
  const cfg = path.join(d.root, 'config.json'); fs.writeFileSync(cfg, JSON.stringify({dataDir: path.dirname(d.s.file)}));
  const cuDich = choice === 'overwrite' ? docLoad(destFile) : null;
  const backupDir = path.join(d.root, 'rb');
  return {...d, destDir, destFile, cfg, backupDir, nguonCuoi, cuDich, args: [require.resolve('../src/datamove'), require.resolve('../src/store'), d.s.file, destDir, backupDir, cfg, choice]};
}

function kiem(f, choice, nhan) {
  DM.recoverInterrupted(f.destDir);
  const cauHinh = JSON.parse(fs.readFileSync(f.cfg, 'utf8')).dataDir;
  assert.ok([path.dirname(f.s.file), f.destDir].includes(cauHinh));
  const nguon = docLoad(f.s.file);
  assert.deepEqual(nguon, f.nguonCuoi, nhan + ': dữ liệu nguồn không đổi');
  const live = fs.existsSync(f.destFile) ? (() => { const i = DM.inspect(f.destFile); assert.ok(i.ok, nhan + ': đích đang có phải hợp lệ: ' + i.error); return docLoad(f.destFile); })() : null;
  if (cauHinh === f.destDir) {
    assert.ok(live, nhan + ': cấu hình trỏ đích thì đích phải tồn tại');
    assert.equal(live.load, f.nguonCuoi.load, nhan + ': đích mang đúng dữ liệu nguồn');
    assert.equal(live.id, f.nguonCuoi.id);
  } else if (!live && choice === 'overwrite') {
    assert.fail(nhan + ': ghi đè mà cấu hình chưa sang đích thì tệp đích cũ phải được khôi phục lại tại chỗ sau replay');
  } else if (live) {
    assert.ok(live.load === f.nguonCuoi.load || (f.cuDich && live.load === f.cuDich.load), nhan + ': đích hoặc là bản cũ nguyên vẹn hoặc là bản sao đã kiểm tra');
  }
  if (choice === 'overwrite' && !(live && live.load === f.cuDich.load)) {
    // dữ liệu cũ của đích phải còn đọc được ở .thay- hoặc truoc-ghi-de
    const cu = [];
    for (const n of fs.readdirSync(f.destDir)) if (/^hakqn\.sqlite\.thay-/.test(n)) cu.push(path.join(f.destDir, n));
    if (fs.existsSync(f.backupDir)) for (const n of fs.readdirSync(f.backupDir)) if (/^truoc-ghi-de-.*\.sqlite$/.test(n)) cu.push(path.join(f.backupDir, n));
    const tim = cu.some(p => { try { return docLoad(p).load === f.cuDich.load; } catch (_) { return false; } });
    assert.ok(tim, nhan + ': bản cũ của đích phải còn khôi phục được (' + cu.map(x => path.basename(x)).join(',') + ')');
  }
  assert.deepEqual(fs.readdirSync(f.destDir).filter(n => /\.tmp-/.test(n)), [], nhan + ': không còn tệp tạm');
  return {cauHinh, moi: cauHinh === f.destDir};
}

const PHA = ['after-backup', 'after-tmp', 'after-retire-main', 'after-retire-wal', 'after-retire-shm', 'after-replace', 'after-open', 'commit', 'after-commit'];
for (const choice of ['overwrite', '']) for (const pha of PHA) {
  if (!choice && ['after-backup', 'after-retire-main', 'after-retire-wal', 'after-retire-shm'].includes(pha)) continue;
  test('SIGKILL thật khi đổi thư mục dữ liệu (' + (choice ? 'ghi đè đích' : 'đích trống') + ') tại pha ' + pha + ': nguồn nguyên vẹn, cấu hình không sang đích khi chưa xong, dữ liệu cũ còn khôi phục được', {timeout: 60000}, async t => {
    const f = await hienTruong(t, choice);
    const r = chay(CHILD, f.args.concat([pha]), 0);
    assert.ok(r.signal === 'SIGKILL' || (r.status === 0 && /retire-(wal|shm)/.test(pha)), pha + ': ' + r.signal + '/' + r.status + ' ' + r.stderr);
    const k = kiem(f, choice, pha);
    if (pha === 'after-commit') {
      assert.equal(k.moi, true, 'đã commit cấu hình thì trỏ sang đích');
      // máy tắt sau commit, trước khi xóa tệp đích cũ: replay xóa nốt theo phiếu DON_THAY (KCS m8), bản cũ vẫn còn ở truoc-ghi-de
      assert.deepEqual(fs.readdirSync(f.destDir).filter(n => /\.thay-/.test(n) || n.startsWith(DM.DON_THAY)), [], 'không còn tệp đích cũ hay phiếu dọn');
    }
    else if (r.signal === 'SIGKILL') assert.equal(k.moi, false, 'chưa tới commit thì cấu hình vẫn là vị trí cũ');
  });
}

for (const choice of ['overwrite', '']) test('SIGKILL trước từng thao tác ghi tệp của relocate (' + (choice ? 'ghi đè đích' : 'đích trống') + '): mọi điểm đều an toàn', {timeout: 600000}, async t => {
  const dry = await hienTruong(t, choice);
  const d0 = chay(CHILD, dry.args.concat(['']), 0);
  assert.equal(d0.status, 0, d0.stderr);
  const N = d0.ops; assert.ok(N >= 8, 'N=' + N);
  let moi = 0, cu = 0;
  for (let k = 1; k <= N + 1; k++) {
    const f = await hienTruong(t, choice);
    const r = chay(CHILD, f.args.concat(['']), k);
    if (k <= N) assert.equal(r.signal, 'SIGKILL', 'k=' + k + ' ' + r.stderr); else assert.equal(r.status, 0, r.stderr);
    const kq = kiem(f, choice, 'k=' + k + '/N=' + N);
    if (kq.moi) moi++; else cu++;
    if (k === N + 1) assert.ok(kq.moi);
  }
  assert.ok(cu >= 3 && moi >= 1);
  t.diagnostic('N=' + N + ' cũ=' + cu + ' mới=' + moi);
});
