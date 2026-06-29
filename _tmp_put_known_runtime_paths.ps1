$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$zipProfile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'ZipDeploy' } | Select-Object -First 1
$msProfile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1

$pairVfs = '{0}:{1}' -f $zipProfile.userName, $zipProfile.userPWD
$basicVfs = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pairVfs))
$vfsHeaders = @{ Authorization = "Basic $basicVfs"; 'If-Match'='*' }

$pairCmd = '{0}:{1}' -f $msProfile.userName, $msProfile.userPWD
$basicCmd = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pairCmd))
$cmdHeaders = @{ Authorization = "Basic $basicCmd"; 'Content-Type' = 'application/json' }

$knownPaths = @(
    '/tmp/8ded449634d6833',
    '/tmp/8ded5460293dbac',
    '/tmp/8ded546c8f4c22c',
    '/tmp/8ded5473693d72a',
    '/tmp/8ded54c9d47011e',
    '/tmp/8ded5549f2c5588',
    '/tmp/8ded5ac8efe2473',
    '/tmp/8ded5acf5b3c0e5',
    '/tmp/8ded5ad7be9630b',
    '/tmp/8ded5ae01122e78',
    '/tmp/8ded5aef793a037',
    '/tmp/8ded5b17d57574c',
    '/tmp/8ded5b395eae8af',
    '/tmp/8ded5b711f80d1e'
)

$targets = @('https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/site/wwwroot/app.py')
foreach ($p in $knownPaths) {
    $targets += ('https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs' + $p + '/app.py')
}

$appSource = Join-Path $repo 'app.py'
foreach ($u in $targets) {
    try {
        Invoke-WebRequest -Method Put -Uri $u -Headers $vfsHeaders -InFile $appSource -ContentType 'application/octet-stream' -UseBasicParsing | Out-Null
        Write-Output ("PUT_OK=" + $u)
    }
    catch {
        Write-Output ("PUT_ERR=" + $u + ' :: ' + $_.Exception.Message)
    }
}

$restartCmd = 'bash -lc "pkill -f streamlit || true; pkill -f /tmp/.*/app.py || true; pkill -f /home/site/wwwroot/app.py || true"'
$restartBody = @{ command = $restartCmd } | ConvertTo-Json
$restartResp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $cmdHeaders -Body $restartBody -UseBasicParsing
Write-Output ("RESTART_EXIT=" + ($restartResp.Content | ConvertFrom-Json).ExitCode)
