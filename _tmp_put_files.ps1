$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'app.py'))) {
    $repo = (Get-Location).Path
}

$profilePath = Join-Path $repo 'pubprofile.xml'
[xml]$xml = Get-Content -Raw -Path $profilePath
$profile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'ZipDeploy' } | Select-Object -First 1
if (-not $profile) {
    throw 'ZipDeploy profile not found in pubprofile.xml'
}

$pair = '{0}:{1}' -f $profile.userName, $profile.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic"; 'If-Match' = '*' }
$baseUrls = @(
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/site/wwwroot',
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/site/wwwroot',
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/home/site/wwwroot'
)
$resultFile = Join-Path $repo '_tmp_direct_deploy_result.txt'

$version = ((git -C $repo rev-parse --short HEAD).Trim()) + '-direct-' + (Get-Date -Format 'yyyyMMddHHmmss')
$appVersionPath = Join-Path $repo 'app_version.txt'
$dotVersionPath = Join-Path $repo '.app_version'
Set-Content -Path $appVersionPath -Value $version -Encoding UTF8
Set-Content -Path $dotVersionPath -Value $version -Encoding UTF8

$files = @(
    @{ Source = (Join-Path $repo 'app.py'); Target = 'app.py' },
    @{ Source = (Join-Path $repo 'db.py'); Target = 'db.py' },
    @{ Source = $appVersionPath; Target = 'app_version.txt' },
    @{ Source = $dotVersionPath; Target = '.app_version' }
)

"EXPECTED_VERSION=$version" | Set-Content -Path $resultFile -Encoding UTF8

foreach ($baseUrl in $baseUrls) {
    try {
        foreach ($file in $files) {
            $uri = "$baseUrl/$($file.Target)"
            Invoke-WebRequest -Method Put -Uri $uri -Headers $headers -InFile $file.Source -ContentType 'application/octet-stream' -UseBasicParsing | Out-Null
        }

        $liveVersion = (Invoke-WebRequest -Method Get -Uri "$baseUrl/app_version.txt" -Headers $headers -UseBasicParsing).Content.Trim()
        $liveApp = (Invoke-WebRequest -Method Get -Uri "$baseUrl/app.py" -Headers $headers -UseBasicParsing).Content
        $liveDb = (Invoke-WebRequest -Method Get -Uri "$baseUrl/db.py" -Headers $headers -UseBasicParsing).Content
        $hasFunction = $liveApp -match 'def show_kaderzugehoerigkeiten'
        $hasMenu = $liveApp -match 'Kaderzu'
        $hasNoCompQuery = $liveApp -match 'competitions", select="\*"'
        $hasDbYearTrimFix = $liveDb -match [regex]::Escape('text = text.split(":", 1)[1].strip()')

        @(
            "TARGET=$baseUrl",
            "LIVE_VERSION=$liveVersion",
            "LIVE_HAS_MENU=$hasMenu",
            "LIVE_HAS_FUNCTION=$hasFunction",
            "LIVE_HAS_NO_COMP_QUERY=$hasNoCompQuery",
            "LIVE_DB_HAS_YEAR_TRIM_FIX=$hasDbYearTrimFix"
        ) | Add-Content -Path $resultFile -Encoding UTF8
    }
    catch {
        @(
            "TARGET=$baseUrl",
            "ERROR=$($_.Exception.Message)"
        ) | Add-Content -Path $resultFile -Encoding UTF8
    }
}

Get-Content -Path $resultFile
