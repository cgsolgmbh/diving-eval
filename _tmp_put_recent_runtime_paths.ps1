$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$msProfile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
$zipProfile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'ZipDeploy' } | Select-Object -First 1

$pairCmd = '{0}:{1}' -f $msProfile.userName, $msProfile.userPWD
$basicCmd = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pairCmd))
$cmdHeaders = @{ Authorization = "Basic $basicCmd"; 'Content-Type' = 'application/json' }

$pairVfs = '{0}:{1}' -f $zipProfile.userName, $zipProfile.userPWD
$basicVfs = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pairVfs))
$vfsHeaders = @{ Authorization = "Basic $basicVfs"; 'If-Match'='*' }

$probeCmd = 'bash -lc "grep -R \"App path is set to\" /home/LogFiles/StartupLogs -n 2>/dev/null | tail -n 12"'
$probeBody = @{ command = $probeCmd } | ConvertTo-Json
$probeResp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $cmdHeaders -Body $probeBody -UseBasicParsing
$probeText = [string]$probeResp.Content

$paths = @()
foreach ($line in ($probeText -split "`n")) {
    if ($line -match "App path is set to '([^']+)'") {
        $paths += $Matches[1]
    }
}
$paths = $paths | Select-Object -Unique

if (-not $paths -or $paths.Count -eq 0) {
    throw "No runtime paths found in startup logs"
}

$appSource = Join-Path $repo 'app.py'

# Always patch persistent wwwroot copy too.
$targets = @('https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/site/wwwroot/app.py')
foreach ($p in $paths) {
    $targets += ('https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs' + $p + '/app.py')
}

foreach ($u in ($targets | Select-Object -Unique)) {
    try {
        Invoke-WebRequest -Method Put -Uri $u -Headers $vfsHeaders -InFile $appSource -ContentType 'application/octet-stream' -UseBasicParsing | Out-Null
        Write-Output ("PUT_OK=" + $u)
    }
    catch {
        Write-Output ("PUT_ERR=" + $u + " :: " + $_.Exception.Message)
    }
}

# Soft recycle process so active worker reloads code.
$restartCmd = 'bash -lc "pkill -f streamlit || true; pkill -f /home/site/wwwroot/app.py || true"'
$restartBody = @{ command = $restartCmd } | ConvertTo-Json
$restartResp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $cmdHeaders -Body $restartBody -UseBasicParsing
Write-Output ("RUNTIME_PATHS=" + ($paths -join ','))
Write-Output ("RESTART_EXIT=" + ($restartResp.Content | ConvertFrom-Json).ExitCode)
