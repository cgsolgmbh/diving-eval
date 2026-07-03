import os
import pymssql

cs = os.getenv("SQL_CONNECTION_STRING") or os.getenv("SQLCONNSTR_SQL_CONNECTION_STRING")
if not cs:
    print("NO_CONNECTION_STRING")
    raise SystemExit(0)

parts = {}
for token in cs.strip().strip(";").split(";"):
    if "=" in token:
        k, v = token.split("=", 1)
        parts[k.strip().lower()] = v.strip().strip("{}")

server = (parts.get("server") or parts.get("data source") or "").replace("tcp:", "")
if "," in server:
    server, port = server.rsplit(",", 1)
    port = int(port)
else:
    port = 1433

user = parts.get("uid") or parts.get("user id") or parts.get("user")
password = parts.get("pwd") or parts.get("password")
database = parts.get("database") or parts.get("initial catalog")

conn = pymssql.connect(server=server, user=user, password=password, database=database, port=port, timeout=15, login_timeout=15)
cur = conn.cursor(as_dict=True)

sql = (
    "SELECT id, first_name, last_name, PisteYear, toolenvironment, quality "
    "FROM socadditionalvalues "
    "WHERE LOWER(LTRIM(RTRIM(first_name)))='graham' "
    "AND LOWER(LTRIM(RTRIM(last_name)))='neeld' "
    "ORDER BY PisteYear, toolenvironment, id"
)
cur.execute(sql)
rows = cur.fetchall()
print("COUNT=", len(rows))
for r in rows:
    print(r["id"], "|", r["first_name"], r["last_name"], "|", r["PisteYear"], "|", r.get("toolenvironment"), "|", r.get("quality"))

sql2 = (
    "SELECT id, first_name, last_name, PisteYear, toolenvironment, quality "
    "FROM socadditionalvalues "
    "WHERE toolenvironment='foreignflags' "
    "AND LOWER(LTRIM(RTRIM(first_name)))='graham' "
    "AND LOWER(LTRIM(RTRIM(last_name)))='neeld' "
    "ORDER BY PisteYear, id"
)
cur.execute(sql2)
rows2 = cur.fetchall()
print("FOREIGN_COUNT=", len(rows2))
for r in rows2:
    print("FOREIGN", r["id"], "|", r["PisteYear"], "|", r.get("quality"))

cur.close()
conn.close()
