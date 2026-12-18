param([ValidateSet('success','first_setup','billing_not_confirmed','wrong_workspace','paid_plan','wrong_model','partial_failure')][string]$Scenario='success')
$ErrorActionPreference='Stop'
$global:aiSetupCalls=[Collections.Generic.List[object]]::new()
$global:aiSetupSaved=$Scenario -notin @('first_setup','billing_not_confirmed')
function Test-Path { $global:aiSetupSaved }
function Import-Clixml { [pscustomobject]@{FreeOnly=$true;Model='gemini-3.5-flash-lite';ApiKey=(ConvertTo-SecureString 'synthetic-dedicated-gemini-key' -AsPlainText -Force)} }
function Read-Host {
    param($Prompt,[switch]$AsSecureString)
    if (-not $AsSecureString) { if($Scenario -eq 'billing_not_confirmed'){return 'NO'};return 'FREE' }
    ConvertTo-SecureString $(if($Prompt -like 'Dedicated*'){'synthetic-dedicated-gemini-key'}else{'synthetic-render-key'}) -AsPlainText -Force
}
function Export-Clixml {
    param([Parameter(ValueFromPipeline=$true)]$InputObject,$LiteralPath)
    process {
        if ($InputObject.ApiKey -isnot [Security.SecureString] -or -not $InputObject.FreeOnly -or $InputObject.PSObject.Properties['RenderKey']) {throw 'Unsafe saved configuration.'}
        $global:aiSetupSaved=$true
        $fixture=Join-Path ([IO.Path]::GetTempPath()) ('ai-setup-test-'+[Guid]::NewGuid().ToString('N')+'.xml')
        try {
            $InputObject | Microsoft.PowerShell.Utility\Export-Clixml -LiteralPath $fixture
            $check=Microsoft.PowerShell.Utility\Import-Clixml -LiteralPath $fixture
            if ([Net.NetworkCredential]::new('', $check.ApiKey).Password -cne 'synthetic-dedicated-gemini-key') {throw 'Encrypted roundtrip failed.'}
        } finally {Remove-Item -LiteralPath $fixture -ErrorAction SilentlyContinue}
    }
}
function Invoke-RestMethod {
    param($Uri,$Headers,$TimeoutSec,$MaximumRedirection,$Method,$ContentType,$Body)
    $global:aiSetupCalls.Add([pscustomobject]@{Uri=$Uri;Method=$Method})
    if ($TimeoutSec -ne 20 -or $MaximumRedirection -ne 0) {throw 'Unexpected transport.'}
    if ($Uri -ceq 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite') {
        return [pscustomobject]@{name=if ($Scenario -eq 'wrong_model') {'models/other'} else {'models/gemini-3.5-flash-lite'};supportedGenerationMethods=@('generateContent')}
    }
    if ($Uri -ceq 'https://api.render.com/v1/services/srv-dc7v7krm8hqs73dnlpc0') {
        return [pscustomobject]@{id='srv-dc7v7krm8hqs73dnlpc0';ownerId=if($Scenario -eq 'wrong_workspace'){'other'}else{'tea-csprf8i3esus73albt20'};type='web_service';name='latentlabs-coworking';branch='feat/complete-coworking-platform';serviceDetails=@{plan=if($Scenario -eq 'paid_plan'){'starter'}else{'free'}}}
    }
    if ($Method -cne 'Put' -or $ContentType -cne 'application/json' -or $Uri -notmatch '^https://api\.render\.com/v1/services/srv-dc7v7krm8hqs73dnlpc0/env-vars/COWORKING_(GEMINI_API_KEY|AI_FREE_ONLY)$') {throw 'Unexpected write.'}
    if ($Scenario -eq 'partial_failure' -and $Uri.EndsWith('AI_FREE_ONLY')) {throw 'Synthetic request failure.'}
    if (-not ($Body|ConvertFrom-Json).value) {throw 'Missing setting.'}
    return @{value='synthetic-response-must-not-be-printed'}
}
$failed=$false
try {$output=(& (Join-Path $PSScriptRoot '../../scripts/configure-ai.ps1') 6>&1 | Out-String)} catch {$failed=$true}
$writes=@($global:aiSetupCalls|Where-Object Method -EQ 'Put')
if ($Scenario -in @('success','first_setup')) {
    if ($failed -or $writes.Count -ne 2 -or $output -notmatch '"ai_settings_uploaded":true' -or $output -match 'synthetic-(dedicated|render|response)') {throw 'Narrow upload/output boundary failed.'}
} elseif ($Scenario -eq 'partial_failure') {
    if (-not $failed -or $writes.Count -ne 2) {throw 'Partial failure boundary failed.'}
} elseif (-not $failed -or $writes.Count -ne 0) {throw 'Unsafe preflight allowed a write.'}
@{scenario=$Scenario;passed=$true;writes=$writes.Count;external_calls=0} | ConvertTo-Json -Compress
