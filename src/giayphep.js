'use strict';
/* Giấy phép HAK v4 của app: tạo yêu cầu cho phiên kích hoạt, nhận mã phản hồi + file .haksetup, lưu vào vùng lưu trữ được bảo vệ và
 * KIỂM TRA LẠI trước mỗi lần chạy (chữ ký, mã app, mã máy hiện tại, hạn dùng). Giao thức nằm ở src/capphep.js, mã máy ở src/mamay.js.
 *
 *   - protect/unprotect: hàm bảo vệ dữ liệu do nơi gọi đưa vào (Electron safeStorage = DPAPI trên Windows, gắn với tài khoản Windows đang dùng);
 *     kiểm thử đưa hàm giả. Không có hàm bảo vệ → KHÔNG lưu (không ghi giấy phép dạng thường).
 *   - Phiên yêu cầu (mã HAK4. + khóa riêng X25519) chỉ nằm trong bộ nhớ của tiến trình kích hoạt; đóng cửa sổ là mất, lần sau phải tạo yêu cầu mới
 *     (phản hồi của HAK cho yêu cầu cũ bị từ chối). */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const CP = require('./capphep');
const {maMay} = require('./mamay');

const FILE_NAME = 'license.haklic';
const MAX_STORE = CP.MAX_FILE * 2 + 4096;
/* Tên file giấy phép: chỉ tên file (không có dấu phân cách đường dẫn), kết thúc .haklic. Dùng cho constructor và doiTenFile. */
function kiemTenFile(fileName) {
  if (typeof fileName !== 'string' || !/^[^\\/\0]+\.haklic$/.test(fileName) || fileName === '.haklic') throw new Error('Tên file giấy phép không hợp lệ.');
  return fileName;
}

class GiayPhep {
  /* opts: {dir, product, tenHienThi, issuer, protect, unprotect, now, layMaMay, bypass, fileName}
   *   issuer: khóa công khai Ed25519 của HAK (Base64URL, trường x của JWK). now: () => ms. bypass: bỏ qua kiểm tra (chỉ bản QA / chạy từ mã nguồn). */
  constructor(opts) {
    this.dir = opts.dir;
    this.fileName = opts.fileName ? kiemTenFile(opts.fileName) : FILE_NAME;
    this.file = path.join(opts.dir, this.fileName);
    this.product = opts.product;
    this.tenHienThi = opts.tenHienThi;
    this.issuer = opts.issuer;
    this.protect = opts.protect;
    this.unprotect = opts.unprotect;
    this.now = opts.now || Date.now;
    this.clock = opts.clock || null;
    this.layMaMay = opts.layMaMay || (() => maMay());
    this.bypass = !!opts.bypass;
    this.pending = null;
    this.pendingReset = null;
    this.trangThai = this.bypass ? {valid: true, bypass: true} : {valid: false, code: 'MISSING', reason: 'Chưa kích hoạt.'};
  }

  trustedNow(force = false) {
    if (!this.clock || this.bypass) return this.now();
    const r = this.clock.check({force});
    if (!r.ok) throw Object.assign(new Error(r.error), {code:r.code});
    return r.now;
  }

  // Recheck the signed expiry on every authorization decision, not only at startup.
  get valid() {
    const s = this.trangThai;
    if (s.valid && !s.bypass) {
      try {
        const now = this.trustedNow();
        if (!Number.isSafeInteger(s.expiresAt) || !Number.isFinite(now) || Math.floor(now/1000) >= s.expiresAt)
          this.trangThai = {...s, valid:false, code:'EXPIRED', reason:'Giấy phép đã hết hạn. Cần HAK cấp lại.'};
      } catch (e) {
        this.trangThai = {...s,valid:false,code:e.code || 'CLOCK_UNAVAILABLE',reason:e.message};
      }
    }
    return this.trangThai.valid === true;
  }
  status() {
    const valid = this.valid;
    const s = this.trangThai;
    const daysRemaining = Number.isSafeInteger(s.expiresAt) ? Math.max(0, Math.ceil((s.expiresAt*1000-Math.max(this.now(),this.clock?.high || 0))/86400000)) : null;
    const warningDays = valid && !s.bypass && daysRemaining !== null ? [1,3,7,15,30].find(d=>daysRemaining<=d) || null : null;
    return {valid, daysRemaining, warningDays, bypass: !!s.bypass, code: s.code || null, reason: s.reason || null, product: this.product, tenApp: this.tenHienThi,
      expiresAt: s.expiresAt ? new Date(s.expiresAt * 1000).toISOString() : null};
  }

  /* Đọc và xác minh lại giấy phép đã lưu. Gọi lúc khởi động (mỗi lần chạy) và sau khi kích hoạt. */
  async kiemTra() {
    if (this.bypass) return this.trangThai;
    const lamLoi = (code, reason) => { this.trangThai = {valid: false, code, reason}; return this.trangThai; };
    let raw;
    try {
      const st = fs.statSync(this.file);
      if (!st.isFile() || st.size <= 0 || st.size > MAX_STORE) return lamLoi('UNREADABLE', 'Dữ liệu giấy phép trên máy không hợp lệ. Cần kích hoạt lại.');
      raw = fs.readFileSync(this.file);
    } catch (e) {
      return e.code === 'ENOENT' ? lamLoi('MISSING', 'Chưa kích hoạt.') : lamLoi('UNREADABLE', 'Không đọc được giấy phép trên máy. Cần kích hoạt lại.');
    }
    let stored;
    try {
      stored = JSON.parse(this.unprotect(raw));
      if (!stored || stored.v !== 1 || !stored.session || typeof stored.session.wire !== 'string' || typeof stored.session.secret !== 'string' ||
          typeof stored.authorization !== 'string') throw new Error('bad');
    } catch (e) { return lamLoi('UNREADABLE', 'Dữ liệu giấy phép trên máy không đọc được (khác tài khoản Windows hoặc bị hỏng). Cần kích hoạt lại.'); }
    let machine;
    try { machine = await this.layMaMay(); } catch (e) { return lamLoi('MACHINE', 'Không đọc được định danh của máy: ' + e.message); }
    try {
      const r = CP.moFile(Buffer.from(stored.authorization, 'base64'), {issuer: this.issuer, session: stored.session, machine, product: this.product,
        now: Math.floor(this.trustedNow(true) / 1000)});
      this.trangThai = {valid: true, expiresAt: r.expiresAt, config: r.config};
      return this.trangThai;
    } catch (e) {
      return lamLoi(e.code || 'INVALID', e.code === 'EXPIRED' ? 'Giấy phép đã hết hạn. Cần HAK cấp lại.' :
        e.code === 'OTHER_MACHINE' || e.code === 'OTHER_PRODUCT' ? 'Giấy phép không thuộc máy hoặc ứng dụng này. Cần kích hoạt lại.' :
        'Giấy phép không hợp lệ: ' + e.message);
    }
  }

  /* Giấy phép đúng chữ ký nhưng KHÔNG dùng được vì lý do khác (ví dụ công ty trong giấy phép không khớp dữ liệu trên máy): đánh dấu không hợp lệ kèm lý do
   * để màn kích hoạt hiển thị và người dùng xin cấp lại. Lần chạy sau kiểm tra lại từ đầu. */
  tuChoi(code, reason) {
    if (this.bypass) return this.trangThai;
    this.trangThai = {valid: false, code, reason};
    return this.trangThai;
  }

  /* Phần cấu hình (thông tin công ty) của giấy phép đang hợp lệ, hoặc null. */
  get config() { return this.valid ? (this.trangThai.config || null) : null; }

  /* Tạo phiên yêu cầu MỚI (thay phiên đang chờ). Trả mã HAK4. để người cài gửi HAK. */
  async taoYeuCau() {
    const machine = await this.layMaMay();
    this.pending = CP.phienMoi(this.product, machine);
    return {wire: this.pending.wire, product: this.product, tenApp: this.tenHienThi};
  }

  /* Nhận mã phản hồi HAKA4. + nội dung file .haksetup cho phiên đang chờ; đúng cả hai mới lưu và mở khóa. */
  async nhan(reply, fileBytes, kiemTraThem) {
    const session = this.pending;
    if (!session) return {ok: false, error: 'Chưa có mã yêu cầu của phiên này. Hãy tạo mã yêu cầu rồi gửi HAK.'};
    if (typeof this.protect !== 'function' || typeof this.unprotect !== 'function')
      return {ok: false, error: 'Máy này không có vùng lưu trữ được bảo vệ để lưu giấy phép.'};
    try {
      CP.kiemTraPhanHoi(reply, this.issuer, session);
      const machine = await this.layMaMay();
      const r = CP.moFile(fileBytes, {issuer: this.issuer, session, machine, product: this.product, now: Math.floor(this.trustedNow(true) / 1000)});
      if (this.pending !== session) return {ok:false,code:'SESSION_CHANGED',error:'Phiên yêu cầu đã thay đổi.'};
      if (typeof kiemTraThem === 'function') {
        const check = kiemTraThem(r.config, r.expiresAt);
        if (!check || check.ok !== true) return {ok:false,code:check?.code || 'REJECTED',error:check?.error || 'Giấy phép không đáp ứng điều kiện thay thế.'};
      }
      this.luu({v: 1, session: {wire: session.wire, secret: session.secret}, authorization: Buffer.from(fileBytes).toString('base64')});
      this.pending = null;
      this.trangThai = {valid: true, expiresAt: r.expiresAt, config: r.config};
      return {ok: true, ...this.status()};
    } catch (e) {
      if (e instanceof CP.LoiCapPhep) return {ok: false, error: e.message, code: e.code};
      return {ok: false, error: 'Không lưu được giấy phép: ' + e.message};
    }
  }

  /* ---- Đặt lại mật khẩu quản trị bằng giấy phép HAK ----
   * Dùng đúng bộ xác minh của kích hoạt (chữ ký HAK, yêu cầu còn chờ, đúng máy, đúng mã app, còn hạn) nhưng với phiên yêu cầu RIÊNG, không lưu gì và không
   * đụng tới giấy phép đang dùng. Mỗi lần xác minh đạt dùng hết phiên (một lần): phản hồi cũ, phản hồi của phiên kích hoạt hay giấy phép đã lưu đều không dùng lại được
   * vì mã yêu cầu (nonce + khóa X25519) của phiên đặt lại luôn mới. */
  async taoYeuCauDatLai() {
    const machine = await this.layMaMay();
    this.pendingReset = CP.phienMoi(this.product, machine);
    return {wire: this.pendingReset.wire, product: this.product, tenApp: this.tenHienThi};
  }

  /* kiemTraThem(config) (tùy chọn): kiểm tra thêm phần cấu hình của file hợp lệ, ví dụ công ty phải khớp dữ liệu trên máy. Trả {ok: false, error, code} thì từ chối
   * và KHÔNG dùng hết yêu cầu đang chờ (người dùng còn thử lại được với file đúng công ty). */
  async xacMinhDatLai(reply, fileBytes, kiemTraThem) {
    const session = this.pendingReset;
    if (!session) return {ok: false, error: 'Chưa có mã yêu cầu đặt lại mật khẩu. Hãy bấm Quên mật khẩu quản trị để tạo mã rồi gửi HAK.'};
    try {
      CP.kiemTraPhanHoi(reply, this.issuer, session);
      const machine = await this.layMaMay();
      const r = CP.moFile(fileBytes, {issuer: this.issuer, session, machine, product: this.product, now: Math.floor(this.trustedNow(true) / 1000)});
      if (this.pendingReset !== session) return {ok:false,code:'SESSION_CHANGED',error:'Phiên khôi phục đã thay đổi hoặc đã được sử dụng.'};
      if (typeof kiemTraThem === 'function') { const x = kiemTraThem(r.config); if (x && x.ok === false) return {ok: false, error: x.error, code: x.code}; }
      this.pendingReset = null;   // dùng một lần
      return {ok: true, expiresAt: r.expiresAt, config: r.config};
    } catch (e) {
      if (e instanceof CP.LoiCapPhep) return {ok: false, error: e.message, code: e.code};
      return {ok: false, error: 'Không xác minh được phản hồi: ' + e.message};
    }
  }

  /* Đổi tên file giấy phép đã lưu (cùng thư mục), ví dụ sau kích hoạt khi đã biết mã số thuế công ty. File đích đã có thì bị thay thế.
   * Tên chỉ là tên file (không có dấu phân cách đường dẫn) và kết thúc .haklic. Chưa có file nguồn thì chỉ đổi tên sẽ dùng. */
  doiTenFile(fileName) {
    kiemTenFile(fileName);
    const moi = path.join(this.dir, fileName);
    if (moi !== this.file) {
      try { fs.renameSync(this.file, moi); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    this.fileName = fileName;
    this.file = moi;
  }

  luu(record) {
    const data = this.protect(JSON.stringify(record));
    fs.mkdirSync(this.dir, {recursive: true});
    const temp = this.file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
    try {
      fs.writeFileSync(temp, data, {mode: 0o600, flag: 'wx'});
      /* TC-14: đẩy nội dung tệp tạm xuống đĩa trước khi đổi tên đè, để mất điện ngay sau đổi tên không để lại giấy phép rỗng/dở */
      const fd = fs.openSync(temp, 'r+');
      try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fs.renameSync(temp, this.file);
    } finally {
      try { fs.rmSync(temp, {force: true}); } catch (_) { /* không ghi đè giấy phép đang dùng */ }
    }
  }
}

module.exports = {GiayPhep, FILE_NAME};
