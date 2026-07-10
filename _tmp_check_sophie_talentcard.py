import os
import toml
import pandas as pd

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']
import db

fn='Sophie'
ln='Fürst'

ath = pd.DataFrame(db.table_select('athletes','*'))
soc = pd.DataFrame(db.table_select('socadditionalvalues','*'))

am = ath[
    ath['first_name'].astype(str).str.strip().str.lower().eq(fn.lower())
    & ath['last_name'].astype(str).str.strip().str.lower().eq(ln.lower())
].copy()
print('ATH_ROWS=', len(am))
if not am.empty:
    cols=[c for c in ['id','first_name','last_name','birthdate','sex','category','vintage','club','nationalteam'] if c in am.columns]
    print(am[cols].to_string(index=False))

sm = soc[
    soc['first_name'].astype(str).str.strip().str.lower().eq(fn.lower())
    & soc['last_name'].astype(str).str.strip().str.lower().eq(ln.lower())
].copy()
print('\nSOC_ROWS=', len(sm))
if not sm.empty:
    cols=[c for c in ['id','first_name','last_name','PisteYear','toolenvironment','Category','talentcard','totalpoints','pisteminnational','CompPointsNationalTeam','pisteminregio','CompPointsRegionalTeam'] if c in sm.columns]
    print(sm[cols].sort_values(['PisteYear','id']).to_string(index=False))
