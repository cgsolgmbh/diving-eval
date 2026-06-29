$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) { $repo = (Get-Location).Path }
[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$profile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
$pair = '{0}:{1}' -f $profile.userName, $profile.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic" }
$u = 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/site/wwwroot/app.py'
$c = (Invoke-WebRequest -Method Get -Uri $u -Headers $headers -UseBasicParsing).Content
if ($c -isnot [string]) { $c = [Text.Encoding]::UTF8.GetString($c) }
Write-Output ('HAS_LOGIN_BUILD_MARKER=' + ($c -match 'Build: \{get_app_version\(\)\}'))
Write-Output ('HAS_LOGIN_VIEW=' + ($c -match 'def login_view\(\):'))
