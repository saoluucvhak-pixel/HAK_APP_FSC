'use strict';
/* 3.9.10 (Electron thật, SQLite thật, file Word xuất thực tế):
 *  1. Bố cục màn hẹp: ở 800, 1024 và 1280 px đo bounding-box của header.top, #ctxBar, màn nhập liệu (Thông tin rừng, Nhân công, Xe và phiếu cân),
 *     danh sách #dsHdNc, #dsHdVc và bản đồ mini GIS: trang không cuộn ngang, khung nằm trong cửa sổ, không phần tử nào tràn khung mà không cuộn được,
 *     các ô cùng hàng (flex/grid) không chồng lên nhau, #ctxBar không đè header khi cuộn.
 *  2. Đối soát sản lượng: lô hồ sơ cũ chưa có phiếu cân lấy thực tế từ klHoSoCu (ghi rõ nguồn), không báo 0 tấn, không cảnh báo lệch giả.
 *  3. Tổng quan: cột “Đã cân” của lô hồ sơ cũ dùng klHoSoCu như T.tt và báo cáo, có nhãn “hồ sơ cũ (nhập tay)”.
 *  4. Phụ lục nhật ký truy xuất (.docx): tiêu đề và chân trang theo tên công ty đang mở, không cố định “HAK GROUP”.
 *  5. Nút BM-02: đội chỉ có Tổ trưởng (đội 1 người) vẫn có BM-02, gói tải có file của cả hai đội.
 *  6. Trang tổng hợp chủ rừng (thVe): hiện ghi chú khi khối lượng hồ sơ cũ khác tổng phiếu cân.
 * Chạy: xvfb-run -a node scripts/e2e-v3910.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os');
const JSZip = require('jszip');
const src = fs.readFileSync(path.join(__dirname, 'e2e-inan2.js'), 'utf8');
const {nv, lot, seed, P} = new Function(src.slice(src.indexOf('const nv ='), src.indexOf('const plain =')) + '; return {nv, lot, seed, P};')();
const plain = xml => (xml.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || []).map(a => a.replace(/<[^>]+>/g, '')).join('');
const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-3910-'));
const shots = process.env.SHOTS || path.join(root, 'reports', 'e2e', 'shots-v3910'); fs.mkdirSync(shots, {recursive: true});   // nằm trong gói báo cáo e2e của CI để xem bằng mắt
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
/* mỗi phần chạy riêng: một ngoại lệ ghi thành dòng LỖI (hiện trong nhật ký CI) rồi chạy tiếp phần sau */
const phan = async (ten, fn) => { try { await fn(); } catch (e) { ok(ten + ': chạy hết phần kiểm tra', false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const CTY = 'CÔNG TY TNHH THỬ NGHIỆM CHẾ BIẾN LÂM SẢN AN THỊNH QUẢNG NAM';

(async () => {
  const out = path.join(dir, 'out'); fs.mkdirSync(out, {recursive: true});
  const app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env, HAKQN_CLOSE: 'discard', HAKQN_DB: path.join(dir, 'd.sqlite'), HAKQN_USERDATA: path.join(dir, 'ud'), HAKQN_DOWNLOAD_DIR: out, ELECTRON_DISABLE_SECURITY_WARNINGS: '1'}});
  const w = require('./_hd30').boc(await app.firstWindow()); const errs = []; w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept()); await w.waitForSelector('#side');

  // Lô R-A: hai đội, Đội 2 chỉ có Tổ trưởng; có nhật ký đổi số phiếu (cho phụ lục nhật ký truy xuất)
  const p = (i, vai, ten, cd, doi) => ({...nv(i, vai, ten, cd, '04908500' + String(7000 + i)), maRung: 'R-A', doi});
  const ncA = [p(1, 'Tổ trưởng', 'TRẦN MỘT', 'Tổ trưởng', 'Đội 1'), p(2, 'Công nhân', 'LÊ CƯA', 'Công nhân cưa', 'Đội 1'), p(3, 'Công nhân', 'PHẠM KT BA', 'Công nhân khai thác', 'Đội 1'),
    p(5, 'Tổ trưởng', 'NGUYỄN HAI MỘT NGƯỜI', 'Tổ trưởng', 'Đội 2')];
  const A = lot('fa', 'R-A', {exp: {soKT: '015', ngayKy: '02/10/2026', ntNgay: '20/12/2026', pcNgay: '20/12/2026', soVC: '07', ntSo: '03', pcSo: '09'}, kl: null, nc: ncA,
    pc: [P(1, '05/10/2026', '92C-12345', 'PA1', 12.5), P(2, '06/10/2026', '92C-12345', 'PA2', 9.25)].map(x => ({...x, maRung: 'R-A'}))});
  A.info.donGiaTan = {'Tổ trưởng': 420000, 'Công nhân cưa': 380000, 'Công nhân khai thác': 330000}; A.info.tuNgay = '05/10/2026'; A.info.denNgay = '';
  A.soLog = [{at: '2026-10-06T08:00:00.000Z', soCu: 'PA0', soMoi: 'PA1', ngay: '05/10/2026', lyDo: 'nhập nhầm số phiếu'}];
  // Lô R-B: hồ sơ cũ, khối lượng thực tế nhập tay 47 tấn (khoiLuong → klHoSoCu khi nạp), chưa có phiếu cân; dự kiến 0,6 ha × 80 tấn/ha = 48 tấn
  const B = lot('fb', 'R-B', {kl: 47, pc: [], nc: [nv(1, 'Tổ trưởng', 'VÕ HỒ SƠ CŨ', 'Tổ trưởng', '049085009001')]});
  B.info.dienTich = 0.6; B.info.dinhMucTanHa = 80;
  const D = seed([A, B]); D.congTy = {c1: {id: 'c1', ten: CTY, mst: '0401234567', diaChi: 'Đà Nẵng', diaChiGiao: []}};
  await w.evaluate(d => window.hak.save(d), D); await w.reload(); await w.waitForSelector('#side');
  { const D0 = await w.evaluate(() => window.hak.loadSync().db), f0 = D0.rs.own1.forests.fa, id = ten => (f0.doi || []).find(d => d.ten === ten).id;
    f0.pc.forEach(x => { x.doiId = id(x.soPhieu === 'PA2' ? 'Đội 2' : 'Đội 1'); });
    const r0 = await w.evaluate(d => window.hak.save(d), D0); ok('lưu dữ liệu giả lập (lô R-A hai đội, Đội 2 một người; lô R-B hồ sơ cũ)', r0 && r0.ok, JSON.stringify(r0)); await w.reload(); await w.waitForSelector('#side'); }
  const F0 = await w.evaluate(() => window.hak.loadSync().db.rs.own1.forests);
  ok('nạp lô hồ sơ cũ: khối lượng nhập tay thành klHoSoCu = 47, không có phiếu cân', F0.fb.info.klHoSoCu === 47 && (F0.fb.pc || []).length === 0, JSON.stringify(F0.fb.info.klHoSoCu));
  ok('lô R-A: Đội 2 chỉ có một người (Tổ trưởng)', (F0.fa.doi || []).length === 2 && F0.fa.nc.filter(r => r.doiId === F0.fa.doi.find(d => d.ten === 'Đội 2').id).length === 1);

  const openLo = async (fid, ftab) => { await w.click('[data-open=own1]'); await w.click('[data-tab=rung]'); await w.click('[data-forest=' + fid + ']'); await w.click('[data-ftab=' + ftab + ']'); await w.waitForTimeout(400); };
  const muc = async (k, id) => { await w.evaluate(([a, b]) => window.__hak && window.__hak.mucLo && window.__hak.mucLo(a, b), [k, id]); await w.waitForTimeout(300); };

  // ---------- 1. bố cục màn hẹp ----------
  /* Đo trong trang: mỗi khung phải hiện, nằm trong cửa sổ; không phần tử (khối) nào có nội dung rộng hơn khung mà overflow-x là visible (tràn, không cuộn);
   * trong mỗi hàng flex/grid, các ô con (trong luồng) không giao nhau quá 1 px (chồng chữ). */
  const DO = sels => w.evaluate(sels => {
    const vis = e => { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const ten = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '');
    const FORM = /^(INPUT|SELECT|TEXTAREA|OPTION)$/;
    const res = {vw: innerWidth, page: document.documentElement.scrollWidth - innerWidth, muc: {}};
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el || !vis(el)) { res.muc[sel] = {thieu: true}; continue; }
      const r = el.getBoundingClientRect(), all = [el, ...el.querySelectorAll('*')].filter(e => !(e instanceof SVGElement) && vis(e));
      const tran = all.filter(e => !FORM.test(e.tagName) && getComputedStyle(e).display !== 'inline' && e.scrollWidth - e.clientWidth > 1 && getComputedStyle(e).overflowX === 'visible')
        .map(e => ten(e) + ' ' + e.scrollWidth + '>' + e.clientWidth);
      const chong = [];
      all.forEach(pa => { if (!/flex|grid/.test(getComputedStyle(pa).display)) return;
        const kids = [...pa.children].filter(c => vis(c) && !/absolute|fixed/.test(getComputedStyle(c).position)).map(c => [c, c.getBoundingClientRect()]);
        for (let a = 0; a < kids.length; a++) for (let b = a + 1; b < kids.length; b++) { const X = kids[a][1], Y = kids[b][1];
          const x = Math.min(X.right, Y.right) - Math.max(X.left, Y.left), y = Math.min(X.bottom, Y.bottom) - Math.max(X.top, Y.top);
          if (x > 1 && y > 1) chong.push(ten(kids[a][0]) + ' ∩ ' + ten(kids[b][0]) + ' (' + Math.round(x) + '×' + Math.round(y) + ')'); } });
      res.muc[sel] = {trai: Math.round(r.left), phai: Math.round(r.right), ngoai: r.left < -1 || r.right > innerWidth + 1, tran: tran.slice(0, 6), chong: chong.slice(0, 6)};
    }
    return res;
  }, sels);
  const xet = (tag, m) => {
    ok(tag + ': trang không cuộn ngang', m.page <= 1, 'scrollWidth − innerWidth = ' + m.page);
    for (const [sel, x] of Object.entries(m.muc)) {
      if (x.thieu) { ok(tag + ': có khung ' + sel, false, 'không thấy hoặc đang ẩn'); continue; }
      ok(tag + ': ' + sel + ' nằm trong cửa sổ, không tràn ngang, không chồng chữ', !x.ngoai && !x.tran.length && !x.chong.length, JSON.stringify(x) + ' · cửa sổ ' + m.vw);
    }
  };
  await phan('1. bố cục màn hẹp', async () => {
  for (const [W, H] of [[800, 700], [1024, 700], [1280, 800]]) {
    await app.evaluate(({BrowserWindow}, [a, b]) => { const bw = BrowserWindow.getAllWindows()[0]; bw.setMinimumSize(640, 480); bw.setContentSize(a, b); }, [W, H]); await w.waitForTimeout(400);
    const vw = await w.evaluate(() => innerWidth); ok(W + 'px: cửa sổ đổi đúng bề rộng (' + vw + ' px)', Math.abs(vw - W) <= 2);
    const tag = W + 'px';
    await openLo('fa', 'finfo'); await muc('finfo', 'toado'); if (!(await w.$('#miniGisBox'))) { await muc('finfo', 'chung'); }
    xet(tag + ' Thông tin rừng', await DO(['header.top', '#ctxBar', 'main', '#miniGisBox']));
    { const g = await w.evaluate(() => { const b = document.querySelector('#miniGisBox'); if (!b) return null; const rb = b.getBoundingClientRect(), m = b.querySelector('.miniGisBan'), t = b.querySelector('.miniGisTT'); if (!m || !t) return {thieu: true};
        const rm = m.getBoundingClientRect(), rt = t.getBoundingClientRect();
        return {trong: rm.left >= rb.left - 1 && rm.right <= rb.right + 1 && rt.left >= rb.left - 1 && rt.right <= rb.right + 1, chong: Math.min(rm.right, rt.right) - Math.max(rm.left, rt.left) > 1 && Math.min(rm.bottom, rt.bottom) - Math.max(rm.top, rt.top) > 1,
          xuongHang: rt.top >= rm.bottom - 1, hop: Math.round(rb.width), ban: Math.round(rm.width), tt: Math.round(rt.width), luoi: getComputedStyle(b.querySelector('.miniGisLuoi')).flexWrap}; });
      ok(tag + ': mini GIS dùng bố cục tự xuống hàng (flex-wrap), bản đồ và thông tin nằm trong thẻ, không chồng nhau', !!g && !g.thieu && g.luoi === 'wrap' && g.trong && !g.chong, JSON.stringify(g)); }
    await w.screenshot({path: path.join(shots, 'thongtin_' + W + '.png')});
    await openLo('fa', 'nc'); xet(tag + ' Nhân công', await DO(['header.top', '#ctxBar', 'main', '#dsHdNc']));
    await w.screenshot({path: path.join(shots, 'nhancong_' + W + '.png')});
    await openLo('fa', 'dx'); xet(tag + ' Xe và phiếu cân', await DO(['header.top', '#ctxBar', 'main', '#dsHdVc']));
    await w.screenshot({path: path.join(shots, 'xe_' + W + '.png')});
    // #ctxBar không đè header khi cuộn trang (màn rộng: cả hai dính trên cùng)
    const cuon = await w.evaluate(() => { scrollTo(0, 600); const h = document.querySelector('header.top').getBoundingClientRect(), c = document.querySelector('#ctxBar').getBoundingClientRect(); const r = {hBot: Math.round(h.bottom), cTop: Math.round(c.top), y: Math.round(scrollY)}; scrollTo(0, 0); return r; });
    ok(tag + ': khi cuộn, #ctxBar không đè lên header.top', cuon.cTop >= cuon.hBot - 1 || cuon.hBot <= 0, JSON.stringify(cuon));
  }
  });
  await app.evaluate(({BrowserWindow}) => { const bw = BrowserWindow.getAllWindows()[0]; bw.setContentSize(1366, 800); }); await w.waitForTimeout(300);

  const so = async v => new Intl.NumberFormat('vi-VN', {useGrouping: true, minimumFractionDigits: 0, maximumFractionDigits: 3}).format(v);   // như formatNumber(v, 3) của giao diện (hàm nằm trong phạm vi riêng, không gọi được từ ngoài)
  const grab = async (sel, kieu) => { for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f)); await w.click(sel); let f = null; for (let i = 0; i < 100 && !f; i++) { f = fs.readdirSync(out).find(x => kieu.test(x)); await w.waitForTimeout(200); } await w.waitForTimeout(500); return f ? path.join(out, f) : null; };
  const names = async f => { if (!f) return []; if (f.endsWith('.docx')) return [path.basename(f)]; const z = await JSZip.loadAsync(fs.readFileSync(f)); return Object.keys(z.files).filter(n => !z.files[n].dir); };
  // ---------- 2. đối soát sản lượng ----------
  await phan('2. đối soát sản lượng', async () => {
  await openLo('fb', 'dx'); await muc('dx', 'phieu');
  { const has = !!(await w.$('#doiSoatSL')), t = has ? await w.innerText('#doiSoatSL') : '';
    ok('đối soát lô hồ sơ cũ chưa có phiếu cân: thực tế = 47 tấn theo hồ sơ cũ (không phải 0)', has && t.includes(await so(47)) && /Thực tế theo hồ sơ cũ/.test(t), t.slice(0, 400));
    ok('đối soát lô hồ sơ cũ: ghi rõ nguồn hồ sơ cũ, không có cảnh báo lệch giả', !!(await w.$('#doiSoatNguonCu')) && !(await w.$('#doiSoatLech')), t.slice(0, 400)); }
  await openLo('fa', 'dx'); await muc('dx', 'phieu');
  { const t = (await w.$('#doiSoatSL')) ? await w.innerText('#doiSoatSL') : '';
    ok('đối soát lô có phiếu cân: vẫn theo trạm cân (21,75 tấn), không có dòng nguồn hồ sơ cũ', /Thực tế từ trạm cân/.test(t) && t.includes(await so(21.75)) && !(await w.$('#doiSoatNguonCu')), t.slice(0, 400)); }
  });

  // ---------- 3. tổng quan: cột “Đã cân” ----------
  await phan('3. tổng quan', async () => {
  await w.click('#navHome'); await w.waitForSelector('#homeTblLo');
  { const r = await w.evaluate(() => { const row = k => document.querySelector('#homeTblLo tr[data-dash="' + k + '"]'), b = row('own1|fb'), a = row('own1|fa');
      const cell = tr => tr ? tr.cells[3] : null;
      return {b: b ? {klcu: !!b.querySelector('[data-klcu]'), so: cell(b).querySelector('b').textContent, txt: cell(b).innerText} : null, a: a ? {klcu: !!a.querySelector('[data-klcu]'), so: cell(a).querySelector('b').textContent} : null,
        mong47: HAKReports.fmtCell(47, 'n3'), mongA: HAKReports.fmtCell(21.75, 'n3')}; });
    ok('tổng quan: lô hồ sơ cũ hiện 47 tấn (klHoSoCu, như T.tt và báo cáo) kèm nhãn “hồ sơ cũ (nhập tay)”', !!r.b && r.b.klcu && r.b.so === r.mong47 && /hồ sơ cũ/.test(r.b.txt), JSON.stringify(r));
    ok('tổng quan: lô hồ sơ cũ đạt 97,9% dự kiến (47/48), không phải 0%', !!r.b && /97[,.]9%/.test(r.b.txt), JSON.stringify(r.b));
    ok('tổng quan: lô có phiếu cân vẫn theo tổng phiếu cân (21,75 tấn), không có nhãn hồ sơ cũ', !!r.a && !r.a.klcu && r.a.so === r.mongA, JSON.stringify(r.a)); }
  });

  // ---------- 4. trang tổng hợp chủ rừng: ghi chú (thVe) ----------
  await phan('4. tổng hợp chủ rừng', async () => {
  // mở như người dùng: Tìm kiếm (Ctrl+K) theo đuôi CCCD của chủ rừng → nút “Tổng hợp” của kết quả chủ rừng
  await w.keyboard.press('Control+k'); await w.waitForSelector('#tkInput'); await w.fill('#tkInput', '5459'); await w.waitForTimeout(400);
  const thIdx = await w.$$eval('[data-tkth]', bs => { const len = b => /NGUYỄN VĂN MỘT/.test((b.parentElement || b).innerText || ''); /* hàng kết quả: nút mục + nút Tổng hợp */ const b = bs.find(len); return b ? b.dataset.tkth : null; });
  ok('tìm kiếm theo CCCD chủ rừng có nút Tổng hợp cho chủ rừng', thIdx != null, await w.innerText('#tkPanel').catch(() => ''));
  await w.click('[data-tkth="' + thIdx + '"]'); await w.waitForSelector('#thBox');
  { const g = await w.$$eval('#thBox [data-thghichu] li', ls => ls.map(l => l.textContent));
    ok('tổng hợp chủ rừng: có ghi chú lô R-B lấy khối lượng nhập tay 47 tấn của hồ sơ cũ (phiếu cân 0 tấn)', g.length === 1 && /R-B/.test(g[0]) && /hồ sơ cũ 47 tấn/.test(g[0]) && /phiếu cân 0 tấn/.test(g[0]), JSON.stringify(g));
    ok('tổng hợp chủ rừng: lô R-A theo phiếu cân thì không có ghi chú', !g.some(x => /R-A/.test(x)), JSON.stringify(g)); }
  await w.keyboard.press('Escape'); await w.waitForTimeout(200);
  ok('tổng hợp chủ rừng: Esc đóng trang tổng hợp', !(await w.$('#thBox')));
  });

  // ---------- 5. nút BM-02: đội 1 người ----------
  await phan('5. BM-02 đội một người', async () => {
  await openLo('fa', 'xuat'); await w.click('[data-xtab=ld]'); await w.waitForTimeout(300);
  { const dis = await w.$$eval('button[data-act=dl][data-kind=bhld]', bs => bs.map(b => b.disabled));
    ok('nút BM-02 (cấp phát BHLĐ) dùng được ở lô có đội chỉ có Tổ trưởng', dis.length > 0 && dis.some(x => !x), JSON.stringify(dis));
    const n = dis.some(x => !x) ? await names(await grab('button[data-act=dl][data-kind=bhld]:not([disabled])', /\.(zip|docx)$/)) : [];
    const kt = n.length === 2 ? '' : await w.innerText('#main').catch(() => '');
    ok('BM-02: gói tải có đúng hai file, một của Đội 1 và một của Đội 2 (đội chỉ có Tổ trưởng)', n.length === 2 && n.every(x => /^02_/.test(x)) && n.some(x => /Doi_1/i.test(x)) && n.some(x => /Doi_2/i.test(x)), n.join(', ') + ' · ' + kt.slice(0, 300)); }
  });

  // ---------- 6. phụ lục nhật ký truy xuất: tên công ty ----------
  await phan('6. phụ lục nhật ký', async () => {
  await w.click('[data-xtab=hd]').catch(() => {}); await w.waitForTimeout(200);
  { const nk = await w.$('#nkDocx'); if (nk) await w.evaluate(() => { const d = document.getElementById('nhatKyTX'); if (d) d.open = true; });
    const bat = nk ? !(await nk.isDisabled()) : false;
    ok('phụ lục nhật ký truy xuất: nút tải .docx dùng được (lô có sự kiện đổi số phiếu)', bat, nk ? 'nút đang tắt' : 'không thấy #nkDocx');
    const f = bat ? await grab('#nkDocx', /^Phu_luc_BM-18.*\.docx$/) : null;
    let doc = '', chan = '';
    if (f) { const z = await JSZip.loadAsync(fs.readFileSync(f)); const ten = Object.keys(z.files);
      doc = plain(await z.file('word/document.xml').async('string'));
      for (const n of ten.filter(n => /^word\/footer\d*\.xml$/.test(n))) chan += plain(await z.file(n).async('string')); }
    ok('phụ lục nhật ký: tiêu đề là tên công ty đang mở', !!f && doc.startsWith(CTY), doc.slice(0, 160));
    ok('phụ lục nhật ký: chân trang ghi tên công ty đang mở (sau số rừng, trước số trang)', !!f && chan.includes('Rừng R-A · ' + CTY), chan.slice(-160));
    ok('phụ lục nhật ký: không còn tên cố định “HAK GROUP”', !!f && !/HAK GROUP/i.test(doc + chan), (doc + ' | ' + chan).slice(0, 200));
    ok('phụ lục nhật ký: có sự kiện đổi số phiếu PA0 → PA1', /PA0/.test(doc) && /PA1/.test(doc), doc.slice(0, 300)); }
  });

  ok('không có lỗi script trên màn hình', errs.length === 0, errs.join(' | '));
  console.log('Ảnh chụp bố cục: ' + shots);
  await app.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('LỖI  ngoại lệ ngoài các phần kiểm tra — ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); console.error(e); process.exit(2); });
