$ErrorActionPreference='Stop'
$target=Join-Path (Split-Path -Parent $PSScriptRoot) '.coworking-ai.xml'
$model='gemini-3.5-flash-lite'
$api='https://api.render.com/v1/services/srv-dc7v7krm8hqs73dnlpc0'
$stage='local_configuration'
try {
    if (Test-Path -LiteralPath $target) {
        $saved=Import-Clixml -LiteralPath $target
        if (-not $saved.FreeOnly -or $saved.Model -cne $model) { throw 'Preserve this configuration and request an explicit update.' }
        $keyInput=$saved.ApiKey
    } else {
        Write-Host 'Use a dedicated Google AI Studio Free project with Cloud billing DISABLED. No card, paid tier or trial.'
        Write-Host 'Restrict the key to the Generative Language API. Do not reuse another project key.'
        $keyInput=Read-Host 'Dedicated Gemini API key (hidden)' -AsSecureString
        if ((Read-Host 'Type FREE to confirm Cloud billing is disabled on this dedicated project') -cne 'FREE') { throw 'Free-only confirmation required.' }
    }
    $geminiKey=[Net.NetworkCredential]::new('', $keyInput).Password
    if ($geminiKey.Length -lt 20) { throw 'Invalid key.' }
    $stage='model_access'
    $metadata=Invoke-RestMethod -Uri ('https://generativelanguage.googleapis.com/v1beta/models/'+$model) -Headers @{'x-goog-api-key'=$geminiKey} -TimeoutSec 20 -MaximumRedirection 0
    if ($metadata.name -cne ('models/'+$model) -or $metadata.supportedGenerationMethods -cnotcontains 'generateContent') { throw 'The configured Free model is unavailable.' }
    if (-not (Test-Path -LiteralPath $target)) {
        [pscustomobject]@{ApiKey=$keyInput;FreeOnly=$true;Model=$model} | Export-Clixml -LiteralPath $target
    }
    Write-Host 'The key stays encrypted locally; two settings will be sent directly to the existing Coworking Render Free service.'
    Write-Host 'Temporary Render key: confirmed workspace only, Services Read and Environment variables/secret files Write. No deploy or database permission.'
    $stage='render_authentication'
    $renderInput=Read-Host 'Temporary Render API key (hidden; never saved)' -AsSecureString
    $renderKey=[Net.NetworkCredential]::new('', $renderInput).Password
    if ($renderKey.Length -lt 12) { throw 'Invalid temporary key.' }
    $headers=@{Authorization=('Bearer '+$renderKey);Accept='application/json'}
    $service=Invoke-RestMethod -Uri $api -Headers $headers -TimeoutSec 20 -MaximumRedirection 0
    if ($service.id -cne 'srv-dc7v7krm8hqs73dnlpc0' -or $service.ownerId -cne 'tea-csprf8i3esus73albt20' -or $service.type -cne 'web_service' -or $service.name -cne 'latentlabs-coworking' -or $service.branch -cne 'feat/complete-coworking-platform' -or $service.serviceDetails.plan -cne 'free') { throw 'The confirmed Free target does not match.' }
    $stage='upload'
    $variables=[ordered]@{COWORKING_GEMINI_API_KEY=$geminiKey;COWORKING_AI_FREE_ONLY='true'}
    foreach ($key in $variables.Keys) {
        $body=@{value=[string]$variables[$key]} | ConvertTo-Json -Compress
        $null=Invoke-RestMethod -Method Put -Uri ($api+'/env-vars/'+$key) -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 20 -MaximumRedirection 0
        $body=$null
    }
    Write-Output '{"ai_settings_uploaded":true,"keys_updated":2,"other_settings_preserved":true,"secrets_displayed":false}'
    Write-Host 'Revoke the temporary Render key now. Reply: coworking AI configured. Do not paste keys.'
    Write-Host 'Codex will enable the saved settings and verify two small demo requests. This helper sends no generation request.'
} catch {
    $status=if ($_.Exception.Response) {[int]$_.Exception.Response.StatusCode} else {$null}
    Write-Output (@{ai_settings_uploaded=$false;stage=$stage;http_status=$status;secrets_displayed=$false} | ConvertTo-Json -Compress)
    throw 'Secure AI setup did not finish. Report only the sanitized status; never paste keys or response bodies.'
} finally {
    $saved=$null;$keyInput=$null;$geminiKey=$null;$renderInput=$null;$renderKey=$null;$headers=$null;$body=$null;$variables=$null;$metadata=$null;$service=$null
}
