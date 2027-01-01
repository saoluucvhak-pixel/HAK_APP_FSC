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
  await w.fill('#xeForm [name=klXe]', '4.460'); await chup('danh-muc-xe', '#xeForm'); await w.click('#xeLuu'); await w.waitForTimeout(500);
  const luu = (await w.evaluate(() => window.hak.loadSync().db.dmXe)).find(x => /12345/.test(x.bks)); ok('lưu khối lượng xe 4460 kg vào SQLite', luu && luu.klXe === 4460, JSON.stringify(luu));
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
  /* 2b. Phiếu nhập kho theo từng phiếu cân (3.9.26): file Word, hai phiếu một trang A4, số tăng dần theo ngày cân */
  await w.fill('#pnkSo', '1/102026/KL'); await w.fill('#pnkGiao', 'Nguyễn Thị Giao'); await w.fill('#pnkThuKho', 'Lê Văn Kho'); await chup('phieu-nhap-kho', '#bangKeCard');
  for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f)); await w.click('#bangKeCard [data-loai=pnk]');
  let fw; for (let i = 0; i < 60 && !fw; i++) { await w.waitForTimeout(150); fw = fs.readdirSync(out).find(x => x.endsWith('.docx')); } await w.waitForTimeout(200);
  ok('phiếu nhập kho: khổ giấy mặc định giấy lỗ 240 × 279 mm như phiếu cân', (await w.inputValue('#pnkGiay')) === '240x279');
  const xw = fw ? await (await require('jszip').loadAsync(fs.readFileSync(path.join(out, fw)))).file('word/document.xml').async('string') : '', cw = xw.replace(/<[^>]+>/g, '');
  ok('phiếu nhập kho: tên tệp, 3 phiếu (mỗi phiếu một khung nửa trang), số 1→3/102026/KL, người giao, thủ kho', fw === 'Phieu_nhap_kho_R-A.docx' && (cw.match(/PHIẾU NHẬP KHO/g) || []).length === 3 && (xw.match(/w:hRule="exact"/g) || []).length === 3 && /<w:pgSz w:w="13606" w:h="15817"\/>/.test(xw) &&
    /Số: 1\/102026\/KL/.test(cw) && /Số: 3\/102026\/KL/.test(cw) && /Họ và tên người giao: Nguyễn Thị Giao/.test(cw) && /Lê Văn Kho/.test(cw), fw + ' ' + cw.slice(0, 300));
  ok('phiếu nhập kho: người bán, phiếu cân, khối lượng 12,500 tấn và thành tiền 21.250.000 như phiếu', /Người bán \(khách vãng lai\): NGUYỄN VĂN MỘT/.test(cw) && /Theo phiếu cân số: PA1/.test(cw) && /12,500/.test(cw) && /21\.250\.000/.test(cw), cw.slice(0, 600));
  /* khổ A4 (chọn như phiếu cân): cùng 3 phiếu, trang 210 × 297 mm */
  await w.selectOption('#pnkGiay', '210x297'); for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f)); await w.click('#bangKeCard [data-loai=pnk]');
  let fa; for (let i = 0; i < 60 && !fa; i++) { await w.waitForTimeout(150); fa = fs.readdirSync(out).find(x => x.endsWith('.docx')); } await w.waitForTimeout(200);
  const xa = fa ? await (await require('jszip').loadAsync(fs.readFileSync(path.join(out, fa)))).file('word/document.xml').async('string') : '';
  ok('phiếu nhập kho khổ A4: trang 210 × 297 mm, vẫn 3 phiếu hai phiếu một trang', /<w:pgSz w:w="11906" w:h="16838"\/>/.test(xa) && (xa.match(/w:hRule="exact"/g) || []).length === 3, xa.slice(0, 200));
  if (process.env.CHUP) { fs.copyFileSync(path.join(out, fw || fa), path.join(process.env.CHUP, 'Phieu_nhap_kho_240x279.docx')); }
  const sau = await w.evaluate(() => window.hak.loadSync().db.rs.own1.forests.fa.pc.map(p => [p.can1, p.can2])); ok('số cân trong hồ sơ không bị đổi', JSON.stringify(sau) === JSON.stringify(so), JSON.stringify(sau));
  /* 3. Đổi xe của phiếu PA2 sang 92C-12345: hàng giữ nguyên, cân lần 2 theo lần cân gần nhất của xe (PA1, 4.550 kg), có ghi chú ở bảng, bản in, bảng nhập kho */
  await w.click('[data-ftab=dx]'); await w.click('[data-act=pcTatCa]').catch(() => {}); await w.waitForTimeout(300);
  await w.evaluate(() => { [...document.querySelectorAll('#stTbl_pc tbody tr')].find(x => /PA2/.test(x.textContent)).querySelector('[data-act=stEdit]').click(); }); await w.waitForSelector('#stForm [name=can2]');
  const o2 = () => w.$eval('#stForm', f => ['can1', 'can2', 'klKg'].map(k => f.elements[k].value).join()), truoc = await o2();
  await w.selectOption('#stForm [name=bienSo]', '92C-12345'); const giua = await o2(); await w.selectOption('#stForm [name=bienSo]', '92C-67890'); const ve = await o2(); await w.selectOption('#stForm [name=bienSo]', '92C-12345'); await chup('doi-xe', '#stBody');
  ok('chọn xe khác: ô cân điền ngay 13.800 và 4.550, hàng 9.250 giữ nguyên; chọn lại xe cũ thì về số cũ', truoc === '13750,4500,9250' && giua === '13800,4550,9250' && ve === truoc, [truoc, giua, ve].join(' | '));
  await w.click('#stForm button[type=submit]'); await w.waitForTimeout(300); ok('bảng phiếu cân ghi “theo phiếu PA1 ngày 05/10/2026” ở phiếu đó', /theo phiếu PA1 ngày 05\/10\/2026/.test(await w.innerText('#stTbl_pc')));
  await w.click('#loDirtyBar [data-act=stSave]'); await w.waitForTimeout(600);
  const f2 = await w.evaluate(() => window.hak.loadSync().db.rs.own1.forests.fa), p2 = f2.pc.find(p => p.soPhieu === 'PA2');
  ok('đã lưu: số mới, dấu, số gốc và nhật ký đổi biển số', p2.can1 === 13800 && p2.can2 === 4550 && p2.klKg === 9250 && p2.canDm.goc.can1 === 13750 && f2.bienLog.at(-1).can.theo.so === 'PA1', JSON.stringify([p2, f2.bienLog]));
  await w.click('[data-ftab=xuat]'); await w.waitForSelector('#bangKeCard'); const c = await tai('nhapkho'); ok('bảng nhập kho không in ghi chú (3.9.25)', !/Ghi chú|theo phiếu PA1/.test(JSON.stringify(c.ws)));
  await w.click('#pcPrintCard [data-act=pcPrint]');
  await w.frameLocator('#pcInFrame').locator('#tb tr.row').first().waitFor({timeout: 15000});
  ok('bản in phiếu cân mặc định không in ghi chú (3.9.25)', !(await w.isChecked('#pcInLoc [name=gc]')) && !/Khối lượng xe theo/.test(await w.frameLocator('#pcInFrame').locator('#pvBox').innerText()));
  await w.check('#pcInLoc [name=gc]');
  let khung; for (let i = 0; i < 40 && !khung; i++) { await w.waitForTimeout(250); for (const fr of w.frames()) if (/PhieuCan/.test(fr.url()) && /Khối lượng xe theo/.test(await fr.evaluate(() => (document.getElementById('pvBox') || {}).textContent || ''))) khung = fr; }
  const inRa = khung ? await khung.evaluate(() => document.getElementById('pvBox').textContent) : '';
  ok('bản in phiếu cân: dòng Ghi chú của đúng một phiếu ghi “Khối lượng xe theo phiếu PA1…”', (inRa.match(/Khối lượng xe theo phiếu PA1 ngày 05\/10\/2026/g) || []).length >= 1 && /13\.800/.test(inRa), inRa.slice(0, 300)); if (khung && process.env.CHUP) await (await khung.$('#pvBox')).screenshot({path: path.join(process.env.CHUP, 'phieu-in.png')});
  /* 4. (3.9.26) Sửa phiếu PA3: xóa trống ô Khối lượng (tấn), không đổi ô kg: giữ 8.000 kg, tấn tự tính lại, không báo thiếu khối lượng */
  await w.click('[data-ftab=dx]'); await w.waitForTimeout(300);
  await w.evaluate(() => { [...document.querySelectorAll('#stTbl_pc tbody tr')].find(x => /PA3/.test(x.textContent)).querySelector('[data-act=stEdit]').click(); }); await w.waitForSelector('#stForm [name=kl]');
  const kgTruoc = await w.inputValue('#stForm [name=klKg]'); await w.fill('#stForm [name=kl]', ''); await w.click('#stForm button[type=submit]'); await w.waitForTimeout(300);
  const p3 = await w.evaluate(() => { const r = [...document.querySelectorAll('#stTbl_pc tbody tr')].find(x => /PA3/.test(x.textContent)); return r ? r.textContent : ''; });
  ok('sửa phiếu, xóa trống ô tấn giữ ô kg: giữ 8.000 kg, không mất khối lượng', kgTruoc === '8000' && /8\.000/.test(p3) && !/thiếu khối lượng|Khối lượng không hợp lệ/i.test(p3), kgTruoc + ' | ' + p3);
  ok('không có lỗi JavaScript', !errs.length, errs.join('|'));
  await app.close(); console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
