import os
import toml
import pandas as pd

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']
import db

comp = pd.DataFrame(db.table_select('compresults','id,first_name,last_name,Competition,Discipline,CategoryStart,Points,[JEM%],timestamp'))
mask = (
    comp['first_name'].astype(str).str.strip().str.lower().eq('savanna')
    & comp['last_name'].astype(str).str.strip().str.lower().eq('zieri')
)
rows = comp[mask].copy()
rows['jem_num'] = pd.to_numeric(rows['JEM%'].astype(str).str.replace('%','',regex=False).str.replace(',','.',regex=False), errors='coerce')
rows = rows.sort_values('jem_num', ascending=False)
print(rows[['id','Competition','Discipline','CategoryStart','Points','JEM%','jem_num']].head(10).to_string(index=False))
