$ErrorActionPreference='Stop'
$serviceId='srv-dc7v7krm8hqs73dnlpc0'
$workspaceId='tea-csprf8i3esus73albt20'
$api='https://api.render.com/v1/services/'+$serviceId
$saved=$null; $token=$null; $secret=$null; $renderKey=$null; $headers=$null; $variables=$null; $bytes=$null
try {
    $saved=Import-Clixml -LiteralPath (Join-Path (Split-Path -Parent $PSScriptRoot) '.coworking-polar.xml')
    if (-not $saved.SandboxOnly -or $saved.ReservationsApproved) { throw 'Only the sandbox software configuration is supported.' }
    foreach ($id in @($saved.OrganizationId,$saved.SubscriptionProductId)) {
        if ($id -notmatch '^[a-fA-F0-9]{8}-([a-fA-F0-9]{4}-){3}[a-fA-F0-9]{12}$') { throw 'Invalid sandbox identifier.' }
    }
    $token=[Net.NetworkCredential]::new('', $saved.AccessToken).Password
    $secret=[Net.NetworkCredential]::new('', $saved.WebhookSecret).Password
    if ($token.Length -lt 12 -or -not $secret.StartsWith('whsec_')) { throw 'Invalid sandbox credentials.' }
    $bytes=[Convert]::FromBase64String($secret.Substring(6))
    if ($bytes.Length -lt 32) { throw 'Invalid signing secret.' }
    $product=Invoke-RestMethod -Uri ('https://sandbox-api.polar.sh/v1/products/'+$saved.SubscriptionProductId) -Headers @{Authorization=('Bearer '+$token);'Polar-Version'='2026-10'} -TimeoutSec 20 -MaximumRedirection 0
    $usd=@($product.prices | Where-Object { $_.price_currency -ceq 'usd' -and $_.price_amount -eq 900 -and $_.amount_type -ceq 'fixed' -and -not $_.is_archived })
    if ($product.id -cne $saved.SubscriptionProductId -or $product.organization_id -cne $saved.OrganizationId -or $product.is_archived -or -not $product.is_recurring -or $product.recurring_interval -cne 'month' -or $product.recurring_interval_count -ne 1 -or $usd.Count -lt 1) { throw 'The sandbox monthly9USD product does not match.' }
    Write-Host 'This uploads four saved Polar sandbox settings directly to the existing Coworking Render Free service.'
    Write-Host 'Temporary Render key: the confirmed workspace only; Services Read and Environment variables/secret files Write. No deploy or database permission.'
    $keyInput=Read-Host 'Temporary Render API key (hidden; never saved)' -AsSecureString
    $renderKey=[Net.NetworkCredential]::new('', $keyInput).Password
    if ($renderKey.Length -lt 12) { throw 'A dedicated temporary Render key is required.' }
    $headers=@{Authorization=('Bearer '+$renderKey);Accept='application/json'}
    $service=Invoke-RestMethod -Uri $api -Headers $headers -TimeoutSec 20 -MaximumRedirection 0
    if ($service.id -cne $serviceId -or $service.ownerId -cne $workspaceId -or $service.type -cne 'web_service' -or $service.name -cne 'latentlabs-coworking' -or $service.serviceDetails.plan -cne 'free' -or $service.branch -cne 'feat/complete-coworking-platform') { throw 'The confirmed Free deployment target does not match.' }
    $variables=[ordered]@{
        POLAR_SANDBOX_ACCESS_TOKEN=$token
        POLAR_SANDBOX_WEBHOOK_SECRET=$secret
        POLAR_SANDBOX_ORGANIZATION_ID=$saved.OrganizationId
        POLAR_SANDBOX_SUBSCRIPTION_PRODUCT_ID=$saved.SubscriptionProductId
    }
    foreach ($key in $variables.Keys) {
        $body=@{value=[string]$variables[$key]} | ConvertTo-Json -Compress
        $null=Invoke-RestMethod -Method Put -Uri ($api+'/env-vars/'+$key) -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 20 -MaximumRedirection 0
        $body=$null
    }
    Write-Output '{"settings_uploaded":true,"keys_updated":4,"other_settings_preserved":true,"secrets_displayed":false}'
    Write-Host 'Revoke the temporary Render API key now. Tell Codex: Polar settings uploaded.'
    Write-Host 'Codex will enable the saved settings and follow the deployment. Do not enter real card details.'
} catch {
    $status=if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { $null }
    Write-Output (@{settings_uploaded=$false;http_status=$status;secrets_displayed=$false} | ConvertTo-Json -Compress)
    throw 'Secure upload did not finish. Keep your encrypted settings and report only the status above; do not paste credentials.'
} finally {
    $saved=$null; $token=$null; $secret=$null; $renderKey=$null; $headers=$null; $variables=$null; $body=$null; $keyInput=$null; $product=$null; $service=$null
    if ($bytes) { [Array]::Clear($bytes,0,$bytes.Length) }; $bytes=$null
}
