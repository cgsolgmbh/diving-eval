import os
import toml
import pandas as pd

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']
import db

fn='Savanna'
ln='Zieri'

soc = pd.DataFrame(db.table_select('socadditionalvalues', '*'))
if soc.empty:
    print('NO_SOC')
    raise SystemExit(0)

mask = soc['first_name'].astype(str).str.strip().str.lower().eq(fn.lower()) & soc['last_name'].astype(str).str.strip().str.lower().eq(ln.lower())
rows = soc[mask].copy()
print('SOC_ROWS=', len(rows))
if not rows.empty:
    cols=[c for c in ['id','first_name','last_name','PisteYear','toolenvironment','Category','CompPointsNationalTeam','CompPointsRegionalTeam','pisteminnational','pisteminregio','talentcard','totalpoints','quality'] if c in rows.columns]
    print(rows[cols].sort_values(['PisteYear','id']).to_string(index=False))

rules = soc[soc['toolenvironment'].astype(str).str.strip().str.lower().eq('kaderthresholds')].copy()
print('\nKADER_RULE_ROWS=', len(rules))
if not rules.empty:
    cols=[c for c in ['id','first_name','last_name','CompPointsNationalTeam','CompPointsRegionalTeam','quality'] if c in rules.columns]
    print(rules[cols].sort_values(['first_name','last_name']).to_string(index=False))
