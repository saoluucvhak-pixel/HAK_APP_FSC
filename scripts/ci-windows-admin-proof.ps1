# Disposable local account. The fixture password is never logged or saved.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'windows-admin-proof.ps1')
$name = 'hakqa_' + [guid]::NewGuid().ToString('N').Substring(0, 10)
$secret = ConvertTo-SecureString ('Aa7!' + [guid]::NewGuid().ToString('N')) -AsPlainText -Force
$user = New-LocalUser -Name $name -Password $secret
try {
  $cred = [pscredential]::new(".\$name", $secret)
  if (-not (Confirm-HakWindowsAdmin -Credential $cred -RegisteredSid $user.SID.Value)) {
    throw 'Windows refused the valid QA account or returned the wrong SID'
  }
  $otherSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  if (Confirm-HakWindowsAdmin -Credential $cred -RegisteredSid $otherSid) { throw 'Accepted an unregistered SID' }
  $badPassword = ConvertTo-SecureString ('Bb8?' + [guid]::NewGuid().ToString('N')) -AsPlainText -Force
  $bad = [pscredential]::new(".\$name", $badPassword)
  if (Confirm-HakWindowsAdmin -Credential $bad -RegisteredSid $user.SID.Value) { throw 'Accepted an invalid credential' }
  Write-Host 'Windows freshly verified credentials and enforced the exact registered SID.'
} finally { Remove-LocalUser -SID $user.SID }
