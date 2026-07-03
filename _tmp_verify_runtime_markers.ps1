$ErrorActionPreference = 'Stop'

[xml]$xml = Get-Content -Raw -Path '.\pubprofile.xml'
$ms = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
if (-not $ms) { throw 'MSDeploy profile missing' }

$pair = '{0}:{1}' -f $ms.userName, $ms.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic"; 'Content-Type' = 'application/json' }

$probeCmd = 'bash -lc "grep -R ""App path is set to"" /home/LogFiles/StartupLogs -n 2>/dev/null | tail -n 1"'
$probeBody = @{ command = $probeCmd } | ConvertTo-Json
$probeResp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $headers -Body $probeBody -UseBasicParsing
$probeJson = $probeResp.Content | ConvertFrom-Json
$line = [string]$probeJson.Output
if ($line -notmatch "App path is set to '([^']+)'") {
    throw ("Active app path not found in startup logs: " + $line)
}
$appPath = $Matches[1]

$verifyCmd = "bash -lc 'APP=\"$appPath/app.py\"; echo ACTIVE_APP_PATH=$appPath; test -f \"$appPath/app.py\" && echo RUNTIME_APP_EXISTS=true || echo RUNTIME_APP_EXISTS=false; grep -q \"soc_df\\[\\\"Ausländer\\\"\\]\" \"$appPath/app.py\" && echo RUNTIME_HAS_SOC_AUSLAENDER=true || echo RUNTIME_HAS_SOC_AUSLAENDER=false; grep -q \"foreign_status_map = load_athleteforeignstatus_map()\" \"$appPath/app.py\" && echo RUNTIME_HAS_KADER_FOREIGN_MAP=true || echo RUNTIME_HAS_KADER_FOREIGN_MAP=false; grep -q \"NOT IN (\\'injuryflags\\', \\'foreignflags\\')\" \"$appPath/app.py\" && echo RUNTIME_HAS_DELETE_PRESERVE_FLAGS=true || echo RUNTIME_HAS_DELETE_PRESERVE_FLAGS=false; grep -q \"isin(\\[\\\"injuryflags\\\", \\\"foreignflags\\\"\\])\" \"$appPath/app.py\" && echo RUNTIME_HAS_FILTER_BOTH_FLAGS=true || echo RUNTIME_HAS_FILTER_BOTH_FLAGS=false'"
$verifyBody = @{ command = $verifyCmd } | ConvertTo-Json
$verifyResp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $headers -Body $verifyBody -UseBasicParsing
$verifyJson = $verifyResp.Content | ConvertFrom-Json

Write-Output $verifyJson.Output
Write-Output ("VERIFY_EXIT=" + $verifyJson.ExitCode)
