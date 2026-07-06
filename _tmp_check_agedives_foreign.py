import db
rows = db.query("SELECT id, sex, category, Discipline, dives FROM [agedives] WHERE LOWER(LTRIM(RTRIM(sex)))=%s AND LOWER(LTRIM(RTRIM(category)))=%s AND LOWER(LTRIM(RTRIM(Discipline)))=%s", ['female','foreign','1m'])
print('ROWS', len(rows))
for r in rows:
    print(r)
