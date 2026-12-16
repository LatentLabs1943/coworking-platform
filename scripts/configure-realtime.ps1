#Requires -Version 5.1
# Dedicated app credentials encrypted for the current Windows account only.
$ErrorActionPreference = 'Stop'
$target = Join-Path $PSScriptRoot '../.coworking-realtime.xml'
if (Test-Path -LiteralPath $target) { throw 'Real-time credentials already exist. Reuse the saved configuration.' }
Write-Host 'Use a dedicated Pusher Channels app on the Free Sandbox plan. Do not add a payment card, trial or paid plan.'
Write-Host 'These credentials authorize only this app to publish availability signals and sign private-channel access.'
$appId = Read-Host 'App ID (hidden)' -AsSecureString
$appKey = Read-Host 'App key (hidden)' -AsSecureString
$appSecret = Read-Host 'App secret (hidden)' -AsSecureString
try {
    $id = [Net.NetworkCredential]::new('', $appId).Password
    $key = [Net.NetworkCredential]::new('', $appKey).Password
    $secret = [Net.NetworkCredential]::new('', $appSecret).Password
    if ($id -notmatch '^\d{1,20}$' -or $key -notmatch '^[A-Za-z0-9]{16,100}$' -or $secret -notmatch '^[A-Za-z0-9]{16,100}$') { throw 'Use the App ID, key and secret from the dedicated Channels app App Keys page.' }
} finally { $id = $null; $key = $null; $secret = $null }
$cluster = Read-Host 'Cluster shown on App Keys (for example eu)'
if ($cluster -notmatch '^[a-z0-9-]{2,12}$') { throw 'Enter the exact cluster from App Keys.' }
[pscustomobject]@{ AppId = $appId; AppKey = $appKey; AppSecret = $appSecret; Cluster = $cluster } | Export-Clixml -LiteralPath $target
Write-Host 'Saved with Windows account encryption. No credential was printed. Tell Codex: realtime configured.'
