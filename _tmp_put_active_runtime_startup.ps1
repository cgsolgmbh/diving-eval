$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$ms = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
$zip = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'ZipDeploy' } | Select-Object -First 1

if (-not $ms -or -not $zip) {
    throw 'Missing MSDeploy or ZipDeploy profile in pubprofile.xml'
}

$msPair = '{0}:{1}' -f $ms.userName, $ms.userPWD
$msBasic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($msPair))
$msHeaders = @{ Authorization = "Basic $msBasic"; 'Content-Type'='application/json' }

$zipPair = '{0}:{1}' -f $zip.userName, $zip.userPWD
$zipBasic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($zipPair))
$zipHeaders = @{ Authorization = "Basic $zipBasic"; 'If-Match'='*' }

$probeCmd = 'bash -lc "grep -R ""App path is set to"" /home/LogFiles/StartupLogs -n 2>/dev/null | tail -n 1"'
$probeBody = @{ command = $probeCmd } | ConvertTo-Json
$probeResp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $msHeaders -Body $probeBody -UseBasicParsing
$line = [string](($probeResp.Content | ConvertFrom-Json).Output)

$paths = @('/home/site/wwwroot')
if ($line -match "App path is set to '([^']+)'") {
    $paths += $Matches[1]
}

$source = Join-Path $repo 'startup.sh'
if (-not (Test-Path $source)) {
    throw "startup.sh not found at $source"
}

foreach ($p in ($paths | Select-Object -Unique)) {
    $uri = 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs' + $p + '/startup.sh'
    Invoke-WebRequest -Method Put -Uri $uri -Headers $zipHeaders -InFile $source -ContentType 'application/octet-stream' -UseBasicParsing | Out-Null
    Write-Output ('PUT_OK=' + $uri)
}

Write-Output ('ACTIVE_LINE=' + $line)
