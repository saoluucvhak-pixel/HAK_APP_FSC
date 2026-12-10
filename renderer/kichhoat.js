'use strict';
const $ = id => document.getElementById(id);
const feedback = $('feedback'), requestCode = $('requestCode'), activateBtn = $('activateBtn');
const say = (text, ok) => { feedback.textContent = text || ''; feedback.className = ok ? 'ok' : ''; };
let tuDanhSach = false;

let requestBusy = false;
async function newRequest() {
  if (requestBusy) return;
  requestBusy = true;
  for (const id of ['newBtn','copyBtn','chonThuMucBtn']) { const button = $(id); if (button) button.disabled = true; }
  try {
    const r = await window.hak.license.request();
    if (!r?.ok) { requestCode.value = ''; say(r?.error || 'Không tạo được mã yêu cầu trên máy này.'); activateBtn.disabled = true; return; }
    requestCode.value = r.wire; activateBtn.disabled = false; say('');
  } catch (_) { requestCode.value = ''; activateBtn.disabled = true; say('Không kết nối được với ứng dụng. Hãy thử lại.'); }
  finally { requestBusy = false; for (const id of ['newBtn','copyBtn','chonThuMucBtn']) { const button = $(id); if (button) button.disabled = false; } }
}

async function init() {
  const s = await window.hak.license.status();
  if (!s?.ok) { say('Không đọc được trạng thái giấy phép.'); return; }
  $('appName').textContent = 'Kích hoạt ' + (s.tenApp || 'ứng dụng');
  document.title = 'Kích hoạt ' + (s.tenApp || 'HAK');
  if (s.reason && s.code !== 'MISSING') { $('reason').textContent = s.reason; $('reason').hidden = false; }
  tuDanhSach = !!s.tuDanhSach;   // vào từ "Thêm công ty" ở màn chọn công ty: có nút quay lại danh sách, Hủy ở khung tạo dữ liệu cũng về danh sách
  $('veDsBtn').hidden = !tuDanhSach;
  await newRequest();
}

$('copyBtn').addEventListener('click', async () => {
  const r = await window.hak.license.copy();
  say(r?.ok ? 'Đã sao chép mã yêu cầu. Gửi mã này cho HAK.' : (r?.error || 'Không sao chép được.'), !!r?.ok);
});
$('newBtn').addEventListener('click', async () => {
  $('replyCode').value = ''; $('setupFile').value = '';
  await newRequest();
  if (requestCode.value) say('Đã tạo mã yêu cầu mới. Phản hồi của mã cũ không còn dùng được.', true);
});
$('quitBtn').addEventListener('click', async () => { try { const r = await window.hak.license.quit(); if (!r?.ok) { const target = !$('taoPanel').hidden ? sayTao : say; target(r?.error || 'Không thoát được.'); } } catch (_) { const target = !$('taoPanel').hidden ? sayTao : say; target('Không kết nối được với ứng dụng.'); } });
async function veDanhSach() {
  try { const r = await window.hak.congTy.veDs(); if (!r?.ok) { const target = !$('taoPanel').hidden ? sayTao : say; target(r?.error || 'Chưa quay lại được danh sách công ty.'); } }
  catch (_) { const target = !$('taoPanel').hidden ? sayTao : say; target('Chưa kết nối được với ứng dụng. Hãy thử lại.'); }
}
$('veDsBtn').addEventListener('click', veDanhSach);

$('activateForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (activateBtn.disabled) return;
  const file = $('setupFile').files[0], reply = $('replyCode').value;
  if (!reply.trim() || !file) { say('Cần dán mã phản hồi HAKA4 và chọn file .haksetup do HAK cấp.'); return; }
  if (file.size === 0 || file.size > 32768) { say('File .haksetup không hợp lệ (rỗng hoặc quá 32 KB).'); return; }
  activateBtn.disabled = true;
  say('Đang kiểm tra…', true);
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const r = await window.hak.license.submit(reply, bytes);
    if (r?.ok && r.moi) { say(''); moKhungTao(r.moi); return; }
    if (r?.ok) { say('Đã kích hoạt. Đang mở ứng dụng…', true); return; }
    say(r?.error || 'Chưa kích hoạt được. Kiểm tra lại mã phản hồi và file.');
  } catch (_) {
    say('Chưa kết nối được với ứng dụng. Hãy thử lại.');
  }
  activateBtn.disabled = false;
});
/* Khung "Tạo dữ liệu cho công ty này": giấy phép hợp lệ của công ty chưa có trong danh sách công ty trên máy */
const taoFb = $('taoFeedback'), taoBtn = $('taoBtn');
const sayTao = (text, ok) => { taoFb.textContent = text || ''; taoFb.className = ok ? 'ok' : ''; };
let thuMucChon = '';   // '' = thư mục đề xuất
function moKhungTao(moi) {
  thuMucChon = '';
  $('taoTen').textContent = moi.ten || '';
  $('taoMst').textContent = moi.mstHien || moi.mst || '';
  $('taoThuMuc').textContent = moi.thuMucMacDinh || '';
  $('taoLyDo').textContent = moi.lyDo || ''; $('taoLyDo').hidden = !moi.lyDo;
  $('chonThuMucBtn').hidden = !!moi.coDinh;
  sayTao('');
  taoBtn.disabled = false;
  $('kichHoatPhan').hidden = true; $('reason').hidden = true;
  $('taoPanel').hidden = false;
  taoBtn.focus();
}
async function dongKhungTao() {
  $('taoPanel').hidden = true; $('kichHoatPhan').hidden = false;
  $('replyCode').value = ''; $('setupFile').value = '';
  await newRequest();
  if (requestCode.value) say('Đã hủy, chưa lưu giấy phép nào. Mã yêu cầu cũ đã dùng; gửi mã yêu cầu mới này cho HAK nếu cần kích hoạt lại.', true);
}
$('chonThuMucBtn').addEventListener('click', async () => {
  if (requestBusy) return;
  $('chonThuMucBtn').disabled = true;
  try {
    const r = await window.hak.congTy.thuMucMoi();
    if (r?.canceled) return;
    if (!r?.ok) { sayTao(r?.error || 'Không chọn được thư mục.'); return; }
    thuMucChon = r.dir; $('taoThuMuc').textContent = r.dich; sayTao('');
  } catch (_) { sayTao('Chưa kết nối được với ứng dụng. Hãy thử lại.'); }
  finally { $('chonThuMucBtn').disabled = false; }
});
taoBtn.addEventListener('click', async () => {
  if (taoBtn.disabled) return;
  taoBtn.disabled = true; sayTao('Đang tạo dữ liệu…', true);
  try {
    const r = await window.hak.congTy.taoMoi(thuMucChon);
    if (r?.ok) { sayTao((r.coSan ? 'Dùng dữ liệu có sẵn của công ty này ở ' : 'Đã tạo dữ liệu ở ') + r.dich + '. Đang mở ứng dụng…', true); return; }
    sayTao(r?.error || 'Chưa tạo được dữ liệu.');
  } catch (_) { sayTao('Chưa kết nối được với ứng dụng. Hãy thử lại.'); }
  taoBtn.disabled = false;
});
$('huyTaoBtn').addEventListener('click', async () => {
  const r = await window.hak.congTy.huyMoi();
  if (!r?.ok) { sayTao(r?.error || 'Chưa hủy được.'); return; }
  if (tuDanhSach) { await veDanhSach(); return; }
  await dongKhungTao();
});
init().catch(() => say('Không mở được màn kích hoạt.'));
