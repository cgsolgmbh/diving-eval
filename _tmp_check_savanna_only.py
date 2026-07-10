import os
import toml
import pandas as pd

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']
import db

first_name='Savanna'
last_name='Zieri'
comp = pd.DataFrame(db.table_select('compresults', '*'))
mask = (
    comp['first_name'].astype(str).str.strip().str.lower().eq(first_name.lower())
    & comp['last_name'].astype(str).str.strip().str.lower().eq(last_name.lower())
)
rows = comp[mask].copy()
print('ROWS=', len(rows))
if not rows.empty:
    cols=[c for c in ['id','Competition','Discipline','CategoryStart','sex','Points','JEM%','NationalTeam','RegionalTeam','timestamp'] if c in rows.columns]
    print(rows[cols].sort_values(['Competition','Discipline','id']).to_string(index=False))
