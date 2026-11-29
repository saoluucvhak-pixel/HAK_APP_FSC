'use strict';
/* Mã máy cho cấp phép HAK v4: SHA-256("hak-device-v1\n" + <định danh ổn định của hệ điều hành> + "\n" + <số sê-ri phần cứng>), lấy 16 byte đầu,
 * Base64URL không đệm. Cùng thuật toán với bản tham chiếu (HAK_BAOCAONGAY, MachineIdentity) nên một máy có cùng mã ở các app HAK.
 *   Windows: MachineGuid (HKLM\SOFTWARE\Microsoft\Cryptography, khung nhìn 64-bit) + sê-ri bo mạch chủ → UUID hệ thống → sê-ri ổ đĩa 0
 *   Linux  : /etc/machine-id (hoặc /var/lib/dbus/machine-id) + sê-ri bo mạch / product_uuid của DMI
 *   macOS  : IOPlatformUUID + IOPlatformSerialNumber
 * Giá trị rỗng/giả của nhà sản xuất (toàn 0, F, "Default string"...) bị bỏ qua. Mọi lệnh hệ thống có giới hạn thời gian; không đọc được
 * định danh gốc thì báo lỗi (KHÔNG im lặng dùng mã khác, vì sẽ làm giấy phép không khớp lần sau). */
const crypto = require('node:crypto');
const fs = require('node:fs');
const {execFile} = require('node:child_process');

const PLACEHOLDER = /^(?:0+|F+|[0-]+|[F-]+|DEFAULT STRING|TO BE FILLED BY O\.?E\.?M\.?|UNKNOWN|NONE|NOT SPECIFIED|SYSTEM SERIAL NUMBER)$/;
function chuanHoa(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim().toUpperCase();
  return PLACEHOLDER.test(v) ? null : v;
}

const run = (file, args, timeout) => new Promise(resolve => {
  execFile(file, args, {timeout, windowsHide: true, maxBuffer: 1 << 20}, (err, stdout) => resolve(err ? null : String(stdout)));
});

async function windows(exec) {
  const reg = await exec(`${process.env.SystemRoot || 'C:\\Windows'}\\System32\\reg.exe`,
    ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'], 5000);
  const m = reg && /MachineGuid\s+REG_SZ\s+(\S+)/i.exec(reg);
  const machine = chuanHoa(m && m[1]);
  if (!machine) throw new Error('Không đọc được định danh Windows của máy.');
  // một lần gọi PowerShell cho cả ba nguồn sê-ri (mỗi truy vấn tối đa 2 giây); lỗi truy vấn → dòng rỗng, thử nguồn kế tiếp
  const script = "$ErrorActionPreference='SilentlyContinue';" +
    "function q($c,$p,$f){try{(Get-CimInstance -ClassName $c -Filter $f -OperationTimeoutSec 2 | Select-Object -First 1).$p}catch{''}};" +
    "q 'Win32_BaseBoard' 'SerialNumber' $null;q 'Win32_ComputerSystemProduct' 'UUID' $null;q 'Win32_DiskDrive' 'SerialNumber' 'Index = 0'";
  const out = await exec(`${process.env.SystemRoot || 'C:\\Windows'}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`,
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], 15000);
  const lines = out ? out.split(/\r?\n/) : [];
  const serial = [0, 1, 2].map(i => chuanHoa(lines[i] || '')).find(Boolean) || '';
  return {machine, serial};
}

async function linux() {
  const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return null; } };
  const machine = chuanHoa(read('/etc/machine-id') || read('/var/lib/dbus/machine-id'));
  if (!machine) throw new Error('Không đọc được định danh của máy (machine-id).');
  const serial = chuanHoa(read('/sys/class/dmi/id/board_serial')) || chuanHoa(read('/sys/class/dmi/id/product_uuid')) || '';
  return {machine, serial};
}

async function macos(exec) {
  const out = await exec('/usr/sbin/ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], 5000);
  const pick = k => { const m = new RegExp('"' + k + '"\\s*=\\s*"([^"]+)"').exec(out || ''); return chuanHoa(m && m[1]); };
  const machine = pick('IOPlatformUUID');
  if (!machine) throw new Error('Không đọc được định danh của máy (IOPlatformUUID).');
  return {machine, serial: pick('IOPlatformSerialNumber') || ''};
}

/* opts.platform / opts.exec chỉ để kiểm thử (đưa lệnh giả). */
async function maMay(opts = {}) {
  const platform = opts.platform || process.platform, exec = opts.exec || run;
  const {machine, serial} = platform === 'win32' ? await windows(exec) : platform === 'darwin' ? await macos(exec) : await linux();
  return bangBam(machine, serial);
}
function bangBam(machine, serial) {
  const hash = crypto.createHash('sha256').update('hak-device-v1\n' + machine + '\n' + (serial || ''), 'utf8').digest();
  return hash.subarray(0, 16).toString('base64url');
}

module.exports = {maMay, bangBam, chuanHoa};
