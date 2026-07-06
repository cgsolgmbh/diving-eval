import db

db.execute(
    "UPDATE [pisterefcomppoints] SET [17]=%s WHERE LOWER(LTRIM(RTRIM([Discipline])))=%s AND LOWER(LTRIM(RTRIM([sex])))=%s",
    [229, 'platform synchro', 'male']
)

row = db.query(
    "SELECT id, Discipline, sex, [17] as c17, [18] as c18, [19] as c19 FROM [pisterefcomppoints] WHERE LOWER(LTRIM(RTRIM([Discipline])))=%s AND LOWER(LTRIM(RTRIM([sex])))=%s",
    ['platform synchro', 'male']
)[0]
print(row)
