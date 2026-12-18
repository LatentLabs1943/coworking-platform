param([ValidateSet('success','wrong_workspace','paid_plan','bad_product','partial_failure')][string]$Scenario='success')
$ErrorActionPreference='Stop'
$global:polarTestCalls=[Collections.Generic.List[object]]::new()
$global:polarTestOrg='11111111-1111-4111-8111-111111111111'
$global:polarTestProduct='22222222-2222-4222-8222-222222222222'
function Import-Clixml {
    [pscustomobject]@{SandboxOnly=$true;ReservationsApproved=$false;OrganizationId=$global:polarTestOrg;SubscriptionProductId=$global:polarTestProduct;AccessToken=(ConvertTo-SecureString 'synthetic-polar-token' -AsPlainText -Force);WebhookSecret=(ConvertTo-SecureString ('whsec_'+[Convert]::ToBase64String([byte[]](1..32))) -AsPlainText -Force)}
}
function Read-Host { ConvertTo-SecureString 'synthetic-render-token' -AsPlainText -Force }
function Invoke-RestMethod {
    param($Uri,$Headers,$TimeoutSec,$MaximumRedirection,$Method,$ContentType,$Body)
    $global:polarTestCalls.Add([pscustomobject]@{Uri=$Uri;Method=$Method;Body=$Body})
    if ($MaximumRedirection -ne 0 -or $TimeoutSec -ne 20) { throw 'Unsafe transport options.' }
    if ($Uri -ceq ('https://sandbox-api.polar.sh/v1/products/'+$global:polarTestProduct)) {
        return [pscustomobject]@{id=$global:polarTestProduct;organization_id=$global:polarTestOrg;is_archived=$false;is_recurring=$true;recurring_interval=if ($Scenario -eq 'bad_product') {'year'} else {'month'};recurring_interval_count=1;prices=@([pscustomobject]@{price_currency='usd';price_amount=900;amount_type='fixed';is_archived=$false})}
    }
    if ($Uri -ceq 'https://api.render.com/v1/services/srv-dc7v7krm8hqs73dnlpc0') {
        return [pscustomobject]@{id='srv-dc7v7krm8hqs73dnlpc0';ownerId=if ($Scenario -eq 'wrong_workspace') {'other'} else {'tea-csprf8i3esus73albt20'};type='web_service';name='latentlabs-coworking';serviceDetails=@{plan=if ($Scenario -eq 'paid_plan') {'starter'} else {'free'}};branch='feat/complete-coworking-platform'}
    }
    if ($Method -cne 'Put' -or $ContentType -cne 'application/json' -or $Uri -notmatch '^https://api\.render\.com/v1/services/srv-dc7v7krm8hqs73dnlpc0/env-vars/POLAR_SANDBOX_(ACCESS_TOKEN|WEBHOOK_SECRET|ORGANIZATION_ID|SUBSCRIPTION_PRODUCT_ID)$') { throw 'Unexpected write.' }
    if ($Scenario -eq 'partial_failure' -and $Uri.EndsWith('WEBHOOK_SECRET')) { throw 'Synthetic request failure.' }
    if (-not ($Body | ConvertFrom-Json).value) { throw 'Missing value.' }
    return @{value='synthetic-response-that-must-not-be-printed'}
}
$failed=$false
try { $output=(& (Join-Path $PSScriptRoot '../../scripts/upload-polar-settings.ps1') 6>&1 | Out-String) } catch { $failed=$true; $testError=@($Error | Select-Object -First 3 | ForEach-Object { $_.Exception.Message }) }
$writes=@($global:polarTestCalls | Where-Object Method -EQ 'Put')
if ($Scenario -eq 'success') {
    if ($failed -or $writes.Count -ne 4 -or $output -notmatch '"settings_uploaded":true' -or $output -match 'synthetic-(polar|render|response)' -or $output -match 'whsec_') { @{failed=$failed;writes=$writes.Count;success_flag=($output -match '"settings_uploaded":true');secret_output=($output -match 'synthetic-(polar|render|response)|whsec_');mock_error=$testError} | ConvertTo-Json -Compress; throw 'Success or secret-output boundary failed.' }
} elseif ($Scenario -eq 'partial_failure') {
    if (-not $failed -or $writes.Count -ne 2) { throw 'Failure handling boundary failed.' }
} elseif (-not $failed -or $writes.Count -ne 0) { throw 'Preflight should prevent all writes.' }
@{scenario=$Scenario;passed=$true;writes=$writes.Count;external_calls=0} | ConvertTo-Json -Compress
