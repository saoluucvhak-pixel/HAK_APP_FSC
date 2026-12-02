'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {randomBytes, scrypt, timingSafeEqual} = require('node:crypto');
const {promisify} = require('node:util');
const derive = promisify(scrypt);
const COST = {N:131072,r:8,p:1,maxmem:192*1024*1024};
const ROLES = new Set(['admin','entry','view']);
const bad = error => ({ok:false,error});
const name = v => typeof v === 'string' && v.length <= 256 ? v.normalize('NFKC').trim() : '';
const validName = v => v.length > 0 && v.length <= 64 && !/[\p{Cc}\p{Cf}\s]/u.test(v);
const validPassword = v => typeof v === 'string' && v.length >= 8 && Buffer.byteLength(v) <= 256;
const key = v => name(v).toLowerCase();
const validRecord = u => u && typeof u.user === 'string' && validName(u.user) && ROLES.has(u.role) && typeof u.disabled === 'boolean' && typeof u.salt === 'string' && typeof u.hash === 'string' && /^[a-f0-9]{64}$/.test(u.salt) && /^[a-f0-9]{64}$/.test(u.hash);
const validLockout = l => !!l && Number.isInteger(l.failures) && l.failures >= 0 && l.failures <= 4 && Number.isSafeInteger(l.retryAt) && l.retryAt >= 0;
const clearLockout = () => ({failures:0,retryAt:0});
const publicUser = ({user,role,disabled}) => ({user,role,disabled});
class CompanyUsers {
  constructor(dir, {now = Date.now, hasExternalOwner = true} = {}) {
    this.file = path.join(dir,'company-users.json');
    this.users = [];
    this.busy = false;
    this.available = true;
    this.now = now;
    this.hasExternalOwner = hasExternalOwner;
    this.failures = 0;
    this.retryAt = 0;
    try {
      const doc = JSON.parse(fs.readFileSync(this.file,'utf8'));
      if (doc?.version !== 1 || !Array.isArray(doc.users) || !doc.users.every(u => validRecord(u) && (u.lockout === undefined || validLockout(u.lockout))) || new Set(doc.users.map(u=>key(u.user))).size !== doc.users.length) throw Error('invalid registry');
      if (doc.lockout !== undefined) {
        const l = doc.lockout;
        if (!l || !Number.isInteger(l.failures) || l.failures < 0 || l.failures > 4 ||
            !Number.isSafeInteger(l.retryAt) || l.retryAt < 0) throw Error('invalid lockout');
        this.failures = l.failures;
        this.retryAt = l.retryAt;
      }
      this.users = doc.users;
    } catch(e) { if(e.code !== 'ENOENT') this.available = false; }
  }
  list() { return this.available ? {ok:true,users:this.users.map(publicUser)} : bad('Không đọc được danh sách người dùng.'); }
  persist(users, lockout = {failures:this.failures,retryAt:this.retryAt}) {
    const tmp = this.file+'.'+randomBytes(8).toString('hex')+'.tmp';
    fs.mkdirSync(path.dirname(this.file),{recursive:true});
    try {
      fs.writeFileSync(tmp,JSON.stringify({version:1,users,lockout})+'\n',{flag:'wx',mode:0o600});
      fs.renameSync(tmp,this.file);
    } finally { fs.rmSync(tmp,{force:true}); }
    this.users = users;
    this.failures = lockout.failures;
    this.retryAt = lockout.retryAt;
  }
  async add(actor, credentials, reservedName) {
    if(actor !== 'admin' || !this.available || this.busy) return bad('Không có quyền hoặc đang xử lý.');
    const user = name(credentials?.user), role = credentials?.role, password = credentials?.password;
    if(!validName(user) || !ROLES.has(role) || !validPassword(password) || password !== credentials.confirm) return bad('Thông tin tài khoản không hợp lệ.');
    if(key(user) === key(reservedName) || this.users.some(u=>key(u.user)===key(user))) return bad('Tên đăng nhập đã tồn tại.');
    this.busy=true;
    try {
      const salt=randomBytes(32).toString('hex');
      const hash=(await derive(password,Buffer.from(salt,'hex'),32,COST)).toString('hex');
      const record={user,role,disabled:false,salt,hash};
      this.persist([...this.users,record]);
      return {ok:true,user:publicUser(record)};
    } catch(_) { return bad('Không lưu được người dùng.'); }
    finally { this.busy=false; }
  }
  setDisabled(actor,user,disabled) {
    if(actor !== 'admin' || !this.available || this.busy || typeof disabled !== 'boolean') return bad('Không có quyền hoặc đang xử lý.');
    const target=this.users.find(u=>key(u.user)===key(user));
    if(!target) return bad('Không tìm thấy tài khoản.');
    if(!this.hasExternalOwner && disabled && target.role==='admin' && this.users.filter(u=>u.role==='admin'&&!u.disabled).length<=1)
      return bad('Không thể vô hiệu hóa quản trị viên cuối cùng.');
    try { this.persist(this.users.map(u=>u===target?{...u,disabled}:u)); return {ok:true}; }
    catch(_) { return bad('Không lưu được người dùng.'); }
  }
  async changePassword(actor, user, credentials) {
    if(actor !== 'admin' || !this.available || this.busy) return bad('Không có quyền hoặc đang xử lý.');
    const target=this.users.find(u=>key(u.user)===key(user));
    const password=credentials?.password;
    if(!target || !validPassword(password) || password!==credentials.confirm) return bad('Thông tin mật khẩu không hợp lệ.');
    this.busy=true;
    try {
      const salt=randomBytes(32).toString('hex');
      const hash=(await derive(password,Buffer.from(salt,'hex'),32,COST)).toString('hex');
      this.persist(this.users.map(u=>u===target?{...u,salt,hash}:u));
      return {ok:true};
    } catch(_) { return bad('Không lưu được mật khẩu.'); }
    finally { this.busy=false; }
  }
  setRole(actor, user, role) {
    if(actor !== 'admin' || !this.available || this.busy || !ROLES.has(role)) return bad('Không có quyền hoặc vai trò không hợp lệ.');
    const target=this.users.find(u=>key(u.user)===key(user));
    if(!target) return bad('Không tìm thấy tài khoản.');
    if(!this.hasExternalOwner && role!=='admin' && target.role==='admin' && !target.disabled && this.users.filter(u=>u.role==='admin'&&!u.disabled).length<=1)
      return bad('Không thể hạ quyền quản trị viên cuối cùng.');
    try { this.persist(this.users.map(u=>u===target?{...u,role}:u)); return {ok:true}; }
    catch(_) { return bad('Không lưu được vai trò.'); }
  }
  async authenticate(credentials) {
    if(!this.available || this.busy) return bad('Không xử lý được tài khoản.');
    if(this.retryAt > this.now()) return bad('Bạn đã nhập sai nhiều lần. Hãy đợi 30 giây rồi thử lại.');
    const target=this.users.find(u=>key(u.user)===key(credentials?.user));
    if (target?.lockout?.retryAt > this.now()) return bad('Bạn đã nhập sai nhiều lần. Hãy đợi 30 giây rồi thử lại.');
    this.busy=true;
    try {
      const candidate=validPassword(credentials?.password)?credentials.password:'';
      const hash=await derive(candidate,Buffer.from(target?.salt || '0'.repeat(64),'hex'),32,COST);
      const match=timingSafeEqual(hash,Buffer.from(target?.hash || '0'.repeat(64),'hex'));
      if(!target || target.disabled || !validPassword(credentials?.password) || !match) {
        const failures = (target ? target.lockout?.failures || 0 : this.failures) + 1;
        const lockout = failures >= 5 ? {failures:0,retryAt:this.now()+30000} : {failures,retryAt:0};
        try {
          if (target) this.persist(this.users.map(u => u === target ? {...u,lockout} : u));
          else this.persist(this.users, lockout);
        }
        catch (e) { this.available=false; throw e; }
        return bad('Tên đăng nhập hoặc mật khẩu không đúng.');
      }
      // Successful login clears only the target account's throttle, not other accounts.
      if (target.lockout?.failures || target.lockout?.retryAt) this.persist(this.users.map(u => u === target ? {...u,lockout:clearLockout()} : u));
      return {ok:true,...publicUser(target)};
    } catch(_) { return bad('Không xác thực được tài khoản.'); }
    finally { this.busy=false; }
  }
}
module.exports={CompanyUsers};
