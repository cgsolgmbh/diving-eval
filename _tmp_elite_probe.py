import re
import pandas as pd
import db


def norm(v):
    return str(v or "").strip().lower()


def extract_year(text):
    s = str(text or "")
    m = re.search(r"(20\d{2})", s)
    if m:
        return str(int(m.group(1)))
    m2 = re.search(r"(?:^|\D)(\d{2})(?:\D|$)", s)
    if m2:
        yy = int(m2.group(1))
        return str(2000 + yy if yy <= 79 else 1900 + yy)
    return None


comp = pd.DataFrame(db.table_select("compresults", "*"))
ath = pd.DataFrame(db.table_select("athletes", "first_name, last_name, category"))
competitions = pd.DataFrame(db.table_select("competitions", "Name, PisteYear"))

print("COMP_ROWS", len(comp))
print("ATH_ROWS", len(ath))
print("COMPETITIONS_ROWS", len(competitions))

if comp.empty:
    raise SystemExit(0)

for c in ["first_name", "last_name", "CategoryStart", "NationalTeam", "Competition", "PisteYear"]:
    if c not in comp.columns:
        comp[c] = None

comp["_catstart"] = comp["CategoryStart"].apply(norm)
comp["_nt"] = comp["NationalTeam"].apply(norm)
comp["_year_resolved"] = comp["PisteYear"].astype(str).str.strip().replace({"": None, "nan": None, "None": None})

if not competitions.empty and "Name" in competitions.columns and "PisteYear" in competitions.columns:
    competitions["_name_key"] = competitions["Name"].apply(norm)
    ym = {
        str(r.get("_name_key") or ""): str(r.get("PisteYear") or "").strip()
        for _, r in competitions.iterrows()
        if str(r.get("_name_key") or "").strip() and str(r.get("PisteYear") or "").strip()
    }
    comp["_name_key"] = comp["Competition"].apply(norm)
    comp["_year_resolved"] = comp["_year_resolved"].fillna(comp["_name_key"].map(ym))

comp["_year_resolved"] = comp["_year_resolved"].fillna(comp["Competition"].apply(extract_year))

if not ath.empty:
    ath["_k"] = ath["first_name"].apply(norm) + "|" + ath["last_name"].apply(norm)
    ath_map = {str(r.get("_k") or ""): norm(r.get("category")) for _, r in ath.iterrows()}
else:
    ath_map = {}

comp["_k"] = comp["first_name"].apply(norm) + "|" + comp["last_name"].apply(norm)
comp["_ath_cat"] = comp["_k"].map(ath_map).fillna("")

elite_all = comp[(comp["_catstart"] == "elite") & (comp["_nt"] == "yes") & (comp["_ath_cat"] == "elite")].copy()
print("ELITE_FILTERED_ROWS", len(elite_all))
print("ELITE_YEARS", sorted([str(y) for y in elite_all["_year_resolved"].dropna().unique().tolist()]))

michelle = elite_all[(elite_all["first_name"].apply(norm) == "michelle") & (elite_all["last_name"].apply(norm) == "heimberg")]
print("MICHELLE_ROWS", len(michelle))
if not michelle.empty:
    cols = [c for c in ["Competition", "PisteYear", "_year_resolved", "CategoryStart", "NationalTeam", "Discipline", "Points", "_ath_cat"] if c in michelle.columns]
    print(michelle[cols].to_string(index=False))

sommer2026 = elite_all[
    elite_all["Competition"].astype(str).str.contains("sm", case=False, na=False)
    & elite_all["Competition"].astype(str).str.contains("sommer", case=False, na=False)
    & (elite_all["_year_resolved"].astype(str) == "2026")
]
print("SM_SOMMER_2026_ROWS", len(sommer2026))
if not sommer2026.empty:
    cols = [c for c in ["first_name", "last_name", "Competition", "PisteYear", "_year_resolved", "NationalTeam", "Discipline", "Points"] if c in sommer2026.columns]
    print(sommer2026[cols].head(50).to_string(index=False))
