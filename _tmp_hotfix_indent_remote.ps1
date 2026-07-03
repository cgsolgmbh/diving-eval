$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$ms = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
$pair = '{0}:{1}' -f $ms.userName, $ms.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic"; 'Content-Type' = 'application/json' }

$cmd = 'bash -lc "sed -i -E ""5198s/^[[:space:]]*/            /"" /home/site/wwwroot/app.py; sed -i -E ""5199s/^[[:space:]]*/            /"" /home/site/wwwroot/app.py; sed -i -E ""5200s/^[[:space:]]*/            /"" /home/site/wwwroot/app.py; sed -i -E ""5222s/^[[:space:]]*/    /"" /home/site/wwwroot/app.py; sed -i -E ""5224s/^[[:space:]]*/        /"" /home/site/wwwroot/app.py; sed -i -E ""5225s/^[[:space:]]*/        /"" /home/site/wwwroot/app.py; python3 -m py_compile /home/site/wwwroot/app.py && echo COMPILE_OK || echo COMPILE_FAIL; nl -ba /home/site/wwwroot/app.py | sed -n 5192,5206p; nl -ba /home/site/wwwroot/app.py | sed -n 5218,5228p; pkill -f streamlit || true; pkill -f /home/site/wwwroot/app.py || true; echo RESTARTED"'
$body = @{ command = $cmd } | ConvertTo-Json -Depth 5
$resp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $headers -Body $body -UseBasicParsing
$resp.Content
