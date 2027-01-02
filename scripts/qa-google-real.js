'use strict';
/* QA Google THẬT cho tính năng đăng nhập Google + xuất (đồng bộ) Google Sheets của HAKQN. CHỈ chạy tay bởi người QA, trên tài khoản QA riêng.
 * Bí mật (OAuth client ID/secret) và tài khoản QA chỉ đọc từ BIẾN MÔI TRƯỜNG; không nhận qua dòng lệnh; không ghi token/secret vào log, báo cáo hay màn hình
 * (mọi dòng in đều qua redact; email chỉ in dạng che). Script mở app Electron từ mã nguồn với hồ sơ QA cách ly (HAKQN_USERDATA), người QA tự thao tác
 * những bước cần con người (khởi tạo tài khoản cục bộ, đồng ý trên trang Google, thu hồi quyền ở Google, đổi công ty); script kiểm trạng thái qua IPC của app.
 *
 * Biến môi trường (bắt buộc cho lệnh run; lệnh check chỉ kiểm sự có mặt và định dạng, không gọi mạng):
 *   HAK_QA_GOOGLE_CLIENT_ID      OAuth client ID loại Desktop app (xxx.apps.googleusercontent.com)
 *   HAK_QA_GOOGLE_CLIENT_SECRET  client secret của client trên
 *   HAK_QA_GOOGLE_ACCOUNT        email tài khoản Google QA (đối chiếu với tài khoản app báo sau khi đăng nhập)
 *   HAK_QA_GOOGLE_SHEET_URL      liên kết Google Sheets QA (https://docs.google.com/spreadsheets/d/<id>/...) đã chia sẻ cho tài khoản QA, giới hạn quyền xem
 *   HAK_QA_EXPECT_ROWS           (tùy chọn) số dòng kỳ vọng tối thiểu của tab đầu tiên sau đồng bộ
 *
 *   node scripts/qa-google-real.js plan
 *   node scripts/qa-google-real.js check
 *   node scripts/qa-google-real.js run --profile D:\QA\hak-google [--bo-qua-doi-cong-ty] [--bo-qua-thu-hoi] [--cho-dang-nhap-phut 5]
 * Thoát: 0 đạt toàn bộ mục đã chạy; 1 có mục KHÔNG ĐẠT; 2 thiếu điều kiện/tham số (không làm gì). */
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const {parseArgs, redact, cheEmail} = require('./lib/qa-cli');

const SPEC = {
  plan: {}, check: {},
  run: {batBuoc: ['profile'], tuyChon: ['cho-dang-nhap-phut'], co: ['bo-qua-doi-cong-ty', 'bo-qua-thu-hoi']}
};
const BIEN = ['HAK_QA_GOOGLE_CLIENT_ID', 'HAK_QA_GOOGLE_CLIENT_SECRET', 'HAK_QA_GOOGLE_ACCOUNT', 'HAK_QA_GOOGLE_SHEET_URL'];
const MARKER = '.hak-qa-profile';
const CLIENT_ID_RE = /^[A-Za-z0-9._-]{6,200}\.apps\.googleusercontent\.com$/;
const EMAIL_RE = /^[^\s@]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,}$/;

function fileIdOf(link) {   // cùng quy tắc với src/google-auth.js (không nạp module đó để script không phụ thuộc Electron)
  try { const u = new URL(String(link).trim()); if (u.protocol !== 'https:' || u.hostname !== 'docs.google.com') return null; const m = /^\/spreadsheets\/d\/([A-Za-z0-9_-]+)(?:\/|$)/.exec(u.pathname); return m ? m[1] : null; } catch (_) { return null; }
}

/* Kiểm điều kiện từ biến môi trường: trả {loi: [...], cauHinh|null}. Không in giá trị bí mật, không gọi mạng. */
function docCauHinh(env = process.env) {
  const loi = [], g = k => (typeof env[k] === 'string' ? env[k].trim() : '');
  for (const k of BIEN) if (!g(k)) loi.push('Thiếu biến môi trường ' + k + '.');
  if (g('HAK_QA_GOOGLE_CLIENT_ID') && !CLIENT_ID_RE.test(g('HAK_QA_GOOGLE_CLIENT_ID'))) loi.push('HAK_QA_GOOGLE_CLIENT_ID không đúng dạng *.apps.googleusercontent.com.');
  if (g('HAK_QA_GOOGLE_CLIENT_SECRET') && g('HAK_QA_GOOGLE_CLIENT_SECRET').length < 8) loi.push('HAK_QA_GOOGLE_CLIENT_SECRET quá ngắn.');
  if (g('HAK_QA_GOOGLE_ACCOUNT') && !EMAIL_RE.test(g('HAK_QA_GOOGLE_ACCOUNT'))) loi.push('HAK_QA_GOOGLE_ACCOUNT không phải địa chỉ email.');
  if (g('HAK_QA_GOOGLE_SHEET_URL') && !fileIdOf(g('HAK_QA_GOOGLE_SHEET_URL'))) loi.push('HAK_QA_GOOGLE_SHEET_URL không phải liên kết https://docs.google.com/spreadsheets/d/<id>.');
  const exp = g('HAK_QA_EXPECT_ROWS');
  if (exp && !/^[1-9]\d{0,6}$/.test(exp)) loi.push('HAK_QA_EXPECT_ROWS phải là số nguyên dương.');
  // chặn dùng nhầm cấu hình thật của app
  if (env.HAKQN_GOOGLE_CLIENT_ID && g('HAK_QA_GOOGLE_CLIENT_ID') && env.HAKQN_GOOGLE_CLIENT_ID !== g('HAK_QA_GOOGLE_CLIENT_ID'))
    loi.push('HAKQN_GOOGLE_CLIENT_ID đang đặt khác client QA: bỏ biến đó trong shell này để tránh dùng nhầm client thật.');
  if (loi.length) return {loi, cauHinh: null};
  return {loi, cauHinh: {clientId: g('HAK_QA_GOOGLE_CLIENT_ID'), clientSecret: g('HAK_QA_GOOGLE_CLIENT_SECRET'), account: g('HAK_QA_GOOGLE_ACCOUNT').toLowerCase(),
    sheetUrl: g('HAK_QA_GOOGLE_SHEET_URL'), expectRows: exp ? Number(exp) : null}};
}

function kiemTraThamSo(p) {
  const loi = [...p.loi];
  if (p.opts['cho-dang-nhap-phut'] !== undefined && !/^[1-9]\d?$/.test(p.opts['cho-dang-nhap-phut'])) loi.push('--cho-dang-nhap-phut phải là số nguyên 1-99.');
  if (p.opts.profile !== undefined && !path.isAbsolute(p.opts.profile) && !/^[A-Za-z]:[\\/]/.test(p.opts.profile)) loi.push('--profile phải là đường dẫn tuyệt đối.');
  if (p.opts.profile !== undefined && /hakqn-ho-so-khai-thac/i.test(path.basename(p.opts.profile))) loi.push('--profile giống thư mục dữ liệu thật của app; dùng thư mục QA riêng (tạo bằng: node scripts/qa-windows-upgrade-390-391.js init --profile <thư mục>).');
  return loi;
}

/* ---- tiêu chí đối chiếu (docs/QA_GOOGLE_THAT.md) ---- */
const TIEU_CHI = [
  ['G1', 'Đăng nhập: trang đồng ý của Google mở trong trình duyệt hệ thống; app báo đã đăng nhập đúng tài khoản QA; email không bị hiển thị đầy đủ trong log script'],
  ['G2', 'Xuất/đồng bộ Sheets: lookup.sync tải được bảng giới hạn quyền xem bằng token của tài khoản QA, có dữ liệu (đủ số dòng kỳ vọng nếu đặt)'],
  ['G3', 'Đăng xuất: app báo chưa đăng nhập; file token của phiên biến mất; đồng bộ sau đó không dùng token cũ'],
  ['G4', 'Đổi công ty: công ty khác không thừa hưởng phiên Google của công ty trước (token cô lập theo công ty/cơ sở dữ liệu)'],
  ['G5', 'Thu hồi quyền ở Google: lần đồng bộ sau báo phiên hết hạn/bị thu hồi và app tự xóa mã đã lưu, không báo thành công giả'],
  ['G6', 'Không rò rỉ: không có access/refresh token hay client secret trong log ứng dụng, báo cáo QA và dòng lệnh']
];

function taoBaoCao() {
  const ket = Object.fromEntries(TIEU_CHI.map(([id, mota]) => [id, {mota, ketQua: 'CHUA_CHAY', chiTiet: ''}]));
  return {ket, ghi(id, ok, chiTiet) { ket[id] = {...ket[id], ketQua: ok === null ? 'BO_QUA' : ok ? 'DAT' : 'KHONG_DAT', chiTiet: String(chiTiet || '').slice(0, 300)}; }};
}

const hoi = (rl, cau) => new Promise(res => rl.question(cau, a => res(a)));
const tepToken = dir => { try { return fs.readdirSync(dir, {recursive: true}).map(String).filter(n => /google|token/i.test(n) && !/qa-google-report/.test(n)); } catch (_) { return []; } };
/* G6: tìm bí mật trong mọi file văn bản nhỏ của hồ sơ QA (log, nhật ký, báo cáo): client secret, và (3.9.29) cả access token ya29.…,
 * refresh token 1//… và client secret dạng GOCSPX-… dù không biết trước giá trị. Bỏ qua kho token của app (tên có google/token:
 * nơi app cất token đã mã hóa) khi dò theo mẫu, vẫn dò client secret ở mọi file. */
const TOKEN_RE = /\b(ya29\.[\w-]{10,}|1\/\/[\w-]{20,}|GOCSPX-[\w-]{6,})/;
const quetLog = (dir, bimat) => {
  const co = [];
  const duyet = d => { for (const n of fs.readdirSync(d)) { const f = path.join(d, n); let st; try { st = fs.statSync(f); } catch (_) { continue; }
    if (st.isDirectory()) duyet(f); else if (st.size < 8e6 && !/\.(sqlite|bin|haklic)(-wal|-shm)?$/i.test(n)) { let t; try { t = fs.readFileSync(f, 'utf8'); } catch (_) { continue; }
      const khoToken = /google|token/i.test(n) && !/qa-google-report/.test(n);
      if (bimat.some(b => b && t.includes(b)) || (!khoToken && TOKEN_RE.test(t))) co.push(path.relative(dir, f)); } } };
  duyet(dir); return co;
};

async function chayThat(cfg, o, {out, err}) {
  const {_electron: electron} = require('playwright-core');
  const dir = path.resolve(o.profile), bc = taoBaoCao(), root = path.join(__dirname, '..');
  const bimat = [cfg.clientSecret];
  const in_ = s => out(redact(s, bimat));
  const rl = readline.createInterface({input: process.stdin, output: process.stdout});
  const hetHan = Number(o['cho-dang-nhap-phut'] || 5) * 60000;
  let app;
  try {
    app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], timeout: 120000, env: {...process.env, HAKQN_USERDATA: dir,
      HAKQN_GOOGLE_CLIENT_ID: cfg.clientId, HAKQN_GOOGLE_CLIENT_SECRET: cfg.clientSecret}});
    const w = await app.firstWindow();
    in_('Đã mở app với hồ sơ QA. Hoàn tất màn hình khởi tạo/đăng nhập tài khoản cục bộ nếu có, rồi vào màn hình làm việc.');
    await w.waitForSelector('#side', {timeout: 10 * 60000});
    const goi = (ten, ...a) => w.evaluate(([t, args]) => t.split('.').reduce((x, k) => x[k], window.hak)(...args), [ten, a]);

    // G1 đăng nhập
    try {
      const s0 = await goi('google.status');
      if (!s0.configured || s0.signedIn) throw new Error('Trạng thái đầu không đúng: configured=' + s0.configured + ' signedIn=' + s0.signedIn + ' (hồ sơ QA phải sạch).');
      in_('G1: bấm đăng nhập; HOÀN TẤT đồng ý trên trình duyệt bằng tài khoản QA ' + cheEmail(cfg.account) + ' (chờ tối đa ' + (hetHan / 60000) + ' phút).');
      const r = await Promise.race([goi('google.login'), new Promise((_, no) => setTimeout(() => no(new Error('Hết thời gian chờ đăng nhập.')), hetHan))]);
      if (!r.ok) throw new Error('Đăng nhập lỗi: ' + (r.code || '') + ' ' + (r.error || ''));
      const s = await goi('google.status');
      const dung = (s.email || '').toLowerCase() === cfg.account;
      bc.ghi('G1', s.signedIn && dung, 'signedIn=' + s.signedIn + ', email khớp tài khoản QA=' + dung + ' (' + cheEmail(s.email) + ')');
    } catch (e) { bc.ghi('G1', false, redact(e.message, bimat)); }

    // G2 xuất/đồng bộ Sheets
    try {
      const set = await goi('lookup.setSheet', cfg.sheetUrl); if (set && set.ok === false) throw new Error('setSheet: ' + JSON.stringify(set.errors || set.error || '').slice(0, 120));
      const r = await goi('lookup.sync');
      const dong = r && (r.rows || r.total || (r.tabs && r.tabs[0] && r.tabs[0].rows));
      const ok = !!(r && r.ok) && (cfg.expectRows === null || (Number(dong) >= cfg.expectRows));
      bc.ghi('G2', ok, 'ok=' + (r && r.ok) + (dong !== undefined ? ', số dòng=' + dong : '') + (r && r.errors ? ', lỗi=' + redact(JSON.stringify(r.errors), bimat).slice(0, 120) : ''));
    } catch (e) { bc.ghi('G2', false, redact(e.message, bimat)); }

    // G3 đăng xuất
    try {
      const truoc = tepToken(dir), r = await goi('google.logout'), s = await goi('google.status'), sau = tepToken(dir);
      const dongBo = await goi('lookup.sync');
      const sheetGioiHan = !(dongBo && dongBo.ok);   // Sheet QA phải giới hạn quyền xem: sau đăng xuất mà vẫn tải được nghĩa là còn dùng token cũ hoặc Sheet đang công khai
      bc.ghi('G3', !!r.ok && !s.signedIn && sau.length <= truoc.length && sheetGioiHan,
        'logout ok=' + r.ok + ', signedIn=' + s.signedIn + ', file liên quan token trước/sau=' + truoc.length + '/' + sau.length + ', đồng bộ sau đăng xuất bị từ chối=' + sheetGioiHan);
    } catch (e) { bc.ghi('G3', false, redact(e.message, bimat)); }

    // G4 đổi công ty (cần người thao tác)
    if (o['bo-qua-doi-cong-ty']) bc.ghi('G4', null, 'Bỏ qua theo --bo-qua-doi-cong-ty');
    else try {
      in_('G4: đăng nhập Google lại ở công ty hiện tại (nút Đăng nhập Google), rồi ĐỔI sang công ty thứ hai trong app.');
      const r = await goi('google.login'); if (!r.ok) throw new Error('Đăng nhập lại lỗi: ' + (r.code || ''));
      await hoi(rl, 'Nhấn Enter SAU KHI đã đổi sang công ty khác và vào màn hình làm việc... ');
      const w2 = await (async () => { for (let i = 0; i < 120; i++) { for (const x of app.windows()) if (!x.isClosed() && await x.$('#side').catch(() => null)) return x; await new Promise(r2 => setTimeout(r2, 500)); } throw new Error('Không thấy cửa sổ làm việc sau khi đổi công ty.'); })();
      const s = await w2.evaluate(() => window.hak.google.status());
      bc.ghi('G4', !s.signedIn, 'Công ty sau khi đổi: signedIn=' + s.signedIn + ' (phải là false: không thừa hưởng phiên của công ty trước)');
    } catch (e) { bc.ghi('G4', false, redact(e.message, bimat)); }

    // G5 thu hồi quyền ở Google (cần người thao tác)
    if (o['bo-qua-thu-hoi']) bc.ghi('G5', null, 'Bỏ qua theo --bo-qua-thu-hoi');
    else try {
      const wc = app.windows().find(x => !x.isClosed());
      const g = (t, ...a) => wc.evaluate(([n, args]) => n.split('.').reduce((x, k) => x[k], window.hak)(...args), [t, a]);
      in_('G5: đăng nhập Google, rồi THU HỒI quyền của HAKQN tại https://myaccount.google.com/permissions bằng tài khoản QA.');
      const r = await g('google.login'); if (!r.ok) throw new Error('Đăng nhập lỗi: ' + (r.code || ''));
      await hoi(rl, 'Nhấn Enter SAU KHI đã thu hồi quyền ở Google... ');
      const d = await g('lookup.sync'); const s = await g('google.status');
      const txt = redact(JSON.stringify(d), bimat);
      bc.ghi('G5', !d.ok && !s.signedIn && /hết hạn|thu hồi|đăng nhập/i.test(txt), 'sync ok=' + d.ok + ', signedIn sau=' + s.signedIn + ', thông báo=' + txt.slice(0, 160));
    } catch (e) { bc.ghi('G5', false, redact(e.message, bimat)); }
  } catch (e) {
    err('Lỗi khi chạy: ' + redact(e.message, bimat));
  } finally {
    rl.close();
    if (app) await app.close().catch(() => {});
  }
  // G6 quét bí mật trong hồ sơ QA (sau khi app đóng)
  try { const co = quetLog(dir, bimat); bc.ghi('G6', co.length === 0, co.length ? 'Phát hiện bí mật trong: ' + co.join(', ') : 'Không thấy client secret hay access/refresh token trong file văn bản của hồ sơ QA.'); }
  catch (e) { bc.ghi('G6', false, redact(e.message, bimat)); }
  const bao = {dinhDang: 'hak-qa-google-report-v1', luc: new Date().toISOString(), tai_khoan_qa: cheEmail(cfg.account), ket: bc.ket};
  fs.writeFileSync(path.join(dir, 'qa-google-report.json'), JSON.stringify(bao, null, 1) + '\n');
  for (const [id, r] of Object.entries(bc.ket)) out(id + ' ' + r.ketQua + ' — ' + r.mota.slice(0, 70) + (r.chiTiet ? ' :: ' + r.chiTiet : ''));
  return Object.values(bc.ket).some(r => r.ketQua === 'KHONG_DAT' || r.ketQua === 'CHUA_CHAY') ? 1 : 0;
}

async function chay(argv, io = {}) {
  const out = io.out || console.log, err = io.err || console.error, env = io.env || process.env;
  const p = parseArgs(argv, SPEC);
  const loi = p.lenh ? kiemTraThamSo(p) : p.loi;
  if (loi.length) { err('Không chạy được:\n - ' + loi.join('\n - ')); return 2; }
  if (p.lenh === 'plan') { out('Tiêu chí đối chiếu:'); TIEU_CHI.forEach(([id, m]) => out(' ' + id + ' ' + m)); out('Điều kiện: ' + BIEN.join(', ') + ' (+ HAK_QA_EXPECT_ROWS tùy chọn). Xem docs/QA_GOOGLE_THAT.md.'); return 0; }
  const c = docCauHinh(env);
  if (c.loi.length) { err('Thiếu điều kiện, không chạy:\n - ' + c.loi.join('\n - ')); return 2; }
  if (p.lenh === 'check') { out('Đủ biến môi trường (client ' + c.cauHinh.clientId.slice(0, 6) + '***, tài khoản ' + cheEmail(c.cauHinh.account) + ', Sheet ' + fileIdOf(c.cauHinh.sheetUrl).slice(0, 4) + '***). Không gọi mạng.'); return 0; }
  const dir = path.resolve(p.opts.profile);
  if (!fs.existsSync(path.join(dir, MARKER))) { err('Thư mục chưa phải hồ sơ QA (thiếu ' + MARKER + '). Tạo bằng: node scripts/qa-windows-upgrade-390-391.js init --profile "' + dir + '"'); return 2; }
  if (io.dryRun) return 0;
  return chayThat(c.cauHinh, p.opts, {out, err});
}

if (require.main === module) chay(process.argv.slice(2)).then(c => { process.exitCode = c; }, e => { console.error('Lỗi: ' + redact(e && e.message, [process.env.HAK_QA_GOOGLE_CLIENT_SECRET])); process.exitCode = 2; });
module.exports = {SPEC, BIEN, TIEU_CHI, docCauHinh, kiemTraThamSo, fileIdOf, chay, quetLog};
