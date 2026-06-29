$ErrorActionPreference = 'Stop'

[xml]$xml = Get-Content -Raw -Path '.\pubprofile.xml'
$zip = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'ZipDeploy' } | Select-Object -First 1
$pair = '{0}:{1}' -f $zip.userName, $zip.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic" }

$uri = 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs/home/site/wwwroot/app.py'
$content = (Invoke-WebRequest -Method Get -Uri $uri -Headers $headers -UseBasicParsing).Content
if ($content -isnot [string]) {
    $content = [Text.Encoding]::UTF8.GetString($content)
}
Set-Content -Path '.\_tmp_remote_app_live.py' -Value $content -Encoding UTF8
Write-Output 'WROTE=_tmp_remote_app_live.py'
Write-Output ('LEN=' + $content.Length)
