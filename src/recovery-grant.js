'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const HAKR1 = require('./hakr1');

const JOURNAL_STATES = new Set([
  'PREPARED', 'VERIFIED', 'STAGED', 'COMMITTING', 'COMMITTED', 'CLEANED', 'ROLLED_BACK'
]);
const denied = (code = 'RECOVERY_DENIED', error = 'Yêu cầu khôi phục bị từ chối.') => ({ok: false, code, error});
const validPassword = value => typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value) <= 256;

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function writeAtomicSync(file, data, mode = 0o600) {
  fs.mkdirSync(path.dirname(file), {recursive: true, mode: 0o700});
  const tmp = `${file}.${crypto.randomBytes(8).toString('hex')}.tmp`;
  try {
    const fd = fs.openSync(tmp, 'wx', mode);
    try {
      fs.writeFileSync(fd, data);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, file);
  } finally {
    try { fs.rmSync(tmp, {force: true}); } catch (_) {}
  }
}

function scopeKey(scope) {
  const normalized = HAKR1.normalizeScope(scope);
  return sha256Hex(Buffer.from(HAKR1.canonicalJson(normalized), 'utf8'));
}

function validateJournal(j) {
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('Corrupt recovery journal');
  if (j.v !== 1 || !JOURNAL_STATES.has(j.state)) throw new Error('Invalid recovery journal state');
  if (typeof j.txId !== 'string' || !/^[0-9a-f]{32}$/.test(j.txId)) throw new Error('Invalid journal txId');
  if (typeof j.requestId !== 'string' || typeof j.responseId !== 'string') throw new Error('Invalid journal ids');
  if (typeof j.accountFile !== 'string' || !j.accountFile) throw new Error('Invalid journal accountFile');
  HAKR1.normalizeScope(j.scope);
  return j;
}

class RecoveryGrant {
  #grant = null;
  #clockChecked = false;

  constructor({publicKey, journalDir, protect, unprotect, clock = null, requireClockAnchor = false, now = Date.now, audit = null} = {}) {
    if (!journalDir || typeof journalDir !== 'string') throw new Error('journalDir is required');
    this.key = typeof publicKey === 'object' && publicKey?.type === 'public'
      ? publicKey
      : crypto.createPublicKey(publicKey);
    if (this.key.asymmetricKeyType !== 'ed25519') throw new Error('Recovery requires pinned Ed25519 key');
    this.journalDir = journalDir;
    this.protect = protect;
    this.unprotect = unprotect;
    if (requireClockAnchor && !clock) throw new Error('Recovery requires a persisted clock');
    this.clock = clock;
    this.requireClockAnchor = requireClockAnchor;
    this.now = now;
    this.audit = audit;
    this.journalFile = path.join(journalDir, 'recovery-journal.json');
    this.snapshotFile = path.join(journalDir, 'credential-snapshot.bin');
    this.lockFile = path.join(journalDir, 'recovery.lock');
    this.pendingDir = path.join(journalDir, 'pending');
    this.spentDir = path.join(journalDir, 'spent');
    this.spentRespDir = path.join(journalDir, 'spent-resp');
  }

  trustedNowSec() {
    let ms;
    if (this.clock) {
      const requireExisting = this.requireClockAnchor && (this.#clockChecked ||
        [this.pendingDir, this.spentDir, this.spentRespDir, this.journalFile, this.snapshotFile].some(file => {
          try { return !!fs.lstatSync(file); }
          catch (err) { if (err.code === 'ENOENT') return false; throw err; }
        }));
      const r = this.clock.check({force: true, requireExisting});
      if (!r.ok) {
        const err = new Error(r.error || 'Clock unavailable');
        err.code = r.code || 'CLOCK_UNAVAILABLE';
        throw err;
      }
      this.#clockChecked = true;
      ms = r.now;
    } else {
      ms = this.now();
    }
    if (!Number.isSafeInteger(ms) || ms <= 0) {
      const err = new Error('Invalid clock');
      err.code = 'RECOVERY_CLOCK';
      throw err;
    }
    return Math.floor(ms / 1000);
  }

  readJournalOrNull() {
    let raw;
    try {
      raw = fs.readFileSync(this.journalFile, 'utf8');
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      throw e;
    }
    return validateJournal(JSON.parse(raw));
  }

  assertJournalHealthy() {
    const j = this.readJournalOrNull();
    if (j && !['CLEANED', 'ROLLED_BACK'].includes(j.state)) {
      throw Object.assign(new Error('Unresolved recovery journal state: ' + j.state), {code: 'RECOVERY_JOURNAL_DIRTY'});
    }
  }

  pendingPath(scope) {
    return path.join(this.pendingDir, scopeKey(scope) + '.json');
  }

  spentPath(requestId) {
    HAKR1.decodeBase64Url(requestId, 16);
    return path.join(this.spentDir, requestId + '.spent');
  }

  spentRespPath(responseId) {
    HAKR1.decodeBase64Url(responseId, 16);
    return path.join(this.spentRespDir, responseId + '.spent');
  }

  isSpent(requestId, responseId) {
    if (fs.existsSync(this.spentPath(requestId))) return true;
    if (responseId && fs.existsSync(this.spentRespPath(responseId))) return true;
    return false;
  }

  /* Khóa giao dịch: tạo 'wx'. Khóa mồ côi (tiến trình giữ khóa đã chết) được dọn đúng một lần rồi thử lại, để một lần
   * crash không làm app thoát mã 3 mãi mãi. Khóa của tiến trình còn sống vẫn trả RECOVERY_BUSY. */
  acquireLock() {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const fd = fs.openSync(this.lockFile, 'wx', 0o600);
        try { fs.writeFileSync(fd, JSON.stringify({pid: process.pid, at: Date.now()})); }
        catch (e) { try { fs.closeSync(fd); } catch (_) {} try { fs.rmSync(this.lockFile, {force: true}); } catch (_) {} throw e; }
        return fd;
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        if (attempt === 0 && this.lockOrphaned()) { try { fs.rmSync(this.lockFile, {force: true}); } catch (_) {} continue; }
        const err = new Error('Recovery transaction already in progress');
        err.code = 'RECOVERY_BUSY';
        throw err;
      }
    }
  }

  lockOrphaned() {
    let info;
    try { info = JSON.parse(fs.readFileSync(this.lockFile, 'utf8')); } catch (_) { return false; }   // đọc không được: coi như đang giữ
    if (!info || !Number.isSafeInteger(info.pid) || info.pid <= 0 || info.pid === process.pid) return false;
    try { process.kill(info.pid, 0); return false; }
    catch (e) { return e.code === 'ESRCH'; }
  }

  withLock(fn) {
    fs.mkdirSync(this.journalDir, {recursive: true, mode: 0o700});
    const fd = this.acquireLock();
    try {
      return fn();
    } finally {
      try { fs.closeSync(fd); } catch (_) {}
      try { fs.rmSync(this.lockFile, {force: true}); } catch (_) {}
    }
  }

  async withLockAsync(fn) {
    fs.mkdirSync(this.journalDir, {recursive: true, mode: 0o700});
    const fd = this.acquireLock();
    try {
      return await fn();
    } finally {
      try { fs.closeSync(fd); } catch (_) {}
      try { fs.rmSync(this.lockFile, {force: true}); } catch (_) {}
    }
  }

  getPending(context) {
    this.assertJournalHealthy();
    const scope = HAKR1.normalizeScope(context?.scope);
    const file = this.pendingPath(scope);
    let doc;
    try {
      doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      throw e;
    }
    const nowSec = this.trustedNowSec();
    const parsed = HAKR1.parseRequest(doc.wire, nowSec);
    if (parsed.request.machine !== context.machine ||
        parsed.request.installationId !== context.installationId ||
        parsed.request.product !== (context.product || HAKR1.PRODUCT_ID) ||
        !HAKR1.sameScope(parsed.request.scope, scope)) {
      return null;
    }
    return parsed;
  }

  issue(context) {
    return this.withLock(() => {
      this.assertJournalHealthy();
      this.#grant = null;
      const nowSec = this.trustedNowSec();
      const created = HAKR1.createRequest(context, nowSec);
      // Durably supersedes any prior pending request for this exact account & scope.
      writeAtomicSync(this.pendingPath(created.request.scope), JSON.stringify({
        v: 1,
        wire: created.wire,
        requestId: created.request.requestId,
        createdAt: created.request.createdAt,
        expiresAt: created.request.expiresAt
      }) + '\n');
      return created;
    });
  }

  cancel(context) {
    this.#grant = null;
    if (context?.scope) {
      try {
        fs.rmSync(this.pendingPath(context.scope), {force: true});
      } catch (_) {}
    }
  }

  authorize(wire, context) {
    try {
      return this.withLock(() => {
        this.assertJournalHealthy();
        const nowSec = this.trustedNowSec();
        const pending = this.getPending(context);
        if (!pending) return denied('RECOVERY_NO_PENDING', 'Chưa có yêu cầu khôi phục hợp lệ hoặc yêu cầu đã hết hạn.');
        const verified = HAKR1.verifyResponse(wire, {
          publicKey: this.key,
          expectedRequest: pending.request,
          expectedContext: context,
          nowSec
        });
        if (this.isSpent(pending.request.requestId, verified.body.responseId)) {
          return denied('RECOVERY_REPLAY', 'Mã phản hồi khôi phục đã được sử dụng.');
        }
        // Consume pending durably so a second authorize cannot reuse the same requestId.
        fs.rmSync(this.pendingPath(pending.request.scope), {force: true});
        this.#grant = Object.freeze({
          request: pending.request,
          response: verified.body,
          authorizedAt: nowSec,
          expiresAt: verified.grantExpiresAt
        });
        return {ok: true, expiresAt: verified.grantExpiresAt};
      });
    } catch (e) {
      if (e.code === 'RECOVERY_BUSY') return denied('RECOVERY_BUSY', 'Đang xử lý giao dịch khôi phục khác.');
      if (e.code === 'CLOCK_ROLLBACK' || e.code === 'CLOCK_UNAVAILABLE') return denied(e.code, e.message);
      return denied(e.code || 'RECOVERY_DENIED', e.message || 'Xác minh khôi phục thất bại.');
    }
  }

  #writeJournal(journal) {
    validateJournal(journal);
    writeAtomicSync(this.journalFile, JSON.stringify(journal) + '\n');
  }

  #cleanupJournal() {
    try { fs.rmSync(this.snapshotFile, {force: true}); } catch (_) {}
    try { fs.rmSync(this.journalFile, {force: true}); } catch (_) {}
  }

  #markSpent(requestId, responseId, scope, spentAt) {
    const reqEvent = {purpose: HAKR1.PURPOSE, requestId, responseId, scope, spentAt};
    const rPath = this.spentPath(requestId);
    if (!fs.existsSync(rPath)) {
      writeAtomicSync(rPath, JSON.stringify(reqEvent) + '\n');
    }
    const respPath = this.spentRespPath(responseId);
    if (!fs.existsSync(respPath)) {
      writeAtomicSync(respPath, JSON.stringify(reqEvent) + '\n');
    }
  }

  #protectSnapshot(rawBytes) {
    if (typeof this.protect !== 'function' || typeof this.unprotect !== 'function') {
      throw Object.assign(new Error('Protected storage is required for credential snapshot'), {code: 'RECOVERY_NO_PROTECT'});
    }
    const protectedBuf = this.protect(rawBytes.toString('base64'));
    writeAtomicSync(this.snapshotFile, Buffer.isBuffer(protectedBuf) ? protectedBuf : Buffer.from(protectedBuf));
    return sha256Hex(rawBytes);
  }

  #restoreSnapshot(expectedHash, targetFile) {
    const enc = fs.readFileSync(this.snapshotFile);
    const b64 = this.unprotect(enc);
    const raw = Buffer.from(b64, 'base64');
    if (sha256Hex(raw) !== expectedHash) {
      throw new Error('Credential snapshot integrity mismatch');
    }
    writeAtomicSync(targetFile, raw);
  }

  #runAudit(event) {
    if (typeof this.audit === 'function') {
      const res = this.audit(event);
      if (res === false || (res && res.ok === false)) {
        throw Object.assign(new Error('Mandatory recovery audit failed'), {code: 'RECOVERY_AUDIT_FAILED'});
      }
    }
  }

  async reset(account, resolveContext, credentials, revokeSession, {onPhase} = {}) {
    const password = credentials?.password;
    if (!validPassword(password)) {
      return {ok: false, code: 'RECOVERY_INPUT', error: 'Mật khẩu phải có ít nhất 8 ký tự và tối đa 256 byte.'};
    }
    if (password !== credentials.confirm) {
      return {ok: false, code: 'RECOVERY_INPUT', error: 'Mật khẩu nhập lại chưa khớp.'};
    }
    const grant = this.#grant;
    if (!grant) return denied();
    this.#grant = null;

    try {
      return await this.withLockAsync(async () => {
        this.assertJournalHealthy();
        const nowSec = this.trustedNowSec();
        const current = resolveContext();
        const currentScope = HAKR1.normalizeScope(current?.scope);
        if (nowSec < grant.authorizedAt - HAKR1.CLOCK_SKEW_SEC ||
            nowSec >= grant.expiresAt ||
            current?.product !== grant.request.product ||
            current?.machine !== grant.request.machine ||
            current?.installationId !== grant.request.installationId ||
            !HAKR1.sameScope(currentScope, grant.request.scope) ||
            account?.mode !== 'account' ||
            account.unlocked ||
            account.busy ||
            !account.file ||
            account.record?.user !== grant.request.scope.accountId) {
          return denied();
        }
        if (this.isSpent(grant.request.requestId, grant.response.responseId)) {
          return denied('RECOVERY_REPLAY', 'Mã phản hồi khôi phục đã được sử dụng.');
        }

        const txId = crypto.randomBytes(16).toString('hex');
        const baseJournal = {
          v: 1,
          txId,
          requestId: grant.request.requestId,
          responseId: grant.response.responseId,
          scope: grant.request.scope,
          accountFile: account.file,
          authorizedAt: grant.authorizedAt
        };

        // 1. PREPARED
        let journal = {...baseJournal, state: 'PREPARED'};
        this.#writeJournal(journal);
        if (onPhase) await onPhase('PREPARED', journal);

        // 2. VERIFIED
        journal = {...journal, state: 'VERIFIED'};
        this.#writeJournal(journal);
        if (onPhase) await onPhase('VERIFIED', journal);

        // 3. STAGED (protect credential snapshot + verify mandatory audit before commit)
        const originalBytes = fs.readFileSync(account.file);
        const snapshotHash = this.#protectSnapshot(originalBytes);
        journal = {...journal, state: 'STAGED', snapshotHash};
        this.#writeJournal(journal);
        if (onPhase) await onPhase('STAGED', journal);

        try {
          // Mandatory audit check before mutating credential.
          this.#runAudit({
            phase: 'STAGED',
            purpose: HAKR1.PURPOSE,
            requestId: grant.request.requestId,
            responseId: grant.response.responseId,
            scope: grant.request.scope
          });

          // 4. COMMITTING
          journal = {...journal, state: 'COMMITTING'};
          this.#writeJournal(journal);
          if (onPhase) await onPhase('COMMITTING', journal);

          const result = await account.resetPassword(credentials);
          if (!result || !result.ok) {
            throw Object.assign(new Error(result?.error || 'Credential write failed'), {code: result?.code || 'RECOVERY_WRITE_FAILED'});
          }

          const stagedHash = sha256Hex(fs.readFileSync(account.file));
          // 5. COMMITTED
          const committed = {...journal, state: 'COMMITTED', stagedHash, committedAt: nowSec};
          this.#writeJournal(committed);
          journal = committed;
          if (onPhase) await onPhase('COMMITTED', journal);

          // Consume + revoke session + final audit
          this.#markSpent(grant.request.requestId, grant.response.responseId, grant.request.scope, nowSec);
          if (typeof revokeSession === 'function') revokeSession(grant.request);
          this.#runAudit({
            phase: 'COMMITTED',
            purpose: HAKR1.PURPOSE,
            requestId: grant.request.requestId,
            responseId: grant.response.responseId,
            scope: grant.request.scope
          });

          // 6. CLEANED
          journal = {...journal, state: 'CLEANED'};
          this.#writeJournal(journal);
          if (onPhase) await onPhase('CLEANED', journal);
          this.#cleanupJournal();

          return {ok: true, user: result.user};
        } catch (err) {
          // Rollback if pre-commit; roll-forward if already COMMITTED.
          if (journal.state === 'COMMITTED') {
            this.#markSpent(grant.request.requestId, grant.response.responseId, grant.request.scope, nowSec);
            if (typeof revokeSession === 'function') revokeSession(grant.request);
            journal = {...journal, state: 'CLEANED'};
            this.#writeJournal(journal);
            this.#cleanupJournal();
            return {ok: true, user: account.record?.user};
          }
          try {
            this.#restoreSnapshot(snapshotHash, account.file);
            if (typeof account.reload === 'function') account.reload();
            this.#writeJournal({...journal, state: 'ROLLED_BACK'});
            this.#cleanupJournal();
          } catch (_) {}
          return denied(err.code || 'RECOVERY_ABORTED', err.message || 'Giao dịch khôi phục đã hoàn tác.');
        }
      });
    } catch (e) {
      if (e.code === 'RECOVERY_BUSY') return denied('RECOVERY_BUSY', 'Đang xử lý giao dịch khôi phục khác.');
      return denied(e.code || 'RECOVERY_DENIED', e.message || 'Khôi phục thất bại.');
    }
  }

  recover({revokeSession, reloadAccount} = {}) {
    return this.withLock(() => {
      const j = this.readJournalOrNull();
      if (!j) return {recovered: false};
      if (j.state === 'CLEANED' || j.state === 'ROLLED_BACK') {
        this.#cleanupJournal();
        return {recovered: false};
      }
      if (['PREPARED', 'VERIFIED', 'STAGED'].includes(j.state)) {
        if (j.snapshotHash && fs.existsSync(this.snapshotFile)) {
          this.#restoreSnapshot(j.snapshotHash, j.accountFile);
          if (typeof reloadAccount === 'function') reloadAccount(j.accountFile);
        }
        this.#writeJournal({...j, state: 'ROLLED_BACK'});
        this.#cleanupJournal();
        return {recovered: true, action: 'rolled_back', from: j.state};
      }
      if (j.state === 'COMMITTING') {
        const currentHash = fs.existsSync(j.accountFile) ? sha256Hex(fs.readFileSync(j.accountFile)) : '';
        if (j.stagedHash && currentHash === j.stagedHash) {
          this.#markSpent(j.requestId, j.responseId, j.scope, j.committedAt || this.trustedNowSec());
          if (typeof revokeSession === 'function') revokeSession({requestId: j.requestId, scope: j.scope});
          this.#runAudit({phase: 'RECOVERED_COMMITTED', purpose: HAKR1.PURPOSE, requestId: j.requestId, responseId: j.responseId, scope: j.scope});
          this.#writeJournal({...j, state: 'CLEANED'});
          this.#cleanupJournal();
          return {recovered: true, action: 'rolled_forward', from: 'COMMITTING'};
        }
        if (!j.snapshotHash || !fs.existsSync(this.snapshotFile)) {
          throw new Error('Missing credential snapshot during COMMITTING recovery');
        }
        this.#restoreSnapshot(j.snapshotHash, j.accountFile);
        if (typeof reloadAccount === 'function') reloadAccount(j.accountFile);
        this.#writeJournal({...j, state: 'ROLLED_BACK'});
        this.#cleanupJournal();
        return {recovered: true, action: 'rolled_back', from: 'COMMITTING'};
      }
      if (j.state === 'COMMITTED') {
        this.#markSpent(j.requestId, j.responseId, j.scope, j.committedAt || this.trustedNowSec());
        if (typeof revokeSession === 'function') revokeSession({requestId: j.requestId, scope: j.scope});
        this.#runAudit({phase: 'RECOVERED_COMMITTED', purpose: HAKR1.PURPOSE, requestId: j.requestId, responseId: j.responseId, scope: j.scope});
        this.#writeJournal({...j, state: 'CLEANED'});
        this.#cleanupJournal();
        return {recovered: true, action: 'rolled_forward', from: 'COMMITTED'};
      }
      throw new Error('Unhandled journal state');
    });
  }
}

function getInstallationId(userDir) {
  const file = path.join(userDir, 'installation-id.json');
  try {
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (doc?.v !== 1) throw new Error('Invalid installation-id version');
    HAKR1.decodeBase64Url(doc.installationId, 16);
    return doc.installationId;
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const installationId = HAKR1.encodeBase64Url(crypto.randomBytes(16));
  writeAtomicSync(file, JSON.stringify({v: 1, installationId}) + '\n');
  return installationId;
}

module.exports = {RecoveryGrant, writeAtomicSync, getInstallationId};
