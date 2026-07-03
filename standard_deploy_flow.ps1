$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

function Get-BasicHeaders([string]$method) {
    [xml]$xml = Get-Content -Raw -Encoding Unicode -Path (Join-Path $repo 'pubprofile.xml')
    $profile = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq $method } | Select-Object -First 1
    if (-not $profile) { throw "Publish profile not found for method '$method'" }
    $pair = '{0}:{1}' -f $profile.userName, $profile.userPWD
    $basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
    return @{ Authorization = "Basic $basic" }
}

function Invoke-KuduCommand([hashtable]$cmdHeaders, [string]$command) {
    $headers = @{ Authorization = $cmdHeaders.Authorization; 'Content-Type' = 'application/json' }
    $body = @{ command = $command } | ConvertTo-Json
    $resp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $headers -Body $body -UseBasicParsing
    return ($resp.Content | ConvertFrom-Json)
}

function Restart-WebApp {
    param(
        [hashtable]$cmdHeaders
    )

    $azCmd = Get-Command az -ErrorAction SilentlyContinue
    if ($azCmd) {
        try {
            az account show | Out-Null
            az webapp restart --resource-group rg-divingeval-prod-chn --name app-skthun-divingeval-prod | Out-Null
            Write-Output 'RESTART_METHOD=az webapp restart'
            return
        }
        catch {
            Write-Output 'RESTART_METHOD=az unavailable-or-not-logged-in'
        }
    }
    else {
        Write-Output 'RESTART_METHOD=az not-installed'
    }

    $restart = Invoke-KuduCommand -cmdHeaders $cmdHeaders -command 'bash -lc "pkill -f streamlit || true; pkill -f /home/site/wwwroot/app.py || true"'
    Write-Output ("RESTART_METHOD=kudu-pkill")
    Write-Output ("RESTART_EXIT=" + $restart.ExitCode)
}

function Test-LiveMarkers([hashtable]$zipHeaders, [string[]]$markers) {
    $uri = 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/site/wwwroot/app.py'
    $content = (Invoke-WebRequest -Method Get -Uri $uri -Headers $zipHeaders -UseBasicParsing).Content
    if ($content -isnot [string]) { $content = [Text.Encoding]::UTF8.GetString($content) }

    $allOk = $true
    foreach ($marker in $markers) {
        $ok = $content.Contains($marker)
        Write-Output ("MARKER::" + $marker + "=" + $ok)
        if (-not $ok) { $allOk = $false }
    }
    return $allOk
}

# 1) Rebuild deploy package from root
if (Test-Path (Join-Path $repo 'deploy_package')) {
    Remove-Item (Join-Path $repo 'deploy_package') -Recurse -Force
}
New-Item -ItemType Directory -Path (Join-Path $repo 'deploy_package') | Out-Null
Copy-Item (Join-Path $repo 'app.py'), (Join-Path $repo 'db.py'), (Join-Path $repo 'requirements.txt'), (Join-Path $repo 'startup.sh') -Destination (Join-Path $repo 'deploy_package')
Copy-Item (Join-Path $repo 'sqltables') -Destination (Join-Path $repo 'deploy_package\sqltables') -Recurse
if (Test-Path (Join-Path $repo '.streamlit\config.toml')) {
    New-Item -ItemType Directory -Path (Join-Path $repo 'deploy_package\.streamlit') -Force | Out-Null
    Copy-Item (Join-Path $repo '.streamlit\config.toml') -Destination (Join-Path $repo 'deploy_package\.streamlit\config.toml')
}
Set-Content -Path (Join-Path $repo 'deploy_package\app_version.txt') -Value ('manual-' + (Get-Date -Format 'yyyyMMdd-HHmmss')) -Encoding utf8
Set-Content -Path (Join-Path $repo 'deploy_package\.app_version') -Value (Get-Content (Join-Path $repo 'deploy_package\app_version.txt')) -Encoding utf8

$rootHash = (Get-FileHash (Join-Path $repo 'app.py') -Algorithm SHA256).Hash
$pkgHash = (Get-FileHash (Join-Path $repo 'deploy_package\app.py') -Algorithm SHA256).Hash
Write-Output ("PACKAGE_MATCH=" + ($rootHash -eq $pkgHash))

# 2) ZipDeploy
$zipHeaders = Get-BasicHeaders 'ZipDeploy'
$zipPath = Join-Path $repo 'deploy_package.zip'
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
Compress-Archive -Path (Join-Path $repo 'deploy_package\*') -DestinationPath $zipPath -Force
$zipResp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/zipdeploy?isAsync=true' -Headers $zipHeaders -InFile $zipPath -ContentType 'application/zip' -UseBasicParsing
Write-Output ("ZIPDEPLOY_STATUS=" + [int]$zipResp.StatusCode)

# 3) Wait for latest deployment status=4
$msHeaders = Get-BasicHeaders 'MSDeploy'
$latest = $null
for ($i = 0; $i -lt 400; $i++) {
    $resp = Invoke-WebRequest -Method Get -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/deployments/latest' -Headers $msHeaders -UseBasicParsing
    $latest = $resp.Content | ConvertFrom-Json
    if ($latest.complete -eq $true -and [int]$latest.status -eq 4) { break }
}
if (-not $latest -or -not ($latest.complete -eq $true -and [int]$latest.status -eq 4)) {
    throw 'Latest deployment did not reach status=4'
}
Write-Output ("DEPLOY_ID=" + $latest.id)
Write-Output ("DEPLOY_STATUS=" + $latest.status)
Write-Output ("DEPLOY_COMPLETE=" + $latest.complete)

# 4) Restart app/runtime
Restart-WebApp -cmdHeaders $msHeaders

# 5) Runtime marker check
$markers = @(
    'soc_df["Ausländer"]',
    'foreign_status_map = load_athleteforeignstatus_map()',
    "NOT IN ('injuryflags', 'foreignflags')",
    'isin(["injuryflags", "foreignflags"])'
)
$ok = Test-LiveMarkers -zipHeaders $zipHeaders -markers $markers
Write-Output ("LIVE_MARKERS_OK=" + $ok)

# 6) Drift fallback: patch active runtime path and wwwroot
if (-not $ok) {
    Write-Output 'FALLBACK=PUT_RUNTIME_PATHS'
    $probe = Invoke-KuduCommand -cmdHeaders $msHeaders -command 'bash -lc "grep -R ""App path is set to"" /home/LogFiles/StartupLogs -n 2>/dev/null | tail -n 1"'
    $line = [string]$probe.Output
    $paths = @('/home/site/wwwroot')
    if ($line -match "App path is set to '([^']+)'") {
        $paths += $Matches[1]
    }

    $putHeaders = @{ Authorization = $zipHeaders.Authorization; 'If-Match' = '*' }
    foreach ($p in ($paths | Select-Object -Unique)) {
        $uri = 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs' + $p + '/app.py'
        try {
            Invoke-WebRequest -Method Put -Uri $uri -Headers $putHeaders -InFile (Join-Path $repo 'app.py') -ContentType 'application/octet-stream' -UseBasicParsing | Out-Null
            Write-Output ("PUT_OK=" + $uri)
        }
        catch {
            Write-Output ("PUT_ERR=" + $uri + ' :: ' + $_.Exception.Message)
        }
    }

    Restart-WebApp -cmdHeaders $msHeaders
    $ok2 = Test-LiveMarkers -zipHeaders $zipHeaders -markers $markers
    Write-Output ("LIVE_MARKERS_OK_AFTER_FALLBACK=" + $ok2)
}
