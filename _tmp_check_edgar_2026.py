import db

first = 'Edgar'
last = 'Bettens'
year = '2026'

print('--- athlete row ---')
rows = db.query(
    "SELECT first_name,last_name,category,sex,vintage,nationalteam FROM [athletes] WHERE first_name=%s AND last_name=%s",
    [first, last],
)
for r in rows:
    print(r)

print('--- socadditionalvalues (base year row) ---')
cols = db.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='socadditionalvalues' ORDER BY ORDINAL_POSITION"
)
print('socadditionalvalues columns sample:', [c['COLUMN_NAME'] for c in cols][:40])
rows = db.query(
    "SELECT id,first_name,last_name,PisteYear,Category,CompPointsNationalTeam,CompPointsRegionalTeam,pisteminnational,pisteminregio,talentcard,toolenvironment,quality "
    "FROM [socadditionalvalues] WHERE first_name=%s AND last_name=%s AND CAST(PisteYear as nvarchar(20))=%s ORDER BY id",
    [first, last, year],
)
for r in rows:
    print(r)

print('--- soc flags rows (injury/foreign toolenv) ---')
rows = db.query(
    "SELECT id,first_name,last_name,PisteYear,quality,toolenvironment FROM [socadditionalvalues] "
    "WHERE first_name=%s AND last_name=%s AND CAST(PisteYear as nvarchar(20))=%s AND toolenvironment IN ('injuryflags','foreignflags') ORDER BY id",
    [first, last, year],
)
for r in rows:
    print(r)

print('--- compresults 2026 ---')
cols = db.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='compresults' ORDER BY ORDINAL_POSITION"
)
print('compresults columns sample:', [c['COLUMN_NAME'] for c in cols][:50])
rows = db.query(
    "SELECT cr.id,cr.first_name,cr.last_name,c.PisteYear,cr.Competition,cr.Discipline,cr.CategoryStart,cr.sex,cr.Points,"
    "cr.NationalTeam,cr.RegionalTeam,cr.[JEM%],cr.[EM%],cr.[WM%] "
    "FROM [compresults] cr "
    "LEFT JOIN [competitions] c ON c.Name = cr.Competition "
    "WHERE cr.first_name=%s AND cr.last_name=%s AND CAST(c.PisteYear as nvarchar(20))=%s "
    "ORDER BY cr.Competition,cr.Discipline",
    [first, last, year],
)
for r in rows:
    print(r)

print('--- selectionpoints 2026 (platform/turm + jugend a) ---')
rows = db.query(
    "SELECT id,Competition,year,Discipline,sex,category,points FROM [selectionpoints] "
    "WHERE CAST(year as nvarchar(20))=%s AND LOWER(category)=LOWER(%s) AND LOWER(sex)=LOWER(%s) "
    "AND (LOWER(Discipline) LIKE '%platform%' OR LOWER(Discipline) LIKE '%turm%') "
    "ORDER BY Discipline,Competition",
    [year, 'Jugend A', 'M'],
)
for r in rows:
    print(r)

print('--- selectionpoints 2026 distinct sex/category for platform/turm ---')
rows = db.query(
    "SELECT DISTINCT sex, category, Discipline FROM [selectionpoints] "
    "WHERE CAST(year as nvarchar(20))=%s AND (LOWER(Discipline) LIKE '%platform%' OR LOWER(Discipline) LIKE '%turm%') "
    "ORDER BY Discipline, category, sex",
    [year],
)
for r in rows:
    print(r)

print('--- pisterefcomppoints (platform/turm + jugend a) ---')
cols = db.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='pisterefcomppoints' ORDER BY ORDINAL_POSITION"
)
print('pisterefcomppoints columns:', [c['COLUMN_NAME'] for c in cols])
rows = db.query(
    "SELECT * FROM [pisterefcomppoints] "
    "WHERE LOWER(CategoryStart)=LOWER(%s) AND (LOWER(Discipline) LIKE '%platform%' OR LOWER(Discipline) LIKE '%turm%')",
    ['Jugend A'],
)
for r in rows:
    print(r)
