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
  const so = [[17050, 4550], [13750, 4500], [14400, 6400]];
  const pc = PC.map((p, i) => ({...p, can1: so[i][0], can2: so[i][1], klKg: so[i][0] - so[i][1], gioCan1: '08:00', gioCan2: '09:00', donGia: 1700000}));
  const d = seed([lot('fa', 'R-A', {exp: EXP1, pc, kl: 30, dx: [xe('92C-12345', '049000000077'), xe('92C-67890', '049000000078', 'TRẦN VĂN HAI')]})]);
  await w.evaluate(x => window.hak.save(x), d); await w.reload(); await w.waitForSelector('#side');
  /* 1. Danh mục xe: thêm xe có khối lượng */
  await w.click('#navDm'); await w.click('#setTab_setxe');
  await w.waitForSelector('#xeThem', {timeout: 8000});
  const co = (await w.evaluate(() => window.hak.loadSync().db.dmXe || [])).find(x => /12345/.test(x.bks));
  await w.click(co ? '[data-xesua="' + co.id + '"]' : '#xeThem'); if (!co) await w.fill('#xeForm [name=bks]', '92C-12345');
  await w.fill('#xeForm [name=klXe]', 'abc'); await w.click('#xeLuu'); ok('khối lượng xe sai: báo lỗi, không lưu', /Khối lượng xe/.test(await w.innerText('#xeLoi')));
  await w.fill('#xeForm [name=klXe]', '4.460'); await w.click('#xeLuu'); await w.waitForTimeout(500);
  const luu = (await w.evaluate(() => window.hak.loadSync().db.dmXe)).find(x => /12345/.test(x.bks)); ok('lưu khối lượng xe 4460 kg vào SQLite', luu && luu.klXe === 4460, JSON.stringify(luu));
  await chup('danh-muc-xe', '#xeBang');
  ok('bảng danh mục xe có cột Khối lượng xe', /Khối lượng xe/i.test(await w.innerText('#xeBang')) && /4\.460/.test(await w.innerText('#xeBang')));
  /* 2. Hai bảng kê */
  await w.click('[data-open=own1]'); await w.click('[data-tab=rung]'); await w.click('[data-forest=fa]');
  await w.click('[data-ftab=xuat]'); await w.waitForSelector('#bangKeCard'); await w.fill('#bkNgay', '20/11/2026'); await w.fill('#bkSo', '021/NK'); await chup('bang-ke', '#bangKeCard');
  const tai = async loai => { for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f)); await w.click('#bangKeCard [data-loai=' + loai + ']'); let f; for (let i = 0; i < 60 && !f; i++) { await w.waitForTimeout(150); f = fs.readdirSync(out).find(x => x.endsWith('.xlsx')); } await w.waitForTimeout(200);
    const wb = XLSX.read(fs.readFileSync(path.join(out, f))); return {f, ws: wb.Sheets[wb.SheetNames[0]]}; };
  const a = await tai('tndn'), v = (ws, c) => ws[c] && ws[c].v;
  ok('02/TNDN: tên tệp, người bán, 3 dòng, tổng 29,75 tấn và 50.575.000 đồng', a.f === 'Bang_ke_02_TNDN_R-A.xlsx' && v(a.ws, 'B12') === 'NGUYỄN VĂN MỘT' && v(a.ws, 'D12') === '049067005459' && v(a.ws, 'G15') === 29.75 && v(a.ws, 'I15') === 50575000, JSON.stringify([a.f, v(a.ws, 'G15'), v(a.ws, 'I15')]));
  ok('02/TNDN: tổng tiền bằng chữ', v(a.ws, 'E16') === 'Năm mươi triệu năm trăm bảy mươi lăm nghìn đồng.', v(a.ws, 'E16'));
  const b = await tai('nhapkho'); ok('bảng nhập kho: số bảng, số cân đúng như phiếu', v(b.ws, 'J3') === 'Số: 021/NK' && v(b.ws, 'G7') === 17050 && v(b.ws, 'H9') === 6400 && v(b.ws, 'I10') === 29750, JSON.stringify([v(b.ws, 'J3'), v(b.ws, 'G7'), v(b.ws, 'H9')]));
  const sau = await w.evaluate(() => window.hak.loadSync().db.rs.own1.forests.fa.pc.map(p => [p.can1, p.can2])); ok('số cân trong hồ sơ không bị đổi', JSON.stringify(sau) === JSON.stringify(so), JSON.stringify(sau));
  /* 3. Đổi xe của phiếu PA2 sang 92C-12345 (lượt cân gần nhất: PA1, 4.550 kg): so sánh trên màn hình; số trên phiếu, bản in, bảng nhập kho giữ nguyên */
  const suaPA2 = async () => { await w.evaluate(() => { [...document.querySelectorAll('#stTbl_pc tbody tr')].find(x => /PA2/.test(x.textContent)).querySelector('[data-act=stEdit]').click(); }); await w.waitForSelector('#stForm [name=can2]'); };
  const SS = /92C-67890 → 92C-12345, xe không hàng theo phiếu PA1 ngày 05\/10\/2026[\s\S]*Trên phiếu\s+13\.750\s+4\.500\s+9\.250\s+Tính theo xe mới\s+13\.800\s+4\.550\s+9\.250\s+Chênh lệch\s+50\s+50\s+0/;
  await w.click('[data-ftab=dx]'); await w.click('[data-act=pcTatCa]').catch(() => {}); await w.waitForTimeout(300); await suaPA2();
  const truoc = await w.innerText('#pcSoSanh'); await w.selectOption('#stForm [name=bienSo]', '92C-12345'); const ss = await w.innerText('#pcSoSanh'); await chup('so-sanh', '#stBody');
  ok('chọn xe khác: hiện so sánh hai bộ số, hai ô cân giữ nguyên', !truoc.trim() && SS.test(ss) && (await w.$eval('#stForm', f => f.elements.can1.value + ',' + f.elements.can2.value)) === '13750,4500', ss);
  await w.click('#stForm button[type=submit]'); await w.waitForTimeout(300); await w.click('#loDirtyBar [data-act=stSave]'); await w.waitForTimeout(600);
  const p2 = (await w.evaluate(() => window.hak.loadSync().db.rs.own1.forests.fa.pc)).find(p => p.soPhieu === 'PA2'); ok('đã lưu: biển số mới, số cân như cũ', p2.bienSo === '92C-12345' && p2.can1 === 13750 && p2.can2 === 4500, JSON.stringify(p2));
  await suaPA2(); ok('mở lại phiếu đã lưu: vẫn xem được so sánh', SS.test(await w.innerText('#pcSoSanh'))); await w.click('[data-act=stClose]');
  await w.click('[data-ftab=xuat]'); await w.waitForSelector('#bangKeCard'); const c = await tai('nhapkho'), t3 = JSON.stringify(c.ws); ok('bảng nhập kho: biển số mới, số trên phiếu, không ghi chú', v(c.ws, 'F8') === '92C-12345' && v(c.ws, 'G8') === 13750 && v(c.ws, 'H8') === 4500 && !/Ghi chú|theo phiếu|danh mục/.test(t3));
  await w.click('#pcPrintCard [data-act=pcPrint]'); let inRa = ''; for (let i = 0; i < 40 && !/PA2/.test(inRa); i++) { await w.waitForTimeout(250); for (const fr of w.frames()) if (/PhieuCan/.test(fr.url())) inRa = await fr.evaluate(() => { const e = document.getElementById('pvBox'), b = document.querySelector('[data-id="1"]'); if (b) b.click(); return (e || {}).textContent || ''; }); }
  if (process.env.CHUP) for (const fr of w.frames()) if (/PhieuCan/.test(fr.url())) { await w.evaluate(() => { document.getElementById('pcInFrame').style.height = '1500px'; }); await w.waitForTimeout(500); await (await fr.$('#pvBox')).screenshot({path: path.join(process.env.CHUP, 'phieu-in.png')}); }
  ok('bản in phiếu PA2: số trên phiếu, không thêm chữ nào', /PA2/.test(inRa) && /13\.750/.test(inRa) && !/13\.800|theo phiếu|danh mục/.test(inRa), inRa.slice(0, 400));
  ok('không có lỗi JavaScript', !errs.length, errs.join('|'));
  await app.close(); console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
