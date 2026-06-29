$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$profile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
if (-not $profile) { throw 'MSDeploy profile not found' }

$pair = '{0}:{1}' -f $profile.userName, $profile.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headersPut = @{ Authorization = "Basic $basic"; 'If-Match' = '*' }
$headersCmd = @{ Authorization = "Basic $basic"; 'Content-Type' = 'application/json' }

$probeLocal = Join-Path $repo '_tmp_elite_probe.py'
$bases = @(
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/site/wwwroot',
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/home/site/wwwroot',
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/site/wwwroot'
)
foreach ($base in $bases) {
    try {
        Invoke-WebRequest -Method Put -Uri ($base + '/_tmp_elite_probe.py') -Headers $headersPut -InFile $probeLocal -ContentType 'application/octet-stream' -UseBasicParsing | Out-Null
    }
    catch {
        # Ignore missing/non-writable mirrors.
    }
}

$body = @{ command = 'bash -lc "if [ -f /home/site/wwwroot/_tmp_elite_probe.py ]; then python3 /home/site/wwwroot/_tmp_elite_probe.py; elif [ -f /home/home/site/wwwroot/_tmp_elite_probe.py ]; then python3 /home/home/site/wwwroot/_tmp_elite_probe.py; elif [ -f /site/wwwroot/_tmp_elite_probe.py ]; then python3 /site/wwwroot/_tmp_elite_probe.py; else echo PROBE_NOT_FOUND; fi"' } | ConvertTo-Json
$response = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $headersCmd -Body $body -UseBasicParsing
$response.Content
