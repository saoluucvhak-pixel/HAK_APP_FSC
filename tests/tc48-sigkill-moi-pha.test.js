'use strict';
// TC-48 — SIGKILL TIẾN TRÌNH THẬT tại MỌI pha của replaceDatabase có cập nhật Registry công ty (đổi databaseId):
// precheck → stage → verify → snapshot → before-journal → before-registry-journal → after-journal → before-close →
// after-retire-main → after-replace → after-registry → postcheck → before-cleanup → after-commit.
// Sau mỗi lần chết: recoverInterrupted (tiến trình cha, có userDir) chạy hai lần đều được; database và Registry khớp nhau:
// trước khi ghi committed → bản gốc (databaseId cũ, dữ liệu ORIG); từ after-commit → bản mới (databaseId mới, dữ liệu NEW).
// Không còn nhật ký thay thế, nhật ký công ty, tệp staging/retired; integrity_check = ok.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {Store, SCHEMA_VERSION} = require('../src/store');
const DM = require('../src/datamove');
const Manifest = require('../src/backup-manifest');
const CT = require('../src/congtygp');
const DsCongTy = require('../src/congty-ds');
const CompanyJournal = require('../src/company-journal');

const MST = '0123456789';
const GP = CT.docCauHinh({TenCty: 'Công ty Gỗ FSC', DiaChi: 'Quảng Ninh', MST});

function boundDb(file, ownerId, maRung, klKg) {
  const s = new Store(file);
  CT.ganVaoStore(s, GP);
  s.save({v: 2, rs: {[ownerId]: {id: ownerId, info: {ten: 'Nguyễn Văn A', ma: 'CR01'}, forests: {f1: {id: 'f1',
    info: {maRung, tenRung: 'Rừng ' + maRung, dienTich: 5.5}, doi: [], hdvc: [], nc: [], dx: [],
    pc: [{id: 'p1', soPhieu: 'PC01', klKg}], nhatKy: []}}}}});
  const binding = CT.docTuDb(s.db), version = s.db.pragma('user_version', {simple: true});
  s.close();
  return {binding, version};
}

const CHILD = `
  const DM = require(process.argv[1]);
  const {Store, SCHEMA_VERSION} = require(process.argv[2]);
  const [sourceFile, targetFile, backupDir, phase, userDir, mst] = process.argv.slice(3);
  DM.replaceDatabase({sourceFile, targetFile, backupDir, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f),
    userDir, mst, allowDatabaseIdChange: true, authorized: true,
    hooks: {step: async name => { if (name === phase) { require('node:fs').writeSync(1, 'READY_TO_KILL'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0); } }}
  }).then(() => { require('node:fs').writeSync(1, 'DONE'); }, e => { console.error(e); process.exit(2); });
`;

const PHASES = ['precheck', 'stage', 'verify', 'snapshot', 'before-journal', 'before-registry-journal', 'after-journal', 'before-close',
  'after-retire-main', 'after-replace', 'after-registry', 'postcheck', 'before-cleanup', 'after-commit'];

for (const phase of PHASES) test('TC-48: SIGKILL replaceDatabase + Registry tại ' + phase, {timeout: 60000}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc48-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const userDir = path.join(dir, 'ud'), targetDir = path.join(dir, 'target'), backupDir = path.join(dir, 'bk');
  for (const d of [userDir, targetDir, backupDir]) fs.mkdirSync(d);
  const targetFile = path.join(targetDir, 'hakqn.sqlite'), sourceFile = path.join(dir, 'source.sqlite');
  const {binding: oldB} = boundDb(targetFile, 'o_orig', 'ORIG', 1111);
  const {binding: newB, version} = boundDb(sourceFile, 'o_new', 'NEW', 2222);
  Manifest.write(sourceFile, newB, version, new Date().toISOString(), '3.9.1', 'manual');
  DsCongTy.ghiDs(userDir, DsCongTy.them(DsCongTy.docDs(userDir), {mst: MST, ten: 'Cty FSC', dataDir: targetDir, databaseId: oldB.databaseId}));
  assert.notEqual(oldB.databaseId, newB.databaseId);

  const child = spawn(process.execPath, ['-e', CHILD, require.resolve('../src/datamove'), require.resolve('../src/store'),
    sourceFile, targetFile, backupDir, phase, userDir, MST], {stdio: ['ignore', 'pipe', 'pipe']});
  let err = '';
  child.stderr.on('data', b => { err += b; });
  const exited = new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', (code, signal) => resolve({code, signal})); });
  let timer;
  try {
    await Promise.race([
      new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(Error('không tới pha ' + phase + ' ' + err)), 20000);
        let out = '';
        child.stdout.on('data', c => { out += c; if (out.includes('READY_TO_KILL')) resolve(); if (out.includes('DONE')) reject(Error('chạy hết, không treo ở ' + phase)); });
      }),
      exited.then(x => { throw Error('tiến trình con thoát trước ' + phase + ': ' + JSON.stringify(x) + ' ' + err); })
    ]);
    assert.equal(child.kill('SIGKILL'), true);
    assert.deepEqual(await exited, {code: null, signal: 'SIGKILL'});
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exited.catch(() => {});
  }

  DM.recoverInterrupted(targetDir, undefined, {userDir});
  assert.equal(DM.recoverInterrupted(targetDir, undefined, {userDir}).length, 0, 'phục hồi lần hai không còn việc');
  assert.equal(fs.existsSync(targetFile + '.hakreplace-journal'), false, 'không còn nhật ký thay thế');
  assert.equal(fs.existsSync(path.join(userDir, CompanyJournal.FILE)), false, 'không còn nhật ký công ty');
  const leftovers = fs.readdirSync(targetDir).filter(n => /\.thay-|staging|\.start-|\.done-/.test(n));
  assert.deepEqual(leftovers, [], 'không còn tệp retired/staging: ' + leftovers.join(','));

  const accepted = phase === 'after-commit';
  const expectId = accepted ? newB.databaseId : oldB.databaseId;
  const s = new Store(targetFile);
  try {
    assert.deepEqual(s.db.pragma('integrity_check').map(r => r.integrity_check), ['ok']);
    assert.equal(CT.docTuDb(s.db).databaseId, expectId);
    const db = s.load();
    assert.deepEqual(Object.keys(db.rs), [accepted ? 'o_new' : 'o_orig']);
    assert.equal(db.rs[accepted ? 'o_new' : 'o_orig'].forests.f1.pc[0].klKg, accepted ? 2222 : 1111);
  } finally { s.close(); }
  assert.equal(DsCongTy.tim(DsCongTy.docDs(userDir), MST).databaseId, expectId, 'Registry khớp databaseId của database');
});
