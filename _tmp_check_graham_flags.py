import db

rows = db.table_select(
    "socadditionalvalues",
    select="id, first_name, last_name, PisteYear, toolenvironment, quality",
)

hits = []
for r in rows:
    fn = str(r.get("first_name") or "").strip().lower()
    ln = str(r.get("last_name") or "").strip().lower()
    if fn == "graham" and ln == "neeld":
        hits.append(r)

hits = sorted(hits, key=lambda x: (str(x.get("PisteYear") or ""), str(x.get("toolenvironment") or "")))
print("COUNT=", len(hits))
for h in hits:
    print(
        h.get("id"), "|",
        h.get("first_name"), h.get("last_name"), "|",
        h.get("PisteYear"), "|",
        h.get("toolenvironment"), "|",
        h.get("quality"),
    )
