import db

db.execute("UPDATE [pisterefcomppoints] SET [17]=%s, [18]=%s, [19]=%s WHERE [id]=%s", [325, 334, 334, 11])
row = db.query("SELECT id, Discipline, sex, [17] as c17, [18] as c18, [19] as c19 FROM [pisterefcomppoints] WHERE [id]=%s", [11])[0]
print(row)
