$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$ms = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
if (-not $ms) { throw 'Missing MSDeploy profile' }

$pair = '{0}:{1}' -f $ms.userName, $ms.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic"; 'Content-Type'='application/json' }

$script = @'
active=$(grep -R "App path is set to" /home/LogFiles/StartupLogs -n 2>/dev/null | tail -n 1 | sed -E "s/.*App path is set to '([^']+)'.*/\1/")
echo ACTIVE=$active
echo ---DB_WWWROOT---
grep -nE "DB_ENABLE_OPTIONAL_DRIVERS|startup_candidates = \[\"pymssql\"\]|def _optional_drivers_enabled" /home/site/wwwroot/db.py || true
echo ---DB_ACTIVE---
grep -nE "DB_ENABLE_OPTIONAL_DRIVERS|startup_candidates = \[\"pymssql\"\]|def _optional_drivers_enabled" "$active/db.py" || true
'@

$body = @{ command = ('bash -lc ' + [System.Management.Automation.Language.CodeGeneration]::QuoteArgument($script)) } | ConvertTo-Json
$resp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $headers -Body $body -UseBasicParsing
($resp.Content | ConvertFrom-Json).Output
