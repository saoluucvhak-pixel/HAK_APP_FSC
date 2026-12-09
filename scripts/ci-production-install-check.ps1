# Run after the production package and signed-policy checks have completed.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'ci-install.ps1')
$baseline = Join-Path $env:RUNNER_TEMP 'old-release-390/HAKQN-HoSoKhaiThac-Setup-3.9.0.exe'
$expected = 'F87D999076DD090B8421B5E478DD221882A579E68891BAD384CCE92A3E4ABFA1'
if ((Get-FileHash $baseline -Algorithm SHA256).Hash -ne $expected) { throw 'Sai SHA-256 của bộ cài production FSC 3.9.0' }
$ver = (Get-Content package.json -Raw | ConvertFrom-Json).version
$setup = (Get-Item "dist/HAKQN-HoSoKhaiThac-Setup-$ver.exe").FullName
$dir = Join-Path $env:RUNNER_TEMP 'HAKQN-production-upgrade'
$profile = Join-Path $env:RUNNER_TEMP 'hakqn-production-upgrade-userdata'
New-Item -ItemType Directory $profile | Out-Null
$qaDb = Join-Path $env:RUNNER_TEMP 'hakqn-upgrade390-userdata/hakqn.sqlite'
$db = Join-Path $profile 'hakqn.sqlite'
Copy-Item $qaDb $db
$before = (Get-FileHash $db -Algorithm SHA256).Hash
$env:HAKQN_USERDATA = $profile
Remove-Item Env:HAKQN_SMOKE, Env:HAKQN_SMOKE_PHASE, Env:HAKQN_DB -ErrorAction SilentlyContinue

foreach ($entry in @(@{exe=$baseline;tag='prod-390'}, @{exe=$setup;tag='prod-candidate'})) {
  $rc = Install-Setup -Setup $entry.exe -Dir $dir -Tag $entry.tag
  if ($rc -ne 0) { throw "Cài production thất bại, mã $rc, pha $($entry.tag)" }
  if ((Get-FileHash $db -Algorithm SHA256).Hash -ne $before) { throw 'Cài production đã thay đổi SQLite thử' }
}
$app = Get-ChildItem $dir -Filter '*.exe' | Where-Object { $_.Name -notmatch 'Uninstall' } | Select-Object -First 1
$uninstall = @(Get-ChildItem $dir -Filter '*Uninstall*.exe')
if (-not $app -or $uninstall.Count -ne 1) { throw 'Thiếu ứng dụng hoặc chương trình gỡ cài đặt production' }
$asar = Join-Path $dir 'resources/app.asar'
function Assert-InstalledPackage {
  foreach ($relative in @($app.Name, 'resources/app.asar')) {
    $installed = (Get-FileHash (Join-Path $dir $relative) -Algorithm SHA256).Hash
    $packed = (Get-FileHash (Join-Path 'dist/win-unpacked' $relative) -Algorithm SHA256).Hash
    if ($installed -ne $packed) { throw "Tệp đã cài không khớp gói production: $relative" }
  }
}
function Get-InstalledHashes {
  Get-ChildItem $dir -File -Recurse | Sort-Object FullName | ForEach-Object {
    "$((Get-FileHash $_.FullName -Algorithm SHA256).Hash) $([IO.Path]::GetRelativePath($dir, $_.FullName))"
  }
}
Assert-InstalledPackage

# Force a file move to fail in the same updater-uninstall path used by Setup.
# All paths point to this runner's disposable installation and SQLite fixture.
$installedBefore = @(Get-InstalledHashes)
$locked = [IO.File]::Open($asar, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
try {
  $rollback = Start-Process -FilePath $uninstall[0].FullName -ArgumentList '/S', '--updated', "_?=$dir" -PassThru
  if (-not $rollback.WaitForExit(30000)) { $rollback.Kill(); throw 'Gỡ cài đặt thử rollback không thoát trong 30 giây' }
  if ($rollback.ExitCode -eq 0) { throw 'Gỡ cài đặt để nâng cấp thành công dù app.asar đang bị khóa' }
} finally { $locked.Dispose() }
if (Compare-Object $installedBefore @(Get-InstalledHashes)) { throw 'Rollback không phục hồi toàn bộ tập tệp của bản đã cài' }
if ((Get-FileHash $db -Algorithm SHA256).Hash -ne $before) { throw 'Rollback đã thay đổi SQLite thử' }

# Repair via the same silent installer after deleting a replaceable package file.
Remove-Item -LiteralPath $asar
$repairExit = Install-Setup -Setup $setup -Dir $dir -Tag 'prod-repair'
if ($repairExit -ne 0) { throw "Cài đè khôi phục app.asar thất bại: $repairExit" }
Assert-InstalledPackage
if ((Get-FileHash $db -Algorithm SHA256).Hash -ne $before) { throw 'Cài đè khôi phục đã thay đổi SQLite thử' }

$remove = Start-Process -FilePath $uninstall[0].FullName -ArgumentList '/S' -Wait -PassThru
if ($remove.ExitCode -ne 0 -or (Test-Path -LiteralPath $app.FullName)) { throw 'Không gỡ được bộ cài production thử' }
if ((Get-FileHash $db -Algorithm SHA256).Hash -ne $before) { throw 'Gỡ cài đặt production đã thay đổi SQLite thử' }
$reinstallExit = Install-Setup -Setup $setup -Dir $dir -Tag 'prod-reinstall'
if ($reinstallExit -ne 0) { throw "Cài lại production thất bại: $reinstallExit" }
Assert-InstalledPackage
if ((Get-FileHash $db -Algorithm SHA256).Hash -ne $before) { throw 'Cài lại production đã thay đổi SQLite thử' }

$pr = Start-Process -FilePath $app.FullName -ArgumentList '--hakqn-license-check' -PassThru -WindowStyle Hidden
if (-not $pr.WaitForExit(30000)) { $pr.Kill(); throw 'Kiểm tra giấy phép production quá thời gian' }
if ($pr.ExitCode -ne 1) { throw "Hồ sơ không có giấy phép phải trả mã 1, nhận $($pr.ExitCode)" }
if ((Get-FileHash $db -Algorithm SHA256).Hash -ne $before) { throw 'Check-only production đã thay đổi SQLite thử' }
@{version=$ver; baseline='3.9.0'; commit=$env:TESTED_SHA; noLicenseExit=$pr.ExitCode; databaseSha256=$before;
  lockedFileRollback=@{exit=$rollback.ExitCode; restoredFiles=$installedBefore.Count};
  silentRepairExit=$repairExit; uninstallExit=$remove.ExitCode; reinstallExit=$reinstallExit} |
  ConvertTo-Json | Set-Content dist/smoke-production-upgrade.json
