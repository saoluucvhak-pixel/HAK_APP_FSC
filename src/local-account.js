'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {randomBytes, scrypt, timingSafeEqual} = require('node:crypto');
const {promisify} = require('node:util');
const derive = promisify(scrypt);
const COST = {N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024};
const bad = error => ({ok: false, error});
const userName = value => typeof value === 'string' && value.length <= 256 ? value.normalize('NFKC').trim() : '';
const validPassword = value => typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value) <= 256;

class LocalAccount {
  constructor(userDir, {requireSetup = false, now = Date.now} = {}) {
    this.file = path.join(userDir, 'local-account.json');
    this.now = now;
    this.failures = 0;
    this.retryAt = 0;
    this.busy = false;
    this.record = null;
    try {
      const r = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (r?.version !== 1 || !['single', 'account'].includes(r.mode) ||
          ((r.mode === 'account' || (r.mode === 'single' && (r.user !== undefined || r.salt !== undefined || r.hash !== undefined))) && (!userName(r.user) || typeof r.salt !== 'string' || typeof r.hash !== 'string' ||
            !/^[\da-f]{64}$/.test(r.salt) || !/^[\da-f]{64}$/.test(r.hash)))) throw new Error('invalid account');
      if(r.accountId!==undefined&&(typeof r.accountId!=='string'||!/^[a-f0-9]{32}$/.test(r.accountId)))throw Error('invalid account identity');
      if(r.recoveryReceipts!==undefined&&(!Array.isArray(r.recoveryReceipts)||r.recoveryReceipts.some(x=>
        !x||typeof x.id!=='string'||!/^[A-Za-z0-9_-]{22}$/.test(x.id)||!Number.isSafeInteger(x.expiresAt))))throw Error('invalid recovery receipts');
      if (r.lockout !== undefined) {
        const l = r.lockout;
        if (!l || !Number.isInteger(l.failures) || l.failures < 0 || l.failures > 4 ||
            !Number.isSafeInteger(l.retryAt) || l.retryAt < 0) throw new Error('invalid lockout');
        this.failures = l.failures;
        this.retryAt = l.retryAt;
      }
      this.record = r;
      this.mode = r.mode;
    } catch (e) {
      this.mode = e.code === 'ENOENT' ? (requireSetup ? 'setup' : 'single') : 'unavailable';
    }
    this.unlocked = this.mode === 'single';
  }

  status() {
    return {mode: this.mode, unlocked: this.unlocked,
      ...(this.mode === 'account' && this.unlocked && {user: this.record.user}),
      ...(this.mode === 'single' && {protectedSingle: !!this.record?.hash})};
  }

  persist(record, {unlock = true, lockout = {failures: this.failures, retryAt: this.retryAt}} = {}) {
    if(record.user===this.record?.user&&this.record?.accountId) record={...record,accountId:this.record.accountId};
    if(record.accountId===this.record?.accountId&&this.record?.recoveryReceipts&&!record.recoveryReceipts)
      record={...record,recoveryReceipts:this.record.recoveryReceipts};
    record = {...record, lockout};
    const temp = this.file + '.' + randomBytes(8).toString('hex') + '.tmp';
    try {
      fs.mkdirSync(path.dirname(this.file), {recursive: true});
      fs.writeFileSync(temp, JSON.stringify(record) + '\n', {mode: 0o600, flag: 'wx', flush:true});
      fs.renameSync(temp, this.file);
    } finally {
      try { fs.rmSync(temp, {force: true}); } catch (_) { /* không ghi đè cấu hình đang dùng */ }
    }
    this.record = record;
    this.failures = lockout.failures;
    this.retryAt = lockout.retryAt;
    this.mode = record.mode;
    if (unlock) this.unlocked = true;
  }

  ensureRecoveryId() {
    if(this.mode!=='account'||this.unlocked||this.busy)throw Error('Không xác minh được tài khoản đích.');
    if(!this.record.accountId)this.persist({...this.record,accountId:randomBytes(16).toString('hex')},{unlock:false});
    return this.record.accountId;
  }

  /* Đặt lại mật khẩu quản trị khi quên (CHỈ gọi sau khi HAK đã cấp phép bằng giấy phép: src/main.js, kênh account:resetSet).
   * Giữ nguyên tên đăng nhập và dữ liệu; chỉ đổi muối và bản băm. KHÔNG tự đăng nhập: người dùng đăng nhập lại bằng mật khẩu mới. */
  async resetPassword(credentials, recoveryReceipt) {
    if (this.mode !== 'account' || this.unlocked || !this.record) return bad('Không đặt lại được mật khẩu ở chế độ hiện tại.');
    if (this.busy) return bad('Đang xử lý tài khoản. Vui lòng đợi.');
    const password = credentials?.password;
    if (!validPassword(password)) return bad('Mật khẩu phải có ít nhất 8 ký tự và tối đa 256 byte.');
    if (password !== credentials.confirm) return bad('Mật khẩu nhập lại chưa khớp.');
    this.busy = true;
    try {
      const salt = randomBytes(32).toString('hex');
      const hash = (await derive(password, Buffer.from(salt, 'hex'), 32, COST)).toString('hex');
      const receipts = recoveryReceipt && [...(this.record.recoveryReceipts||[]).filter(r=>r.expiresAt>=recoveryReceipt.now),
        {id:recoveryReceipt.id,expiresAt:recoveryReceipt.expiresAt}];
      this.persist({version: 1, mode: 'account', user: this.record.user, salt, hash,
        ...(receipts && {recoveryReceipts:receipts})}, {unlock: false, lockout: {failures: 0, retryAt: 0}});
      return {ok: true, user: this.record.user};
    } catch (_) {
      return bad('Không lưu được mật khẩu mới. Kiểm tra quyền ghi và dung lượng rồi thử lại.');
    } finally {
      this.busy = false;
    }
  }

  // Protected single-user mode retains the administrator verifier for step-up.
  // This primitive does not grant any IPC privilege; the caller must scope authorization.
  async configureSingle(credentials) {
    if (this.mode !== 'setup') return bad('Chỉ chọn chế độ một người dùng khi thiết lập lần đầu.');
    return this.request('create-single', credentials);
  }

  async verifySingle(credentials) {
    if (this.mode !== 'single' || !this.record?.hash) return bad('Chưa thiết lập mật khẩu quản trị một người dùng.');
    return this.request('verify-single', credentials);
  }

  async verifyAdmin(credentials) {
    if (this.mode !== 'account' || !this.unlocked || !this.record?.hash) return bad('Cần đăng nhập quản trị trước khi xác thực lại.');
    return this.request('verify-admin', credentials);
  }

  async request(action, credentials) {
    if (this.mode === 'unavailable') return bad('Không đọc được cấu hình tài khoản trên máy. Kiểm tra quyền truy cập hoặc liên hệ quản trị viên.');
    if (this.busy) return bad('Đang xử lý tài khoản. Vui lòng đợi.');
    const singleCreate = action === 'create-single' && this.mode === 'setup';
    const protectedConversion = action === 'create' && this.mode === 'single' && !!this.record?.hash;
    const create = singleCreate || (action === 'create' && (this.mode === 'setup' || (this.mode === 'single' && !this.record?.hash)));
    const singleVerify = action === 'verify-single' && this.mode === 'single' && !!this.record?.hash;
    const adminVerify = action === 'verify-admin' && this.mode === 'account' && this.unlocked && !!this.record?.hash;
    const verify = protectedConversion || singleVerify || adminVerify || (this.mode === 'account' && (action === 'login' ? !this.unlocked : action === 'disable' && this.unlocked));
    if (!create && !verify) return bad('Thao tác tài khoản không khả dụng ở chế độ hiện tại.');
    if (verify && this.retryAt > this.now()) return bad('Bạn đã nhập sai nhiều lần. Hãy đợi 30 giây rồi thử lại.');

    const user = userName(credentials?.user), password = credentials?.password;
    if (create && (!user || user.length > 64 || /[\p{Cc}\p{Cf}\s]/u.test(user))) return bad('Tên đăng nhập phải có 1–64 ký tự và không chứa khoảng trắng.');
    if (create && !validPassword(password)) return bad('Mật khẩu phải có ít nhất 8 ký tự và tối đa 256 byte.');
    if (create && password !== credentials.confirm) return bad('Mật khẩu nhập lại chưa khớp.');

    this.busy = true;
    try {
      if (create) {
        const salt = randomBytes(32).toString('hex');
        const hash = (await derive(password, Buffer.from(salt, 'hex'), 32, COST)).toString('hex');
        this.persist({version: 1, mode: singleCreate ? 'single' : 'account', user, salt, hash});
      } else {
        const candidate = validPassword(password) ? password : '';
        const hash = await derive(candidate, Buffer.from(this.record.salt, 'hex'), 32, COST);
        if (!timingSafeEqual(hash, Buffer.from(this.record.hash, 'hex')) || user !== this.record.user) {
          const failures = this.failures + 1;
          const lockout = failures >= 5 ? {failures: 0, retryAt: this.now() + 30000} : {failures, retryAt: 0};
          try { this.persist(this.record, {unlock: adminVerify && this.unlocked, lockout}); }
          catch (e) { this.mode = 'unavailable'; this.unlocked = false; throw e; }
          return bad('Tên đăng nhập hoặc mật khẩu không đúng.');
        }
        const lockout = {failures: 0, retryAt: 0};
        if (action === 'disable') this.persist({...this.record, mode: 'single'}, {lockout});
        else if (protectedConversion) this.persist({...this.record, mode: 'account'}, {lockout});
        else {
          if (this.failures || this.retryAt) this.persist(this.record, {unlock: false, lockout});
          if (!singleVerify) this.unlocked = true;
        }
      }
      return {ok: true, ...this.status()};
    } catch (_) {
      return bad('Không xử lý được cấu hình tài khoản. Kiểm tra quyền ghi và dung lượng rồi thử lại.');
    } finally {
      this.busy = false;
    }
  }
}

module.exports = {LocalAccount};
