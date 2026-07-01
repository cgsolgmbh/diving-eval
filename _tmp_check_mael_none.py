import os
import toml
import pandas as pd

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']

import db

soc = pd.DataFrame(db.table_select('socadditionalvalues', '*'))
ath = pd.DataFrame(db.table_select('athletes', 'id,first_name,last_name,birthdate,sex,category,club,vintage'))

# Candidate rows for Mael (be tolerant with umlauts)
mask_soc = soc['first_name'].astype(str).str.contains('mael|mäel|maël', case=False, na=False) | soc['last_name'].astype(str).str.contains('sch', case=False, na=False)
mask_ath = ath['first_name'].astype(str).str.contains('mael|mäel|maël', case=False, na=False) | ath['last_name'].astype(str).str.contains('sch', case=False, na=False)

soc_c = soc[mask_soc].copy()
ath_c = ath[mask_ath].copy()

print('SOC_MATCH_ROWS=', len(soc_c))
if not soc_c.empty:
    cols = [c for c in ['id','first_name','last_name','PisteYear','toolenvironment','quality','Category','piste','competitions','totalpoints'] if c in soc_c.columns]
    print(soc_c[cols].to_string(index=False))

print('\nATH_MATCH_ROWS=', len(ath_c))
if not ath_c.empty:
    print(ath_c[['id','first_name','last_name','birthdate','sex','category','club','vintage']].to_string(index=False))

# Reproduce exact merge logic from app
merged = soc.merge(
    ath[['first_name','last_name','birthdate','sex','category','club','vintage']],
    how='left',
    left_on=['first_name','last_name'],
    right_on=['first_name','last_name'],
    suffixes=('','_athlete')
)
mm = merged[mask_soc].copy()
print('\nMERGED_FOR_MATCH_ROWS=', len(mm))
if not mm.empty:
    out_cols = [c for c in ['first_name','last_name','PisteYear','toolenvironment','quality','birthdate','sex','category','club','Category'] if c in mm.columns]
    print(mm[out_cols].to_string(index=False))
