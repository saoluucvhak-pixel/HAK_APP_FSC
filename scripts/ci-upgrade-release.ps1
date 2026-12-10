param(
  [Parameter(Mandatory)][string]$OldVersion,
  [Parameter(Mandatory)][string]$Sha256,
  [ValidatePattern('^[0-9a-f]{40}$')][string]$PinnedSourceCommit,
  [switch]$AllowMissingRelease
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'ci-install.ps1')
$short = $OldVersion.Replace('.', '')
$asset = "HAKQN-HoSoKhaiThac-Setup-$OldVersion.exe"
$ver = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ($ver -eq $OldVersion) { return }
$old = Join-Path $env:RUNNER_TEMP "old-release-${short}"; New-Item -ItemType Directory $old | Out-Null
gh release download "v$OldVersion" --repo $env:GITHUB_REPOSITORY -p $asset -D $old
$oldSetup = Join-Path $old $asset
$origin = 'release-asset'
if (Test-Path -LiteralPath $oldSetup -PathType Leaf) {
  $h = (Get-FileHash $oldSetup -Algorithm SHA256).Hash
  if ($h -ne $Sha256) { throw "Bộ cài v$OldVersion tải về không khớp mã băm công bố: $h" }
} elseif ($PinnedSourceCommit) {
  . (Join-Path $PSScriptRoot 'ci-build-legacy-installer.ps1')
  Write-Host "::warning::Không còn bộ cài phát hành v$OldVersion, dựng bản thử từ đúng commit ghim."
  Build-PinnedLegacyInstaller -Version $OldVersion -Commit $PinnedSourceCommit -Destination $oldSetup
  $h = (Get-FileHash $oldSetup -Algorithm SHA256).Hash
  $origin = 'pinned-source-build'
} else {
  if ($AllowMissingRelease) {
    Write-Host "::warning::Không tìm thấy bộ cài v$OldVersion."
    # The Actions PowerShell wrapper exits with the last native command's code.
    exit 0
  }
  throw "Không tìm thấy bộ cài v$OldVersion."
}
# Licensed historical releases need a separate QA build for unattended data creation.
# Verify and install the authentic release first; never modify its licensing policy.
$licensedBaselines = @{
  '3.8.0' = 'd09ab930a353529716de2846898bc91960f75094'
  '3.9.0' = '47f3314699f0b133ddee3f78c93b21af2bf778e7'
}
if ($licensedBaselines.ContainsKey($OldVersion)) {
  $officialDir = Join-Path $env:RUNNER_TEMP "HAKQN-v${short}-official"
  $ec = Install-Setup -Setup $oldSetup -Dir $officialDir -Tag "upgrade-v${short}-official"
  if ($ec -ne 0) { throw "Official v${OldVersion} installation failed: $ec" }
  $officialApp = Get-ChildItem $officialDir -Filter '*.exe' | Where-Object { $_.Name -notmatch 'Uninstall' } | Select-Object -First 1
  if (-not $officialApp) { throw "Official v$OldVersion executable missing" }
  $env:HAKQN_USERDATA = Join-Path $env:RUNNER_TEMP "hakqn-v${short}-official-clean"
  Remove-Item Env:HAKQN_SMOKE, Env:HAKQN_SMOKE_PHASE -ErrorAction SilentlyContinue
  $pr = Start-Process -FilePath $officialApp.FullName -ArgumentList '--hakqn-license-check' -PassThru -WindowStyle Hidden
  if (-not $pr.WaitForExit(30000)) { $pr.Kill(); throw "Official v$OldVersion license check timed out" }
  if ($pr.ExitCode -ne 1) { throw "Official v${OldVersion} must reject missing license (expected 1, got $($pr.ExitCode))" }
  Write-Host "Official v$OldVersion installed; clean profile correctly rejected without license."
  $oldSha = $licensedBaselines[$OldVersion]
  $oldSrc = Join-Path $env:RUNNER_TEMP "src-${short}-qa"
  git fetch -q --depth 1 origin $oldSha
  if ($LASTEXITCODE -ne 0) { throw "Cannot fetch pinned v$OldVersion source" }
  git worktree add --detach $oldSrc $oldSha
  if ($LASTEXITCODE -ne 0) { throw "Cannot create v$OldVersion worktree" }
  Push-Location $oldSrc
  try {
    if ((Get-Content package.json -Raw | ConvertFrom-Json).version -ne $OldVersion) { throw 'Unexpected baseline version' }
    npm ci --silent
    if ($LASTEXITCODE -ne 0) { throw "v$OldVersion npm ci failed" }
    npm run build:html
    if ($LASTEXITCODE -ne 0) { throw "v$OldVersion HTML build failed" }
    node scripts/license-policy.js qa
    if ($LASTEXITCODE -ne 0) { throw "v$OldVersion QA policy setup failed" }
    # Worktree .git is a pointer file; electron-builder cannot infer repository metadata.
    # Set it only in this disposable historical QA checkout; never publish from it.
    $pkg = Get-Content package.json -Raw | ConvertFrom-Json
    $pkg | Add-Member -NotePropertyName repository -NotePropertyValue ([ordered]@{type='git'; url="https://github.com/$env:GITHUB_REPOSITORY.git"}) -Force
    $pkg | ConvertTo-Json -Depth 100 | Set-Content package.json -Encoding utf8
    npm run dist
    if ($LASTEXITCODE -ne 0) { throw "v$OldVersion QA installer build failed" }
    $qaSetups = @(Get-ChildItem dist -Filter '*Setup*.exe')
    if ($qaSetups.Count -ne 1) { throw 'Expected exactly one historical QA installer' }
    $oldSetup = $qaSetups[0].FullName
    Write-Host "Migration baseline: v${OldVersion} QA from $oldSha (not the official installer)"
  } finally { Pop-Location }
  # Exercise the real v3.8 activation and v3.9 startup using the same Windows
  # account and DPAPI, with an ephemeral test issuer (not the production key).
  # Restore the historical source's enforcing policy before starting it.
  if ($OldVersion -eq '3.8.0') {
    Push-Location $oldSrc
    try {
      node scripts/license-policy.js official
      if ($LASTEXITCODE -ne 0) { throw 'Restore baseline license policy failed' }
    } finally { Pop-Location }
    $env:HAKQN_BASELINE_SOURCE = $oldSrc
    try {
      node scripts/ci-license-upgrade.js
      if ($LASTEXITCODE -ne 0) { throw 'DPAPI license upgrade regression failed' }
    } finally { Remove-Item Env:HAKQN_BASELINE_SOURCE -ErrorAction SilentlyContinue }
  }
}
$dir = Join-Path $env:RUNNER_TEMP "HAKQN-upgrade${short}"; $ud = Join-Path $env:RUNNER_TEMP "hakqn-upgrade${short}-userdata"
$ec = Install-Setup -Setup $oldSetup -Dir $dir -Tag "upgrade-v${short}-old"
if ($ec -ne 0) { throw "Cài v$OldVersion lỗi, mã thoát $ec" }
$oldApp = Get-ChildItem $dir -Filter '*.exe' | Where-Object { $_.Name -notmatch 'Uninstall' } | Select-Object -First 1
if (-not $oldApp) { throw "Không thấy file chạy của v$OldVersion sau khi cài" }
# chính bản v$OldVersion đã cài ghi dữ liệu (1 chủ rừng, 2 lô, phiếu cân) và chốt một lô (fchot) rồi tự thoát
$env:HAKQN_USERDATA = $ud; $env:HAKQN_SMOKE = Join-Path $env:RUNNER_TEMP "smoke-v${short}-old.json"; $env:HAKQN_SMOKE_PHASE = 'create'
$pr = Start-Process -FilePath $oldApp.FullName -PassThru -WindowStyle Hidden
if (-not $pr.WaitForExit(120000)) { $pr.Kill(); throw "v${OldVersion}: ứng dụng không tự thoát sau 120 giây" }
Get-Content $env:HAKQN_SMOKE -Raw
if ($pr.ExitCode -ne 0) { throw "v$OldVersion không tạo được dữ liệu thử (mã thoát $($pr.ExitCode))" }
$oldRes = Get-Content $env:HAKQN_SMOKE -Raw | ConvertFrom-Json
if ($oldRes.version -ne $OldVersion) { throw "Bản cũ chạy không đúng phiên bản: $($oldRes.version)" }
if ($oldRes.chotTaoLuc -ne 'create') { throw "Bản $OldVersion không tạo được lô đã chốt để thử cài đè" }
# cài đè bản mới lên đúng thư mục đã cài v$OldVersion
$setup = (Get-ChildItem dist -Filter '*Setup*.exe').FullName
$ec = Install-Setup -Setup $setup -Dir $dir -Tag "upgrade-v${short}-new"
if ($ec -ne 0) { throw "Cài đè bản mới lên v$OldVersion lỗi, mã thoát $ec" }
$newApp = Get-ChildItem $dir -Filter '*.exe' | Where-Object { $_.Name -notmatch 'Uninstall' } | Select-Object -First 1
$out = Join-Path $env:RUNNER_TEMP "smoke-upgrade${short}.json"
$env:HAKQN_SMOKE = $out; $env:HAKQN_SMOKE_PHASE = if ($OldVersion -eq '2.3.0') { 'verify230' } else { 'verify' }
$pr = Start-Process -FilePath $newApp.FullName -PassThru -WindowStyle Hidden
if (-not $pr.WaitForExit(120000)) { $pr.Kill(); throw "Nâng cấp ${OldVersion}: ứng dụng không tự thoát sau 120 giây" }
if (-not (Test-Path $out)) { throw "Nâng cấp ${OldVersion}: không có file kết quả (mã thoát $($pr.ExitCode))" }
Get-Content $out -Raw
if ($pr.ExitCode -ne 0) { throw "Nâng cấp ${OldVersion}: kiểm tra dữ liệu thất bại (mã thoát $($pr.ExitCode))" }
$r = Get-Content $out -Raw | ConvertFrom-Json
if ($r.version -ne $ver) { throw "Sau khi cài đè vẫn chạy phiên bản $($r.version), mong đợi $ver" }
# lô đã chốt là lô do bản $OldVersion tạo (bản mới không tạo lại) và vẫn chỉ đọc, đúng phiên bản chốt, nguyên vẹn sau khi cài đè
if ($r.chotTaoLuc) { throw "Sau khi cài đè không còn lô đã chốt của bản $OldVersion (bản mới phải tạo lại)" }
if (-not ($r.checks.chotReadOnly -and $r.checks.chotVersion -and $r.checks.chotIntegrity -and $r.checks.chotUi)) { throw "Sau khi cài đè lên ${OldVersion}: lô đã chốt không còn chỉ đọc / sai phiên bản / không nguyên vẹn" }
Copy-Item $out "dist/smoke-upgrade${short}.json"
if ($PinnedSourceCommit) {
  [ordered]@{version=$OldVersion; origin=$origin; commit=$PinnedSourceCommit;
    sha256=$h.ToLowerInvariant(); size=(Get-Item -LiteralPath $oldSetup).Length} |
    ConvertTo-Json | Set-Content "dist/smoke-upgrade${short}-source.json"
}
if ($OldVersion -eq '3.9.0') {
  $db = Join-Path $ud 'hakqn.sqlite'
  $expected = (Get-FileHash $db -Algorithm SHA256).Hash
  $uninstall = @(Get-ChildItem $dir -Filter '*Uninstall*.exe')
  if ($uninstall.Count -ne 1) { throw 'Không thấy đúng một bộ gỡ cài đặt' }
  $remove = Start-Process -FilePath $uninstall[0].FullName -ArgumentList '/S' -Wait -PassThru
  if ($remove.ExitCode -ne 0 -or (Test-Path $newApp.FullName)) { throw 'Gỡ cài đặt QA thất bại' }
  if ((Get-FileHash $db -Algorithm SHA256).Hash -ne $expected) { throw 'Gỡ cài đặt đã thay đổi dữ liệu' }
  $ec = Install-Setup -Setup $setup -Dir $dir -Tag "upgrade-v${short}-reinstall"
  if ($ec -ne 0 -or (Get-FileHash $db -Algorithm SHA256).Hash -ne $expected) { throw 'Cài lại QA không giữ SQLite' }
}
