'use strict';
/* Kiểm thử tra cứu offline và luồng ghi vào hồ sơ (Electron thật, dữ liệu giả lập): nhập Excel không cần mạng, kg → tấn khi cột tấn trống,
 * dòng thiếu CCCD, chỉ ghi trường và phiếu đã chọn, nhập lại cùng nguồn không sinh phiếu trùng, mở lại app vẫn tra cứu được. */
const {_electron: electron} = require('playwright-core');
const {saveStage: stSave, addXe} = require('./lib-stage');
const {bamDuLieu} = require('../src/vongdoi');
const path = require('path'), fs = require('fs'), os = require('os');
const root = path.join(__dirname, '..');
const FIX = path.join(root, 'tests', 'fixtures');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-lk2-'));
const dbFile = path.join(dir, 'lk2.sqlite'), failSave = path.join(dir, 'fail-save');
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const launch = () => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env, HAKQN_CLOSE: 'discard', HAKQN_DB: dbFile, HAKQN_USERDATA: path.join(dir, 'ud'), HAKQN_FAIL_SAVE: failSave, HAKQN_SHEET_URL: 'http://127.0.0.1:9/none.xlsx', ELECTRON_DISABLE_SECURITY_WARNINGS: '1'}});
const find = async (w, q, tab = '') => { await w.click('header [data-act=lkOpen]'); await w.waitForSelector('#lkQ'); await w.click('[data-lklayout=flat]'); await w.click('[data-lktab="' + tab + '"]'); await w.fill('#lkQ', q); await w.click('[data-act=lkFind]'); await w.waitForTimeout(200); };

(async () => {
  let app = await launch(), w = require('./_hd30').boc(await app.firstWindow()); const errs = []; w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept());
  await w.waitForSelector('#side');
  // 1. Nhập Excel (đường offline) và kiểm tra đủ 3 tab
  const imp = await w.evaluate(p => window.hak.lookup.importExcel(p), path.join(FIX, 'gia_lap_HoSoKeo_QC.xlsx'));
  ok('nhập file Excel offline: đủ 3 tab (8 phiếu, 5 hợp đồng, 7 điểm GPS)', imp.ok && imp.counts.HoSoKeo_QC === 8 && imp.counts.HoSoRung_QC === 5 && imp.counts.ToaDoRung_QC === 7, JSON.stringify(imp));
  const bad = await w.evaluate(p => window.hak.lookup.importExcel(p), path.join(FIX, 'gia_lap_thieu_tab.xlsx'));
  ok('file thiếu tab: báo rõ tab, giữ bản cũ', !bad.ok && /Thiếu tab “ToaDoRung”/.test(bad.errors.join()) && (await w.evaluate(() => window.hak.lookup.status())).active.counts.HoSoKeo_QC === 8);

  // 2. Dòng thiếu CCCD: không ghi được, báo rõ
  await find(w, '9001/2026'); await w.click('[data-lkpick]'); await w.waitForTimeout(250);
  ok('dòng thiếu CCCD: báo không xác định được chủ rừng, không mở màn hình ghi', /không có CCCD/.test(await w.innerText('#lkBody')) && !(await w.$('[data-act=lkModeNew]')));
  await w.click('[data-act=lkClose]');

  // 3. Cột tấn trống: lấy kg ÷ 1.000 (2.000 kg = 2 tấn); CCCD số mất số 0 đầu vẫn ghép đúng
  await find(w, '4001', 'HoSoKeo_QC'); await w.click('[data-lkpick]'); await w.waitForSelector('[data-act=lkModeNew]');
  await w.selectOption('#lkOwner', 'new'); await w.click('[data-act=lkModeNew]'); await w.waitForSelector('[data-act=lkApply]');
  ok('biển 43C-12345 chưa có trong danh sách xe: không chọn sẵn, có cảnh báo (quy tắc checklist)', /biển chưa có trong danh sách xe của rừng/.test(await w.innerText('#lkBody')) && !(await w.isChecked('[data-lkpc="4001"]')));
  await w.click('[data-act=lkPcAll]');
  const pv = await w.innerText('#lkBody');
  ok('xem trước: phiếu 4001 lấy 2 tấn từ 2.000 kg, CCCD 049000000004 (bù số 0 đầu)', /4001/.test(pv) && /049000000004/.test(pv) && /đã chọn 1 phiếu, 2 tấn/.test(pv), pv.slice(pv.indexOf('Phiếu cân'), pv.indexOf('Phiếu cân') + 120));
  await w.click('[data-act=lkApply]'); await w.waitForSelector('#lkBox.on', {state: 'hidden'});
  await w.click('[data-ftab=dx]');
  await addXe(w, '43C-12345');
  const saved4001 = await stSave(w);
  ok('phiếu 4001 lưu được sau khi khai đúng xe', saved4001?.ok, JSON.stringify(saved4001));
  ok('đã ghi phiếu 4001 vào rừng mới', /4001/.test(await w.innerText('#main')) && /LÊ VĂN ĐÔNG/.test(await w.innerText('#side')));

  // 4. Chỉ ghi trường và phiếu đã chọn: bỏ chọn 1 phiếu và 1 trường
  await find(w, '1001/2026', 'HoSoKeo_QC'); await w.click('[data-lkpick]'); await w.waitForSelector('[data-act=lkModeNew]');
  await w.selectOption('#lkOwner', 'new'); await w.click('[data-act=lkModeNew]'); await w.waitForSelector('[data-act=lkApply]');
  await w.fill('[data-lkalias]', '92C-99999'); await w.dispatchEvent('[data-lkalias]', 'change'); await w.waitForTimeout(100);
  await w.click('[data-act=lkPcAll]');
  ok('phiếu có tấn/kg lệch: không chọn sẵn và không cho chọn', !(await w.isChecked('[data-lkpc="1003/2026/NK"]')) && await w.isDisabled('[data-lkpc="1003/2026/NK"]'));
  await w.uncheck('[data-lkpc="1001/2026/NK"]'); await w.uncheck('[data-lksel="forest|diaDiem"]');
  await w.click('[data-act=lkApply]'); await w.waitForSelector('#lkBox.on', {state: 'hidden'});
  await w.click('[data-ftab=dx]');
  await addXe(w, '92C-99999');
  await addXe(w, '92C-12345');
  const saved1002 = await stSave(w);
  ok('phiếu 1002 lưu được sau khi khai xe của lô', saved1002?.ok, JSON.stringify(saved1002));
  await w.click('[data-ftab=finfo]');
  const f = await w.$eval('#forestForm', x => Object.fromEntries(new FormData(x)));
  ok('trường bỏ chọn (địa điểm khai thác) không được ghi', f.diaDiem === '', JSON.stringify(f));
  await w.click('[data-ftab=dx]'); const main = await w.innerText('#main');
  ok('chỉ phiếu 1002 được ghi; 1001 (bỏ chọn) và 1003 (lệch) không được ghi', /1002\/2026\/NK/.test(main) && !/1001\/2026\/NK/.test(main) && !/1003\/2026\/NK/.test(main));

  // LT-13 / R7: nguồn lô chỉ ghi khi thay đổi. Phiếu chưa lưu vẫn ở bản nháp.
  const savedLot = () => w.evaluate(() => {
    const owner = Object.values(window.hak.loadSync().db.rs).find(o => o.info.soHopDong === '101');
    return Object.values(owner.forests)[0];
  });
  const beforeRepeat = await savedLot();
  ok('LT-13: trước khi áp dụng lần hai, SQLite chỉ có phiếu 1002 và không còn bản nháp', beforeRepeat.pc.length === 1 && beforeRepeat.pc[0].soPhieu === '1002/2026/NK' && (await w.evaluate(() => window.__stDirty())).length === 0);
  ok('LT-13: áp dụng lần đầu ghi hợp đồng, mã rừng nguồn và thời điểm hợp lệ', beforeRepeat.info.nguon?.hd === '101' && beforeRepeat.info.nguon.maRung === beforeRepeat.info.maRung && Number.isFinite(Date.parse(beforeRepeat.info.nguon.at)));
  const previewAgain = async () => {
    await w.click('[data-ftab=finfo]'); await w.click('#forestForm [data-act=lkOpen]'); await w.waitForSelector('#lkBox.on');
    await w.click('[data-lktab="HoSoKeo_QC"]'); await w.fill('#lkQ', '1002/2026'); await w.click('[data-act=lkFind]'); await w.waitForTimeout(200);
    await w.click('[data-lkpick]'); await w.click('[data-act=lkModeFill]'); await w.waitForSelector('[data-act=lkApply]');
    // Giữ lựa chọn không điền địa điểm ở lần đầu và bỏ qua các phiếu chưa chọn.
    await w.uncheck('[data-lksel="forest|diaDiem"]');
    await w.click('[data-act=lkPcNone]');
  };
  await previewAgain();
  ok('phiếu đã có hiện “bỏ qua”, ô chọn bị khóa', /bỏ qua/.test(await w.innerText('#lkBody')) && await w.isDisabled('[data-lkpc="1002/2026/NK"]'));
  await w.click('[data-act=lkApply]'); await w.waitForSelector('#lkBox.on', {state: 'hidden'});
  const afterRepeat = await savedLot();
  ok('LT-13: lặp lại cùng nội dung giữ nguyên JSON, thời điểm nguồn và băm lô đã lưu', JSON.stringify(afterRepeat) === JSON.stringify(beforeRepeat) && afterRepeat.info.nguon.at === beforeRepeat.info.nguon.at && bamDuLieu(afterRepeat) === bamDuLieu(beforeRepeat));
  ok('LT-13: lặp lại không tạo bản nháp', (await w.evaluate(() => window.__stDirty())).length === 0);
  ok('nhập lại không tạo phiếu trùng trong SQLite', afterRepeat.pc.filter(p => p.soPhieu === '1002/2026/NK').length === 1);

  // Thêm phiếu đã bỏ lần đầu, không đổi trường nào khác. Nguồn lô chỉ đổi khi bấm lưu phiếu.
  await previewAgain();
  await w.check('[data-lkpc="1001/2026/NK"]');
  await w.click('[data-act=lkApply]'); await w.waitForSelector('#lkBox.on', {state: 'hidden'});
  const stagedLot = await savedLot(), stagedDirty = await w.evaluate(() => window.__stDirty());
  ok('LT-13: phiếu mới chỉ ở bản nháp, JSON và nguồn đã lưu chưa đổi', JSON.stringify(stagedLot) === JSON.stringify(beforeRepeat) && stagedDirty.length === 1, JSON.stringify({stagedDirty, before: beforeRepeat.info.nguon.at, staged: stagedLot.info.nguon.at}));
  const savedTicket = await stSave(w), afterTicket = await savedLot();
  ok('LT-13: lưu phiếu mới cập nhật nguồn và băm lô', savedTicket?.ok && afterTicket.info.nguon.at > beforeRepeat.info.nguon.at && afterTicket.pc.length === beforeRepeat.pc.length + 1 && bamDuLieu(afterTicket) !== bamDuLieu(beforeRepeat), JSON.stringify({savedTicket, before: beforeRepeat.info.nguon.at, after: afterTicket.info.nguon.at, beforePc: beforeRepeat.pc.length, afterPc: afterTicket.pc.length}));
  await previewAgain();
  await w.click('[data-act=lkApply]'); await w.waitForSelector('#lkBox.on', {state: 'hidden'});
  ok('LT-13: áp dụng lại sau khi lưu phiếu vẫn giữ JSON và không tạo bản nháp', JSON.stringify(await savedLot()) === JSON.stringify(afterTicket) && (await w.evaluate(() => window.__stDirty())).length === 0);
  // Lỗi ghi thông tin ở luồng từng lô: giữ bản nháp sẵn có của lô đích và của lô khác.
  const owners = await w.evaluate(() => Object.values(window.hak.loadSync().db.rs).map(o => ({
    id: o.id, hd: o.info.soHopDong, lot: Object.keys(o.forests)[0]
  })));
  const target = owners.find(o => o.hd === '101'), other = owners.find(o => o.id !== target.id);
  const openLot = async ({id, lot}) => {
    await w.click('[data-open="' + id + '"]');
    if (await w.isVisible('#stGKeep')) await w.click('#stGKeep');
    await w.click('[data-tab=rung]'); await w.click('[data-forest="' + lot + '"]'); await w.click('[data-ftab=dx]');
  };
  await openLot(other); await addXe(w, '43C-45678');
  await openLot(target); await addXe(w, '92C-88888');
  const draftAndDb = () => w.evaluate(() => ({
    stages: JSON.stringify(window.__hak.nhapTest.stages()),
    db: JSON.stringify(window.hak.loadSync().db),
    dirty: window.__stDirty()
  }));
  const beforeFailure = await draftAndDb();
  const targetKey = target.id + '|' + target.lot, otherKey = other.id + '|' + other.lot;
  ok('lỗi tra cứu: hai lô đều đã có bản nháp xe trước khi thử ghi', beforeFailure.dirty.includes(targetKey) && beforeFailure.dirty.includes(otherKey));
  await previewAgain();
  await w.check('[data-lksel="forest|diaDiem"]');
  await w.fill('[data-lkov="1001/2026/NK"]', '92C-99999');
  await w.dispatchEvent('[data-lkov="1001/2026/NK"]', 'change');
  await w.check('[data-lkpc="1001/2026/NK"]');
  fs.writeFileSync(failSave, 'fail');
  try {
    const duringWrite = await w.$eval('[data-act=lkApply]', async button => {
      const box = document.getElementById('lkBox');
      button.click();
      button.click();
      box.querySelector('[data-act=lkClose]').click();
      document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
      const stayedOpen = box.classList.contains('on') && box.getAttribute('aria-busy') === 'true';
      const closeSave = await window.__stSaveAll();
      return {stayedOpen, closeSave};
    });
    ok('đang ghi tra cứu: không mở luồng ghi thứ hai hoặc đóng hộp thoại', duringWrite.stayedOpen);
    ok('đang ghi tra cứu: hành động Lưu và đóng chờ hoàn tất ghi tra cứu', duringWrite.closeSave.ok === false && /ghi thông tin tra cứu/.test(duringWrite.closeSave.error));
    await w.waitForFunction(() => {
      const box = document.getElementById('lkBox');
      return box.classList.contains('on') && !box.hasAttribute('aria-busy') && box.textContent.includes('giả lập lỗi ghi');
    });
  } finally { fs.rmSync(failSave, {force: true}); }
  const afterFailure = await draftAndDb();
  ok('lỗi tra cứu: dữ liệu SQLite và toàn bộ bản nháp giữ nguyên từng byte', afterFailure.stages === beforeFailure.stages && afterFailure.db === beforeFailure.db && JSON.stringify(afterFailure.dirty) === JSON.stringify(beforeFailure.dirty));
  await w.click('[data-act=lkApply]'); await w.waitForSelector('#lkBox.on', {state: 'hidden'});
  const afterRetry = await draftAndDb(), beforeStages = JSON.parse(beforeFailure.stages), retryStages = JSON.parse(afterRetry.stages);
  const retriedLot = await savedLot(), retryTicket = retryStages[targetKey]?.cur.pc.find(p => p.soPhieu === '1001/2026/NK');
  ok('thử lại tra cứu: ghi địa điểm, giữ phiếu đã lưu nguyên biển số và chỉ đưa biển mới vào bản nháp đúng lô',
    !!retriedLot.info.diaDiem && retriedLot.pc.find(p => p.soPhieu === '1001/2026/NK')?.bienSo === '92C-12345' && retryTicket?.bienSo === '92C-99999');
  ok('thử lại tra cứu: giữ bản nháp xe đích và không đổi bản nháp lô khác',
    JSON.stringify(retryStages[targetKey]?.cur.dx) === JSON.stringify(beforeStages[targetKey]?.cur.dx) && JSON.stringify(retryStages[otherKey]) === JSON.stringify(beforeStages[otherKey]));

  // 5b. Chế độ cha–con (master–detail), chip điều kiện (Smart Filter), bộ lọc đã lưu
  if (await w.isVisible('#lkBox.on')) await w.click('[data-act=lkClose]');
  await w.click('header [data-act=lkOpen]'); await w.waitForSelector('#lkQ'); await w.click('[data-lklayout=flat]'); 
  if (await w.$('[data-act=lkClearAll]')) await w.click('[data-act=lkClearAll]');
  await w.fill('#lkQ', 'nguyen van an'); await w.click('[data-act=lkFind]'); await w.waitForTimeout(200);
  await w.click('[data-lklayout=tree]'); await w.waitForSelector('tr.lkg'); await w.waitForTimeout(300);
  ok('cha–con: 3 hợp đồng của “nguyen van an” (khóa CCCD + hợp đồng, không lẫn hợp đồng 101 của CCCD khác)', (await w.$$('tr.lkg')).length === 3);
  ok('cha–con: khung chi tiết hiện đủ phiếu của hợp đồng 101 (3 phiếu, 12,18 tấn)', /3\s*Phiếu cân/.test(await w.innerText('#lkDetail')) && /12,18/.test(await w.innerText('#lkDetail')));
  await w.click('[data-lkdt=phieu]');
  const det = await w.innerText('#lkDetail');
  ok('cha–con: tab phiếu cân liệt kê 1001, 1002, 1003 và cờ kiểm tra', /1001\/2026\/NK/.test(det) && /1003\/2026\/NK/.test(det) && /Biển số là tên xe|lệch/.test(det));
  await w.click('tr.lkg >> nth=1'); await w.waitForTimeout(300);
  ok('cha–con: chọn dòng khác thì khung chi tiết đổi theo (hợp đồng 102)', /Hợp đồng 102/.test(await w.innerText('#lkDetail')));
  await w.click('#lkAdv summary'); await w.fill('#lkFrom', '2026-01-01'); await w.fill('#lkTo', '2026-01-31'); await w.check('#lkIssues'); await w.click('[data-act=lkFind]'); await w.waitForTimeout(250);
  ok('Smart Filter: chip điều kiện và dòng phạm vi lọc dùng chung một chuỗi', (await w.$$('[data-lkrm]')).length === 3 && /Phạm vi lọc: Tìm: nguyen van an · Ngày: 01\/01\/2026 → 31\/01\/2026 · Chỉ dòng cần kiểm tra/.test(await w.innerText('#lkScope')));
  ok('cha–con kết hợp bộ lọc: chỉ còn hợp đồng có phiếu lỗi trong kỳ', (await w.$$('tr.lkg')).length === 1);
  await w.fill('#lkPresetName', 'Phiếu lỗi tháng 1'); await w.click('[data-act=lkPresetSave]');
  await w.click('[data-lkrm="2"]'); await w.waitForTimeout(250);
  ok('gỡ một chip: điều kiện đó bị bỏ và kết quả cập nhật', (await w.$$('[data-lkrm]')).length === 2);
  await w.click('[data-act=lkClearAll]'); await w.waitForTimeout(250);
  ok('xóa hết: không còn chip, trở về đủ hợp đồng', (await w.$$('[data-lkrm]')).length === 0 && (await w.$$('tr.lkg')).length > 3);
  await w.selectOption('#lkPreset', 'Phiếu lỗi tháng 1'); await w.waitForTimeout(350);
  ok('mở bộ lọc đã lưu: khôi phục đủ 3 điều kiện và kết quả', (await w.$$('[data-lkrm]')).length === 3 && (await w.$$('tr.lkg')).length === 1);
  await w.click('#lkDetail [data-lkpick]'); await w.waitForFunction(() => /Chủ rừng: .*CCCD/.test(document.getElementById('lkBody').innerText));
  ok('nút “Chọn để ghi vào hồ sơ” từ khung chi tiết mở đúng màn hình ghi (chủ rừng, CCCD, hợp đồng 101, cảnh báo trùng số hợp đồng)', /Hợp đồng 101/.test(await w.innerText('#lkBody')) && /cũng được dùng cho 1 CCCD khác/.test(await w.innerText('#lkBody')));
  if (await w.isVisible('#lkBox.on')) await w.click('[data-act=lkClose]');
  ok('không có lỗi JavaScript', errs.length === 0, errs.join('; '));
  await app.close();

  // 6. Mở lại app (không mạng; địa chỉ đồng bộ trỏ vào cổng đóng): hồ sơ và bản tra cứu còn nguyên, đồng bộ lỗi vẫn giữ bản cũ
  app = await launch(); w = require('./_hd30').boc(await app.firstWindow()); w.on('pageerror', e => errs.push(e.message)); await w.waitForSelector('#side');
  ok('mở lại: 2 chủ rừng còn nguyên', (await w.$$('[data-open]')).length === 2);
  await w.click('header [data-act=lkOpen]'); await w.click('[data-act=lkSync]'); await w.waitForFunction(() => /Chưa cập nhật bản tra cứu/.test(document.getElementById('lkBody').innerText), null, {timeout: 60000});
  const body = await w.innerText('#lkBody');
  ok('đồng bộ khi không kết nối: báo nguyên nhân và nói rõ vẫn dùng bản cũ', /Không kết nối được/.test(body) && /vẫn được dùng|vẫn dùng/.test(body), body.slice(0, 300));
  await w.click('[data-lklayout=flat]'); await w.fill('#lkQ', 'nguyen van an'); await w.click('[data-act=lkFind]'); await w.waitForTimeout(200);
  ok('sau lỗi vẫn tra cứu offline được bản đã lưu', (await w.$$('[data-lkpick]')).length > 0);
  ok('không có lỗi JavaScript sau khi mở lại', errs.length === 0, errs.join('; '));
  await app.close();
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
