import os
import toml

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']

import db

first_name = 'Barbara'
last_name = 'Kanashevych'
rows = db.table_select(
    'compresults',
    'id, first_name, last_name, sex, CategoryStart, timestamp, Competition',
    first_name=first_name,
    last_name=last_name,
)

print('MATCH_ROWS=', len(rows))
updated = 0
for row in rows:
    payload = {
        'sex': None,
        'CategoryStart': None,
        'timestamp': None,
    }
    db.table_update('compresults', payload, id=row['id'])
    updated += 1
    print(f"RESET id={row['id']} comp={row.get('Competition')} sex={row.get('sex')} cat={row.get('CategoryStart')} ts={row.get('timestamp')}")

print('UPDATED_ROWS=', updated)
