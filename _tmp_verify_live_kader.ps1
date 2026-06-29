$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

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

foreach ($u in $targets) {
    try {
        $c = (Invoke-WebRequest -Method Get -Uri $u -Headers $headers -UseBasicParsing).Content
        if ($c -isnot [string]) {
            $c = [Text.Encoding]::UTF8.GetString($c)
        }
        $hasFunc = $c -match 'def show_kaderzugehoerigkeiten'
        $hasStar = $c -match 'fetch_all_rows\("competitions", select="\*"\)'
        $hasBad = $c -match 'qual-JEM, qual-EM, qual-WM'
        $hasEliteYearFilter = $c -match 'Jahr \(Elite, Wettkampf\)'
        $hasAlleOption = $c -match '\["Alle"\] \+ years'
        $hasAthleteEliteFilter = $c -match '_athlete_category"\] == "elite"'
        $hasBuildMarker = $c -match 'KADER BUILD MARKER: 2026-06-28-22:08 LIVECHECK'
        Write-Output "TARGET=$u"
        Write-Output "HAS_FUNC=$hasFunc"
        Write-Output "HAS_COMP_STAR=$hasStar"
        Write-Output "HAS_BAD_SELECT=$hasBad"
        Write-Output "HAS_ELITE_YEAR_FILTER=$hasEliteYearFilter"
        Write-Output "HAS_ALLE_OPTION=$hasAlleOption"
        Write-Output "HAS_ATHLETE_ELITE_FILTER=$hasAthleteEliteFilter"
        Write-Output "HAS_BUILD_MARKER=$hasBuildMarker"
    }
    catch {
        Write-Output "TARGET=$u"
        Write-Output "ERROR=$($_.Exception.Message)"
    }
}
