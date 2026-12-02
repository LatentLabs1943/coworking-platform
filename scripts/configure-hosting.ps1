#Requires -Version 5.1
# Store hosting credentials encrypted for your Windows account, outside Git.
$ErrorActionPreference = 'Stop'
$target = Join-Path $PSScriptRoot '../.coworking-hosting.xml'
if (Test-Path -LiteralPath $target) { throw 'A hosting credential file already exists. Reuse it or remove it explicitly before configuring a different project.' }
Write-Host 'Use a dedicated EMPTY Neon Free project with no billing/card.'
Write-Host 'The database URL will be used locally for migrations and stored in Render as DB_URL.'
$dbSecret = Read-Host 'Paste the direct Neon PostgreSQL URL (hidden)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($dbSecret)
try {
    $raw = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    $uri = $null
    if (-not [Uri]::TryCreate($raw, [UriKind]::Absolute, [ref]$uri)) { throw 'Enter a valid Neon PostgreSQL URL.' }
    if ($uri.Scheme -notin @('postgres','postgresql') -or -not $uri.Host.EndsWith('.neon.tech') -or -not $uri.UserInfo -or $uri.Query -notmatch 'sslmode=(require|verify-full)') { throw 'Use a direct Neon PostgreSQL URL with sslmode=require or verify-full.' }
    if ($uri.Host.Contains('-pooler.')) { throw 'Choose the Direct connection, not the pooled URL, for schema migrations.' }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $raw = $null
}
$adminEmail = Read-Host 'Email for your first administrator'
$adminName = Read-Host 'Administrator display name'
if ($adminEmail -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$' -or -not $adminName) { throw 'Enter a valid email and display name.' }
$password = Read-Host 'Create an administrator password (12+ characters, hidden)' -AsSecureString
$confirmation = Read-Host 'Confirm administrator password (hidden)' -AsSecureString
if ($password.Length -lt 12) { throw 'Use at least 12 characters.' }
$a = [Net.NetworkCredential]::new('', $password).Password
$b = [Net.NetworkCredential]::new('', $confirmation).Password
if ($a -cne $b) { throw 'Passwords must match.' }
$a = $null; $b = $null
$keyBytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $rng.GetBytes($keyBytes)
    $key = 'base64:' + [Convert]::ToBase64String($keyBytes)
} finally {
    $rng.Dispose()
    [Array]::Clear($keyBytes, 0, $keyBytes.Length)
}
[pscustomobject]@{
    DatabaseUrl = $dbSecret
    AppKey = ConvertTo-SecureString $key -AsPlainText -Force
    AdminEmail = $adminEmail
    AdminName = $adminName
    AdminPassword = $password
} | Export-Clixml -LiteralPath $target
$key = $null
Write-Host 'Saved with Windows account encryption. No credentials were printed. Tell Codex: hosting configured.'
