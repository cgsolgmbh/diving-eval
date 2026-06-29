$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$profile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'ZipDeploy' } | Select-Object -First 1
$pair = '{0}:{1}' -f $profile.userName, $profile.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic" }

$paths = @(
    '/home/site/wwwroot/app.py',
    '/tmp/8ded5b711f80d1e/app.py'
)

foreach ($p in $paths) {
    $u = 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs' + $p
    try {
        $content = (Invoke-WebRequest -Method Get -Uri $u -Headers $headers -UseBasicParsing).Content
        if ($content -isnot [string]) {
            $content = [Text.Encoding]::UTF8.GetString($content)
        }
        Write-Output ("PATH=" + $p)
        Write-Output ("HAS_NEW_CAPTION=" + [bool]($content -match [regex]::Escape('Elite zeigt nur Resultate mit EM% >= 90 im gewählten competitions.PisteYear und fasst sie pro Athlet zusammen.')))
        Write-Output ("HAS_NEW_DEBUG=" + [bool]($content -match [regex]::Escape('nach EM%-Filter')))
        Write-Output ("HAS_OLD_CAPTION=" + [bool]($content -match [regex]::Escape('Elite wird nach competitions.PisteYear auf das gewählte Jahr gefiltert und pro Athlet zusammengefasst.')))
        Write-Output ("HAS_OLD_BESTE=" + [bool]($content -match [regex]::Escape('Beste %')))
    }
    catch {
        Write-Output ("PATH=" + $p)
        Write-Output ("ERROR=" + $_.Exception.Message)
    }
}
