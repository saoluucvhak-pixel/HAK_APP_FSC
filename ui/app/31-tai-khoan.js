/* Tài khoản HAKQN lưu trên máy, tách khỏi hồ sơ và tài khoản Google Sheets. */
const setAccount = {status: null, pending: false, message: '', failed: false};
function panelSetAccount() {
  if (!HB?.account) return '<div class="card">Tài khoản đăng nhập khả dụng trong ứng dụng desktop.</div>';
  const status = setAccount.status;
  if (!status) return '<div class="card" role="status">Đang đọc chế độ sử dụng…</div>';
  if (!status.unlocked) return '<div class="card msg err">Không đọc được cấu hình tài khoản.</div>';
  if (status.role) return '<div class="card"><h3>Tài khoản đang sử dụng</h3><p>Tên đăng nhập: <b>' + esc(status.user) + '</b></p><p>Vai trò: <b>' + esc(roleLabel(status.role)) + '</b></p></div>';
  const create = status.mode === 'single';
  return '<div class="card"><h3>Chế độ sử dụng</h3><p>Hiện tại: <b>' +
    (create ? 'Một người sử dụng' : 'Sử dụng tài khoản đăng nhập') + '</b></p>' +
    (create ? '<p class="mut">Ứng dụng mở trực tiếp. Tạo tài khoản nếu muốn yêu cầu đăng nhập khi mở lại.</p>' :
      '<p>Tên đăng nhập: <b>' + esc(status.user) + '</b></p><p class="mut">Nhập tên đăng nhập và mật khẩu hiện tại để chuyển về chế độ một người sử dụng.</p>') +
    '<form id="setAccountForm" class="account-grid2" data-account-action="' + (create ? 'create' : 'disable') + '">' +
    '<label><span>Tên đăng nhập</span><input name="user" autocomplete="username" maxlength="64" required></label>' +
    '<label><span>Mật khẩu</span><input name="password" type="password" autocomplete="' +
    (create ? 'new-password" minlength="8' : 'current-password') + '" maxlength="256" required></label>' +
    (create ? '<label><span>Nhập lại mật khẩu</span><input name="confirm" type="password" autocomplete="new-password" maxlength="256" required></label>' : '') +
    '<div class="account-submit"><button class="btn" type="submit"' + (setAccount.pending ? ' disabled' : '') + '>' +
    (create ? 'Tạo tài khoản và bật đăng nhập' : 'Xác nhận chuyển về một người sử dụng') + '</button></div></form>' +
    '<p id="setAccountFeedback" role="status"' + (setAccount.message ? ' class="msg ' + (setAccount.failed ? 'err' : 'ok') + '"' : ' hidden') + '>' +
    esc(setAccount.message) + '</p></div>' + panelCompanyUsers() + panelInstallAdmin();
}

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id !== 'setAccountForm') return;
  event.preventDefault();
  if (setAccount.pending) return;
  const action = form.dataset.accountAction;
  setAccount.pending = true;
  form.querySelector('button').disabled = true;
  let result;
  try {
    result = await HB.account[action](Object.fromEntries(new FormData(form)));
  } catch (_) {
    result = {ok: false, error: 'Chưa kết nối được với ứng dụng. Hãy thử lại.'};
  } finally {
    form.reset();
    setAccount.pending = false;
  }
  if (result?.ok) setAccount.status = result;
  setAccount.failed = !result?.ok;
  setAccount.message = result?.ok
    ? (action === 'create' ? 'Đã bật đăng nhập. Dùng tài khoản mới từ lần mở HAKQN tiếp theo.' : 'Đã chuyển về chế độ một người sử dụng.')
    : (result?.error || 'Chưa thay đổi được chế độ sử dụng.');
  if (NAV.view === 'setaccount') {
    render();
    document.getElementById('setAccountFeedback')?.setAttribute('tabindex', '-1');
    document.getElementById('setAccountFeedback')?.focus();
  }
});

const companyUserUi = {data:null,busy:false,message:'',failed:false};
function roleLabel(role) { return ({admin:'Quản trị công ty',entry:'Nhập liệu',view:'Chỉ xem'})[role] || role; }
function userRoleOptions(role) {
  return ['admin','entry','view'].map(r=>'<option value="'+r+'"'+(r===role?' selected':'')+'>'+roleLabel(r)+'</option>').join('');
}
async function loadCompanyUsers() {
  companyUserUi.data = await HB.account.users.list().catch(()=>({ok:false}));
  if(NAV.view==='setaccount') render();
}
function panelCompanyUsers() {
  const d=companyUserUi.data;
  if(!d?.ok) return '';
  const rows=d.users.map(u=>'<tr><td>'+esc(u.user)+'</td><td>'+esc(roleLabel(u.role))+'</td><td>'+(u.disabled?'Đã khóa':'Hoạt động')+'</td></tr>').join('');
  return '<div class="card"><h3>Quản lý người dùng công ty</h3><p class="mut">Tài khoản quản trị gốc được bảo vệ riêng, không nằm trong danh sách nhân viên.</p>'+
    '<table class="tbl"><thead><tr><th>Tên đăng nhập</th><th>Vai trò</th><th>Trạng thái</th></tr></thead><tbody>'+(rows||'<tr><td colspan="3" class="mut">Chưa có nhân viên nào trong bảng.</td></tr>')+'</tbody></table>'+
    '<form id="companyUserForm" class="account-grid2"><label><span>Tên đăng nhập</span><input name="user" maxlength="64" autocomplete="off" required></label>'+
    '<label><span>Vai trò</span><select name="role">'+userRoleOptions('entry')+'</select></label>'+
    '<label><span>Mật khẩu</span><input name="password" type="password" minlength="8" maxlength="256" autocomplete="new-password" required></label>'+
    '<label><span>Nhập lại mật khẩu</span><input name="confirm" type="password" minlength="8" maxlength="256" autocomplete="new-password" required></label>'+
    '<div class="account-submit"><button class="btn" type="submit">Thêm người dùng</button></div></form>'+
    (d.users.length?'<form id="companyUserEdit" class="account-grid2"><label><span>Người dùng</span><select name="user">'+d.users.map(u=>'<option value="'+esc(u.user)+'">'+esc(u.user)+'</option>').join('')+'</select></label>'+
    '<label><span>Thao tác</span><select name="operation"><option value="role">Đổi vai trò</option><option value="lock">Khóa tài khoản</option><option value="unlock">Mở khóa tài khoản</option><option value="password">Đặt lại mật khẩu</option></select></label>'+
    '<label><span>Vai trò mới (khi đổi vai trò)</span><select name="role">'+userRoleOptions('entry')+'</select></label>'+
    '<label><span>Mật khẩu mới (khi đặt lại)</span><input name="password" type="password" maxlength="256" autocomplete="new-password"></label>'+
    '<label><span>Nhập lại mật khẩu mới</span><input name="confirm" type="password" maxlength="256" autocomplete="new-password"></label>'+
    '<div class="account-submit"><button class="btn" type="submit">Áp dụng</button></div></form>':'')+
    '<p role="status" class="msg '+(companyUserUi.failed?'err':'ok')+'"'+(companyUserUi.message?'':' hidden')+'>'+esc(companyUserUi.message)+'</p></div>';
}
document.addEventListener('submit',async event=>{
  const form=event.target;
  if(!['companyUserForm','companyUserEdit'].includes(form.id)) return;
  event.preventDefault();
  if(companyUserUi.busy) return;
  companyUserUi.busy=true;
  form.querySelector('button').disabled=true;
  const d=Object.fromEntries(new FormData(form));
  let r;
  try {
    const api=HB.account.users;
    if(form.id==='companyUserForm') r=await api.add(d);
    else if(d.operation==='role') r=await api.setRole(d.user,d.role);
    else if(d.operation==='lock'||d.operation==='unlock') r=await api.setDisabled(d.user,d.operation==='lock');
    else if(d.operation==='password') r=await api.changePassword(d.user,{password:d.password,confirm:d.confirm});
  } catch(_) { r={ok:false,error:'Không kết nối được với ứng dụng.'}; }
  finally { form.reset(); companyUserUi.busy=false; }
  companyUserUi.failed=!r?.ok;
  companyUserUi.message=r?.ok?'Đã lưu thay đổi.':(r?.error||'Không thực hiện được thao tác.');
  await loadCompanyUsers();
});

const installAdminUi={status:null,busy:false,message:'',failed:false};
async function loadInstallAdmin() {
  installAdminUi.status=HB?.installAdmin ? await HB.installAdmin.status().catch(()=>({mode:'unavailable'})) : null;
  if(NAV.view==='setaccount') render();
}
function panelInstallAdmin() {
  const s=installAdminUi.status;
  if(!s) return '';
  if(s.mode==='account') return '<div class="card"><h3>Quản trị bản cài</h3><p>Đã thiết lập tài khoản quản trị bản cài. Đăng nhập tại màn hình chọn công ty để quản lý danh sách.</p></div>';
  if(s.mode!=='setup') return '<div class="card msg err">Không đọc được tài khoản quản trị bản cài.</div>';
  if(setAccount.status?.mode!=='account') return '<div class="card"><h3>Quản trị bản cài</h3><p>Hãy bật tài khoản quản trị công ty trước khi thiết lập quản trị bản cài.</p></div>';
  return '<div class="card"><h3>Thiết lập quản trị bản cài</h3><p class="mut">Tài khoản này quản lý danh sách công ty, không cấp quyền vào dữ liệu nghiệp vụ.</p>'+
    '<form id="installAdminCreate" class="account-grid2"><label><span>Tên đăng nhập</span><input name="user" maxlength="64" autocomplete="off" required></label>'+
    '<label><span>Mật khẩu</span><input name="password" type="password" minlength="8" maxlength="256" autocomplete="new-password" required></label>'+
    '<label><span>Nhập lại mật khẩu</span><input name="confirm" type="password" minlength="8" maxlength="256" autocomplete="new-password" required></label>'+
    '<div class="account-submit"><button class="btn" type="submit">Tạo quản trị bản cài</button></div></form>'+
    '<p role="status" class="msg '+(installAdminUi.failed?'err':'ok')+'"'+(installAdminUi.message?'':' hidden')+'>'+esc(installAdminUi.message)+'</p></div>';
}
document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.id!=='installAdminCreate') return;
  event.preventDefault();
  if(installAdminUi.busy)return;
  installAdminUi.busy=true;
  form.querySelector('button').disabled=true;
  let r;
  try {r=await HB.installAdmin.create(Object.fromEntries(new FormData(form)));}
  catch(_) {r={ok:false,error:'Không kết nối được với ứng dụng.'};}
  finally {form.reset();installAdminUi.busy=false;}
  installAdminUi.failed=!r?.ok;
  installAdminUi.message=r?.ok?'Đã thiết lập quản trị bản cài.':(r?.error||'Không thiết lập được tài khoản.');
  await loadInstallAdmin();
});
