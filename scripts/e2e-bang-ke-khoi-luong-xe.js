'use strict';
/* Khối lượng xe ở Danh mục xe và hai bảng kê Excel của rừng (Electron thật, dữ liệu giả lập).
 * Chạy: xvfb-run -a node scripts/e2e-bang-ke-khoi-luong-xe.js   (CHUP=thư_mục để giữ ảnh màn hình) */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), XLSX = require('xlsx');
const root = path.join(__dirname, '..'), src = fs.readFileSync(path.join(__dirname, 'e2e-inan2.js'), 'utf8');
const {xe, lot, seed, PC, EXP1} = new Function(src.slice(src.indexOf('const nv ='), src.indexOf('const plain =')) + '; return {xe, lot, seed, PC, EXP1};')();   // dữ liệu thử dùng chung với e2e-inan2
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-bangke-')), out = path.join(dir, 'out'); fs.mkdirSync(out);
let fail = 0; const ok = (t, c, x) => { console.log((c ? 'ĐẠT  ' : 'LỖI  ') + t + (!c && x != null ? ' — ' + x : '')); if (!c) fail++; };
(async () => {
  const app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env, HAKQN_CLOSE: 'discard', HAKQN_DB: path.join(dir, 'k.sqlite'), HAKQN_USERDATA: path.join(dir, 'ud'), HAKQN_DOWNLOAD_DIR: out, ELECTRON_DISABLE_SECURITY_WARNINGS: '1'}});
  const w = require('./_hd30').boc(await app.firstWindow()), errs = []; w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept()); await w.waitForSelector('#side');
  const chup = async (ten, sel) => { if (process.env.CHUP) await (await w.$(sel)).screenshot({path: path.join(process.env.CHUP, ten + '.png')}); };
  const so = [[17000, 4500], [13750, 4500], [14400, 6400]];
  const pc = PC.map((p, i) => ({...p, can1: so[i][0], can2: so[i][1], klKg: so[i][0] - so[i][1], gioCan1: '08:00', gioCan2: '09:00', donGia: 1700000}));
  const d = seed([lot('fa', 'R-A', {exp: EXP1, pc, kl: 30, dx: [xe('92C-12345', '049000000077'), xe('92C-67890', '049000000078', 'TRẦN VĂN HAI')]})]);
  await w.evaluate(x => window.hak.save(x), d); await w.reload(); await w.waitForSelector('#side');
  /* 1. Danh mục xe: thêm xe có khối lượng */
  await w.click('#navDm'); await w.click('#setTab_setxe');
  await w.waitForSelector('#xeThem', {timeout: 8000});
  const co = (await w.evaluate(() => window.hak.loadSync().db.dmXe || [])).find(x => /12345/.test(x.bks));
  await w.click(co ? '[data-xesua="' + co.id + '"]' : '#xeThem'); if (!co) await w.fill('#xeForm [name=bks]', '92C-12345');
  await w.fill('#xeForm [name=klXe]', 'abc'); await w.click('#xeLuu'); ok('khối lượng xe sai: báo lỗi, không lưu', /Khối lượng xe/.test(await w.innerText('#xeLoi')));
  await w.fill('#xeForm [name=klXe]', '4.460'); await chup('danh-muc-xe', '#xeForm'); await w.click('#xeLuu'); await w.waitForTimeout(500);
  const luu = (await w.evaluate(() => window.hak.loadSync().db.dmXe)).find(x => /12345/.test(x.bks)); ok('lưu khối lượng xe 4460 kg vào SQLite', luu && luu.klXe === 4460, JSON.stringify(luu));
  ok('bảng danh mục xe có cột Khối lượng xe', /Khối lượng xe/i.test(await w.innerText('#xeBang')) && /4\.460/.test(await w.innerText('#xeBang')));
  ok('bảng biến động cân lần 2: xe 92C-12345 có 2 phiếu, 4.500 đến 6.400, dao động 1.900', /92C-12345\s+4\.460\s+2\s+4\.500\s+6\.400\s+5\.450\s+1\.900\s+1/.test(await w.innerText('#bienDongCan')), await w.innerText('#bienDongCan')); await chup('bien-dong', '#bienDongCan');
  /* 2. Phiếu cân: cảnh báo lệch, số cân giữ nguyên */
  await w.click('[data-open=own1]'); await w.click('[data-tab=rung]'); await w.click('[data-forest=fa]'); await w.click('[data-ftab=dx]'); await w.click('[data-act=pcTatCa]').catch(() => {}); await w.waitForTimeout(300);
  if (await w.$('[data-act=issWarn][aria-expanded=false]')) await w.click('[data-act=issWarn]');   // khung cảnh báo gập sẵn: bấm Xem
  const t = await w.evaluate(() => document.querySelector('#main').textContent); ok('phiếu PA3 (cân lần 2 là 6.400 kg) được cảnh báo lệch 1.940 kg; PA1 thì không', /Phiếu PA3: cân lần 2 \(6\.400 kg\) lệch 1\.940 kg/.test(t) && !/Phiếu PA1: cân lần 2/.test(t));
  /* đổi xe trong hộp thoại: số cân giữ nguyên, hiện đối chiếu ngay */
  await w.evaluate(() => { const tr = [...document.querySelectorAll('#stTbl_pc tbody tr')].find(x => /PA2/.test(x.textContent)); tr.querySelector('[data-act=stEdit]').click(); }); await w.waitForSelector('#stForm [name=can2]');
  const c0 = await w.$eval('#stForm', f => [f.elements.can1.value, f.elements.can2.value]); await w.selectOption('#stForm [name=bienSo]', '92C-12345');
  ok('đổi xe trong hộp thoại phiếu: báo so với khối lượng xe mới, hai số cân giữ nguyên', /nặng 4\.460 kg \(danh mục\), cân lần 2 trên phiếu 4\.500 kg, lệch 40 kg/.test(await w.innerText('#pcSoCan')) && JSON.stringify(await w.$eval('#stForm', f => [f.elements.can1.value, f.elements.can2.value])) === JSON.stringify(c0), await w.innerText('#pcSoCan'));
  await w.fill('#stForm [name=can2]', '6400'); ok('số cân lệch nhiều: cảnh báo ngay', /lệch 1\.940 kg.*Kiểm tra lại biển số/s.test(await w.innerText('#pcSoCan')) && /khác khối lượng hàng/.test(await w.innerText('#pcSoCan')), await w.innerText('#pcSoCan')); await chup('sua-phieu', '#stBody'); await w.click('[data-act=stClose]');
  /* 3. Hai bảng kê */
  await w.click('[data-ftab=xuat]'); await w.waitForSelector('#bangKeCard'); await w.fill('#bkNgay', '20/11/2026'); await w.fill('#bkSo', '021/NK'); await chup('bang-ke', '#bangKeCard');
  const tai = async loai => { for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f)); await w.click('#bangKeCard [data-loai=' + loai + ']'); let f; for (let i = 0; i < 60 && !f; i++) { await w.waitForTimeout(150); f = fs.readdirSync(out).find(x => x.endsWith('.xlsx')); } await w.waitForTimeout(200);
    const wb = XLSX.read(fs.readFileSync(path.join(out, f))); return {f, ws: wb.Sheets[wb.SheetNames[0]]}; };
  const a = await tai('tndn'), v = (ws, c) => ws[c] && ws[c].v;
  ok('02/TNDN: tên tệp, người bán, 3 dòng, tổng 29,75 tấn và 50.575.000 đồng', a.f === 'Bang_ke_02_TNDN_R-A.xlsx' && v(a.ws, 'B12') === 'NGUYỄN VĂN MỘT' && v(a.ws, 'D12') === '049067005459' && v(a.ws, 'G15') === 29.75 && v(a.ws, 'I15') === 50575000, JSON.stringify([a.f, v(a.ws, 'G15'), v(a.ws, 'I15')]));
  ok('02/TNDN: tổng tiền bằng chữ', v(a.ws, 'E16') === 'Năm mươi triệu năm trăm bảy mươi lăm nghìn đồng.', v(a.ws, 'E16'));
  const b = await tai('nhapkho'); ok('bảng nhập kho: số bảng, số cân đúng như phiếu', v(b.ws, 'J3') === 'Số: 021/NK' && v(b.ws, 'G7') === 17000 && v(b.ws, 'H9') === 6400 && v(b.ws, 'I10') === 29750, JSON.stringify([v(b.ws, 'J3'), v(b.ws, 'G7'), v(b.ws, 'H9')]));
  const sau = await w.evaluate(() => window.hak.loadSync().db.rs.own1.forests.fa.pc.map(p => [p.can1, p.can2])); ok('số cân trong hồ sơ không bị đổi', JSON.stringify(sau) === JSON.stringify(so), JSON.stringify(sau));
  ok('không có lỗi JavaScript', !errs.length, errs.join('|'));
  await app.close(); console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
