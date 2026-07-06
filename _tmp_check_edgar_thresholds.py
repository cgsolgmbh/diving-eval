import db

first='Edgar'
last='Bettens'
year='2026'

print('--- kaderthreshold rules (toolenvironment=kaderthresholds) ---')
rows = db.query(
    "SELECT first_name,last_name,CompPointsNationalTeam,CompPointsRegionalTeam,quality "
    "FROM socadditionalvalues WHERE toolenvironment='kaderthresholds' ORDER BY first_name,last_name"
)
for r in rows:
    if str(r.get('first_name','')).strip().lower() in ['default','platform']:
        print(r)

print('--- selectionpoints JEM platform male Jugend A year=2026 ---')
rows = db.query(
    "SELECT id,Competition,year,Discipline,sex,category,points FROM selectionpoints "
    "WHERE CAST(year as nvarchar(20))=%s AND LOWER(Discipline)='platform' AND LOWER(sex)='male' AND LOWER(category)='jugend a' "
    "ORDER BY Competition",
    [year],
)
for r in rows:
    print(r)

print('--- Edgar platform Jugend A compresults with computed percent from JEM limit ---')
jem_rows = [r for r in rows if str(r.get('Competition','')).strip().lower() == 'jem']
jem_limit = None
if jem_rows:
    try:
        jem_limit = float(str(jem_rows[0].get('points')).replace(',', '.'))
    except Exception:
        jem_limit = None
print('JEM_LIMIT=', jem_limit)

results = db.query(
    "SELECT cr.id,cr.Competition,cr.Discipline,cr.CategoryStart,cr.sex,cr.Points,cr.[JEM%],c.PisteYear "
    "FROM compresults cr LEFT JOIN competitions c ON c.Name=cr.Competition "
    "WHERE cr.first_name=%s AND cr.last_name=%s AND CAST(c.PisteYear as nvarchar(20))=%s "
    "AND LOWER(cr.Discipline)='platform' AND LOWER(cr.CategoryStart)='jugend a' "
    "ORDER BY cr.Points DESC",
    [first,last,year],
)
for r in results:
    p = None
    if jem_limit:
        try:
            p = round(float(str(r.get('Points')).replace(',', '.')) / jem_limit * 100, 1)
        except Exception:
            p = None
    print({
        'id': r.get('id'),
        'Competition': r.get('Competition'),
        'Points': r.get('Points'),
        'JEM%_stored': r.get('JEM%'),
        'JEM%_calc': p,
    })
