import db

row = db.query("SELECT TOP 1 id, [8] AS c8 FROM [pisterefcomppoints] ORDER BY id")
if not row:
    print("NO_ROWS")
    raise SystemExit(0)

rid = int(row[0]["id"])
orig = float(row[0]["c8"]) if row[0]["c8"] is not None else 0.0
newv = round(orig + 0.01, 4)

print(f"RID={rid} ORIG={orig} NEW={newv}")

db.table_update("pisterefcomppoints", {"8": newv}, id=rid)
after = db.query("SELECT [8] AS c8 FROM [pisterefcomppoints] WHERE [id]=%s", [rid])[0]["c8"]
print(f"AFTER={after}")

db.table_update("pisterefcomppoints", {"8": orig}, id=rid)
restore = db.query("SELECT [8] AS c8 FROM [pisterefcomppoints] WHERE [id]=%s", [rid])[0]["c8"]
print(f"RESTORED={restore}")
