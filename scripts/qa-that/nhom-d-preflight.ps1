<#
  Preflight cho gói nghiệm thu thật nhóm D (FSC 3.9.1) — CHỈ KIỂM TRA, không cài, không chạy app, không gọi mạng, không đọc nội dung giấy phép.
  Dùng:  pwsh -File scripts\qa-that\nhom-d-preflight.ps1 -Exe D:\QA\HAKQN-HoSoKhaiThac-Setup-3.9.1.exe -ExpectedSha256 <SHA-256 từ BUILD_INFO của run CI> -Profile D:\QA\hak-qa -Out D:\QA\preflight.json
  Thoát: 0 đạt; 1 có mục KHÔNG ĐẠT; 2 thiếu tham số.
#>
param([string]$Exe, [string]$ExpectedSha256, [string]$Profile, [string]$Out = 'preflight.json')
$ErrorActionPreference = 'Stop'
if (-not $Exe -or -not $ExpectedSha256 -or -not $Profile) { Write-Host 'Thiếu -Exe / -ExpectedSha256 / -Profile'; exit 2 }
$kq = [ordered]@{}; $loi = 0
function Muc($ten, $dat, $chiTiet) { $script:kq[$ten] = [ordered]@{dat = [bool]$dat; chiTiet = "$chiTiet"}; if (-not $dat) { $script:loi++ }; Write-Host ($(if ($dat) { 'ĐẠT  ' } else { 'LỖI  ' }) + $ten + ' — ' + $chiTiet) }
$hash = if (Test-Path $Exe) { (Get-FileHash $Exe -Algorithm SHA256).Hash } else { '' }
Muc 'EXE đúng SHA-256 của run CI' ($hash -and $hash -ieq $ExpectedSha256) "thực tế=$hash"
$sig = if (Test-Path $Exe) { (Get-AuthenticodeSignature $Exe).Status } else { 'NotFound' }
Muc 'Ghi nhận trạng thái Authenticode (ứng viên chưa ký là bình thường)' $true "$sig"
$os = [System.Environment]::OSVersion.Version
Muc 'Windows 10/11 x64' ([Environment]::Is64BitOperatingSystem -and $os.Major -ge 10) "$os"
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Muc 'Phiên hiện tại là Standard User (không phải Administrator)' (-not $admin) "admin=$admin"
$drive = (Get-Item ((Split-Path -Qualifier $Profile) + '\')).PSDrive
$free = [math]::Round((Get-PSDrive $drive.Name).Free / 1GB, 1)
Muc 'Còn >= 5 GB trống trên ổ hồ sơ QA' ($free -ge 5) "$free GB"
Muc 'Hồ sơ QA cách ly (không phải %APPDATA% thật)' ($Profile -notlike "$env:APPDATA*") $Profile
$bien = @('HAKQN_TEST_GOOGLE_BASE','HAKQN_LICENSE_ISSUER','HAKQN_LICENSE_ENFORCE','HAKQN_LICENSE_PLAIN','HAKQN_LICENSE_MACHINE','HAKQN_RECOVERY_HAKR1_KEY','HAKQN_TEST_DOI_CHO_MS','HAKQN_TEST_AUTOBK_HANG_MS')
$coBien = $bien | Where-Object { Test-Path "env:$_" }
Muc 'Không đặt biến môi trường kiểm thử của app' (-not $coBien) ($coBien -join ',')
[ordered]@{at = (Get-Date).ToUniversalTime().ToString('o'); may = $env:COMPUTERNAME; exe = (Split-Path -Leaf $Exe); sha256 = $hash; ketQua = $kq; loi = $loi} | ConvertTo-Json -Depth 5 | Set-Content -Encoding utf8 $Out
exit ([int]($loi -gt 0))
