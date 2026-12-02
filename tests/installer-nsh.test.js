'use strict';
/* Kiểm tra tĩnh build/installer.nsh (không biên dịch được NSIS trên Linux; trang thật cần workflow "Build Windows installer"). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const nsh = fs.readFileSync(path.join(__dirname, '..', 'build', 'installer.nsh'), 'utf8');
const fn = name => { const m = nsh.match(new RegExp('^Function ' + name + '\\r?\\n([\\s\\S]*?)^FunctionEnd', 'm')); assert.ok(m, 'thiếu Function ' + name); return m[1]; };

test('trang thư mục dữ liệu nằm sau trang chọn thư mục cài và trước trang chế độ', () => {
  const macro = nsh.match(/!macro customPageAfterChangeDir\r?\n([\s\S]*?)!macroend/)[1];
  const pages = macro.split(/\r?\n/).map(s => s.trim()).filter(s => s.startsWith('Page custom'));
  assert.deepEqual(pages, ['Page custom HakqnDataDirPage HakqnDataDirLeave', 'Page custom HakqnModePage HakqnModeLeave', 'Page custom HakqnAccountPage HakqnAccountLeave']);
});

test('trang thư mục dữ liệu: bỏ qua khi cài ngầm và khi cập nhật; mặc định $LOCALAPPDATA\\HAKQN\\DuLieu; có nút Duyệt', () => {
  const p = fn('HakqnDataDirPage');
  assert.match(p, /\$\{If\} \$\{Silent\}\s+Abort/);
  assert.match(p, /\$\{isUpdated\}[\s\S]*\$hasPerUserInstallation == "1"[\s\S]*\$hasPerMachineInstallation == "1"\s+Abort/);
  assert.match(p, /\$LOCALAPPDATA\\HAKQN\\DuLieu/);
  assert.match(nsh, /nsDialogs::SelectFolderDialog/);
});

test('rời trang: tạo thư mục nếu thiếu, thử ghi file, báo tiếng Việt và ở lại trang khi không ghi được', () => {
  const l = fn('HakqnDataDirLeave');
  assert.match(l, /CreateDirectory/);
  assert.match(l, /FileOpen[\s\S]*Delete/);
  assert.match(l, /MessageBox[^\n]*Không ghi được vào thư mục dữ liệu[^\n]*\$HakqnDataDir/);
  assert.match(l, /Abort/);
});

test('cả hai ExecWait kích hoạt truyền --hakqn-data-dir="$HakqnDataDir" trong dấu nháy kép khi có thư mục; không có thì giữ lệnh cũ', () => {
  const L = nsh.split(/\r?\n/).map(s => s.trim()), idx = L.map((s, i) => /^ExecWait '.*--hakqn-(license-check|activate-install)/.test(s) ? i : -1).filter(i => i >= 0);
  assert.equal(idx.length, 4);
  for (const flag of ['--hakqn-license-check', '--hakqn-activate-install']) {
    const mine = idx.filter(i => L[i].includes(flag));
    assert.equal(mine.length, 2);
    const [co, khong] = mine;
    assert.ok(L[co].includes('--hakqn-data-dir="$HakqnDataDir"') && L[co].includes('--hakqn-install-mode=$HakqnInstallMode'), L[co]);
    assert.equal(L[co - 1], '${If} $HakqnDataDir != ""');
    assert.ok(!L[khong].includes('--hakqn-data-dir') && L[khong].includes('--hakqn-install-mode=$HakqnInstallMode'), L[khong]);
    assert.equal(L[khong - 1], '${Else}');
  }
});

test('mỗi Var và Function trong installer.nsh chỉ định nghĩa một lần', () => {
  for (const re of [/^Var (\w+)/gm, /^Function (\w+)/gm]) {
    const names = [...nsh.matchAll(re)].map(m => m[1]);
    assert.equal(new Set(names).size, names.length, 'trùng: ' + names.join(','));
  }
  assert.ok(/^Var HakqnDataDir$/m.test(nsh));
});

test('Setup dừng khi preflight báo mã 3, trước khi chạy kích hoạt', () => {
  const install = nsh.match(/!macro customInstall\r?\n([\s\S]*?)!macroend/)[1];
  const check = install.lastIndexOf('--hakqn-license-check');
  const activate = install.indexOf('--hakqn-activate-install', check);
  assert.match(install.slice(check, activate), /\$\{If\} \$0 == 3[\s\S]*SetErrorLevel 3\s+Abort/);
});

test('hook trước khi thay tệp phát hiện tiến trình mà không tự đóng ứng dụng', () => {
  const hook = nsh.match(/!macro customCheckAppRunning\r?\n([\s\S]*?)!macroend/)[1];
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.match(hook, /\$\{nsProcess::FindProcess\} "\$\{APP_EXECUTABLE_FILENAME\}" \$R0/);
  assert.match(hook, /\$\{If\} \$R0 != 602[\s\S]*?SetErrorLevel 3\s+Quit/);
  assert.doesNotMatch(hook, /KillProcess|CloseProcess|Stop-Process|taskkill/);
  assert.ok(hook.includes('$APPDATA\\' + pkg.productName));
  assert.match(hook, /ReadEnvStr \$R1 "HAKQN_USERDATA"[\s\S]*company-switch-journal\.json[\s\S]*recovery-journal\\recovery-journal\.json[\s\S]*SetErrorLevel 3\s+Quit/);
});

test('Leave: vòng bỏ dấu \\ cuối, từ chối quá ngắn/gốc ổ đĩa, từ chối đường dẫn không tuyệt đối nêu đúng chuỗi đã nhập', () => {
  const l = fn('HakqnDataDirLeave');
  assert.match(l, /\$\{Do\}[\s\S]*StrCpy \$1 \$0 1 -1[\s\S]*\$1 != "\\"[\s\S]*StrCpy \$0 \$0 -1[\s\S]*\$\{Loop\}/);
  assert.match(l, /StrLen \$2 \$0\s+\$\{If\} \$2 < 3\s+MessageBox[^\n]*\s+Abort/);
  assert.match(l, /\$2 == "\\\\"[\s\S]*\$3 == ":"[\s\S]*\$4 == "\\"/);
  assert.match(l, /MessageBox[^\n]*“\$0”[^\n]*chưa đầy đủ[^\n]*\s+Abort/);
  assert.ok(l.indexOf('chưa đầy đủ') < l.indexOf('CreateDirectory'));
});

test('mặc định tính trong ngữ cảnh người dùng hiện tại rồi khôi phục ngữ cảnh mọi người dùng', () => {
  const p = fn('HakqnDataDirPage');
  assert.match(p, /SetShellVarContext current\s+StrCpy \$HakqnDataDir "\$LOCALAPPDATA\\HAKQN\\DuLieu"\s+\$\{If\} \$installMode == "all"\s+SetShellVarContext all/);
});
