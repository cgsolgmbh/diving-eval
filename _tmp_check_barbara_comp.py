import os
import toml
import pandas as pd

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']

import db

comp = pd.DataFrame(db.table_select('compresults', '*'))
ath = pd.DataFrame(db.table_select('athletes', 'id,first_name,last_name,birthdate,sex,category,club,vintage'))

mask_comp = (
    comp['first_name'].astype(str).str.strip().str.lower().eq('barbara')
    | comp['last_name'].astype(str).str.contains('kanash|kanashev', case=False, na=False)
)
mask_ath = (
    ath['first_name'].astype(str).str.strip().str.lower().eq('barbara')
    | ath['last_name'].astype(str).str.contains('kanash|kanashev', case=False, na=False)
)

rows = comp[mask_comp].copy()
print('COMP_ROWS=', len(rows))
if not rows.empty:
    cols = [c for c in ['id','first_name','last_name','sex','Competition','CategoryStart','Category','NationalTeam','RegionalTeam','timestamp','quality','toolenvironment'] if c in rows.columns]
    print(rows[cols].sort_values([c for c in ['Competition','id'] if c in rows.columns]).to_string(index=False))

print('\nATH_ROWS=', len(ath[mask_ath]))
if not ath[mask_ath].empty:
    print(ath[mask_ath][['id','first_name','last_name','birthdate','sex','category','club','vintage']].to_string(index=False))
