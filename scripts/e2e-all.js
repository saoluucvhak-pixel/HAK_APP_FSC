'use strict';
/* Bộ chạy chung cho các kiểm thử đầu-cuối Electron (scripts/e2e*.js). Thay cho chuỗi "node a && node b && ..." trong package.json:
 * - chạy LẦN LƯỢT từng bộ theo SUITES (thứ tự cũ), không dừng ở bộ lỗi đầu tiên (trừ --bail), mỗi bộ có giới hạn thời gian;
 * - đọc dòng "ĐẠT  ..." / "LỖI  ..." của từng bộ, mã thoát 0 = đạt, 1 = có kiểm tra lỗi, 2 = lỗi chạy (ngoại lệ);
 * - in bảng tổng hợp và ghi báo cáo reports/e2e/summary.{json,md} + nhật ký từng bộ reports/e2e/logs/<bộ>.log;
 * - mã thoát 1 nếu có bộ không đạt; báo lỗi nếu có file scripts/e2e-*.js chưa khai báo trong SUITES (tránh quên chạy);
 * - đếm dòng "BỎ QUA  ..." (phần kiểm tra cần công cụ ngoài, ví dụ LibreOffice dựng PDF): hiện trong bảng tổng; --no-skip coi bộ có phần bỏ qua là không đạt.
 * Linux không có màn hình (DISPLAY trống) thì tự chạy qua xvfb-run nếu có.
 * Dùng: node scripts/e2e-all.js [tên bộ ...] [--bail] [--no-skip] [--list] [--out <thư mục>] [--timeout <giây>]
 *   ví dụ: node scripts/e2e-all.js lorung malo   (chỉ chạy e2e-lorung và e2e-malo) */
const {spawn, spawnSync} = require('child_process');
const fs = require('fs'), path = require('path');

const SUITES = ['e2e', 'e2e-capphep', 'e2e-capphep-html', 'e2e-datlai-mat-khau', 'e2e-congty-giayphep', 'e2e-google-gia-lap', 'e2e-google-ca03', 'e2e-google-ca06', 'e2e-recovery-qa', 'e2e-het-han-giua-phien', 'e2e-quan-tri-cuoi', 'e2e-schema-moi-hon', 'e2e-chuyen-may-cu', 'e2e-chuyen-may-cu-dich-ton-tai', 'e2e-nhieu-cong-ty', 'e2e-nhieu-cong-ty-sua', 'e2e-tc58-sigkill-dang-ky', 'e2e-tc61-ipc-nguon', 'e2e-tc24-bo-nho-trinh-duyet', 'e2e-tc04-dong-ho-gia', 'e2e-tc39-registry-hong', 'e2e-tc22-go-ket-noi-lai', 'e2e-lc34-noi-dung-nhap', 'e2e-xss-excel-danh-muc', 'e2e-tc16-doi-khi-dang-chay', 'e2e-tc32-step-up-che-do', 'e2e-tc35-cung-mst-khac-uuid', 'e2e-tc36-chua-ro-rang-buoc', 'e2e-fsc-ban-in-chuan', 'e2e-fsc29-html-cu', 'e2e-tc59-loi-giua-chep-commit', 'e2e-lookup', 'e2e-lookup2', 'e2e-export', 'e2e-reports', 'e2e-skins', 'e2e-hopdong', 'e2e-vanchuyen', 'e2e-congty', 'e2e-lorung',
  'e2e-malo', 'e2e-nangcap', 'e2e-mau', 'e2e-hopdongso', 'e2e-sohd', 'e2e-nangcap2', 'e2e-haidot', 'e2e-inde', 'e2e-inan2', 'e2e-khoan', 'e2e-bang-ke-khoi-luong-xe', 'e2e-dinhmuc', 'e2e-keo',
  'e2e-caidat2', 'e2e-bienso', 'e2e-pcmau', 'e2e-bcld', 'e2e-bcloc', 'e2e-quytrinh', 'e2e-chamcong', 'e2e-phieucan', 'e2e-pcgio', 'e2e-luongpc', 'e2e-doichieu',
  'e2e-tongquan', 'e2e-luuvaolo', 'e2e-idtrung', 'e2e-gopdulieu', 'e2e-nguoiky', 'e2e-ngay2culy', 'e2e-dinhdang', 'e2e-tgkhai', 'e2e-dinhbien', 'e2e-dinhbien-doi', 'e2e-ngaychup', 'e2e-inkhoa-doixe', 'e2e-nhotam', 'e2e-nangcap-v14', 'e2e-toanven', 'e2e-chot-hai-lan', 'e2e-chot-sqlite', 'e2e-so-doi-xe', 'e2e-nhieu-doi-xe', 'e2e-tien-ich', 'e2e-nghiemthu-dot2', 'e2e-nhieudoi', 'e2e-doikt', 'e2e-hdvc', 'e2e-phieudoi', 'e2e-motcachluu',
  'e2e-doisoat', 'e2e-taitoanbo', 'e2e-dongapp', 'e2e-batbien', 'e2e-nhaplieu', 'e2e-caidat', 'e2e-bm08', 'e2e-dulieu', 'e2e-mamau', 'e2e-tentab', 'e2e-bannhap',
  'e2e-manhinh', 'e2e-chuky', 'e2e-tusaoluu', 'e2e-kho-sao-luu', 'e2e-luudelta', 'e2e-nghiepvu', 'e2e-mot-nguoi-hai-doi30', 'e2e-doichieu30', 'e2e-hangiaytoxe', 'e2e-doixe-phieu', 'e2e-excel-bangcon', 'e2e-nguoi-danhmuc', 'e2e-baocao-doi', 'e2e-danhmuc30', 'e2e-hopdong30', 'e2e-dau-lo', 'e2e-thu-tu-tab', 'e2e-tuong-phan', 'e2e-pc-hep', 'e2e-nang-cap-2111', 'e2e-mat-do-hop-dong', 'e2e-phieu30', 'e2e-phanbo30', 'e2e-phieu-chua-gan', 'e2e-bennhankhoan30', 'e2e-chon-ben-nhan-khoan', 'e2e-nghiemthu30', 'e2e-nangcap30', 'e2e-danhmuc-hopdong', 'e2e-danhmuc-trong', 'e2e-dongia-vitri', 'e2e-nhap-tam', 'e2e-saoluu2', 'e2e-lo-tu-lo-cu', 'e2e-nhatky-nap', 'e2e-dinhbien-ver', 'e2e-kieu-o', 'e2e-timkiem', 'e2e-thutu-in', 'e2e-da-ky', 'e2e-chot-ho-so', 'e2e-khoa-chi-doc', 'e2e-so-ho-so', 'e2e-cheo-lo', 'e2e-viec-can-lam', 'e2e-nang-cap-3914', 'e2e-so-van-ban', 'e2e-stt-lich-su', 'e2e-cheo-lo-ngay', 'e2e-chan-bieu-mau', 'e2e-dinhbien-loi', 'e2e-dinhbien-goc', 'e2e-hai-doi-khac-nhau', 'e2e-hai-doi-ngay-cong', 'e2e-cai-de', 'e2e-dm-tu-lo', 'e2e-man-khac', 'e2e-hoan-thien-nhap', 'e2e-khoi-phuc-ngoai', 'e2e-khoi-phuc-json-xau',
  'e2e-bang-gon', 'e2e-menu-tren', 'e2e-quet-man', 'e2e-hop-thoai-nhan', 'e2e-xe-taixe', 'e2e-sheets-hop-dong', 'e2e-sheets-nhap-nhap', 'e2e-sheets-doi-so', 'e2e-chu-rung-doi-chieu', 'e2e-loc-nhanh', 'e2e-ca-nhan-mot-lop', 'e2e-chuc-vu-vi-tri', 'e2e-vi-tri-dinh-muc', 'e2e-nganh-chuc-vu', 'e2e-hop-them-danh-muc', 'e2e-luoi-an-toan-nhap', 'e2e-chat-luong-sheet', 'e2e-loc-nganh', 'e2e-vi-tri-xoa-mac-dinh', 'e2e-khoa-nhac-trang-thai', 'e2e-tai-khoan', 'e2e-ux01-isolation', 'e2e-admin-cuoi', 'e2e-admin-cuoi-bo-sung', 'e2e-admin-cuoi-lop', 'e2e-admin-cuoi-ipc-that', 'e2e-mau-hai-cong-ty', 'e2e-excel-abc', 'e2e-v3910', 'e2e-ranh-gioi'];
const NOT_SUITES = ['e2e-all'];   // file e2e-*.js không phải bộ kiểm thử

const root = path.join(__dirname, '..');
function parseArgs(argv) {
  const o = {names: [], bail: false, noSkip: false, list: false, out: path.join(root, 'reports', 'e2e'), timeout: 600};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--bail') o.bail = true;
    else if (a === '--no-skip') o.noSkip = true;
    else if (a === '--list') o.list = true;
    else if (a === '--out') o.out = path.resolve(argv[++i]);
    else if (a === '--timeout') o.timeout = Math.max(10, +argv[++i] || 600);
    else o.names.push(a.replace(/\.js$/, '').replace(/^scripts[\\/]/, ''));
  }
  return o;
}
/* Kết quả một bộ từ nội dung in ra và mã thoát */
function summarize(name, text, code, ms, timedOut, noSkip) {
  const lines = text.split(/\r?\n/);
  const pass = lines.filter(l => l.startsWith('ĐẠT')).length, failed = lines.filter(l => l.startsWith('LỖI')).map(l => l.replace(/^LỖI\s+/, ''));
  const skipped = lines.filter(l => l.startsWith('BỎ QUA')).map(l => l.replace(/^BỎ QUA\s+/, ''));
  let status = timedOut ? 'quá giờ' : code === 0 && !failed.length ? 'đạt' : code === 2 || (code !== 0 && code !== 1) ? 'lỗi chạy' : 'không đạt';
  if (status === 'đạt' && noSkip && skipped.length) status = 'thiếu công cụ';
  return {name, status, ok: status === 'đạt', exitCode: code, pass, fail: failed.length, failed: failed.slice(0, 50), skip: skipped.length, skipped: skipped.slice(0, 20), seconds: Math.round(ms / 100) / 10,
    tail: status === 'đạt' ? [] : lines.filter(Boolean).slice(-15)};
}
function unknownSuites() {
  return fs.readdirSync(__dirname).filter(n => /^e2e(-.*)?\.js$/.test(n)).map(n => n.slice(0, -3)).filter(n => !SUITES.includes(n) && !NOT_SUITES.includes(n));
}
function launcher() {
  if (process.platform === 'linux' && !process.env.DISPLAY && spawnSync('sh', ['-c', 'command -v xvfb-run'], {stdio: 'ignore'}).status === 0) return f => ['xvfb-run', ['-a', process.execPath, f]];
  return f => [process.execPath, [f]];
}
function runOne(name, o, logDir, cmd) {
  return new Promise(resolve => {
    const t0 = Date.now(), [bin, args] = cmd(path.join(__dirname, name + '.js'));
    const ch = spawn(bin, args, {cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe']});
    let text = '', timedOut = false;
    ch.stdout.on('data', d => { text += d; }); ch.stderr.on('data', d => { text += d; });
    const timer = setTimeout(() => { timedOut = true; ch.kill('SIGKILL'); }, o.timeout * 1000);
    ch.on('close', code => {
      clearTimeout(timer);
      fs.writeFileSync(path.join(logDir, name + '.log'), text);
      resolve(summarize(name, text, code, Date.now() - t0, timedOut, o.noSkip));
    });
    ch.on('error', e => { clearTimeout(timer); text += '\n' + e.message; });
  });
}
function markdown(rep) {
  const t = rep.totals, row = r => '| ' + [r.name, r.ok ? 'đạt' : '**' + r.status + '**', r.pass, r.fail, r.skip ? r.skip + ': ' + r.skipped.join('; ') : '', r.seconds + ' s'].join(' | ') + ' |';
  return ['# Kết quả kiểm thử đầu-cuối (Electron)', '', 'Thời điểm: ' + rep.startedAt + ' · Electron ' + rep.electron + ' · ' + rep.platform, '',
    '**' + t.suitesOk + '/' + t.suites + ' bộ đạt · ' + t.pass + ' kiểm tra đạt · ' + t.fail + ' kiểm tra lỗi · ' + t.skip + ' phần bỏ qua · ' + t.seconds + ' s**' + (rep.skipped.length ? ' · bỏ qua (--bail): ' + rep.skipped.length + ' bộ' : ''), '',
    '| Bộ | Kết quả | Đạt | Lỗi | Bỏ qua (thiếu công cụ) | Thời gian |', '| --- | --- | --- | --- | --- | --- |', ...rep.results.map(row), '',
    ...rep.results.filter(r => !r.ok).flatMap(r => ['## ' + r.name + ' — ' + r.status, '', ...r.failed.map(f => '- ' + f), '', '```', ...r.tail, '```', ''])].join('\n');
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const extra = unknownSuites();
  if (extra.length) { console.error('Có file kiểm thử chưa khai báo trong SUITES (scripts/e2e-all.js): ' + extra.join(', ')); process.exit(2); }
  if (o.list) { console.log(SUITES.join('\n')); return; }
  const want = o.names.length ? o.names.map(n => SUITES.includes(n) ? n : SUITES.includes('e2e-' + n) ? 'e2e-' + n : null) : SUITES;
  if (want.includes(null)) { console.error('Không có bộ kiểm thử: ' + o.names.filter((n, i) => want[i] === null).join(', ') + '. Xem danh sách: node scripts/e2e-all.js --list'); process.exit(2); }
  const logDir = path.join(o.out, 'logs'); fs.mkdirSync(logDir, {recursive: true});
  const cmd = launcher(), t0 = Date.now(), results = [], skipped = [];
  let electron = ''; try { electron = require('electron/package.json').version; } catch (e) { /* không rõ */ }
  for (let i = 0; i < want.length; i++) {
    if (o.bail && results.some(r => !r.ok)) { skipped.push(want[i]); continue; }
    const r = await runOne(want[i], o, logDir, cmd); results.push(r);
    console.log((r.ok ? 'ĐẠT ' : 'LỖI ') + ' [' + (i + 1) + '/' + want.length + '] ' + r.name.padEnd(16) + ' ' + String(r.pass).padStart(4) + ' đạt' + (r.fail ? ', ' + r.fail + ' lỗi' : '') + (r.skip ? ', bỏ qua ' + r.skip + ' phần' : '') + (r.ok ? '' : ' (' + r.status + ', mã thoát ' + r.exitCode + ')') + '  ' + r.seconds + ' s');
    r.skipped.forEach(x => console.log('       ~ bỏ qua: ' + x));
    if (!r.ok) { r.failed.slice(0, 10).forEach(f => console.log('       · ' + f)); if (!r.failed.length) r.tail.slice(-5).forEach(l => console.log('       | ' + l)); }
  }
  const sum = k => results.reduce((a, r) => a + r[k], 0);
  const rep = {startedAt: new Date(t0).toISOString(), platform: process.platform + '-' + process.arch, electron, results, skipped,
    totals: {suites: results.length, suitesOk: results.filter(r => r.ok).length, pass: sum('pass'), fail: sum('fail'), skip: sum('skip'), seconds: Math.round((Date.now() - t0) / 1000)}};
  fs.writeFileSync(path.join(o.out, 'summary.json'), JSON.stringify(rep, null, 2));
  fs.writeFileSync(path.join(o.out, 'summary.md'), markdown(rep));
  const t = rep.totals;
  console.log('\nTổng: ' + t.suitesOk + '/' + t.suites + ' bộ đạt, ' + t.pass + ' kiểm tra đạt, ' + t.fail + ' kiểm tra lỗi, ' + t.skip + ' phần bỏ qua (thiếu công cụ), ' + t.seconds + ' s' + (skipped.length ? ', bỏ qua ' + skipped.length + ' bộ (--bail)' : '') + '. Báo cáo: ' + path.relative(root, path.join(o.out, 'summary.md')));
  process.exit(t.suitesOk === t.suites && !skipped.length ? 0 : 1);
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(2); });
module.exports = {SUITES, parseArgs, summarize, unknownSuites, markdown};
