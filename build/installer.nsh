!include "nsDialogs.nsh"

; Called by electron-builder before uninstalling the previous version or
; extracting the payload. Its default hook may forcibly stop the application.
!macro customCheckAppRunning
  ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
  ${nsProcess::Unload}
  ; 603 is the documented “process not found” result. Any failure to check stops Setup.
  ${If} $R0 != 603
    MessageBox MB_ICONSTOP "Không thể xác nhận HAKQN đã đóng. Đóng toàn bộ phiên HAKQN rồi chạy lại trình cài đặt." /SD IDOK
    SetErrorLevel 3
    Quit
  ${EndIf}
  !ifndef BUILD_UNINSTALLER
    ; Respect the profile selected by the application, including CI's isolated profile.
    ReadEnvStr $R1 "HAKQN_USERDATA"
    ${If} $R1 == ""
      SetShellVarContext current
      StrCpy $R1 "$APPDATA\HAKQN - Hồ sơ khai thác và vận chuyển gỗ keo"
      StrCpy $R2 "$APPDATA\${APP_PACKAGE_NAME}"
      ${If} $installMode == "all"
        SetShellVarContext all
      ${EndIf}
    ${Else}
      StrCpy $R2 $R1
    ${EndIf}
    ${If} ${FileExists} "$R1\company-switch-journal.json"
    ${OrIf} ${FileExists} "$R2\company-switch-journal.json"
    ${OrIf} ${FileExists} "$R1\recovery-journal\recovery-journal.json"
    ${OrIf} ${FileExists} "$R2\recovery-journal\recovery-journal.json"
    ${OrIf} ${FileExists} "$R1\hakqn.sqlite.hakreplace-journal"
    ${OrIf} ${FileExists} "$R2\hakqn.sqlite.hakreplace-journal"
      MessageBox MB_ICONSTOP "HAKQN còn giao dịch chưa hoàn tất. Mở ứng dụng để xử lý giao dịch rồi chạy lại Setup." /SD IDOK
      SetErrorLevel 3
      Quit
    ${EndIf}
  !endif
!macroend

!ifndef BUILD_UNINSTALLER
!macro customPageAfterChangeDir
  Page custom HakqnDataDirPage HakqnDataDirLeave
  Page custom HakqnModePage HakqnModeLeave
  Page custom HakqnAccountPage HakqnAccountLeave
!macroend

!macro customInit
  ${If} ${FileExists} "$INSTDIR\resources\hakqn-account-setup"
    StrCpy $HakqnAccountMode "account"
  ${EndIf}
!macroend

!macro customHeader
Var HakqnLicenseOk
Var HakqnAccountMode
Var HakqnAccountRadio
Var HakqnInstallMode
Var HakqnModeNewRadio
Var HakqnDataDir
Var HakqnDataDirText

; Thư mục CHA chứa dữ liệu các công ty (mỗi công ty một thư mục con theo mã số thuế, tạo khi kích hoạt). Chỉ hỏi khi cài mới; cập nhật giữ dữ liệu hiện có.
Function HakqnDataDirPage
  ${If} ${Silent}
    Abort
  ${EndIf}
  ${If} ${isUpdated}
  ${OrIf} $hasPerUserInstallation == "1"
  ${OrIf} $hasPerMachineInstallation == "1"
    Abort
  ${EndIf}
  ${If} $HakqnDataDir == ""
    ; luôn là thư mục cục bộ của người dùng hiện tại, kể cả khi cài cho mọi người dùng (khi đó $LOCALAPPDATA trỏ C:\ProgramData, ứng dụng không nâng quyền có thể không ghi được)
    SetShellVarContext current
    StrCpy $HakqnDataDir "$LOCALAPPDATA\HAKQN\DuLieu"
    ${If} $installMode == "all"
      SetShellVarContext all
    ${EndIf}
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Thư mục dữ liệu HAKQN" "Chọn nơi lưu dữ liệu của các công ty."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 6u 100% 34u "Dữ liệu của mỗi công ty được lưu trong một thư mục con theo mã số thuế, nằm trong thư mục bên dưới. Có thể chọn ổ khác để dữ liệu không nằm cùng ổ hệ điều hành."
  Pop $0
  ${NSD_CreateText} 0 46u 78% 14u "$HakqnDataDir"
  Pop $HakqnDataDirText
  ${NSD_CreateButton} 80% 45u 20% 16u "Duyệt..."
  Pop $0
  ${NSD_OnClick} $0 HakqnDataDirBrowse
  nsDialogs::Show
FunctionEnd

Function HakqnDataDirBrowse
  Pop $0
  ${NSD_GetText} $HakqnDataDirText $1
  nsDialogs::SelectFolderDialog "Chọn thư mục lưu dữ liệu HAKQN" "$1"
  Pop $0
  ${If} $0 != error
    ${NSD_SetText} $HakqnDataDirText $0
  ${EndIf}
FunctionEnd

Function HakqnDataDirLeave
  ${NSD_GetText} $HakqnDataDirText $0
  ; bỏ dấu \ ở cuối: dấu \ ngay trước dấu nháy kép trong dòng lệnh sẽ nuốt dấu nháy
  ${Do}
    StrCpy $1 $0 1 -1
    ${If} $1 != "\"
      ${Break}
    ${EndIf}
    StrCpy $0 $0 -1
  ${Loop}
  StrLen $2 $0
  ${If} $2 < 3
    MessageBox MB_ICONEXCLAMATION "Hãy nhập đường dẫn đầy đủ của một thư mục (không dùng gốc ổ đĩa), ví dụ D:\HAKQN\DuLieu."
    Abort
  ${EndIf}
  StrCpy $1 $0 3
  StrCpy $2 $0 2
  StrCpy $3 $1 1 1
  StrCpy $4 $1 1 2
  StrCpy $5 "0"
  ${If} $2 == "\\"
    StrCpy $5 "1"
  ${ElseIf} $3 == ":"
  ${AndIf} $4 == "\"
    StrCpy $5 "1"
  ${EndIf}
  ${If} $5 != "1"
    MessageBox MB_ICONEXCLAMATION "Đường dẫn “$0” chưa đầy đủ. Hãy nhập đường dẫn bắt đầu bằng ký tự ổ đĩa (ví dụ D:\HAKQN\DuLieu) hoặc \\máy\thư-mục."
    Abort
  ${EndIf}
  StrCpy $HakqnDataDir $0
  ClearErrors
  CreateDirectory "$HakqnDataDir"
  ClearErrors
  FileOpen $3 "$HakqnDataDir\.hakqn-ghi-thu.tmp" w
  ${If} ${Errors}
    MessageBox MB_ICONEXCLAMATION "Không ghi được vào thư mục dữ liệu:$\r$\n$HakqnDataDir$\r$\nHãy chọn thư mục khác (đã có và có quyền ghi)."
    Abort
  ${EndIf}
  FileClose $3
  Delete "$HakqnDataDir\.hakqn-ghi-thu.tmp"
FunctionEnd

; Cài mới / Cập nhật. Cả hai đối chiếu mã số thuế của giấy phép với dữ liệu trên máy (không gắn dữ liệu sang công ty khác). Cài mới: giấy phép của công ty
; chưa có trên máy thì ứng dụng thêm công ty mới (dữ liệu riêng). Cập nhật: giữ dữ liệu; không khớp thì đề nghị cấp phép lại. Mặc định: Cập nhật nếu máy đã có HAKQN, ngược lại Cài mới.
Function HakqnModePage
  ${If} ${Silent}
    Abort
  ${EndIf}
  ${If} $HakqnInstallMode == ""
    ${If} ${isUpdated}
    ${OrIf} $hasPerUserInstallation == "1"
    ${OrIf} $hasPerMachineInstallation == "1"
      StrCpy $HakqnInstallMode "capnhat"
    ${Else}
      StrCpy $HakqnInstallMode "moi"
    ${EndIf}
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Kiểu cài đặt HAKQN" "Chọn cài mới hoặc cập nhật."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateRadioButton} 0 6u 100% 14u "Cài mới"
  Pop $HakqnModeNewRadio
  ${NSD_CreateLabel} 12u 23u 88% 34u "Thông tin công ty mua hàng lấy đúng theo giấy phép HAK. Dùng khi cài lần đầu hoặc đổi sang công ty khác."
  Pop $0

  ${NSD_CreateRadioButton} 0 64u 100% 14u "Cập nhật thay đổi"
  Pop $1
  ${NSD_CreateLabel} 12u 81u 88% 40u "Giữ dữ liệu hiện có. Phần mềm đối chiếu mã số thuế trong giấy phép với dữ liệu trên máy; nếu không giống sẽ đề nghị cấp phép lại và nêu rõ lý do."
  Pop $0

  ${If} $HakqnInstallMode == "moi"
    ${NSD_Check} $HakqnModeNewRadio
  ${Else}
    ${NSD_Check} $1
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function HakqnModeLeave
  ${NSD_GetState} $HakqnModeNewRadio $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $HakqnInstallMode "moi"
  ${Else}
    StrCpy $HakqnInstallMode "capnhat"
  ${EndIf}
FunctionEnd

Function HakqnAccountPage
  ${If} ${isUpdated}
  ${OrIf} $hasPerUserInstallation == "1"
  ${OrIf} $hasPerMachineInstallation == "1"
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Chế độ sử dụng HAKQN" "Chọn cách mở ứng dụng sau khi cài."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateRadioButton} 0 6u 100% 14u "Một người sử dụng (bỏ qua tạo tài khoản)"
  Pop $1
  ${NSD_CreateLabel} 12u 23u 88% 26u "Mở HAKQN trực tiếp. Có thể bật đăng nhập sau trong Cài đặt."
  Pop $0

  ${NSD_CreateRadioButton} 0 58u 100% 14u "Sử dụng tài khoản đăng nhập"
  Pop $HakqnAccountRadio
  ${NSD_CreateLabel} 12u 75u 88% 34u "Sau khi cài, HAKQN yêu cầu tạo tên đăng nhập và mật khẩu trước khi mở hồ sơ."
  Pop $0
  ${NSD_CreateButton} 0 121u 62u 16u "Bỏ qua"
  Pop $0
  ${NSD_OnClick} $0 HakqnAccountSkip

  ${If} $HakqnAccountMode == "account"
    ${NSD_Check} $HakqnAccountRadio
  ${Else}
    ${NSD_Check} $1
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function HakqnAccountSkip
  Pop $0
  ${NSD_Uncheck} $HakqnAccountRadio
  SendMessage $HWNDPARENT ${WM_COMMAND} 1 0
FunctionEnd

Function HakqnAccountLeave
  ${NSD_GetState} $HakqnAccountRadio $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $HakqnAccountMode "account"
  ${Else}
    StrCpy $HakqnAccountMode "single"
  ${EndIf}
FunctionEnd
!macroend

!macro customInstall
  ; Kích hoạt giấy phép offline HAK v4 ngay trong Setup. Ứng dụng tự hiện màn kích hoạt (--hakqn-activate-install), thoát mã 0 khi xong, mã 1 khi hủy.
  ; Cập nhật trên máy đã kích hoạt: --hakqn-license-check thoát 0 (giấy phép hợp lệ và công ty khớp dữ liệu) nên không hỏi lại; thoát 2 khi công ty không khớp dữ liệu → màn kích hoạt nêu lý do và nhận giấy phép mới. Cài ngầm (/S): bỏ qua, ứng dụng yêu cầu kích hoạt ở lần mở đầu tiên
  ; (cổng cấp phép nằm trong chính ứng dụng nên mọi lối mở đều bị kiểm tra).
  ${IfNot} ${Silent}
    StrCpy $HakqnLicenseOk "0"
    ${Do}
      ${If} $HakqnDataDir != ""
        ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hakqn-license-check --hakqn-install-mode=$HakqnInstallMode --hakqn-data-dir="$HakqnDataDir"' $0
      ${Else}
        ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hakqn-license-check --hakqn-install-mode=$HakqnInstallMode' $0
      ${EndIf}
      ${If} $0 == 0
        StrCpy $HakqnLicenseOk "1"
        ${Break}
      ${EndIf}
      ${If} $0 == 3
        MessageBox MB_ICONSTOP "HAKQN đang chạy hoặc còn dữ liệu cần kiểm tra/phục hồi. Đóng toàn bộ phiên HAKQN hoặc mở ứng dụng để xử lý giao dịch đang dở, rồi chạy lại Setup."
        SetErrorLevel 3
        Abort
      ${EndIf}
      ${If} $HakqnDataDir != ""
        ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hakqn-activate-install --hakqn-install-mode=$HakqnInstallMode --hakqn-data-dir="$HakqnDataDir"' $0
      ${Else}
        ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hakqn-activate-install --hakqn-install-mode=$HakqnInstallMode' $0
      ${EndIf}
      ${If} $0 == 0
        StrCpy $HakqnLicenseOk "1"
        ${Break}
      ${EndIf}
      ${If} $0 == 3
        MessageBox MB_ICONSTOP "Không thể kích hoạt trong lúc HAKQN đang chạy hoặc dữ liệu đang cần phục hồi."
        SetErrorLevel 3
        Abort
      ${EndIf}
      ${IfNot} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Chưa kích hoạt HAKQN.$\r$\nBấm Thử lại để nhập mã phản hồi và file .haksetup do HAK cấp, hoặc Hủy để dừng cài đặt." IDRETRY`
        ${Break}
      ${EndIf}
    ${Loop}
    ${If} $HakqnLicenseOk != "1"
      ${If} ${isUpdated}
      ${OrIf} $hasPerUserInstallation == "1"
      ${OrIf} $hasPerMachineInstallation == "1"
        MessageBox MB_ICONINFORMATION "Bản cài hiện có được giữ nguyên. HAKQN sẽ yêu cầu kích hoạt khi mở."
      ${Else}
        ; cài mới mà hủy kích hoạt: gỡ bản vừa cài bằng bộ gỡ cài đặt chính thức (không xóa đệ quy thư mục người dùng đã chọn)
        ExecWait '"$INSTDIR\${UNINSTALL_FILENAME}" /S _?=$INSTDIR'
        Delete "$INSTDIR\${UNINSTALL_FILENAME}"
        RMDir "$INSTDIR"
        SetErrorLevel 3
        Abort
      ${EndIf}
    ${EndIf}
  ${EndIf}

  ${If} $HakqnAccountMode == "account"
    ClearErrors
    FileOpen $0 "$INSTDIR\resources\hakqn-account-setup" w
    ${If} ${Errors}
      MessageBox MB_ICONSTOP "Không lưu được lựa chọn đăng nhập. Hãy cài lại ở thư mục có quyền ghi."
      SetErrorLevel 1
      Abort
    ${EndIf}
    FileClose $0
  ${EndIf}
!macroend
!endif
