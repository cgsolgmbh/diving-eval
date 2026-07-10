import os
import toml
import pandas as pd

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']

import db

TARGET = 'Championnat romand hiver 2026'


def norm(v):
    return str(v or '').strip().lower()

# 1) Check and enforce competition flags
comp_rows = db.table_select('competitions', '*')
comp_df = pd.DataFrame(comp_rows)
if comp_df.empty:
    print('NO_COMPETITIONS_FOUND')
    raise SystemExit(0)

name_col = 'Name' if 'Name' in comp_df.columns else 'name'
mask = comp_df[name_col].astype(str).str.strip().str.lower() == TARGET.lower()
match = comp_df[mask].copy()
print('COMP_MATCH_ROWS=', len(match))

if match.empty:
    print('COMP_NOT_FOUND_EXACT')
else:
    for _, row in match.iterrows():
        row_id = row.get('id')
        before = {
            'id': row_id,
            'Name': row.get(name_col),
            'qual-JEM': row.get('qual-JEM'),
            'qual-EM': row.get('qual-EM'),
            'qual-WM': row.get('qual-WM'),
            'qual-Regional': row.get('qual-Regional'),
        }
        print('COMP_BEFORE', before)

        payload = {
            'qual-JEM': False,
            'qual-EM': False,
            'qual-WM': False,
            # keep Regional enabled explicitly
            'qual-Regional': True,
        }
        db.table_update('competitions', payload, id=row_id)

        after_row = db.table_select('competitions', '*', id=row_id)
        if after_row:
            r = after_row[0]
            after = {
                'id': r.get('id'),
                'Name': r.get(name_col),
                'qual-JEM': r.get('qual-JEM'),
                'qual-EM': r.get('qual-EM'),
                'qual-WM': r.get('qual-WM'),
                'qual-Regional': r.get('qual-Regional'),
            }
            print('COMP_AFTER', after)

# 2) Reset timestamps for all compresults for this competition
res_rows = db.table_select('compresults', 'id, Competition, timestamp, NationalTeam, RegionalTeam')
res_df = pd.DataFrame(res_rows)
if res_df.empty:
    print('NO_COMPRESULTS_FOUND')
    raise SystemExit(0)

mask_res = res_df['Competition'].astype(str).str.strip().str.lower() == TARGET.lower()
res_match = res_df[mask_res].copy()
print('COMPRESULTS_MATCH_ROWS=', len(res_match))

updated = 0
for _, row in res_match.iterrows():
    db.table_update('compresults', {'timestamp': None}, id=row['id'])
    updated += 1

print('COMPRESULTS_TIMESTAMPS_RESET=', updated)

# 3) Verify timestamps are null
verify_rows = db.table_select('compresults', 'id, Competition, timestamp, NationalTeam, RegionalTeam')
verify_df = pd.DataFrame(verify_rows)
v_match = verify_df[verify_df['Competition'].astype(str).str.strip().str.lower() == TARGET.lower()].copy()
null_count = int(v_match['timestamp'].isna().sum()) if not v_match.empty else 0
print('VERIFY_MATCH_ROWS=', len(v_match))
print('VERIFY_NULL_TIMESTAMPS=', null_count)

if not v_match.empty:
    print(v_match[['id','Competition','timestamp','NationalTeam','RegionalTeam']].head(20).to_string(index=False))
