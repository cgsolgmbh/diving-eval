$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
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
$latest = $data | Select-Object -First 3
$latest | ForEach-Object {
    Write-Output ("ID=" + $_.id)
    Write-Output ("END=" + $_.end_time)
    Write-Output ("COMPLETE=" + $_.complete)
    Write-Output ("STATUS=" + $_.status)
    Write-Output ("MESSAGE=" + $_.message)
    Write-Output '---'
}
