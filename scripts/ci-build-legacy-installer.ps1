function Build-PinnedLegacyInstaller {
  param(
    [Parameter(Mandatory)][string]$Version,
    [Parameter(Mandatory)][string]$Commit,
    [Parameter(Mandatory)][string]$Destination
  )

  $source = Join-Path $env:RUNNER_TEMP "HAKQN-v$Version-source"
  git fetch --depth=1 origin "refs/tags/v$Version"
  if ($LASTEXITCODE -ne 0) { throw "Không tải được tag nguồn v$Version" }
  $fetched = (git rev-parse 'FETCH_HEAD^{commit}').Trim()
  if ($LASTEXITCODE -ne 0 -or $fetched -cne $Commit) { throw "Tag v$Version trỏ tới commit khác: $fetched" }
  git worktree add --detach $source $fetched
  if ($LASTEXITCODE -ne 0) { throw "Không tạo được worktree nguồn v$Version" }

  $versionInSource = (Get-Content (Join-Path $source 'package.json') -Raw | ConvertFrom-Json).version
  if ($versionInSource -cne $Version) { throw "Phiên bản trong nguồn ghim không khớp v$Version" }
  npm ci --prefix $source
  if ($LASTEXITCODE -ne 0) { throw "Không cài được dependency của nguồn v$Version" }
  npm run build:html --prefix $source
  if ($LASTEXITCODE -ne 0) { throw "Không dựng được HTML của nguồn v$Version" }

  # Worktree dùng tệp .git, trong khi electron-builder 25 đọc .git/config.
  # Cấp metadata GitHub cho bản thử. Script dist của bản cũ vẫn dùng --publish never.
  $owner, $repo = $env:GITHUB_REPOSITORY.Split('/')
  npm run dist --prefix $source -- '-c.publish.provider=github' "-c.publish.owner=$owner" "-c.publish.repo=$repo"
  if ($LASTEXITCODE -ne 0) { throw "Không dựng được bộ cài Windows từ nguồn v$Version" }
  $setup = Join-Path $source "dist/HAKQN-HoSoKhaiThac-Setup-$Version.exe"
  if (-not (Test-Path -LiteralPath $setup -PathType Leaf)) { throw "Không tìm thấy bộ cài vừa dựng v$Version" }
  Copy-Item -LiteralPath $setup -Destination $Destination -Force
}
