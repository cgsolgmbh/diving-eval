$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$ms = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1

$pairCmd = '{0}:{1}' -f $ms.userName, $ms.userPWD
$basicCmd = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pairCmd))
$cmdHeaders = @{ Authorization = "Basic $basicCmd"; 'Content-Type' = 'application/json' }

$cmd = @'
bash -lc "python3 - <<'PY'
import os
import pymssql

cs = os.getenv('SQL_CONNECTION_STRING') or os.getenv('SQLCONNSTR_SQL_CONNECTION_STRING')
if not cs:
    print('NO_CONNECTION_STRING')
    raise SystemExit(0)

parts = {}
for token in cs.strip().strip(';').split(';'):
    if '=' in token:
        k, v = token.split('=', 1)
        parts[k.strip().lower()] = v.strip().strip('{}')

server = (parts.get('server') or parts.get('data source') or '').replace('tcp:', '')
if ',' in server:
    server, port = server.rsplit(',', 1)
    port = int(port)
else:
    port = 1433

user = parts.get('uid') or parts.get('user id') or parts.get('user')
password = parts.get('pwd') or parts.get('password')
database = parts.get('database') or parts.get('initial catalog')

conn = pymssql.connect(server=server, user=user, password=password, database=database, port=port, timeout=15, login_timeout=15)
cur = conn.cursor(as_dict=True)

cur.execute("SELECT id, first_name, last_name, PisteYear, toolenvironment, quality FROM socadditionalvalues WHERE LOWER(LTRIM(RTRIM(first_name)))='graham' AND LOWER(LTRIM(RTRIM(last_name)))='neeld' ORDER BY PisteYear, toolenvironment, id")
rows = cur.fetchall()
print('COUNT=', len(rows))
for r in rows:
    print(r['id'], '|', r['PisteYear'], '|', r.get('toolenvironment'), '|', r.get('quality'))

cur.execute("SELECT id, PisteYear, quality FROM socadditionalvalues WHERE toolenvironment='foreignflags' AND LOWER(LTRIM(RTRIM(first_name)))='graham' AND LOWER(LTRIM(RTRIM(last_name)))='neeld' ORDER BY PisteYear, id")
rows2 = cur.fetchall()
print('FOREIGN_COUNT=', len(rows2))
for r in rows2:
    print('FOREIGN', r['id'], '|', r['PisteYear'], '|', r.get('quality'))

cur.close()
conn.close()
PY"
'@
$cmd = $cmd -replace "`r", ""
$body = @{ command = $cmd } | ConvertTo-Json
$resp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $cmdHeaders -Body $body -UseBasicParsing
$resp.Content
