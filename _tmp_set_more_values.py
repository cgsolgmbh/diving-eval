import db

updates = [
    ('platform', 'female', 299, 307, 307),
    ('platform', 'male', 404, 415, 415),
    ('3m synchro', 'female', 219, 225, 225),
    ('3m synchro', 'male', 243, 250, 250),
    ('platform synchro', 'female', 209, 215, 215),
    ('platform synchro', 'male', 329, 235, 235),
]

for discipline, sex, v17, v18, v19 in updates:
    db.execute(
        "UPDATE [pisterefcomppoints] SET [17]=%s, [18]=%s, [19]=%s WHERE LOWER(LTRIM(RTRIM([Discipline])))=%s AND LOWER(LTRIM(RTRIM([sex])))=%s",
        [v17, v18, v19, discipline.lower(), sex.lower()]
    )

rows = db.query(
    """
    SELECT id, Discipline, sex, [17] as c17, [18] as c18, [19] as c19
    FROM [pisterefcomppoints]
    WHERE LOWER(LTRIM(RTRIM([Discipline]))) IN (%s,%s,%s)
      AND LOWER(LTRIM(RTRIM([sex]))) IN (%s,%s)
    ORDER BY Discipline, sex
    """,
    ['platform', '3m synchro', 'platform synchro', 'female', 'male']
)

print('ROWS', len(rows))
for r in rows:
    print(r)
