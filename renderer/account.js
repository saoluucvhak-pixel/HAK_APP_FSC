'use strict';
const form = document.getElementById('accountForm');
const title = document.getElementById('accountTitle');
const feedback = document.getElementById('accountFeedback');
const password = form.elements.password;
const submit = form.querySelector('button');

async function displayAccount() {
  const status = await window.hak.account.status();
  if (status.mode !== 'setup' && status.mode !== 'account') {
    feedback.textContent = 'Không mở được cấu hình tài khoản. Kiểm tra quyền truy cập hoặc liên hệ quản trị viên.';
    return;
  }
  if (status.recoveryOnly) {
    title.textContent = 'Khôi phục quản trị · MST ' + status.mst;
    forgotFlow(status);
    document.getElementById('forgotBtn').click();
    return;
  }
  const setup = status.mode === 'setup';
  const mode = document.getElementById('accountMode');
  const modeRow = document.getElementById('accountModeRow');
  const modeCards = [...document.querySelectorAll('[data-mode-choice]')];
  // Only scoped company accounts support protected single-user setup.
  modeRow.hidden = !(setup && status.companyScoped);
  const updateMode = () => {
    const single = !modeRow.hidden && mode.value === 'single';
    for (const card of modeCards) {
      const selected = card.dataset.modeChoice === mode.value;
      card.classList.toggle('selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    }
    title.textContent = setup ? 'Thiết lập chế độ sử dụng' : 'Đăng nhập HAKQN';
    submit.textContent = setup ? (single ? 'Thiết lập một người dùng và mở HAKQN' : 'Tạo tài khoản và mở HAKQN') : 'Đăng nhập';
    document.getElementById('accountModeHint').textContent = single ? 'Không cần đăng nhập mỗi phiên. Giữ mật khẩu quản trị để xác thực thao tác quan trọng.' : 'Tạo tài khoản quản trị công ty và quản lý quyền người dùng.';
  };
  for (const card of modeCards) card.addEventListener('click', () => {
    mode.value = card.dataset.modeChoice;
    mode.dispatchEvent(new Event('change', {bubbles: true}));
  });
  mode.addEventListener('change', updateMode);
  updateMode();
  document.getElementById('accountConfirmRow').hidden = !setup;
  form.elements.confirm.required = setup;
  password.autocomplete = setup ? 'new-password' : 'current-password';
  if (setup) password.minLength = 8;
  form.hidden = false;
  form.elements.user.focus();
  if (!setup) forgotFlow(status);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    feedback.textContent = '';
    try {
      const credentials = Object.fromEntries(new FormData(form));
      const action = setup ? (!modeRow.hidden && mode.value === 'single' ? 'configureSingle' : 'create') : 'login';
      delete credentials.mode;
      const result = await window.hak.account[action](credentials);
      form.elements.password.value = '';
      form.elements.confirm.value = '';
      if (result?.ok) return;
      feedback.textContent = result?.error || 'Chưa xử lý được. Hãy thử lại.';
    } catch (_) {
      feedback.textContent = 'Chưa kết nối được với ứng dụng. Hãy thử lại.';
    }
    submit.disabled = false;
    password.focus();
  });
}
displayAccount().catch(() => { feedback.textContent = 'Không mở được cấu hình tài khoản.'; });

/* Quên mật khẩu quản trị: khôi phục bằng giấy phép HAK (yêu cầu HAK4. → HAKA4 + .haksetup → đặt mật khẩu mới). */
const $ = id => document.getElementById(id);
const say = (text, ok) => { feedback.textContent = text || ''; feedback.className = ok ? 'ok' : ''; };
function forgotFlow(status) {
  const loginTitle = title.textContent, forgot = $('forgotBtn');
  let activeProtocol = 'HAK4';
  forgot.hidden = false;
  async function newRequest() {
    $('resetRequestBox').hidden = false; $('resetVerifyBox').hidden = false; $('resetNewForm').hidden = true; $('resetReply').value = ''; $('resetFile').value = '';
    const r = await window.hak.account.resetRequest();
    activeProtocol = r?.protocol || 'HAK4';
    const isHakr1 = activeProtocol === 'HAKR1';
    $('resetFileBox').hidden = isHakr1;
    $('resetReplyLabel').textContent = isHakr1 ? 'Mã phản hồi (HAKRA1.…)' : 'Mã phản hồi (HAKA4.…)';
    $('resetReply').placeholder = isHakr1 ? 'HAKRA1.…' : 'HAKA4.…';
    $('resetRequest').value = r?.ok ? r.wire : '';
    $('resetVerifyBtn').disabled = !r?.ok;
    say(r?.ok ? '' : (r?.error || 'Không tạo được mã yêu cầu.'));
  }
  function showLogin(message, ok) {
    document.querySelector('main').classList.remove('wide');
    $('resetPanel').hidden = true; form.hidden = false; forgot.hidden = false; title.textContent = loginTitle;
    say(message, ok); form.elements.user.focus();
  }
  forgot.addEventListener('click', async () => {
    document.querySelector('main').classList.add('wide');
    form.hidden = true; forgot.hidden = true; title.textContent = status.recoveryOnly ? 'Khôi phục quản trị · MST ' + status.mst : 'Quên mật khẩu quản trị'; $('resetPanel').hidden = false; say('');
    await newRequest();
  });
  if(status.recoveryOnly) $('resetBack').textContent='Về danh sách công ty';
  $('resetBack').addEventListener('click', async () => {
    if(!status.recoveryOnly) { await window.hak.account.resetCancel?.(); showLogin(''); return; }
    try {const r=await window.hak.account.resetBack();if(!r?.ok)say(r?.error||'Chưa quay lại được.');}
    catch(_){say('Không kết nối được với ứng dụng.');}
  });
  $('resetCopy').addEventListener('click', async () => {
    const r = await window.hak.account.resetCopy();
    say(r?.ok ? 'Đã sao chép mã yêu cầu. Gửi mã này cho HAK.' : (r?.error || 'Không sao chép được.'), !!r?.ok);
  });
  $('resetVerifyBtn').addEventListener('click', async () => {
    const file = $('resetFile').files[0], reply = $('resetReply').value;
    if (activeProtocol === 'HAKR1') {
      if (!reply.trim()) { say('Cần dán mã phản hồi HAKRA1 do HAK cấp.'); return; }
    } else {
      if (!reply.trim() || !file) { say('Cần dán mã phản hồi HAKA4 và chọn file .haksetup do HAK cấp.'); return; }
      if (file.size === 0 || file.size > 32768) { say('File .haksetup không hợp lệ (rỗng hoặc quá 32 KB).'); return; }
    }
    $('resetVerifyBtn').disabled = true; say('Đang kiểm tra…', true);
    try {
      const fileBytes = file ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array(0);
      const r = await window.hak.account.resetVerify(reply, fileBytes);
      if (r?.ok) { $('resetRequestBox').hidden = true; $('resetVerifyBox').hidden = true; $('resetNewForm').hidden = false; say('HAK đã phê duyệt. Đặt mật khẩu quản trị mới.', true); $('resetNew').focus(); return; }
      say(r?.error || 'Chưa xác minh được. Kiểm tra lại mã phản hồi.');
    } catch (_) { say('Chưa kết nối được với ứng dụng. Hãy thử lại.'); }
    $('resetVerifyBtn').disabled = false;
  });
  $('resetNewForm').addEventListener('submit', async event => {
    event.preventDefault();
    const btn = $('resetSaveBtn'); if (btn.disabled) return;
    btn.disabled = true; say('');
    try {
      const credentials = {password: $('resetNew').value, confirm: $('resetConfirm').value};
      const r = await window.hak.account.resetSet(credentials);
      $('resetNew').value = ''; $('resetConfirm').value = '';
      if (r?.ok) {
        if(status.recoveryOnly) {
          $('resetNewForm').hidden=true;
          say('Đã đặt mật khẩu mới. Giấy phép vẫn hết hạn. Hãy quay về danh sách để gia hạn trước khi đăng nhập.',true);
        } else showLogin('Đã đặt mật khẩu mới. Hãy đăng nhập bằng mật khẩu mới.',true);
        btn.disabled=false;return;
      }
      say(r?.error || 'Chưa đặt được mật khẩu mới.');
    } catch (_) { say('Chưa kết nối được với ứng dụng. Hãy thử lại.'); }
    btn.disabled = false;
  });
}
