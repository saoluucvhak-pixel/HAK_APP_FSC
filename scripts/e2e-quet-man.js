'use strict';
/* 3.9.28: rà bố cục MỌI màn (Electron thật): đi lần lượt các mục menu trên cùng, từng thẻ (tab) trong màn, hộp thoại Báo cáo / Dữ liệu Google Sheets,
 * hồ sơ chủ rừng, lô rừng và từng mục nhập liệu của lô; ở bảng màu Luxe và Kính Sương (mặc định), bề rộng 1366, 1100, 910 px CSS
 * (1366×768 phóng 100 %, 125 %, 150 %). Mỗi màn đo tự động các lỗi người dùng nhìn thấy được:
 *  - trang cuộn ngang;
 *  - nút / ô nhập / liên kết / thẻ nằm ngoài cửa sổ mà không cuộn được tới (không có thanh cuộn nhìn thấy);
 *  - bị cắt bởi khung cha đặt overflow hidden/clip, hoặc khung cuộn ẩn thanh cuộn (lỗi menu 3.9.27);
 *  - hai phần tử bấm được chồng lên nhau; điểm giữa phần tử bị phần tử khác che (bấm không trúng);
 *  - chữ bị cắt (tràn khung mà không có dấu “…”), chữ tràn ra ngoài nút.
 * Mỗi lỗi in một dòng LỖI nêu màn, bề rộng, bảng màu, loại lỗi và phần tử. Chạy: xvfb-run -a node scripts/e2e-quet-man.js
 * (SHOTS=<thư mục>: lưu ảnh từng màn; CHI=<chuỗi>: chỉ quét màn có tên chứa chuỗi đó) */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os');
const src = fs.readFileSync(path.join(__dirname, 'e2e-inan2.js'), 'utf8');
const {nv, lot, seed, P, EXP1} = new Function(src.slice(src.indexOf('const nv ='), src.indexOf('const plain =')) + '; return {nv, lot, seed, P, EXP1};')();
const root = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-quetman-'));
const shots = process.env.SHOTS || '';
let fail = 0, dat = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; else dat++; };
const RONG = [1366, 1100, 910];
const MAU = ['luxe', 'glass-fog'];
const CHI = process.env.CHI || '';

/* Đo lỗi bố cục trên màn hiện tại (chạy trong trang). Chỉ xét trong hộp thoại đang mở nếu có (nền phía sau bị phủ là đúng). */
function doMan() {
  const W = document.documentElement.clientWidth, H = innerHeight;
  const hop = [...document.querySelectorAll('[aria-modal="true"]')].filter(d => getComputedStyle(d).display !== 'none' && d.getBoundingClientRect().width > 0).pop();
  const goc = hop || document.body;
  const hien = el => {
    if (el.closest('[hidden]')) return false;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && r.width > 2 && r.height > 2;
  };
  const moTa = el => {
    const t = (el.innerText || el.value || el.getAttribute('aria-label') || el.placeholder || el.title || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.dataset.act ? '[' + el.dataset.act + ']' : '') + (t ? ' “' + t + '”' : '');
  };
  const loi = [];
  const them = (loai, el, them2) => loi.push(loai + ' ' + moTa(el) + (them2 ? ' ' + them2 : ''));
  if (document.documentElement.scrollWidth > W + 1) loi.push('cuon-ngang trang rộng ' + document.documentElement.scrollWidth + ' px > ' + W + ' px');
  const BAM = 'button,a[href],input:not([type=hidden]),select,textarea,[role=tab],summary';
  const ds = [...goc.querySelectorAll(BAM)].filter(hien).filter(el => !el.closest('option'));
  const dinh = hop ? 0 : [document.querySelector('header.top'), document.getElementById('ctxBar')].filter(Boolean).reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0);
  /* khung cha cắt phần tử theo chiều ngang: overflow hidden/clip, hoặc cuộn được nhưng thanh cuộn ẩn */
  const khungCat = el => {
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a), ox = cs.overflowX;
      if (ox === 'visible') continue;
      const an = ox === 'hidden' || ox === 'clip' || ((ox === 'auto' || ox === 'scroll') && cs.scrollbarWidth === 'none');
      const cuonThay = (ox === 'auto' || ox === 'scroll') && cs.scrollbarWidth !== 'none';
      return {a, an, cuonThay};
    }
    return null;
  };
  const rect = new Map(ds.map(el => [el, el.getBoundingClientRect()]));
  for (const el of ds) {
    const r = rect.get(el), k = khungCat(el);
    if (k && k.an) {
      const ra = k.a.getBoundingClientRect();
      if (r.left < ra.left - 2 || r.right > ra.right + 2) them('bi-cat', el, 'bởi ' + moTa(k.a).split(' ')[0]);
    } else if (!(k && k.cuonThay) && (r.left < -1 || r.right > W + 1) && getComputedStyle(el).position !== 'fixed') them('ngoai-khung', el, Math.round(r.left) + '→' + Math.round(r.right) + ' / ' + W);
  }
  /* chồng nhau: hai phần tử bấm được (không lồng nhau) giao nhau quá 2 px mỗi chiều */
  for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
    const a = ds[i], b = ds[j]; if (a.contains(b) || b.contains(a)) continue;
    const ra = rect.get(a), rb = rect.get(b);
    if (Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 2 && Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > 2) {
      if (a.closest('label') && a.closest('label') === b.closest('label')) continue;
      loi.push('chong ' + moTa(a) + ' × ' + moTa(b));
    }
  }
  /* bị che: điểm giữa (trong khung nhìn, dưới các thanh dính) trúng phần tử khác không lồng nhau */
  for (const el of ds) {
    const r = rect.get(el), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || x > W || y < dinh + 1 || y > H - 1 || getComputedStyle(el).pointerEvents === 'none') continue;
    const hit = document.elementFromPoint(x, y);
    if (!hit || hit === el || el.contains(hit) || hit.contains(el)) continue;
    if (hit.closest('label') && (hit.closest('label').contains(el) || hit.closest('label') === el.closest('label'))) continue;
    if (el.closest('[aria-modal="true"]') !== hit.closest('[aria-modal="true"]') && !hop) continue;
    them('bi-che', el, 'bởi ' + moTa(hit));
  }
  /* chữ bị cắt hoặc tràn khỏi nút */
  const chu = [...goc.querySelectorAll('button,th,td,label,.pill,h1,h2,h3,h4,small,b,span,a,p,li')].filter(hien).filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
  for (const el of chu) {
    const cs = getComputedStyle(el);
    if (el.scrollWidth <= el.clientWidth + 2 || el.clientWidth === 0) continue;
    const an = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
    if (an && cs.textOverflow !== 'ellipsis') them('chu-bi-cat', el, el.scrollWidth + '>' + el.clientWidth);
    else if (!an && el.tagName === 'BUTTON' && cs.overflowX === 'visible') them('chu-tran-nut', el, el.scrollWidth + '>' + el.clientWidth);
  }
  return [...new Set(loi)];
}

(async () => {
  const app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env, HAKQN_CLOSE: 'discard', HAKQN_DB: path.join(dir, 'd.sqlite'), HAKQN_USERDATA: path.join(dir, 'ud'), HAKQN_DOWNLOAD_DIR: path.join(dir, 'out'), ELECTRON_DISABLE_SECURITY_WARNINGS: '1'}});
  const w = require('./_hd30').boc(await app.firstWindow()); const errs = []; w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept()); await w.waitForSelector('#side');
  await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].setMinimumSize(100, 100));
  const ncs = Array.from({length: 6}, (_, i) => nv(i + 1, i ? 'Công nhân' : 'Tổ trưởng', 'THÀNH VIÊN SỐ ' + (i + 1) + ' NGUYỄN VĂN', i ? 'Công nhân khai thác' : 'Tổ trưởng', '04908500' + String(1000 + i)));
  const pc = Array.from({length: 6}, (_, i) => P(i + 1, String(5 + i).padStart(2, '0') + '/10/2026', '92C-12345', 'PA' + (i + 1), 10 + i));
  await w.evaluate(d => window.hak.save(d), seed([lot('fa', 'R-A', {exp: EXP1, pc, nc: ncs, kl: 75}), lot('fb', 'R-B', {exp: {}, pc: []})])); await w.reload(); await w.waitForSelector('#side');
  const nghi = (ms = 250) => w.waitForTimeout(ms);
  const dongHop = async () => { for (let i = 0; i < 3; i++) { const mo = await w.evaluate(() => [...document.querySelectorAll('[aria-modal="true"]')].some(d => getComputedStyle(d).display !== 'none')); if (!mo) return; await w.keyboard.press('Escape'); await nghi(150); } };
  const bamJs = sel => w.evaluate(s => { const el = document.querySelector(s); if (el) el.click(); return !!el; }, sel);
  /* thẻ (tab) trong phạm vi: trả về danh sách bộ chọn ổn định (id hoặc thuộc tính data-*) */
  const theTrong = pham => w.evaluate(p => {
    const goc = document.querySelector(p); if (!goc) return [];
    const ds = [...goc.querySelectorAll('[id^=normTab_],[id^=setTab_],[id^=dmTab_],[role=tab],.tabs > button,[data-tab],[data-ftab],.mucNav button')].filter(el => !el.closest('[hidden]') && el.getBoundingClientRect().width > 0);
    return [...new Set(ds.map(el => el.id ? '#' + CSS.escape(el.id) : el.dataset.ftab ? '[data-ftab="' + el.dataset.ftab + '"]' : el.dataset.tab ? '[data-tab="' + el.dataset.tab + '"]' : el.dataset.mucLo ? '[data-muc-lo="' + el.dataset.mucLo + '"]' : null).filter(Boolean))];
  }, pham);
  const tongLoi = new Map();   // loại lỗi + phần tử → danh sách nơi gặp
  let soMan = 0;
  const quet = async (ten, tag) => {
    if (CHI && !ten.includes(CHI)) return;
    soMan++;
    await w.evaluate(() => scrollTo(0, 0));
    const loi = new Set(await w.evaluate(doMan));
    /* cuộn xuống từng khung nhìn để đo phần dưới màn (tối đa 3 lần) */
    for (let i = 0; i < 3; i++) {
      const cuon = await w.evaluate(() => { const y0 = scrollY; scrollBy(0, innerHeight * 0.8); return scrollY !== y0; });
      if (!cuon) break; await nghi(80);
      for (const l of await w.evaluate(doMan)) loi.add(l);
    }
    await w.evaluate(() => scrollTo(0, 0));
    if (shots) { fs.mkdirSync(shots, {recursive: true}); await w.screenshot({path: path.join(shots, (tag + ' ' + ten).replace(/[^\p{L}\p{N}]+/gu, '_') + '.png')}); }
    for (const l of loi) { const k = ten + ' | ' + l; if (!tongLoi.has(k)) tongLoi.set(k, []); tongLoi.get(k).push(tag); }
  };
  /* đi một màn rồi lần lượt các thẻ trong màn (2 tầng: thẻ con xuất hiện sau khi bấm thẻ cha cũng được đi) */
  const diThe = async (ten, tag, pham, daDi = new Set(), tang = 0) => {
    const the = (await theTrong(pham)).filter(s => !daDi.has(s));
    the.forEach(s => daDi.add(s));
    for (const s of the) {
      if (!(await bamJs(pham + ' ' + s))) continue;
      await nghi(); await quet(ten + ' › ' + s, tag);
      if (tang < 1) await diThe(ten + ' › ' + s, tag, pham, daDi, tang + 1);
    }
  };
  for (const skin of MAU) {
    await w.evaluate(s => { localStorage.setItem('hskt.skin', s); localStorage.setItem('hskt.theme', 'light'); }, skin); await w.reload(); await w.waitForSelector('#side'); await nghi(400);
    for (const rong of RONG) {
      const tag = skin + '@' + rong;
      await app.evaluate(({BrowserWindow}, r) => BrowserWindow.getAllWindows()[0].setContentSize(r, 760), rong); await nghi(350);
      for (const [nut, ten] of [['#navHome', 'Tổng quan'], ['#navBld', 'Bàn làm việc'], ['#navDm', 'Danh mục'], ['#navNorm', 'Định mức'], ['#navSet', 'Cài đặt']]) {
        await dongHop(); await bamJs(nut); await nghi(350); await quet(ten, tag); await diThe(ten, tag, 'main');
      }
      for (const [nut, hop, ten] of [['[data-act=rpOpen]', '#rpBox', 'Báo cáo'], ['[data-act=lkOpen]', '#lkBox', 'Dữ liệu Google Sheets']]) {
        await dongHop(); if (!(await bamJs('header.top ' + nut))) continue; await nghi(500); await quet(ten, tag); await diThe(ten, tag, hop); await dongHop();
      }
      // hồ sơ chủ rừng → thẻ chủ rừng; lô rừng → các bước của lô và các mục nhập liệu
      await dongHop(); await bamJs('#navHome'); await nghi(); await w.click('#side [data-open=own1]'); await nghi(350); await quet('Chủ rừng', tag);
      await diThe('Chủ rừng', tag, 'main');
      await bamJs('main [data-tab=rung]'); await nghi(); await w.evaluate(() => { const d = document.querySelector('.rungTomTat'); if (d) d.open = true; });
      if (await w.$('[data-forest=fa]')) {
        await w.click('[data-forest=fa]'); await nghi(400); await quet('Lô R-A', tag);
        const buoc = await w.evaluate(() => [...new Set([...document.querySelectorAll('main .hak-step[data-ftab]')].map(b => b.dataset.ftab))]);
        const daDiLo = new Set(buoc.map(k => '[data-ftab="' + k + '"]').concat(['[data-tab="info"]']));
        for (const k of buoc) {
          await w.click('[data-ftab=' + k + ']'); await nghi(400);
          const r = await w.$(k === 'nc' ? '#dsHdNcTbl tbody tr[data-act]' : k === 'dx' ? '#dsHdVcTbl tbody tr[data-act]' : 'nothing-xyz'); if (r) { await r.click(); await nghi(300); }
          await quet('Lô R-A › ' + k, tag); await diThe('Lô R-A › ' + k, tag, 'main', new Set(daDiLo));
        }
      }
    }
  }
  /* mỗi lỗi (màn + phần tử + loại) một dòng LỖI, kèm các bảng màu / bề rộng gặp lỗi */
  const ds = [...tongLoi.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  for (const [k, noi] of ds) ok(k + ' @ ' + noi.join(', '), false);
  ok('đã quét ' + soMan + ' màn (đủ các mục menu, thẻ, hộp thoại, chủ rừng, lô)', soMan >= (CHI ? 1 : 60), String(soMan));
  ok('không có lỗi script khi đi các màn', errs.length === 0, errs.slice(0, 5).join(' | '));
  if (!ds.length) ok('không màn nào có lỗi bố cục (cuộn ngang, ngoài khung, bị cắt, chồng, bị che, chữ bị cắt)', true);
  await app.close(); console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
