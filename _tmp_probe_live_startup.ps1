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
echo ---WWWROOT---
grep -nE "DB_ENABLE_OPTIONAL_DRIVERS|pip uninstall -y pyodbc python-tds pytds|ODBC Driver 18 already present" /home/site/wwwroot/startup.sh || true
echo ---ACTIVE---
grep -nE "DB_ENABLE_OPTIONAL_DRIVERS|pip uninstall -y pyodbc python-tds pytds|ODBC Driver 18 already present" "$active/startup.sh" || true
echo ---WWWROOT_HEAD---
head -n 20 /home/site/wwwroot/startup.sh || true
echo ---ACTIVE_HEAD---
head -n 20 "$active/startup.sh" || true
'@

$body = @{ command = ('bash -lc ' + [System.Management.Automation.Language.CodeGeneration]::QuoteArgument($script)) } | ConvertTo-Json
$resp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $headers -Body $body -UseBasicParsing
($resp.Content | ConvertFrom-Json).Output
