$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$profile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
if (-not $profile) {
    throw 'MSDeploy profile not found'
}

$pair = '{0}:{1}' -f $profile.userName, $profile.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic"; 'Content-Type' = 'application/json' }
$cmd = 'bash -lc "pkill -f /home/site/wwwroot/app.py || true; pkill -f /home/home/site/wwwroot/app.py || true; pkill -f streamlit || true"'
$body = @{ command = $cmd } | ConvertTo-Json
$response = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $headers -Body $body -UseBasicParsing
$response.Content
