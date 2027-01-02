'use strict';
/* 3.9.28: thanh trên cùng hiện đủ mọi mục menu ở mọi bề rộng cửa sổ (Electron thật).
 * Lỗi 3.9.27: cửa sổ khoảng 1300 px, bảng màu Luxe: menu cuộn ngang với thanh cuộn ẩn nên “Định mức” bị nút Tối che một nửa,
 * “Cài đặt” nằm ngoài khung, nút Tìm tràn mép phải. Ở các bảng màu Luxe, Kính Sương, Classic, chế độ sáng và tối,
 * bề rộng 1366 → 800 px CSS (1366×768 phóng 100–170 %):
 *  - mọi mục menu và nút trên thanh nằm trọn trong cửa sổ, điểm giữa mỗi nút bấm trúng đúng nút đó (không bị che, không bị cắt);
 *  - menu không phải cuộn ngang mới thấy hết; hai nút bất kỳ không chồng lên nhau; trang không cuộn ngang;
 *  - bấm chuột thật vào giữa nút Định mức, Cài đặt thì mở đúng màn; không lỗi script.
 * Chạy: xvfb-run -a node scripts/e2e-menu-tren.js    (SHOTS=<thư mục>: lưu ảnh thanh trên cùng từng trường hợp) */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os');
const root = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-menutren-'));
const shots = process.env.SHOTS || path.join(root, 'reports', 'e2e', 'shots-menu-tren'); fs.mkdirSync(shots, {recursive: true});
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const RONG = [1366, 1300, 1200, 1100, 1024, 910, 800];
const MAU = [['luxe', 'light'], ['luxe', 'dark'], ['glass-fog', 'light'], ['classic', 'light']];

(async () => {
  const app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env, HAKQN_CLOSE: 'discard', HAKQN_DB: path.join(dir, 'd.sqlite'), HAKQN_USERDATA: path.join(dir, 'ud'), ELECTRON_DISABLE_SECURITY_WARNINGS: '1'}});
  const w = require('./_hd30').boc(await app.firstWindow()); const errs = []; w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept()); await w.waitForSelector('#side');
  await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].setMinimumSize(100, 100));   // bỏ cỡ tối thiểu để đo đúng bề rộng CSS như máy phóng to chữ
  const coCua = async (rong) => { await app.evaluate(({BrowserWindow}, r) => BrowserWindow.getAllWindows()[0].setContentSize(r, 700), rong); await w.waitForFunction(r => Math.abs(innerWidth - r) <= 1, rong); await w.waitForTimeout(250); };
  const mauDat = async (skin, theme) => { await w.evaluate(([s, t]) => { localStorage.setItem('hskt.skin', s); localStorage.setItem('hskt.theme', t); }, [skin, theme]); await w.reload(); await w.waitForSelector('#side'); await w.waitForTimeout(300); };
  const DO = () => w.evaluate(() => {
    const h = document.querySelector('header.top'), nav = h.querySelector('.nav'), W = document.documentElement.clientWidth;
    const hien = el => { const cs = getComputedStyle(el); return !el.hidden && cs.display !== 'none' && cs.visibility !== 'hidden'; };
    const nut = [...nav.querySelectorAll('.nb'), ...h.querySelectorAll(':scope > .hbtn')].filter(hien).map(el => {
      const b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return {ten: el.id || el.dataset.act, chu: el.innerText.trim(), l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), d: Math.round(b.bottom), trung: !!hit && (hit === el || el.contains(hit))};
    });
    const chong = [];
    for (let i = 0; i < nut.length; i++) for (let j = i + 1; j < nut.length; j++) {
      const a = nut[i], b = nut[j];
      if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.d, b.d) - Math.max(a.t, b.t) > 1) chong.push(a.ten + '×' + b.ten);
    }
    return {W, lop: h.className, cao: Math.round(h.getBoundingClientRect().height), navCuon: nav.scrollWidth > nav.clientWidth + 1, trangCuon: document.documentElement.scrollWidth > W + 1,
      ngoai: nut.filter(n => n.l < -1 || n.r > W + 1).map(n => n.ten), biChe: nut.filter(n => !n.trung).map(n => n.ten), chong, ten: nut.map(n => n.ten), nut};
  });
  for (const [skin, theme] of MAU) {
    await mauDat(skin, theme);
    for (const rong of RONG) {
      await coCua(rong);
      const m = await DO(), tag = skin + '/' + theme + ' ' + rong + ' px';
      await w.screenshot({path: path.join(shots, skin + '-' + theme + '-' + rong + '.png'), clip: {x: 0, y: 0, width: rong, height: Math.max(40, m.cao + 4)}});
      const tom = JSON.stringify({lop: m.lop, cao: m.cao, ngoai: m.ngoai, biChe: m.biChe, chong: m.chong, navCuon: m.navCuon});
      ok(tag + ': đủ 7 mục menu (có Định mức, Cài đặt) và nút Tìm, Sao lưu', ['navHome', 'navBld', 'navDm', 'lkOpen', 'rpOpen', 'navNorm', 'navSet', 'tkBtn', 'quickBackupBtn'].every(t => m.ten.includes(t)), JSON.stringify(m.ten));
      ok(tag + ': mọi nút nằm trọn trong cửa sổ, điểm giữa bấm trúng đúng nút (không bị che, không bị cắt)', !m.ngoai.length && !m.biChe.length, tom);
      ok(tag + ': menu không phải cuộn ngang, không hai nút nào chồng nhau, trang không cuộn ngang', !m.navCuon && !m.chong.length && !m.trangCuon, tom);
      ok(tag + ': thanh trên cùng không quá 2 hàng (cao ≤ 96 px)', m.cao <= 96, tom);
    }
  }
  // Bấm chuột thật vào giữa nút (như người dùng) ở đúng trường hợp lỗi: Luxe, 1300 px
  await mauDat('luxe', 'light'); await coCua(1300);
  const bam = async (id) => { const b = await w.evaluate(i => { const r = document.getElementById(i).getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; }, id); await w.mouse.click(b.x, b.y); await w.waitForTimeout(300); return w.evaluate(i => document.getElementById(i).classList.contains('on'), id); };
  ok('Luxe 1300 px: bấm chuột vào giữa “Định mức” mở màn Định mức', await bam('navNorm') && !!(await w.$('#main h2, #main h1, #main .card')));
  ok('Luxe 1300 px: bấm chuột vào giữa “Cài đặt” mở màn Cài đặt', await bam('navSet'));
  // Đổi Sáng/Tối bằng nút trên thanh: nút vẫn chỉ có biểu tượng + chữ trong span (ẩn chữ khi chật), không vỡ thanh
  await w.click('#themeBtn'); await w.waitForTimeout(300);
  const sauDoi = await DO();
  ok('sau khi bấm nút Tối trên thanh: nút đổi thành Sáng, thanh vẫn đủ mục, không che, không chồng', /Sáng|☀/.test(await w.innerText('#themeBtn')) && (await w.$('#themeBtn .hbChu')) && !sauDoi.ngoai.length && !sauDoi.biChe.length && !sauDoi.chong.length && !sauDoi.navCuon, JSON.stringify({lop: sauDoi.lop, biChe: sauDoi.biChe, chong: sauDoi.chong}));
  ok('không có lỗi script', errs.length === 0, errs.join(' | '));
  await app.close(); console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
