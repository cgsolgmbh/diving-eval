import os
import toml
import pandas as pd

s = toml.load('.streamlit/secrets.toml')
os.environ['SQL_CONNECTION_STRING'] = s['SQL_CONNECTION_STRING']

import db

first_name = 'Savanna'
last_name = 'Zieri'

comp = pd.DataFrame(db.table_select('compresults', '*'))
sel = pd.DataFrame(db.table_select('selectionpoints', '*'))
rules = pd.DataFrame(db.table_select('kaderthresholds', '*'))

mask = (
    comp['first_name'].astype(str).str.strip().str.lower().eq(first_name.lower())
    & comp['last_name'].astype(str).str.strip().str.lower().eq(last_name.lower())
)
rows = comp[mask].copy()
print('COMP_ROWS=', len(rows))
if rows.empty:
    raise SystemExit(0)

show_cols = [
    'id','Competition','Discipline','CategoryStart','sex','Points','NationalTeam','RegionalTeam',
    'JEM','JEM%','EM','EM%','WM','WM%','timestamp'
]
show_cols = [c for c in show_cols if c in rows.columns]
print(rows[show_cols].sort_values([c for c in ['Competition','Discipline','id'] if c in rows.columns]).to_string(index=False))

# Build simplified threshold map from table
print('\nKADER_THRESHOLDS_ROWS=', len(rules))
if not rules.empty:
    print(rules.to_string(index=False))

def norm(v):
    return str(v or '').strip().lower()

def to_float(v):
    try:
        s = str(v).replace('%','').replace(',','.').strip()
        if not s:
            return None
        return float(s)
    except Exception:
        return None

# Show selection references for observed combos
combos = rows[['sex','Discipline','CategoryStart']].dropna().drop_duplicates()
print('\nCOMBOS=', len(combos))
for _, c in combos.iterrows():
    sx = norm(c['sex'])
    ds = norm(c['Discipline'])
    cat = norm(c['CategoryStart'])
    srows = sel[
        (sel['sex'].astype(str).str.strip().str.lower() == sx)
        & (sel['Discipline'].astype(str).str.strip().str.lower() == ds)
        & (sel['category'].astype(str).str.strip().str.lower() == cat)
    ].copy()
    print(f"\nCOMBO sex={sx} discipline={ds} category={cat} selection_rows={len(srows)}")
    if not srows.empty:
        # pick useful cols if present
        cols = [x for x in ['Competition','competition','points','year'] if x in srows.columns]
        print(srows[cols].to_string(index=False))

# Estimate percentages and possible threshold usage
print('\nCHECK_PERCENTS:')
for _, r in rows.iterrows():
    pts = to_float(r.get('Points'))
    jem_pct = to_float(r.get('JEM%'))
    print({
        'id': r.get('id'),
        'Competition': r.get('Competition'),
        'Discipline': r.get('Discipline'),
        'CategoryStart': r.get('CategoryStart'),
        'Points': pts,
        'JEM%': jem_pct,
        'NationalTeam': r.get('NationalTeam'),
    })
