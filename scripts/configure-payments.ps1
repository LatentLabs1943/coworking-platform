$ErrorActionPreference = 'Stop'
$target = Join-Path (Split-Path -Parent $PSScriptRoot) '.coworking-payments.xml'
if (Test-Path -LiteralPath $target) { throw 'An encrypted payment configuration already exists. Preserve it; ask for an explicit update rather than overwriting it.' }
Write-Host 'Use a dedicated Links.et Free account, no card, paid plan or overages. No transfer is initiated.'
Write-Host 'The receiving number and account name will be visible to signed-in payers if this configuration is deployed.'
$key = Read-Host 'Links.et verification API key (hidden)' -AsSecureString
if ($key.Length -lt 12) { throw 'Enter the dedicated verification API key.' }
$number = (Read-Host 'Full Telebirr receiving number (09/07 or 251 format)').Trim()
if ($number -notmatch '^(0[79]\d{8}|251[79]\d{8})$') { throw 'Enter an unmasked Ethiopian wallet number.' }
$name = (Read-Host 'Exact full account-holder name shown on receipts').Trim()
if ($name.Length -lt 3 -or $name.Length -gt 150) { throw 'Enter the full account-holder name.' }
$free = Read-Host 'Type FREE to confirm this dedicated account has no paid plan, card or overages'
if ($free -cne 'FREE') { throw 'Free-only setup was not confirmed.' }
[pscustomobject]@{ ApiKey=$key; ReceiverNumber=$number; ReceiverName=$name; FreeOnly=$true } | Export-Clixml -LiteralPath $target
$key = $null
Write-Host 'Saved with Windows account encryption. No API key was printed. Tell Codex: local payments configured.'
