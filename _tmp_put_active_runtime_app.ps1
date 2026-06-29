$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$msProfile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
$zipProfile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'ZipDeploy' } | Select-Object -First 1
if (-not $msProfile -or -not $zipProfile) {
    throw 'MSDeploy/ZipDeploy profile missing'
}

$pairCmd = '{0}:{1}' -f $msProfile.userName, $msProfile.userPWD
$basicCmd = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pairCmd))
$cmdHeaders = @{ Authorization = "Basic $basicCmd"; 'Content-Type' = 'application/json' }

$pairVfs = '{0}:{1}' -f $zipProfile.userName, $zipProfile.userPWD
$basicVfs = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pairVfs))
$vfsHeaders = @{ Authorization = "Basic $basicVfs"; 'If-Match'='*' }

$probeCmd = 'bash -lc "grep -R \"App path is set to\" /home/LogFiles/StartupLogs -n 2>/dev/null | tail -n 1"'
$probeBody = @{ command = $probeCmd } | ConvertTo-Json
$probeResp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $cmdHeaders -Body $probeBody -UseBasicParsing
$line = $probeResp.Content

$path = $null
if ($line -match "App path is set to '([^']+)'") {
    $path = $Matches[1]
}
if (-not $path) {
    throw "Active app path not found in probe response: $line"
}

$targets = @(
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/site/wwwroot/app.py',
    ('https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs' + $path + '/app.py')
)

$appSource = Join-Path $repo 'app.py'
foreach ($u in $targets) {
    Invoke-WebRequest -Method Put -Uri $u -Headers $vfsHeaders -InFile $appSource -ContentType 'application/octet-stream' -UseBasicParsing | Out-Null
    Write-Output ("PUT_OK=" + $u)
}

$restartCmd = 'bash -lc "pkill -f streamlit || true; pkill -f /home/site/wwwroot/app.py || true; pkill -f ' + $path + '/app.py || true"'
$restartBody = @{ command = $restartCmd } | ConvertTo-Json
$restartResp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $cmdHeaders -Body $restartBody -UseBasicParsing
Write-Output ("ACTIVE_PATH=" + $path)
Write-Output ("RESTART_EXIT=" + ($restartResp.Content | ConvertFrom-Json).ExitCode)
