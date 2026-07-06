import db

row = db.query("SELECT TOP 1 id, points FROM [scoretables] ORDER BY id")
if not row:
    print("NO_SCORETABLE_ROWS")
    raise SystemExit(0)

rid = str(row[0]["id"])
orig = float(row[0]["points"]) if row[0]["points"] is not None else 0.0
newv = round(orig + 0.1, 4)

print(f"RID={rid} ORIG={orig} NEW={newv}")

db.execute("UPDATE [scoretables] SET [points] = %s WHERE CONVERT(NVARCHAR(64), [id]) = %s", [newv, rid])
after = db.query("SELECT points FROM [scoretables] WHERE CONVERT(NVARCHAR(64), [id]) = %s", [rid])[0]["points"]
print(f"AFTER={after}")

db.execute("UPDATE [scoretables] SET [points] = %s WHERE CONVERT(NVARCHAR(64), [id]) = %s", [orig, rid])
restore = db.query("SELECT points FROM [scoretables] WHERE CONVERT(NVARCHAR(64), [id]) = %s", [rid])[0]["points"]
print(f"RESTORED={restore}")
