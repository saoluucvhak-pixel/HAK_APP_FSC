'use strict';

function afterAutoBackup(chinh, run, timeoutMs = 15000) {
  return async (...args) => {
    if (!chinh.autoBkP) return run(...args);
    const store = chinh.store, license = chinh.license, account = chinh.localAccount;
    const member = chinh.memberSession, scope = chinh.accountScope;
    let timer;
    const timedOut = new Promise(resolve => { timer = setTimeout(() => resolve(true), timeoutMs); });
    try {
      // Auto backup is queued. Wait for any newer tail as part of the same deadline.
      while (chinh.autoBkP) {
        const pending = chinh.autoBkP;
        if (await Promise.race([pending.then(() => false, () => false), timedOut])) {
          return {ok: false, code: 'BACKUP_BUSY', error: 'Tự sao lưu đang chạy. Đợi sao lưu hoàn tất rồi thử lại.'};
        }
        if (chinh.autoBkP === pending) break;
      }
    } finally {
      clearTimeout(timer);
    }
    if (store !== chinh.store || license !== chinh.license || account !== chinh.localAccount ||
        member !== chinh.memberSession || scope !== chinh.accountScope || !chinh.sessionUnlocked()) {
      return {ok: false, code: 'ACCOUNT_LOCKED', error: 'Phiên làm việc đã thay đổi.'};
    }
    if (chinh.relocating || chinh.drainingCompany || chinh.relaunchingCompany) {
      return {ok: false, code: 'DANG_BAN', error: 'Đang chuyển dữ liệu hoặc công ty. Đợi hoàn tất rồi thử lại.'};
    }
    if (!chinh.licenseOk()) return chinh.licenseDenied();
    return run(...args);
  };
}

module.exports = {afterAutoBackup};
