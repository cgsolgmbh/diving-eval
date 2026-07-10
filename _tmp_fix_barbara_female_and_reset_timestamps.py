import os
import toml

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']

import db

first_name = 'Barbara'
last_name = 'Kanashevych'

# 1) Ensure athlete master record is female
ath_rows = db.table_select('athletes', 'id, first_name, last_name, sex', first_name=first_name, last_name=last_name)
print('ATH_ROWS=', len(ath_rows))
for a in ath_rows:
    print('ATH_BEFORE', {'id': a.get('id'), 'sex': a.get('sex')})
    db.table_update('athletes', {'sex': 'female'}, id=a['id'])

ath_after = db.table_select('athletes', 'id, first_name, last_name, sex', first_name=first_name, last_name=last_name)
for a in ath_after:
    print('ATH_AFTER', {'id': a.get('id'), 'sex': a.get('sex')})

# 2) Reset compresults timestamps and force sex to female for her rows
comp_rows = db.table_select(
    'compresults',
    'id, first_name, last_name, sex, CategoryStart, timestamp, Competition, NationalTeam, RegionalTeam',
    first_name=first_name,
    last_name=last_name,
)
print('COMP_ROWS=', len(comp_rows))

updated = 0
for r in comp_rows:
    payload = {
        'sex': 'female',
        'timestamp': None,
    }
    db.table_update('compresults', payload, id=r['id'])
    updated += 1
    print('COMP_RESET', {
        'id': r.get('id'),
        'Competition': r.get('Competition'),
        'sex_before': r.get('sex'),
        'timestamp_before': r.get('timestamp'),
    })

print('UPDATED_COMP_ROWS=', updated)

# 3) Verify post-state
verify = db.table_select(
    'compresults',
    'id, sex, timestamp, Competition, NationalTeam, RegionalTeam',
    first_name=first_name,
    last_name=last_name,
)
print('VERIFY_ROWS=', len(verify))
for v in verify:
    print('COMP_AFTER', {
        'id': v.get('id'),
        'Competition': v.get('Competition'),
        'sex': v.get('sex'),
        'timestamp': v.get('timestamp'),
        'NationalTeam': v.get('NationalTeam'),
        'RegionalTeam': v.get('RegionalTeam'),
    })
