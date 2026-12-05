# Windows credential verification for the Install Admin QA runner.
# Callers must compare the authenticated SID with the SID registered for the installation.
if (-not ('HakQn.WindowsLogon' -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace HakQn {
  public static class WindowsLogon {
    [DllImport("advapi32.dll", EntryPoint = "LogonUserW", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool Authenticate(string user, string domain, string password,
      int logonType, int provider, out SafeAccessTokenHandle token);
  }
}
'@
}

function Get-HakAuthenticatedSid {
  param([Parameter(Mandatory)][pscredential]$Credential)
  $account = $Credential.UserName
  $name = $account
  $domain = '.'
  if ($account.Contains('\')) {
    $domain, $name = $account.Split('\', 2)
  } elseif ($account.Contains('@')) {
    # LogonUser requires a null domain when called with a UPN.
    $domain = $null
  }
  if ([string]::IsNullOrWhiteSpace($name)) { return $null }
  $token = $null
  try {
    # LOGON32_LOGON_NETWORK authenticates a fresh password against Windows.
    # It avoids caching credentials for subsequent interactive sign-in.
    $ok = [HakQn.WindowsLogon]::Authenticate($name, $domain, $Credential.GetNetworkCredential().Password, 3, 0, [ref]$token)
    if (-not $ok -or -not $token -or $token.IsInvalid) { return $null }
    $identity = [System.Security.Principal.WindowsIdentity]::new($token.DangerousGetHandle())
    try { return $identity.User.Value }
    finally { $identity.Dispose() }
  } finally { if ($token) { $token.Dispose() } }
}

function Confirm-HakWindowsAdmin {
  param([Parameter(Mandatory)][pscredential]$Credential, [Parameter(Mandatory)][string]$RegisteredSid)
  $expected = [System.Security.Principal.SecurityIdentifier]::new($RegisteredSid).Value
  $actual = Get-HakAuthenticatedSid -Credential $Credential
  return $null -ne $actual -and $actual -ceq $expected
}
