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
$vfsGetHeaders = @{ Authorization = "Basic $basicVfs" }

$probeCmd = 'bash -lc "grep -R \"App path is set to\" /home/LogFiles/StartupLogs -n 2>/dev/null | tail -n 1"'
$probeBody = @{ command = $probeCmd } | ConvertTo-Json
$probeResp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $cmdHeaders -Body $probeBody -UseBasicParsing
$line = [string]$probeResp.Content
if ($line -notmatch "App path is set to '([^']+)'") {
    throw "Active app path not found in probe response: $line"
}
$path = $Matches[1]

$dbSource = Join-Path $repo 'db.py'
$targets = @(
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/site/wwwroot/db.py',
    ('https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs' + $path + '/db.py')
)

foreach ($u in $targets) {
    Invoke-WebRequest -Method Put -Uri $u -Headers $vfsHeaders -InFile $dbSource -ContentType 'application/octet-stream' -UseBasicParsing | Out-Null
    Write-Output ("PUT_OK=" + $u)
}

$liveDb = (Invoke-WebRequest -Method Get -Uri ('https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs' + $path + '/db.py') -Headers $vfsGetHeaders -UseBasicParsing).Content
$markerOk = ($liveDb -match 'def _optional_drivers_enabled' -and $liveDb -match 'DB_ENABLE_OPTIONAL_DRIVERS')

Write-Output ("ACTIVE_PATH=" + $path)
Write-Output ("DB_MARKER_OK=" + $markerOk)
