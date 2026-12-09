'use strict';
/* FSC-23/24/26/30 — ĐỌC LẠI BẢN IN BM-01..BM-20 và so với BẢN CHUẨN đã commit (tests/fixtures/ban-in-chuan.json).
 * Chạy scripts/so-ban-in.js (8 lô thử: giao khoán tấn / ha, trực tiếp, nhiều đội, hồ sơ cũ, lô mới) qua đúng đường “Xuất toàn bộ hồ sơ” của ứng dụng,
 * đọc lại từng .docx (scripts/_doc-lai-docx.js) rồi kiểm:
 *   1. đủ BM-01..BM-20 (và mục lục) trong gói xuất;
 *   2. chân trang mỗi tài liệu ghi đúng mã biểu mẫu theo tên tệp (tài liệu 09_… phải là BM-09);
 *   3. khổ A4 (11906 x 16838 twip, dọc hoặc ngang), phông Times New Roman;
 *   4. KHÔNG khác bản chuẩn ở bất kỳ trường nào (khổ, hướng, lề, hình dạng bảng, phông, cỡ chữ, canh lề, tiêu đề, chân trang, số đoạn, băm toàn văn).
 * Ngày hôm nay (chỉ có trong mục lục) được thay bằng <HOM_NAY> trước khi so.
 * GIỚI HẠN: bản chuẩn là bản in HIỆN TẠI của mã nguồn (chụp ngày 08/12/2026), không phải bản mẫu giấy gốc của chủ rừng / tổ chức chứng nhận:
 * kiểm này bắt mọi thay đổi ngoài ý muốn; việc bản chuẩn khớp mẫu FSC đã ban hành vẫn cần KCS đối chiếu (xem HAK_ACCEPTANCE_MATRIX.md).
 * Cập nhật bản chuẩn khi thay đổi CÓ CHỦ Ý: node scripts/e2e-fsc-ban-in-chuan.js --cap-nhat (và ghi lý do trong commit). */
const fs = require('fs'), path = require('path'), os = require('os');
const {spawnSync} = require('child_process');
const {soSanh} = require('./_doc-lai-docx');
const CHUAN = path.join(__dirname, '..', 'tests', 'fixtures', 'ban-in-chuan.json');
/* mỗi tài liệu một dòng: file chuẩn gọn (< 1000 dòng, .hakquality.json maxLines) và diff theo tài liệu khi cập nhật */
const ghiGon = o => '{\n' + Object.keys(o).map(k => JSON.stringify(k) + ': ' + JSON.stringify(o[k])).join(',\n') + '\n}\n';
let loi = 0; const ok = (t, c, x) => { console.log((c ? 'ĐẠT  ' : 'LỖI  ') + t + (c || x == null ? '' : '  → ' + x)); if (!c) loi++; };
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-fsc-bi-')), moiF = path.join(tam, 'doclai.json');
const r = spawnSync(process.execPath, [path.join(__dirname, 'so-ban-in.js'), '--doclai', moiF], {stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', env: process.env, timeout: 540000});
if (r.status !== 0 || !fs.existsSync(moiF)) { console.log('LỖI  chạy so-ban-in.js --doclai: mã ' + r.status + '\n' + (r.stdout || '') + (r.stderr || '')); process.exit(2); }
const moi = JSON.parse(fs.readFileSync(moiF, 'utf8'));
if (process.argv.includes('--cap-nhat')) { fs.writeFileSync(CHUAN, ghiGon(moi)); console.log('Đã ghi bản chuẩn ' + Object.keys(moi).length + ' tài liệu vào ' + CHUAN); process.exit(0); }
const chuan = JSON.parse(fs.readFileSync(CHUAN, 'utf8'));
const ten = Object.keys(moi);
ok('gói xuất của 8 lô thử đọc lại được ' + ten.length + ' tài liệu .docx (bản chuẩn ' + Object.keys(chuan).length + ')', ten.length > 0 && ten.length === Object.keys(chuan).length);
const so = k => (k.split('/')[1] || '').slice(0, 2);
for (let i = 0; i <= 20; i++) { const m = String(i).padStart(2, '0'); ok((i ? 'BM-' + m : 'Mục lục (00)') + ' có trong gói xuất (' + ten.filter(k => so(k) === m).length + ' tài liệu)', ten.some(k => so(k) === m)); }
const saiMa = ten.filter(k => so(k) !== '00' && !(moi[k].chan[0] || '').startsWith('BM-' + so(k) + ' '));
ok('chân trang mọi tài liệu BM ghi đúng mã biểu mẫu theo tên tệp', saiMa.length === 0, saiMa.slice(0, 5).join('; '));
const khongA4 = ten.filter(k => !moi[k].trang.length || moi[k].trang.some(t => [t.w, t.h].sort().join('x') !== '11906x16838'));
ok('mọi tài liệu khổ A4 (dọc hoặc ngang)', khongA4.length === 0, khongA4.slice(0, 5).join('; '));
const phong = ten.filter(k => [...moi[k].phong, ...moi[k].phongKieu].some(f => f !== 'Times New Roman'));
ok('mọi tài liệu chỉ dùng phông Times New Roman', phong.length === 0, phong.slice(0, 5).join('; '));
const khac = soSanh(chuan, moi);
ok('bản in KHÔNG khác bản chuẩn đã commit ở bất kỳ trường nào (khổ, lề, bảng, phông, cỡ chữ, canh lề, tiêu đề, chân trang, toàn văn)', khac.length === 0, khac.length + ' khác:\n    ' + khac.slice(0, 15).join('\n    '));
try { fs.rmSync(tam, {recursive: true, force: true}); } catch (_) {}
console.log(loi ? loi + ' kiểm tra LỖI' : 'Tất cả kiểm tra ĐẠT');
process.exit(loi ? 1 : 0);
