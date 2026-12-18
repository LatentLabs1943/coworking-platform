$ErrorActionPreference='Stop'
$target=Join-Path (Split-Path -Parent $PSScriptRoot) '.coworking-polar.xml'
if (Test-Path -LiteralPath $target) { throw 'An encrypted Polar configuration already exists. Preserve it and request an explicit update.' }
Write-Host 'Use only sandbox.polar.sh. No production account token, real card, paid plan or real transfer.'
Write-Host 'Required token scopes: products:read, checkouts:write, orders:read, subscriptions:read, customer_sessions:write.'
$token=Read-Host 'Dedicated Polar SANDBOX organization access token (hidden)' -AsSecureString
$secret=Read-Host 'Fresh Standard Webhooks endpoint secret, API version2026-10 (hidden)' -AsSecureString
if ($token.Length -lt 12) { throw 'Enter the dedicated sandbox token.' }
$plain=[Net.NetworkCredential]::new('', $secret).Password
try {
    if (-not $plain.StartsWith('whsec_')) { throw 'Use a fresh Standard Webhooks secret.' }
    $bytes=[Convert]::FromBase64String($plain.Substring(6))
    if ($bytes.Length -lt 32) { throw 'Use the full fresh webhook secret.' }
} finally { $plain=$null; if ($bytes) { [Array]::Clear($bytes,0,$bytes.Length) } }
$organization=(Read-Host 'Sandbox organization UUID').Trim()
$product=(Read-Host 'Studio Plus monthly software product UUID (sandbox)').Trim()
foreach ($id in @($organization,$product)) {
    if ($id -notmatch '^[a-fA-F0-9]{8}-([a-fA-F0-9]{4}-){3}[a-fA-F0-9]{12}$') { throw 'Use the sandbox UUID from the dashboard.' }
}
$reservation=(Read-Host 'Optional one-time reservation product UUID; leave blank until eligibility is confirmed').Trim()
if ($reservation -and $reservation -notmatch '^[a-fA-F0-9]{8}-([a-fA-F0-9]{4}-){3}[a-fA-F0-9]{12}$') { throw 'Invalid optional product UUID.' }
if ((Read-Host 'Type SANDBOX to confirm no live payments and no real card details') -cne 'SANDBOX') { throw 'Sandbox confirmation required.' }
[pscustomobject]@{ AccessToken=$token; WebhookSecret=$secret; OrganizationId=$organization; SubscriptionProductId=$product; ReservationProductId=$reservation; ReservationsApproved=$false; SandboxOnly=$true } | Export-Clixml -LiteralPath $target
$token=$null; $secret=$null
Write-Host 'Saved with Windows account encryption. No secrets printed. Tell Codex: Polar sandbox configured.'
Write-Host 'Reservation checkout remains gated until provider eligibility is confirmed. Do not submit a live payment or start a test transfer.'
