$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$profile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
$pair = '{0}:{1}' -f $profile.userName, $profile.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic" }

try {
    $resp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/app/restart' -Headers $headers -UseBasicParsing
    Write-Output ("RESTART_STATUS=" + [int]$resp.StatusCode)
}
catch {
    Write-Output ("RESTART_ERROR=" + $_.Exception.Message)
}
