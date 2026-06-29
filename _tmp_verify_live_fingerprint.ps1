$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

function Get-TextSha256([string]$text) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [Text.Encoding]::UTF8.GetBytes($text)
        $hash = $sha.ComputeHash($bytes)
        return ([BitConverter]::ToString($hash) -replace '-', '').ToLowerInvariant()
    }
    finally {
        $sha.Dispose()
    }
}

$localPath = Join-Path $repo 'app.py'
$localText = Get-Content -Raw -Path $localPath
$localHash = Get-TextSha256 $localText

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$profile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'ZipDeploy' } | Select-Object -First 1
$pair = '{0}:{1}' -f $profile.userName, $profile.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic" }

$targets = @(
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/site/wwwroot/app.py',
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/site/wwwroot/app.py',
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/home/site/wwwroot/app.py'
)

Write-Output "LOCAL_HASH=$localHash"
Write-Output "LOCAL_HAS_ELITE_DEFAULT=$($localText -match 'default_year = elite_years\[0\]')"
Write-Output "LOCAL_HAS_2DIGIT_YEAR=$($localText -match 'Fallback for names like')"

foreach ($u in $targets) {
    try {
        $c = (Invoke-WebRequest -Method Get -Uri $u -Headers $headers -UseBasicParsing).Content
        if ($c -isnot [string]) {
            $c = [Text.Encoding]::UTF8.GetString($c)
        }
        $h = Get-TextSha256 $c
        Write-Output "TARGET=$u"
        Write-Output "REMOTE_HASH=$h"
        Write-Output "HASH_MATCH=$($h -eq $localHash)"
        Write-Output "REMOTE_HAS_ELITE_DEFAULT=$($c -match 'default_year = elite_years\[0\]')"
        Write-Output "REMOTE_HAS_2DIGIT_YEAR=$($c -match 'Fallback for names like')"
    }
    catch {
        Write-Output "TARGET=$u"
        Write-Output "ERROR=$($_.Exception.Message)"
    }
}
