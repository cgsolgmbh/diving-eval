import base64
import re
import requests
import xml.etree.ElementTree as ET
from pathlib import Path

repo = Path(__file__).resolve().parent
xml_path = repo / 'pubprofile.xml'
raw = xml_path.read_bytes()
if raw.startswith(b'\xff\xfe') or raw.startswith(b'\xfe\xff'):
    xml_text = raw.decode('utf-16')
else:
    xml_text = raw.decode('utf-8')
root = ET.fromstring(xml_text)
profiles = root.findall('.//publishProfile')

ms = next(p for p in profiles if p.attrib.get('publishMethod') == 'MSDeploy')
zip_p = next(p for p in profiles if p.attrib.get('publishMethod') == 'ZipDeploy')

ms_pair = f"{ms.attrib.get('userName')}:{ms.attrib.get('userPWD')}"
zip_pair = f"{zip_p.attrib.get('userName')}:{zip_p.attrib.get('userPWD')}"

ms_auth = base64.b64encode(ms_pair.encode('ascii')).decode('ascii')
zip_auth = base64.b64encode(zip_pair.encode('ascii')).decode('ascii')

cmd_headers = {'Authorization': f'Basic {ms_auth}', 'Content-Type': 'application/json'}
vfs_headers = {'Authorization': f'Basic {zip_auth}'}

cmd = 'bash -lc "grep -R \"App path is set to\" /home/LogFiles/StartupLogs -n 2>/dev/null | tail -n 1"'
resp = requests.post(
    'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/command',
    headers=cmd_headers,
    json={'command': cmd},
    timeout=60,
)
resp.raise_for_status()
line = resp.text
m = re.search(r"App path is set to '([^']+)'", line)
if not m:
    raise RuntimeError(f'No active path found in response: {line}')
path = m.group(1)

uri = f'https://app-skthun-divingeval-prod.scm.azurewebsites.net/api/vfs{path}/app.py'
r2 = requests.get(uri, headers=vfs_headers, timeout=60)
r2.raise_for_status()
content = r2.text

checks = {
    'ACTIVE_PATH': path,
    'HAS_OLD_JEM_ONLY': 'nationalteam = "yes" if jem_nt == "yes" else "no"' in content,
    'HAS_NT_JEM_EM_WM': 'nationalteam = "yes" if "yes" in [jem_nt, em_nt, wm_nt] else "no"' in content,
    'HAS_COMPP_FROM_SELECTIONPOINTS': 'athlete_data_map[key]["CompPointsNationalTeam"] = "yes" if nt_yes else "no"' in content,
    'HAS_NATIONAL_REQUIRES_BOTH': 'elif pisteminnational == "yes" and comp_points_nt == "yes"' in content,
}

for k, v in checks.items():
    print(f'{k}={v}')
