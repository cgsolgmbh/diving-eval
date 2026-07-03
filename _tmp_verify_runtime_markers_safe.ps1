$ErrorActionPreference = 'Stop'

[xml]$xml = Get-Content -Raw -Path '.\pubprofile.xml'
$ms = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
if (-not $ms) { throw 'MSDeploy profile missing' }

$pair = '{0}:{1}' -f $ms.userName, $ms.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic"; 'Content-Type' = 'application/json' }

function Invoke-KuduCommand([string]$cmd) {
    $body = @{ command = $cmd } | ConvertTo-Json
    $resp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $headers -Body $body -UseBasicParsing
    return ($resp.Content | ConvertFrom-Json)
}

$probe = Invoke-KuduCommand 'bash -lc "grep -R ""App path is set to"" /home/LogFiles/StartupLogs -n 2>/dev/null | tail -n 1"'
$line = [string]$probe.Output
if ($line -notmatch "App path is set to '([^']+)'") {
    throw ('Could not parse active app path from startup logs: ' + $line)
}
$appPath = $Matches[1]

Write-Output ('ACTIVE_APP_PATH=' + $appPath)

$checks = @(
    @{ label = 'RUNTIME_APP_EXISTS'; cmd = ('bash -lc "test -f ''{0}/app.py'' && echo true || echo false"' -f $appPath) },
    @{ label = 'RUNTIME_HAS_SOC_AUS_COLUMN'; cmd = ('bash -lc "grep -F -q ''soc_df[\"Aus'' ''{0}/app.py'' && echo true || echo false"' -f $appPath) },
    @{ label = 'RUNTIME_HAS_KADER_FOREIGN_MAP'; cmd = ('bash -lc "grep -F -q ''foreign_status_map = load_athleteforeignstatus_map()'' ''{0}/app.py'' && echo true || echo false"' -f $appPath) },
    @{ label = 'RUNTIME_HAS_DELETE_PRESERVE_FLAGS'; cmd = ('bash -lc "grep -F -q \"NOT IN (''injuryflags'', ''foreignflags'')\" ''{0}/app.py'' && echo true || echo false"' -f $appPath) },
    @{ label = 'RUNTIME_HAS_FILTER_BOTH_FLAGS'; cmd = ('bash -lc "grep -F -q ''isin([\"injuryflags\", \"foreignflags\"])'' ''{0}/app.py'' && echo true || echo false"' -f $appPath) }
)

foreach ($check in $checks) {
    $result = Invoke-KuduCommand $check.cmd
    $value = [string]$result.Output
    $value = $value.Trim()
    Write-Output ($check.label + '=' + $value)
}
