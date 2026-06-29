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
$resp = Invoke-WebRequest -Method Get -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/deployments' -Headers $headers -UseBasicParsing
$data = $resp.Content | ConvertFrom-Json
if (-not $data) { Write-Output 'NO_DEPLOYMENTS'; exit 0 }
$latest = $data | Select-Object -First 1
Write-Output ("LATEST_ID=" + $latest.id)
Write-Output ("LATEST_STATUS=" + $latest.status)
Write-Output ("LATEST_COMPLETE=" + $latest.complete)
Write-Output ("LATEST_MESSAGE=" + $latest.message)
Write-Output ("LATEST_AUTHOR=" + $latest.author)
Write-Output ("LATEST_ENDTIME=" + $latest.end_time)
