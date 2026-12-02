# Exercises the actual NSIS binary against an open app, pending journals and a second Setup.
$ErrorActionPreference = 'Stop'
$setup = (Get-Item "dist/HAKQN-HoSoKhaiThac-Setup-$((Get-Content package.json -Raw | ConvertFrom-Json).version).exe").FullName
$dir = Join-Path $env:RUNNER_TEMP 'HAKQN-installed'
$app = @(Get-ChildItem $dir -Filter '*.exe' | Where-Object Name -NotMatch 'Uninstall')
if ($app.Count -ne 1) { throw 'Không thấy đúng một tệp ứng dụng đã cài' }

function Wait-FixtureWindow($Process) {
  $limit = [Environment]::TickCount64 + 20000
  do {
    $Process.Refresh()
    if ($Process.HasExited) { throw "Tiến trình thử đã thoát sớm: $($Process.ExitCode)" }
    if ($Process.MainWindowHandle -ne 0) { return }
    Start-Sleep -Milliseconds 100
  } while ([Environment]::TickCount64 -lt $limit)
  throw 'Cửa sổ kiểm thử Windows không xuất hiện trong 20 giây'
}

function Invoke-SilentSetup($Target) {
  $second = Start-Process -FilePath $setup -ArgumentList '/S', "/D=$Target" -PassThru
  if (-not $second.WaitForExit(30000)) {
    $second.Kill()
    throw 'Setup bị chặn nhưng không thoát trong 30 giây'
  }
  return $second.ExitCode
}

function Stop-Fixture($Process) {
  if ($null -eq $Process -or $Process.HasExited) { return }
  if (-not $Process.CloseMainWindow() -or -not $Process.WaitForExit(5000)) {
    $Process.Kill()
    [void]$Process.WaitForExit(5000)
  }
}

$profile = Join-Path $env:RUNNER_TEMP 'hakqn-installer-fence'
New-Item -ItemType Directory -Path $profile | Out-Null
$oldProfile = $env:HAKQN_USERDATA
$env:HAKQN_USERDATA = $profile
$asar = Join-Path $dir 'resources/app.asar'
$before = (Get-FileHash $asar -Algorithm SHA256).Hash
$live = $null
$first = $null
try {
  $live = Start-Process -FilePath $app[0].FullName -PassThru
  Wait-FixtureWindow $live
  $appExit = Invoke-SilentSetup $dir
  if ($appExit -ne 3 -or $live.HasExited) { throw "Setup phải từ chối và giữ APP đang mở: $appExit" }
  Stop-Fixture $live
  $live = $null
  if ((Get-FileHash $asar -Algorithm SHA256).Hash -ne $before) { throw 'Bản cài đang chạy đã bị thay đổi' }

  $db = Join-Path $profile 'hakqn.sqlite'
  if (-not (Test-Path -LiteralPath $db)) { throw 'App QA chưa tạo cơ sở dữ liệu thử' }
  $dbBefore = (Get-FileHash $db -Algorithm SHA256).Hash
  $journalDirectory = Join-Path $profile 'recovery-journal'
  New-Item -ItemType Directory -Path $journalDirectory -Force | Out-Null
  $journalResults = @{}
  foreach ($name in 'company-switch-journal.json', 'recovery-journal/recovery-journal.json', 'hakqn.sqlite.hakreplace-journal') {
    $journal = Join-Path $profile $name
    Set-Content -LiteralPath $journal -Value 'pending setup fence fixture'
    $journalBefore = (Get-FileHash $journal -Algorithm SHA256).Hash
    $journalExit = Invoke-SilentSetup $dir
    if ($journalExit -ne 3 -or $journalBefore -ne (Get-FileHash $journal -Algorithm SHA256).Hash) {
      throw "Setup phải bảo toàn journal $name khi từ chối: $journalExit"
    }
    if ((Get-FileHash $db -Algorithm SHA256).Hash -ne $dbBefore -or (Get-FileHash $asar -Algorithm SHA256).Hash -ne $before) {
      throw "Setup đã thay đổi SQLite hoặc app.asar trong khi còn journal $name"
    }
    $journalResults[$name] = $journalExit
    Remove-Item -LiteralPath $journal
  }

  $firstTarget = Join-Path $env:RUNNER_TEMP 'HAKQN-setup-first'
  $secondTarget = Join-Path $env:RUNNER_TEMP 'HAKQN-setup-second'
  $first = Start-Process -FilePath $setup -ArgumentList "/D=$firstTarget" -PassThru
  Wait-FixtureWindow $first
  $secondExit = Invoke-SilentSetup $secondTarget
  if ($secondExit -eq 0 -or $first.HasExited -or (Test-Path (Join-Path $secondTarget 'resources/app.asar'))) {
    throw "Hai Setup cùng chạy hoặc Setup thứ hai đã cài: $secondExit"
  }
  @{commit=$env:TESTED_SHA; openAppExit=$appExit; journals=$journalResults; concurrentSetupExit=$secondExit;
    databaseSha256=$dbBefore; installedAsarSha256=$before} | ConvertTo-Json | Set-Content dist/smoke-installer-fence.json
  Get-Content dist/smoke-installer-fence.json -Raw
} finally {
  Stop-Fixture $live
  Stop-Fixture $first
  $env:HAKQN_USERDATA = $oldProfile
}
