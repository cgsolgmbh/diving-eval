import db

TARGETS = [
    ("Damyan", "Prandina", "2026"),
    ("Kais", "Belahbib", "2026"),
]

for first, last, year in TARGETS:
    rows = db.query(
        "SELECT id,pisteminregio,pisteminnational,CompPointsNationalTeam,CompPointsRegionalTeam,talentcard,toolenvironment "
        "FROM [socadditionalvalues] "
        "WHERE first_name=%s AND last_name=%s AND CAST(PisteYear as nvarchar(20))=%s "
        "AND ISNULL(toolenvironment,'') NOT IN ('injuryflags','foreignflags','withdrawflags')",
        [first, last, year],
    )

    print(f"\n{first} {last} ({year})")
    for row in rows:
        row_id = row.get("id")
        pnr = str(row.get("pisteminnational") or "").strip().lower() == "yes"
        prr = str(row.get("pisteminregio") or "").strip().lower() == "yes"
        cpn = str(row.get("CompPointsNationalTeam") or "").strip().lower() == "yes"
        cpr = str(row.get("CompPointsRegionalTeam") or "").strip().lower() == "yes"

        if pnr and cpn:
            tc = "National"
        elif prr and cpr:
            tc = "Regional"
        else:
            tc = "noCard"

        print("before:", row)
        db.table_update("socadditionalvalues", {"talentcard": tc}, id=row_id)
        after = db.query(
            "SELECT id,pisteminregio,pisteminnational,CompPointsNationalTeam,CompPointsRegionalTeam,talentcard "
            "FROM [socadditionalvalues] WHERE id=%s",
            [row_id],
        )
        print("after:", after[0] if after else None)
