!include "nsDialogs.nsh"

!ifndef BUILD_UNINSTALLER
!macro customPageAfterChangeDir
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
  ; Cập nhật trên máy đã kích hoạt: --hakqn-license-check thoát 0 nên không hỏi lại. Cài ngầm (/S): bỏ qua, ứng dụng yêu cầu kích hoạt ở lần mở đầu tiên
  ; (cổng cấp phép nằm trong chính ứng dụng nên mọi lối mở đều bị kiểm tra).
  ${IfNot} ${Silent}
    StrCpy $HakqnLicenseOk "0"
    ${Do}
      ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hakqn-license-check' $0
      ${If} $0 == 0
        StrCpy $HakqnLicenseOk "1"
        ${Break}
      ${EndIf}
      ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hakqn-activate-install' $0
      ${If} $0 == 0
        StrCpy $HakqnLicenseOk "1"
        ${Break}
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
