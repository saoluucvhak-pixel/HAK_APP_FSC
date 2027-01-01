'use strict';
/* 3.9.24 (Electron thật, SQLite thật): ranh giới lô rừng nhiều điểm tọa độ và xuất GeoJSON.
 *  1. Tab Thông tin rừng → Tọa độ và cự ly có ô ranh giới; dán 4 điểm dạng X, Y (kinh độ trước, như tệp Excel của công cụ IWC) → đổi thành vĩ độ, kinh độ,
 *     ghi chú số điểm và diện tích, sơ đồ Mini GIS vẽ đúng 4 đỉnh; Lưu dữ liệu vào lô ghi info.ranhGioi; mở lại ô hiện đúng các điểm.
 *  2. Ranh giới chỉ 2 điểm: chặn lưu, nêu lý do; dữ liệu đã lưu không đổi.
 *  3. Lô chưa có điểm tâm: dán ranh giới thì hai ô điểm tâm tự điền tâm hình học của lô.
 *  4. Tải GeoJSON lô này (Polygon khép kín, [kinh độ, vĩ độ]) và tất cả lô (lô có ranh giới là Polygon, lô chỉ có điểm tâm là Point).
 * Chạy: xvfb-run -a node scripts/e2e-ranh-gioi.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os');
const src = fs.readFileSync(path.join(__dirname, 'e2e-inan2.js'), 'utf8');
const {nv, lot, seed} = new Function(src.slice(src.indexOf('const nv ='), src.indexOf('const plain =')) + '; return {nv, lot, seed};')();
const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-rg-'));
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const phan = async (ten, fn) => { try { await fn(); } catch (e) { ok(ten + ': chạy hết phần kiểm tra', false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const VUONG = [{lat: 15.6, lng: 108.1}, {lat: 15.6, lng: 108.101}, {lat: 15.601, lng: 108.101}, {lat: 15.601, lng: 108.1}];
const choFile = async (out, re, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const f = fs.readdirSync(out).find(n => re.test(n)); if (f) return path.join(out, f); await new Promise(r => setTimeout(r, 200)); } return null; };

(async () => {
  const out = path.join(dir, 'out'); fs.mkdirSync(out, {recursive: true});
  const app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env, HAKQN_CLOSE: 'discard', HAKQN_DB: path.join(dir, 'd.sqlite'), HAKQN_USERDATA: path.join(dir, 'ud'), HAKQN_DOWNLOAD_DIR: out, ELECTRON_DISABLE_SECURITY_WARNINGS: '1'}});
  const w = require('./_hd30').boc(await app.firstWindow()); const errs = []; w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept()); await w.waitForSelector('#side');
  const A = lot('fa', 'R-A', {kl: null, pc: []}), B = lot('fb', 'R-B', {kl: null, pc: [], nc: [nv(1, 'Tổ trưởng', 'ĐỖ TỔ B', 'Tổ trưởng', '049085000011')].map(r => ({...r, maRung: 'R-B'}))});
  A.info.lat = 15.6005; A.info.lng = 108.1005; A.info.dienTich = 1.19;
  B.info.lat = null; B.info.lng = null;
  const C = lot('fc', 'R-C', {kl: null, pc: [], nc: [nv(1, 'Tổ trưởng', 'VÕ TỔ C', 'Tổ trưởng', '049085000021')].map(r => ({...r, maRung: 'R-C'}))});
  C.info.lat = 15.7; C.info.lng = 108.2;
  const r0 = await w.evaluate(d => window.hak.save(d), seed([A, B, C])); ok('lưu dữ liệu giả lập (lô R-A có điểm tâm, R-B chưa có tọa độ, R-C chỉ có điểm tâm)', r0 && r0.ok, JSON.stringify(r0));
  await w.reload(); await w.waitForSelector('#side');
  const forest = async id => (await w.evaluate(() => window.hak.loadSync().db)).rs.own1.forests[id];
  const openLo = async fid => { await w.click('[data-open=own1]'); await w.click('[data-tab=rung]'); await w.click('[data-forest=' + fid + ']'); await w.click('[data-ftab=finfo]'); await w.waitForTimeout(400);
    await w.evaluate(() => window.__hak && window.__hak.mucLo && window.__hak.mucLo('finfo', 'toado')); await w.waitForTimeout(300); };
  const TA = '#forestForm textarea[name=ranhGioi]';
  const dan = async text => { await w.fill(TA, text); await w.$eval(TA, e => e.dispatchEvent(new Event('change', {bubbles: true}))); await w.waitForTimeout(500); };
  const luu = async () => { if (await w.$('#loDirtyBar [data-act=stSave]')) { await w.click('#loDirtyBar [data-act=stSave]'); await w.waitForTimeout(700); } if (await w.$('#dlgBox.on')) { await w.keyboard.press('Escape'); await w.waitForTimeout(300); } };

  await phan('1. nhập ranh giới', async () => {
    await openLo('fa');
    ok('mục Tọa độ và cự ly có ô ranh giới lô (nhiều dòng)', !!(await w.$(TA)));
    await dan('X\tY\n108.1\t15.6\n108.101\t15.6\n108.101\t15.601\n108.1\t15.601');
    const note = await w.innerText('#rgNote');
    ok('ghi chú dưới ô: 4 điểm ranh giới, diện tích ≈ 1,19 ha', /4 điểm ranh giới/.test(note) && /1[.,]19\d* ha/.test(note), note);
    const g = await w.evaluate(() => { const b = document.querySelector('#miniGisBox'), p = b && b.querySelector('svg[data-gis=ranhgioi] polygon'); return {co: !!p, dinh: p ? p.getAttribute('points').trim().split(/\s+/).length : 0, text: b ? b.innerText : ''}; });
    ok('sơ đồ Mini GIS vẽ theo ranh giới: đa giác đúng 4 đỉnh, nêu diện tích theo ranh giới', g.co && g.dinh === 4 && /Diện tích theo ranh giới/.test(g.text), JSON.stringify(g));
    await luu();
    const f = await forest('fa');
    ok('Lưu dữ liệu vào lô: info.ranhGioi là 4 điểm vĩ độ, kinh độ (đã đổi từ X, Y); điểm tâm giữ nguyên', JSON.stringify(f.info.ranhGioi) === JSON.stringify(VUONG) && f.info.lat === 15.6005 && f.info.lng === 108.1005, JSON.stringify(f.info.ranhGioi));
    const fb = await forest('fb'), fc = await forest('fc');
    ok('lô khác không có thêm khóa ranhGioi', !('ranhGioi' in fb.info) && !('ranhGioi' in fc.info));
    await w.reload(); await w.waitForSelector('#side'); await openLo('fa');
    ok('mở lại: ô ranh giới hiện đúng 4 dòng vĩ độ, kinh độ', (await w.inputValue(TA)) === '15.6, 108.1\n15.6, 108.101\n15.601, 108.101\n15.601, 108.1', await w.inputValue(TA));
  });

  await phan('2. ranh giới sai', async () => {
    await dan('15.6, 108.1\n15.601, 108.101');
    const t = await w.innerText('#forestForm');
    ok('ranh giới 2 điểm: báo lỗi “Ranh giới lô … ít nhất 3 điểm”, chưa vào bản nháp', /Ranh giới lô: .*ít nhất 3 điểm/.test(t), t.slice(0, 300));
    ok('dữ liệu đã lưu không đổi', JSON.stringify((await forest('fa')).info.ranhGioi) === JSON.stringify(VUONG));
    await dan('15.6, 108.1\n15.6, 108.101\n15.601, 108.101\n15.601, 108.1'); await luu();
  });

  await phan('3. tự điền điểm tâm', async () => {
    await w.reload(); await w.waitForSelector('#side'); await openLo('fb');
    await dan('15.6, 108.1\n15.6, 108.101\n15.601, 108.101\n15.601, 108.1');
    const lat = await w.inputValue('#forestForm input[name=lat]'), lng = await w.inputValue('#forestForm input[name=lng]');
    ok('lô chưa có điểm tâm: dán ranh giới thì ô Vĩ độ, Kinh độ tự điền tâm hình học 15.6005, 108.1005', lat === '15.6005' && lng === '108.1005', lat + ', ' + lng);
    await luu();
    const f = await forest('fb');
    ok('lưu: lô R-B có ranh giới và điểm tâm', Array.isArray(f.info.ranhGioi) && f.info.ranhGioi.length === 4 && f.info.lat === 15.6005 && f.info.lng === 108.1005, JSON.stringify(f.info));
  });

  await phan('4. tải GeoJSON', async () => {
    await w.reload(); await w.waitForSelector('#side'); await openLo('fa');
    await w.click('#miniGisBox [data-act=gisGeoLo]');
    const f1 = await choFile(out, /^GeoJSON_R_A\.geojson$/);
    ok('tải GeoJSON lô này: có tệp GeoJSON_R_A.geojson', !!f1, fs.readdirSync(out).join(', '));
    if (f1) {
      const g = JSON.parse(fs.readFileSync(f1, 'utf8')), ft = g.features && g.features[0], ring = ft && ft.geometry.coordinates[0];
      ok('GeoJSON lô R-A: một Feature Polygon, vòng khép kín 5 điểm [kinh độ, vĩ độ], Land Plot = R-A', g.type === 'FeatureCollection' && g.features.length === 1 && ft.geometry.type === 'Polygon' && ring.length === 5 &&
        JSON.stringify(ring[0]) === '[108.1,15.6]' && JSON.stringify(ring[4]) === '[108.1,15.6]' && ft.properties['Land Plot'] === 'R-A', JSON.stringify(g).slice(0, 300));
    }
    await w.click('#miniGisBox [data-act=gisGeoAll]');
    const f2 = await choFile(out, /^GeoJSON_tat_ca_lo_\d{4}-\d{2}-\d{2}\.geojson$/);
    ok('tải GeoJSON tất cả lô: có tệp GeoJSON_tat_ca_lo_<ngày>.geojson', !!f2, fs.readdirSync(out).join(', '));
    if (f2) {
      const g = JSON.parse(fs.readFileSync(f2, 'utf8')), kieu = Object.fromEntries(g.features.map(f => [f.properties['Land Plot'], f.geometry.type]));
      ok('GeoJSON tất cả lô: R-A và R-B là Polygon, R-C (chỉ có điểm tâm) là Point', JSON.stringify(kieu) === JSON.stringify({'R-A': 'Polygon', 'R-B': 'Polygon', 'R-C': 'Point'}), JSON.stringify(kieu));
    }
  });

  ok('không có lỗi JavaScript trên trang', !errs.length, errs.join(' | '));
  await app.close();
  console.log(fail ? fail + ' kiểm tra LỖI' : 'Tất cả kiểm tra ranh giới lô và GeoJSON đều ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
