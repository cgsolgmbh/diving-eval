import os
import toml
import pandas as pd

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']

import db

soc = pd.DataFrame(db.table_select('socadditionalvalues', '*'))

if soc.empty:
    print('NO_SOC_ROWS')
    raise SystemExit(0)

mask = (
    soc['first_name'].astype(str).str.strip().str.lower().eq('mael')
    & soc['last_name'].astype(str).str.strip().str.lower().eq('schärz')
)
rows = soc[mask].copy()
print('ROWS=', len(rows))
if rows.empty:
    print('NO_ROWS_FOR_MAEL')
    raise SystemExit(0)

show_cols = [
    'id','first_name','last_name','PisteYear','toolenvironment','quality','Category','sex',
    'piste','competitions','trainingperf','compenhancement','resilience','trainingtime','trainingsince',
    'totalpoints','pisteminregio','pisteminnational','CompPointsNationalTeam','CompPointsRegionalTeam','talentcard'
]
show_cols = [c for c in show_cols if c in rows.columns]
print(rows[show_cols].sort_values(['PisteYear','id']).to_string(index=False))

print('\nFLAGS_BY_YEAR')
for year, g in rows.groupby('PisteYear'):
    flags = g[g.get('toolenvironment').astype(str).str.lower().isin(['injuryflags','foreignflags','withdrawflags'])]
    base = g[~g.get('toolenvironment').astype(str).str.lower().isin(['injuryflags','foreignflags','withdrawflags'])]
    print(f'YEAR={year}')
    if not base.empty:
        b = base.iloc[0]
        print(' BASE talentcard=', b.get('talentcard'), ' nt=', b.get('CompPointsNationalTeam'), ' reg=', b.get('CompPointsRegionalTeam'), ' pminN=', b.get('pisteminnational'), ' pminR=', b.get('pisteminregio'))
    for _, fr in flags.iterrows():
        print(' FLAG', fr.get('toolenvironment'), fr.get('quality'))
