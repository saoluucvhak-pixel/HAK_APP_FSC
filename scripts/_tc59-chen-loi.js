'use strict';
/* CHỈ DÙNG TRONG KIỂM THỬ (scripts/e2e-tc59-loi-giua-chep-commit.js): nạp trước vào tiến trình chính Electron bằng NODE_OPTIONS=--require,
 * KHÔNG có trong mã sản phẩm và không đóng gói. Chèn lỗi vào migration giấy phép legacy (src/main.js chuyenMayCuNeuCan) theo TC59_PHA:
 *   chep-sai   : bản chép license-<MST>.haklic bị lật một byte (bản chép sai) — phải bị phát hiện TRƯỚC commit;
 *   sau-chep   : giết cứng tiến trình ngay sau khi chép xong (trước kiểm tra, trước companies.json, trước commit);
 *   sau-ghi-ds : giết cứng tiến trình ngay sau khi companies.json được đổi tên vào chỗ (trước CompanyJournal.commit).
 * Giết cứng = process.kill(pid, 'SIGKILL'): Linux SIGKILL, Windows TerminateProcess — không chạy finally/rollback trong tiến trình. */
if (process.type === 'browser' || (!process.type && process.versions.electron)) {
  const fs = require('fs'), path = require('path');
  const pha = process.env.TC59_PHA, giet = () => process.kill(process.pid, 'SIGKILL');
  const laGp = d => /license-\d+\.haklic$/.test(String(d));
  const copy0 = fs.copyFileSync;
  fs.copyFileSync = function (src, dest, mode) {
    const r = copy0.apply(this, arguments);
    if (laGp(dest) && path.basename(String(src)) === 'license.haklic') {
      if (pha === 'chep-sai') { const b = fs.readFileSync(dest); b[Math.floor(b.length / 2)] ^= 0x20; fs.writeFileSync(dest, b); }
      if (pha === 'sau-chep') giet();
    }
    return r;
  };
  const ren0 = fs.renameSync;
  fs.renameSync = function (a, b) {
    const r = ren0.apply(this, arguments);
    if (pha === 'sau-ghi-ds' && path.basename(String(b)) === 'companies.json') giet();
    return r;
  };
}
