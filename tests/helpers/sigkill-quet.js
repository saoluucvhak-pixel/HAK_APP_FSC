'use strict';
/* Công cụ kiểm thử "mất điện thật": chạy một đoạn mã trong TIẾN TRÌNH CON, đếm mọi thao tác ghi tệp (rename/copy/unlink/rm/write/fsync/open ghi) và
 * tự gửi SIGKILL cho chính nó NGAY TRƯỚC thao tác thứ K (hạt nhân giết tiến trình: không finally, không dọn dẹp, không hook của JS).
 * Quét K = 1..N+1 cho thấy mọi ranh giới giữa hai thao tác ghi liên tiếp, kể cả những ranh giới không có hook "step".
 * Không phải test (scripts/test.js chỉ chạy *.test.js). */
const {spawnSync} = require('node:child_process');

const PRELUDE = `
const __fs = require('node:fs');
const __killAt = Number(process.env.HAK_KILL_AT || 0);
let __n = 0;
const __trace = [];
function __arm(name, pred) {
  const real = __fs[name];
  __fs[name] = function (...a) {
    if (!pred || pred(a)) {
      __n++;
      __trace.push([name, typeof a[0] === 'number' ? 'fd' : String(a[0])]);
      if (__killAt && __n === __killAt) {
        process.kill(process.pid, 'SIGKILL');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
      }
    }
    return real.apply(this, a);
  };
}
for (const m of ['renameSync', 'copyFileSync', 'unlinkSync', 'rmSync', 'writeFileSync', 'fsyncSync', 'mkdirSync']) __arm(m);
__arm('openSync', a => a[1] !== undefined && String(a[1]) !== 'r');
process.on('exit', () => { __fs.writeSync(1, '\\nHAK_FS_TRACE=' + JSON.stringify(__trace) + '\\nHAK_FS_OPS=' + __n + '\\n'); });
`;

/* Chạy mã `body` (async được) trong tiến trình con. args → process.argv[1..]. killAt=0: chỉ đếm. Trả {signal, status, ops, trace, stdout, stderr}. */
function chay(body, args, killAt = 0, timeout = 60000) {
  const r = spawnSync(process.execPath, ['-e', PRELUDE + '\n(async () => {\n' + body + '\n})().catch(e => { console.error(e && e.stack || e); process.exit(2); });', ...args], {
    env: {...process.env, HAK_KILL_AT: String(killAt)}, timeout, encoding: 'utf8'
  });
  if (r.error) throw r.error;
  const m = /HAK_FS_OPS=(\d+)/.exec(r.stdout || '');
  const ops = m ? Number(m[1]) : null;
  const tr = /HAK_FS_TRACE=(.*)/.exec(r.stdout || '');
  const trace = tr ? JSON.parse(tr[1]) : null;   // [[tên thao tác, đối số đầu (đường dẫn hoặc 'fd')], ...] theo đúng thứ tự đếm; null khi bị giết
  /* Windows không có tín hiệu: process.kill(pid,'SIGKILL') lên chính mình gọi TerminateProcess (mã thoát khác 0, signal=null) và hook 'exit' không chạy,
   * nên không có dòng HAK_FS_OPS. Một tiến trình con thoát bình thường hoặc lỗi JS luôn in HAK_FS_OPS (hook 'exit' chạy). Vì vậy: không có HAK_FS_OPS và mã khác 0 ⇒ bị giết. */
  const biGiet = r.signal === 'SIGKILL' || (process.platform === 'win32' && ops === null && r.status !== null && r.status !== 0);
  return {signal: biGiet ? 'SIGKILL' : r.signal, status: r.status, ops, trace, stdout: r.stdout, stderr: r.stderr};
}
module.exports = {chay};
