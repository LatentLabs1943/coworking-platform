#Requires -Version 5.1
# Credentials are encrypted with Windows DPAPI for the current Windows account.
$ErrorActionPreference = 'Stop'
$target = Join-Path $PSScriptRoot '../.coworking-email.xml'
if (Test-Path -LiteralPath $target) { throw 'Email credentials already exist. Reuse the existing configuration; do not overwrite it accidentally.' }
Write-Host 'Use Brevo Free only, with an approved transactional account and verified sender.'
Write-Host 'This API key will be used only by the coworking application for account recovery and booking notifications.'
$key = Read-Host 'Brevo API key (hidden; not the SMTP key)' -AsSecureString
if ($key.Length -lt 20) { throw 'Enter the API key from Brevo Settings > SMTP & API > API keys.' }
$sender = Read-Host 'Verified sender email (hidden)' -AsSecureString
$address = [Net.NetworkCredential]::new('', $sender).Password
if ($address -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') { throw 'Enter the exact email address verified in Brevo.' }
$address = $null
$name = Read-Host 'Sender name (for example Coworking Demo)'
if (-not $name -or $name.Length -gt 100) { throw 'Enter a sender name of up to 100 characters.' }
[pscustomobject]@{ ApiKey = $key; SenderEmail = $sender; SenderName = $name } | Export-Clixml -LiteralPath $target
Write-Host 'Saved with Windows account encryption. No key was printed. Tell Codex: email configured.'
