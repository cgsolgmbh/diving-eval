import db
rows = db.query("SELECT id, Discipline, sex, [17] as c17, [18] as c18, [19] as c19 FROM [pisterefcomppoints] WHERE LOWER(LTRIM(RTRIM([Discipline])))='1m' AND LOWER(LTRIM(RTRIM([sex])))='female' ORDER BY id")
print('ROWS', len(rows))
for r in rows:
    print(r)
