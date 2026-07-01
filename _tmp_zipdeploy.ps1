$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$zipProfile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'ZipDeploy' } | Select-Object -First 1
if (-not $zipProfile) {
    throw 'ZipDeploy profile not found'
}

$pair = '{0}:{1}' -f $zipProfile.userName, $zipProfile.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic" }

$zipPath = Join-Path $repo 'deploy_package.zip'
if (Test-Path $zipPath) {
    Remove-Item $zipPath -Force
}

Compress-Archive -Path (Join-Path $repo 'deploy_package\*') -DestinationPath $zipPath -Force

$response = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/zipdeploy?isAsync=true' -Headers $headers -InFile $zipPath -ContentType 'application/zip' -UseBasicParsing
Write-Output ("ZIPDEPLOY_STATUS=" + [int]$response.StatusCode)
if ($response.Headers.Location) {
    Write-Output ("ZIPDEPLOY_LOCATION=" + $response.Headers.Location)
}
if ($response.Content) {
    Write-Output $response.Content
}
