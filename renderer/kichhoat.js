'use strict';
const $ = id => document.getElementById(id);
const feedback = $('feedback'), requestCode = $('requestCode'), activateBtn = $('activateBtn');
const say = (text, ok) => { feedback.textContent = text || ''; feedback.className = ok ? 'ok' : ''; };

async function newRequest() {
  const r = await window.hak.license.request();
  if (!r?.ok) { requestCode.value = ''; say(r?.error || 'Không tạo được mã yêu cầu trên máy này.'); activateBtn.disabled = true; return; }
  requestCode.value = r.wire;
  activateBtn.disabled = false;
  say('');
}

async function init() {
  const s = await window.hak.license.status();
  if (!s?.ok) { say('Không đọc được trạng thái giấy phép.'); return; }
  $('appName').textContent = 'Kích hoạt ' + (s.tenApp || 'ứng dụng');
  document.title = 'Kích hoạt ' + (s.tenApp || 'HAK');
  if (s.reason && s.code !== 'MISSING') { $('reason').textContent = s.reason; $('reason').hidden = false; }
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
$('quitBtn').addEventListener('click', () => { window.hak.license.quit(); });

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
    if (r?.ok) { say('Đã kích hoạt. Đang mở ứng dụng…', true); return; }
    say(r?.error || 'Chưa kích hoạt được. Kiểm tra lại mã phản hồi và file.');
  } catch (_) {
    say('Chưa kết nối được với ứng dụng. Hãy thử lại.');
  }
  activateBtn.disabled = false;
});
init().catch(() => say('Không mở được màn kích hoạt.'));
