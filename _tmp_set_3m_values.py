import db

# 3m Maedchen (female)
db.execute(
    "UPDATE [pisterefcomppoints] SET [17]=%s, [18]=%s, [19]=%s WHERE LOWER(LTRIM(RTRIM([Discipline])))=%s AND LOWER(LTRIM(RTRIM([sex])))=%s",
    [335, 344, 344, '3m', 'female']
)

# 3m Knaben (male)
db.execute(
    "UPDATE [pisterefcomppoints] SET [17]=%s, [18]=%s, [19]=%s WHERE LOWER(LTRIM(RTRIM([Discipline])))=%s AND LOWER(LTRIM(RTRIM([sex])))=%s",
    [453, 465, 465, '3m', 'male']
)

rows = db.query(
    "SELECT id, Discipline, sex, [17] as c17, [18] as c18, [19] as c19 FROM [pisterefcomppoints] WHERE LOWER(LTRIM(RTRIM([Discipline])))=%s AND LOWER(LTRIM(RTRIM([sex]))) IN (%s,%s) ORDER BY sex",
    ['3m', 'female', 'male']
)

print('ROWS', len(rows))
for r in rows:
    print(r)
