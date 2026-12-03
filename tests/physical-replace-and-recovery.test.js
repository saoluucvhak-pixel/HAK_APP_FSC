'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn} = require('node:child_process');
const {Store, SCHEMA_VERSION} = require('../src/store');
const DM = require('../src/datamove');
const Manifest = require('../src/backup-manifest');
const CT = require('../src/congtygp');
const DsCongTy = require('../src/congty-ds');
const KhoSaoLuu = require('../src/khosaoluu');
const CompanyJournal = require('../src/company-journal');

const MST = '0123456789';
const GP = CT.docCauHinh({TenCty: 'Công ty Gỗ FSC', DiaChi: 'Quảng Ninh', MST});

function seedBusinessData(store, {ownerId = 'o1', forestId = 'f1', maRung = 'R01', klKg = 12500} = {}) {
  const data = {
    v: 2,
    rs: {
      [ownerId]: {
        id: ownerId,
        info: {ten: 'Nguyễn Văn A', ma: 'CR01', cccd: '001090000001'},
        forests: {
          [forestId]: {
            id: forestId,
            info: {maRung, tenRung: 'Rừng Keo ' + maRung, dienTich: 5.5},
            doi: [{id: 'd1', ten: 'Đội 1', hinhThuc: 'khoan'}],
            hdvc: [{id: 'h1', soHD: '01/2026/HDVC'}],
            nc: [{id: 'n1', ten: 'Lê Văn B', doiId: 'd1'}],
            dx: [{id: 'x1', bienSo: '14C-12345', hdvcId: 'h1'}],
            pc: [{id: 'p1', soPhieu: 'PC01', klKg, hdvcId: 'h1', xeId: 'x1'}],
            nhatKy: [{at: '2026-12-01T00:00:00.000Z', hanh: 'tao'}]
          }
        }
      }
    }
  };
  store.save(data);
  return data;
}

function makeBoundDb(file, {mst = MST, seedOpts} = {}) {
  const s = new Store(file);
  const gp = CT.docCauHinh({TenCty: 'Công ty Gỗ FSC', DiaChi: 'Quảng Ninh', MST: mst});
  CT.ganVaoStore(s, gp);
  if (seedOpts !== false) seedBusinessData(s, seedOpts);
  const binding = CT.docTuDb(s.db);
  const version = s.db.pragma('user_version', {simple: true});
  s.close();
  return {binding, version};
}

test('replaceDatabase thực hiện giao dịch 7 pha, bảo toàn dữ liệu nghiệp vụ và tạo snapshot nguồn/đích', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-replace-ok-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const targetDir = path.join(dir, 'target'), backupDir = path.join(dir, 'bk');
  fs.mkdirSync(targetDir); fs.mkdirSync(backupDir);
  const targetFile = path.join(targetDir, 'hakqn.sqlite');
  const sourceFile = path.join(dir, 'source.sqlite');

  const targetStore = new Store(targetFile);
  CT.ganVaoStore(targetStore, GP);
  seedBusinessData(targetStore, {ownerId: 'o_old', forestId: 'f_old', maRung: 'OLD', klKg: 1000});
  const targetBinding = CT.docTuDb(targetStore.db);

  // Tạo source SQLite nhất quán (kể cả WAL) có cùng databaseId và dữ liệu mới
  await targetStore.db.backup(sourceFile);
  const srcTmpStore = new Store(sourceFile);
  seedBusinessData(srcTmpStore, {ownerId: 'o_new', forestId: 'f_new', maRung: 'NEW01', klKg: 25400});
  const srcVersion = srcTmpStore.db.pragma('user_version', {simple: true});
  srcTmpStore.close();
  Manifest.write(sourceFile, targetBinding, srcVersion, new Date().toISOString(), '3.9.1', 'manual');

  const res = await DM.replaceDatabase({
    sourceFile, targetFile, targetStore, backupDir, supportedVersion: SCHEMA_VERSION,
    openNew: f => new Store(f, {backupDir})
  });
  try {
    assert.equal(res.ok, true);
    assert.equal(res.databaseIdChanged, false);
    assert.ok(fs.existsSync(res.destBackup));
    assert.ok(fs.existsSync(res.srcBackup));
    assert.equal(fs.existsSync(targetFile + '.hakreplace-journal'), false);
    const loaded = res.newStore.load();
    assert.ok(loaded.rs.o_new);
    assert.equal(loaded.rs.o_old, undefined);
    assert.equal(loaded.rs.o_new.forests.f_new.pc[0].klKg, 25400);
    assert.equal(CT.docTuDb(res.newStore.db).databaseId, targetBinding.databaseId);
  } finally {
    res.newStore.close();
  }
});

test('replaceDatabase đồng bộ Registry nguyên tử khi đổi databaseId có xác thực và chặn đổi âm thầm', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-replace-uuid-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const userDir = path.join(dir, 'ud'), targetDir = path.join(dir, 'target'), backupDir = path.join(dir, 'bk');
  fs.mkdirSync(userDir); fs.mkdirSync(targetDir); fs.mkdirSync(backupDir);
  const targetFile = path.join(targetDir, 'hakqn.sqlite');
  const sourceFile = path.join(dir, 'source.sqlite');

  const {binding: oldB} = makeBoundDb(targetFile, {seedOpts: {maRung: 'OLD'}});
  const {binding: newB, version: srcVer} = makeBoundDb(sourceFile, {seedOpts: {maRung: 'NEW', klKg: 99000}});
  assert.notEqual(oldB.databaseId, newB.databaseId);
  Manifest.write(sourceFile, newB, srcVer, new Date().toISOString(), '3.9.1', 'manual');

  let ds = DsCongTy.them(DsCongTy.docDs(userDir), {mst: MST, ten: 'Cty FSC', dataDir: targetDir, databaseId: oldB.databaseId});
  DsCongTy.ghiDs(userDir, ds);

  // Chặn đổi databaseId không được ủy quyền
  await assert.rejects(() => DM.replaceDatabase({
    sourceFile, targetFile, backupDir, supportedVersion: SCHEMA_VERSION,
    openNew: f => new Store(f), userDir, mst: MST, allowDatabaseIdChange: false
  }), {code: 'DB_ID_MISMATCH'});

  // Cho phép khi có xác thực & hợp đồng Registry
  const res = await DM.replaceDatabase({
    sourceFile, targetFile, backupDir, supportedVersion: SCHEMA_VERSION,
    openNew: f => new Store(f), userDir, mst: MST, allowDatabaseIdChange: true, authorized: true
  });
  try {
    assert.equal(res.ok, true);
    assert.equal(res.databaseIdChanged, true);
    assert.equal(CT.docTuDb(res.newStore.db).databaseId, newB.databaseId);
    assert.equal(DsCongTy.tim(DsCongTy.docDs(userDir), MST).databaseId, newB.databaseId);
    assert.equal(fs.existsSync(path.join(userDir, CompanyJournal.FILE)), false);
  } finally {
    res.newStore.close();
  }
});

test('fault injection tại mọi pha replaceDatabase hoàn tác nhất quán và recoverInterrupted idempotent', async t => {
  const phases = ['before-journal', 'before-registry-journal', 'after-journal', 'stage', 'snapshot', 'after-retire-main', 'after-replace', 'after-registry', 'postcheck', 'before-cleanup', 'after-commit'];
  for (const phase of phases) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-fi-' + phase + '-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const userDir = path.join(dir, 'ud'), targetDir = path.join(dir, 'target'), backupDir = path.join(dir, 'bk');
    fs.mkdirSync(userDir); fs.mkdirSync(targetDir); fs.mkdirSync(backupDir);
    const targetFile = path.join(targetDir, 'hakqn.sqlite');
    const sourceFile = path.join(dir, 'source.sqlite');

    const {binding: oldB} = makeBoundDb(targetFile, {seedOpts: {ownerId: 'o_orig', forestId: 'f_orig', maRung: 'ORIG', klKg: 1111}});
    const {binding: newB, version: srcVer} = makeBoundDb(sourceFile, {seedOpts: {ownerId: 'o_new', forestId: 'f_new', maRung: 'NEW', klKg: 2222}});
    Manifest.write(sourceFile, newB, srcVer, new Date().toISOString(), '3.9.1', 'manual');

    const ds = DsCongTy.them(DsCongTy.docDs(userDir), {mst: MST, ten: 'Cty FSC', dataDir: targetDir, databaseId: oldB.databaseId});
    DsCongTy.ghiDs(userDir, ds);

    const simulateCrash = ['before-registry-journal', 'after-retire-main', 'after-replace', 'after-registry', 'after-commit'].includes(phase);
    await assert.rejects(() => DM.replaceDatabase({
      sourceFile, targetFile, backupDir, supportedVersion: SCHEMA_VERSION,
      openNew: f => new Store(f), userDir, mst: MST, allowDatabaseIdChange: true, authorized: true,
      hooks: {step: name => {
        if (name === phase) {
          const err = new Error('Injected fault at ' + phase);
          if (phase === 'stage') err.code = 'ENOSPC';
          if (phase === 'snapshot') err.code = 'EIO';
          if (simulateCrash) err.simulateCrash = true;
          throw err;
        }
      }}
    }));

    if (simulateCrash) {
      // Idempotent recovery: gọi nhiều lần không lỗi và khôi phục đúng bản gốc
      assert.throws(() => DM.recoverInterrupted(targetDir), {code: 'REGISTRY_CONTEXT_REQUIRED'});
      const journalPath = targetFile + '.hakreplace-journal';
      assert.ok(fs.existsSync(journalPath));
      if (phase==='before-registry-journal') {
        assert.equal(fs.existsSync(path.join(userDir,CompanyJournal.FILE)),false);
        assert.equal(CT.docDuLieu(targetFile).databaseId,oldB.databaseId);
      }
      if (phase==='after-commit') {
        const registryFile=path.join(userDir,DsCongTy.FILE), registry=fs.readFileSync(registryFile);
        const companyJournal=path.join(userDir,CompanyJournal.FILE), journalBytes=fs.readFileSync(companyJournal);
        fs.writeFileSync(registryFile,'{corrupt registry');
        assert.throws(()=>DM.recoverInterrupted(targetDir,undefined,{userDir}),{code:'REPLACE_RECOVERY_REQUIRED'});
        assert.throws(()=>CompanyJournal.rollback(userDir),{code:'DATABASE_REPLACE_RECOVERY_REQUIRED'});
        assert.throws(()=>CompanyJournal.commit(userDir),{code:'DATABASE_REPLACE_RECOVERY_REQUIRED'});
        assert.deepEqual(fs.readFileSync(companyJournal),journalBytes);
        assert.equal(CT.docDuLieu(targetFile).databaseId,newB.databaseId);
        assert.ok(fs.existsSync(journalPath));
        fs.writeFileSync(registryFile,registry);
      }
      DM.recoverInterrupted(targetDir, undefined, {userDir});
      DM.recoverInterrupted(targetDir, undefined, {userDir});
      assert.equal(fs.existsSync(journalPath), false);
    }

    const accepted = phase === 'after-commit';
    const expected = accepted ? newB.databaseId : oldB.databaseId;
    const check = new Store(targetFile);
    try {
      assert.equal(CT.docTuDb(check.db).databaseId, expected, phase);
      assert.ok(check.load().rs[accepted ? 'o_new' : 'o_orig'], phase);
      assert.equal(DsCongTy.tim(DsCongTy.docDs(userDir), MST).databaseId, expected, phase);
    } finally { check.close(); }
  }
});

test('journal hỏng chặn phục hồi thay thế database và không tạo database trắng khi file mất', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-badj-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const targetDir = path.join(dir, 'target'), backupDir = path.join(dir, 'bk');
  fs.mkdirSync(targetDir); fs.mkdirSync(backupDir);
  const targetFile = path.join(targetDir, 'hakqn.sqlite');
  const sourceFile = path.join(dir, 'source.sqlite');
  const {binding, version} = makeBoundDb(sourceFile);
  Manifest.write(sourceFile, binding, version, new Date().toISOString(), '3.9.1', 'manual');

  await assert.rejects(() => DM.replaceDatabase({
    sourceFile, targetFile, backupDir, supportedVersion: SCHEMA_VERSION,
    requireExistingTarget: true, openNew: f => new Store(f)
  }), {code: 'MISSING_TARGET'});
  assert.equal(fs.existsSync(targetFile), false);

  fs.writeFileSync(targetFile + '.hakreplace-journal', '{corrupt-json');
  assert.throws(() => DM.recoverInterrupted(targetDir), {code: 'CORRUPT_JOURNAL'});
  // A new request cannot erase a journal that it does not own.
  const old = makeBoundDb(targetFile);
  await assert.rejects(() => DM.replaceDatabase({
    sourceFile, targetFile, backupDir, supportedVersion: SCHEMA_VERSION,
    userDir: dir, mst: MST, authorized: true, allowDatabaseIdChange: true, openNew: f => new Store(f)
  }), {code: 'CORRUPT_JOURNAL'});
  assert.equal(fs.readFileSync(targetFile + '.hakreplace-journal', 'utf8'), '{corrupt-json');
  assert.equal(CT.docDuLieu(targetFile).databaseId, old.binding.databaseId);
});

test('replaceDatabase binds source approval and staging to the original manifest', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-replace-source-change-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const targetDir = path.join(dir, 'target');
  fs.mkdirSync(targetDir);
  const targetFile = path.join(targetDir, 'hakqn.sqlite');
  const sourceFile = path.join(dir, 'source.sqlite');
  const target = makeBoundDb(targetFile);
  fs.copyFileSync(targetFile, sourceFile);
  Manifest.write(sourceFile, target.binding, target.version, new Date().toISOString(), '3.9.1', 'manual');
  const approved = Manifest.digest(sourceFile).sha256;
  const options = {sourceFile, targetFile, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f)};
  const before = Manifest.digest(targetFile);

  await assert.rejects(() => DM.replaceDatabase({...options, expectedSourceSha256: '0'.repeat(64)}), {code: 'SOURCE_CHANGED'});
  await assert.rejects(() => DM.replaceDatabase({
    ...options, expectedSourceSha256: approved, hooks: {step: phase => {
      if (phase !== 'precheck') return;
      const updated = new Store(sourceFile);
      try { seedBusinessData(updated, {ownerId: 'o_changed', maRung: 'CHANGED'}); }
      finally { updated.close(); }
    }}
  }), {code: 'STAGE_HASH_MISMATCH'});
  assert.deepEqual(Manifest.digest(targetFile), before);
  assert.equal(fs.existsSync(targetFile + '.hakreplace-journal'), false);
});

test('legacy JSON độc lập yêu cầu chứng cứ nguồn gốc đáng tin cậy và bảo toàn databaseId đích', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-legacy-json-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const dbFile = path.join(dir, 'hakqn.sqlite');
  const s = new Store(dbFile);
  CT.ganVaoStore(s, GP);
  seedBusinessData(s, {ownerId: 'o_cur', forestId: 'f_cur', maRung: 'CUR', klKg: 500});
  const targetBinding = CT.docTuDb(s.db);

  const jsonFile = path.join(dir, 'legacy-standalone.json');
  const legacyPayload = {
    v: 2,
    congTy: {gp0123456789: {id: 'gp0123456789', ten: 'Công ty Gỗ FSC', mst: MST}},
    rs: {
      o_leg: {
        id: 'o_leg',
        info: {ten: 'Chủ rừng Legacy', ma: 'LEG01'},
        forests: {
          f_leg: {
            id: 'f_leg',
            info: {maRung: 'LEG-R01', tenRung: 'Rừng Legacy', dienTich: 3.2},
            doi: [], hdvc: [], nc: [], dx: [],
            pc: [{id: 'p1', soPhieu: 'PC-LEG', klKg: 18500}]
          }
        }
      }
    }
  };
  fs.writeFileSync(jsonFile, JSON.stringify(legacyPayload));

  // Không có chứng cứ nguồn gốc đáng tin cậy -> chặn (không tự gán công ty từ tên/MST tự khai)
  assert.equal(KhoSaoLuu.classifyJsonRecovery(targetBinding, jsonFile, legacyPayload), 'ambiguous-legacy');
  assert.throws(() => KhoSaoLuu.prepareLegacyJsonRecovery(s, jsonFile, SCHEMA_VERSION), /ambiguous-legacy/);

  // Có chứng cứ nguồn gốc đáng tin cậy -> cho phép qua one-shot plan và giữ nguyên databaseId đích
  const plan = KhoSaoLuu.prepareLegacyJsonRecovery(s, jsonFile, SCHEMA_VERSION, {trusted: true, mst: MST});
  assert.equal(plan.kind, 'legacy-json-provenance-confirmation-required');
  KhoSaoLuu.commitRecovery(s, plan);
  try {
    const after = s.load();
    assert.ok(after.rs.o_leg);
    assert.equal(after.rs.o_leg.forests.f_leg.pc[0].klKg, 18500);
    assert.equal(CT.docTuDb(s.db).databaseId, targetBinding.databaseId);
  } finally {
    s.close();
  }
});

for (const phase of ['before-registry-journal','after-retire-main']) test('SIGKILL và phục hồi replaceDatabase tại '+phase, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-replace-sigkill-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const targetDir = path.join(dir, 'target'), backupDir = path.join(dir, 'bk');
  fs.mkdirSync(targetDir); fs.mkdirSync(backupDir);
  const targetFile = path.join(targetDir, 'hakqn.sqlite');
  const sourceFile = path.join(dir, 'source.sqlite');

  const s0 = new Store(targetFile);
  CT.ganVaoStore(s0, GP);
  seedBusinessData(s0, {ownerId: 'o1', forestId: 'f1', maRung: 'R-ORIG', klKg: 15000});
  const oldB = CT.docTuDb(s0.db);
  const userDir=phase==='before-registry-journal' ? path.join(dir,'ud') : '';
  if(!userDir) await s0.db.backup(sourceFile);
  s0.close();
  if(userDir) {
    fs.mkdirSync(userDir);
    DsCongTy.ghiDs(userDir,DsCongTy.them(DsCongTy.docDs(userDir),{
      mst:MST,ten:'Cty FSC',dataDir:targetDir,databaseId:oldB.databaseId
    }));
  }
  const sSrc = new Store(sourceFile);
  if(userDir) CT.ganVaoStore(sSrc,GP);
  seedBusinessData(sSrc, {ownerId: 'o2', forestId: 'f2', maRung: 'R-NEW', klKg: 32000});
  const srcVer = sSrc.db.pragma('user_version', {simple: true});
  const sourceBinding=CT.docTuDb(sSrc.db);
  sSrc.close();
  Manifest.write(sourceFile, sourceBinding, srcVer, new Date().toISOString(), '3.9.1', 'manual');

  const script = `
    const DM = require(process.argv[1]);
    const {Store, SCHEMA_VERSION} = require(process.argv[2]);
    DM.replaceDatabase({
      sourceFile: process.argv[3], targetFile: process.argv[4], backupDir: process.argv[5],
      supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f),
      ...(process.argv[7]&&{userDir:process.argv[7],mst:process.argv[8],allowDatabaseIdChange:true,authorized:true}),
      hooks: {step: async name => {
        if (name === process.argv[6]) {
          require('node:fs').writeSync(1,'READY_TO_KILL');
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0);
        }
      }}
    }).catch(e => { console.error(e); process.exit(2); });
  `;
  const child = spawn(process.execPath, ['-e', script, require.resolve('../src/datamove'), require.resolve('../src/store'), sourceFile, targetFile, backupDir, phase, userDir, MST], {stdio: ['ignore', 'pipe', 'pipe']});
  const exited = new Promise((resolve,reject) => {
    child.once('error',reject);
    child.once('exit',(code,signal)=>resolve({code,signal}));
  });
  let timer;
  try {
    await Promise.race([
      new Promise((resolve,reject)=>{
        timer=setTimeout(()=>reject(Error('Child did not reach '+phase)),10000);
        child.stdout.once('data',chunk=>{
          if (String(chunk).includes('READY_TO_KILL')) resolve();
        });
      }),
      exited.then(({code,signal})=>{throw Error('Child exited before '+phase+': '+(signal||code));})
    ]);
    assert.equal(child.kill('SIGKILL'),true);
    assert.deepEqual(await exited,{code:null,signal:'SIGKILL'});
  } finally {
    clearTimeout(timer);
    if (child.exitCode===null&&child.signalCode===null) child.kill('SIGKILL');
    await exited.catch(()=>{});
  }

  if(userDir) assert.equal(fs.existsSync(path.join(userDir,CompanyJournal.FILE)),false);
  // Idempotent recovery sau SIGKILL
  const r1 = DM.recoverInterrupted(targetDir,undefined,{userDir});
  assert.ok(r1.length >= 1);
  const r2 = DM.recoverInterrupted(targetDir,undefined,{userDir});
  assert.equal(r2.length, 0);
  if(userDir) assert.equal(DsCongTy.tim(DsCongTy.docDs(userDir),MST).databaseId,oldB.databaseId);

  const s = new Store(targetFile);
  try {
    assert.equal(CT.docTuDb(s.db).databaseId, oldB.databaseId);
    const loaded = s.load();
    assert.ok(loaded.rs.o1);
    assert.equal(loaded.rs.o1.forests.f1.info.maRung, 'R-ORIG');
    assert.equal(loaded.rs.o1.forests.f1.pc[0].klKg, 15000);
    assert.equal(loaded.rs.o1.forests.f1.doi[0].id, 'd1');
    assert.equal(loaded.rs.o1.forests.f1.hdvc[0].id, 'h1');
    assert.equal(loaded.rs.o1.forests.f1.nc[0].doiId, 'd1');
    assert.equal(loaded.rs.o1.forests.f1.dx[0].hdvcId, 'h1');
  } finally { s.close(); }
});
