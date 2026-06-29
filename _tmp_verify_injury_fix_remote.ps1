$ErrorActionPreference = 'Stop'

[xml]$xml = Get-Content -Raw -Path '.\pubprofile.xml'
$zip = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'ZipDeploy' } | Select-Object -First 1
$pair = '{0}:{1}' -f $zip.userName, $zip.userPWD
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
        Write-Output ("HAS_OLD_PREFIX_RETURN=" + [bool]($content -match [regex]::Escape('return f"injuryflags:{str(piste_year).strip()}"')))
        Write-Output ("HAS_TRIM_FIX=" + [bool]($content -match [regex]::Escape('value = value.split(":", 1)[1].strip()')))
    }
    catch {
        Write-Output ("PATH=" + $p)
        Write-Output ("ERROR=" + $_.Exception.Message)
    }
}
