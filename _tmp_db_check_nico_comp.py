import db

first = 'Nico'
last = 'Julmy'

print('--- compresults rows (all years) ---')
rows = db.query(
    "SELECT TOP 200 first_name,last_name,CategoryStart,Competition,[EM%] "
    "FROM [compresults] WHERE first_name=%s AND last_name=%s ORDER BY Competition",
    [first, last],
)
for r in rows:
    print(r)

names = sorted({str(r.get('Competition') or '').strip() for r in rows if str(r.get('Competition') or '').strip()})
print('--- competitions mapping ---')
for n in names:
    m = db.query("SELECT Name,PisteYear FROM [competitions] WHERE Name=%s", [n])
    if m:
        for x in m:
            print({'Competition': n, 'PisteYear': x.get('PisteYear')})
    else:
        print({'Competition': n, 'PisteYear': None})
