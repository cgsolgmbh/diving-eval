import db

TARGETS = [
    ("Damyan", "Prandina", "2026"),
    ("Kais", "Belahbib", "2026"),
]

for first, last, year in TARGETS:
    print("\n==============================")
    print(f"{first} {last} year={year}")

    print("--- athletes ---")
    rows = db.query(
        "SELECT first_name,last_name,category,sex,vintage FROM [athletes] WHERE first_name=%s AND last_name=%s",
        [first, last],
    )
    for r in rows:
        print(r)

    print("--- compresults in year ---")
    rows = db.query(
        "SELECT cr.first_name,cr.last_name,cr.CategoryStart,cr.Competition,cr.Discipline,cr.Points,cr.[JEM%],cr.[EM%],cr.[WM%],cr.NationalTeam,cr.RegionalTeam,c.PisteYear "
        "FROM [compresults] cr "
        "LEFT JOIN [competitions] c ON c.Name = cr.Competition "
        "WHERE cr.first_name=%s AND cr.last_name=%s AND CAST(c.PisteYear as nvarchar(20))=%s "
        "ORDER BY cr.Competition,cr.Discipline",
        [first, last, year],
    )
    for r in rows:
        print(r)

    print("--- socadditionalvalues in year ---")
    rows = db.query(
        "SELECT first_name,last_name,PisteYear,totalpoints,pisteminregio,pisteminnational,CompPointsRegionalTeam,CompPointsNationalTeam,talentcard,toolenvironment "
        "FROM [socadditionalvalues] "
        "WHERE first_name=%s AND last_name=%s AND CAST(PisteYear as nvarchar(20))=%s "
        "ORDER BY id",
        [first, last, year],
    )
    for r in rows:
        print(r)
