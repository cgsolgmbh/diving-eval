$ErrorActionPreference = 'Stop'

$repo = $PSScriptRoot
if (-not $repo -or -not (Test-Path (Join-Path $repo 'pubprofile.xml'))) {
    $repo = (Get-Location).Path
}

[xml]$xml = Get-Content -Raw -Path (Join-Path $repo 'pubprofile.xml')
$ms = $xml.publishData.publishProfile | Where-Object { $_.publishMethod -eq 'MSDeploy' } | Select-Object -First 1
$pair = '{0}:{1}' -f $ms.userName, $ms.userPWD
$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
$headers = @{ Authorization = "Basic $basic"; 'Content-Type' = 'application/json' }

$py = @'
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

srv = (parts.get('server') or parts.get('data source') or '').replace('tcp:', '')
if ',' in srv:
    server, p = srv.rsplit(',', 1)
    port = int(p)
else:
    server = srv
    port = 1433

user = parts.get('uid') or parts.get('user id') or parts.get('user')
password = parts.get('pwd') or parts.get('password')
database = parts.get('database') or parts.get('initial catalog')

cn = pymssql.connect(server=server, user=user, password=password, database=database, port=port, timeout=15, login_timeout=15)
cur = cn.cursor()

cur.execute("""
SELECT DISTINCT PisteYear
FROM socadditionalvalues
WHERE LOWER(LTRIM(RTRIM(first_name)))='graham'
  AND LOWER(LTRIM(RTRIM(last_name)))='neeld'
  AND ISNULL(toolenvironment,'') NOT IN ('injuryflags','foreignflags')
""")
years = [str(r[0]) for r in cur.fetchall() if r[0] is not None and str(r[0]).strip()]
print('YEARS', years)

for y in years:
    cur.execute(
        "SELECT COUNT(1) FROM socadditionalvalues WHERE LOWER(LTRIM(RTRIM(first_name)))='graham' AND LOWER(LTRIM(RTRIM(last_name)))='neeld' AND toolenvironment='foreignflags' AND PisteYear=%s",
        (y,)
    )
    exists = cur.fetchone()[0]
    if exists:
        cur.execute(
            "UPDATE socadditionalvalues SET quality='foreign' WHERE LOWER(LTRIM(RTRIM(first_name)))='graham' AND LOWER(LTRIM(RTRIM(last_name)))='neeld' AND toolenvironment='foreignflags' AND PisteYear=%s",
            (y,)
        )
        print('UPDATED', y)
    else:
        cur.execute("SELECT ISNULL(MAX(id), 0) + 1 FROM socadditionalvalues")
        next_id = cur.fetchone()[0]
        cur.execute(
            "INSERT INTO socadditionalvalues (id, first_name, last_name, PisteYear, toolenvironment, quality) VALUES (%s, 'Graham', 'Neeld', %s, 'foreignflags', 'foreign')",
            (next_id, y)
        )
        print('INSERTED', y, 'ID', next_id)

cn.commit()
cur.close()
cn.close()
print('DONE')
'@

$pyB64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($py))
$cmd = "bash -lc `"echo $pyB64 | base64 -d > /tmp/graham_foreign.py; python3 /tmp/graham_foreign.py`""
$body = @{ command = $cmd } | ConvertTo-Json
$resp = Invoke-WebRequest -Method Post -Uri 'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command' -Headers $headers -Body $body -UseBasicParsing
$resp.Content
