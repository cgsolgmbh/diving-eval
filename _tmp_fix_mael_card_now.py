import os
import toml

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']

import db

first_name = 'Mael'
last_name = 'Schärz'
year = '2026'

rows = db.table_select(
    'socadditionalvalues',
    '*',
    first_name=first_name,
    last_name=last_name,
    PisteYear=year,
)

flag_tools = {'injuryflags', 'foreignflags', 'withdrawflags'}
base = None
for r in rows:
    if str(r.get('toolenvironment') or '').strip().lower() not in flag_tools:
        base = r
        break

if not base:
    print('NO_BASE_ROW')
    raise SystemExit(0)

print('BEFORE:', {
    'id': base.get('id'),
    'pisteminnational': base.get('pisteminnational'),
    'CompPointsNationalTeam': base.get('CompPointsNationalTeam'),
    'CompPointsRegionalTeam': base.get('CompPointsRegionalTeam'),
    'talentcard': base.get('talentcard'),
    'Category': base.get('Category'),
})

is_youth = str(base.get('Category') or '').strip().lower() in {'jugend a','jugend b','jugend c','jugend d'}
nt_yes = str(base.get('CompPointsNationalTeam') or '').strip().lower() == 'yes'
pminn_yes = str(base.get('pisteminnational') or '').strip().lower() == 'yes'

has_foreign = any(str(r.get('toolenvironment') or '').strip().lower() == 'foreignflags' and str(r.get('quality') or '').strip().lower() in {'yes','true','1','y','ausländer','auslaender'} for r in rows)
has_withdraw = any(str(r.get('toolenvironment') or '').strip().lower() == 'withdrawflags' and str(r.get('quality') or '').strip().lower() in {'withdrawn','yes','true','1','y','verzicht','ruecktritt','rücktritt'} for r in rows)

if is_youth and nt_yes and pminn_yes and (not has_foreign) and (not has_withdraw):
    db.table_update('socadditionalvalues', {
        'talentcard': 'National',
        'CompPointsRegionalTeam': 'no'
    }, id=base.get('id'))
    print('UPDATED_TO_NATIONAL')
else:
    print('NO_CHANGE_CONDITION_FALSE', {
        'is_youth': is_youth,
        'nt_yes': nt_yes,
        'pminn_yes': pminn_yes,
        'has_foreign': has_foreign,
        'has_withdraw': has_withdraw,
    })

after = db.table_select('socadditionalvalues', '*', id=base.get('id'))
if after:
    a = after[0]
    print('AFTER:', {
        'id': a.get('id'),
        'pisteminnational': a.get('pisteminnational'),
        'CompPointsNationalTeam': a.get('CompPointsNationalTeam'),
        'CompPointsRegionalTeam': a.get('CompPointsRegionalTeam'),
        'talentcard': a.get('talentcard'),
    })
