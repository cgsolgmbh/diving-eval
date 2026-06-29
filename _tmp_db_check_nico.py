import db

first = 'Nico'
last = 'Julmy'
year = '2026'

print('--- athletes ---')
rows = db.query(
    "SELECT first_name,last_name,category,sex,vintage FROM [athletes] WHERE first_name=%s AND last_name=%s",
    [first, last],
)
for r in rows:
    print(r)

print('--- injury flags ---')
rows = db.query(
    "SELECT id,first_name,last_name,PisteYear,quality,toolenvironment FROM [socadditionalvalues] "
    "WHERE first_name=%s AND last_name=%s AND toolenvironment=%s ORDER BY id",
    [first, last, 'injuryflags'],
)
for r in rows:
    print(r)

print('--- compresults elite 2026 ---')
rows = db.query(
    "SELECT first_name,last_name,CategoryStart,Competition,Discipline,Points,[EM%],PisteYear "
    "FROM [compresults] WHERE first_name=%s AND last_name=%s "
    "AND CAST(PisteYear as nvarchar(20))=%s ORDER BY Competition,Discipline",
    [first, last, year],
)
for r in rows:
    print(r)

print('--- compresults any year/category ---')
rows = db.query(
    "SELECT TOP 40 first_name,last_name,CategoryStart,Competition,[EM%],PisteYear "
    "FROM [compresults] WHERE first_name=%s AND last_name=%s ORDER BY TRY_CAST(PisteYear as int) DESC",
    [first, last],
)
for r in rows:
    print(r)
