import db

TARGETS = [
    ("Damyan", "Prandina"),
    ("Kais", "Belahbib"),
]
YEAR = "2026"

for first, last in TARGETS:
    print("\n==============================")
    print(f"{first} {last} year={YEAR}")

    before = db.query(
        "SELECT id,first_name,last_name,PisteYear,CompPointsRegionalTeam,CompPointsNationalTeam,talentcard "
        "FROM [socadditionalvalues] "
        "WHERE first_name=%s AND last_name=%s AND CAST(PisteYear as nvarchar(20))=%s "
        "AND ISNULL(toolenvironment,'') NOT IN ('injuryflags','foreignflags','withdrawflags')",
        [first, last, YEAR],
    )
    print("before:", before)

    comprows = db.query(
        "SELECT cr.NationalTeam, cr.RegionalTeam "
        "FROM [compresults] cr "
        "LEFT JOIN [competitions] c ON c.Name = cr.Competition "
        "WHERE cr.first_name=%s AND cr.last_name=%s AND CAST(c.PisteYear as nvarchar(20))=%s",
        [first, last, YEAR],
    )

    national_yes = any(str(r.get("NationalTeam") or "").strip().lower() == "yes" for r in comprows)
    regional_yes = any(str(r.get("RegionalTeam") or "").strip().lower() == "yes" for r in comprows)

    payload = {
        "CompPointsNationalTeam": "yes" if national_yes else "no",
        "CompPointsRegionalTeam": "yes" if regional_yes else "no",
    }

    rows = db.query(
        "SELECT id FROM [socadditionalvalues] "
        "WHERE first_name=%s AND last_name=%s AND CAST(PisteYear as nvarchar(20))=%s "
        "AND ISNULL(toolenvironment,'') NOT IN ('injuryflags','foreignflags','withdrawflags')",
        [first, last, YEAR],
    )
    for r in rows:
        db.table_update("socadditionalvalues", payload, id=r["id"])

    after = db.query(
        "SELECT id,first_name,last_name,PisteYear,CompPointsRegionalTeam,CompPointsNationalTeam,talentcard "
        "FROM [socadditionalvalues] "
        "WHERE first_name=%s AND last_name=%s AND CAST(PisteYear as nvarchar(20))=%s "
        "AND ISNULL(toolenvironment,'') NOT IN ('injuryflags','foreignflags','withdrawflags')",
        [first, last, YEAR],
    )
    print("compresults flags:", {"national_yes": national_yes, "regional_yes": regional_yes})
    print("after:", after)
