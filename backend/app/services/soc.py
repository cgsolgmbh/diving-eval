"""SOC (Swiss Olympic Card) total & Talent Card per athlete and Piste year – ported from v2 soc_full_calculation, simplified.

Components (max 87 points = pisterefminpoints.points_max):
  competitions (30)  refaverage of the Top3 -> CompPerfPointsCalc
  compenhancement(6) development vs previous seasons -> CompPerfEnhance
  quality (5)        avg points per dive vs quality reference -> CompPerfQualityCalc
  piste (18)         Sporttest: PisteTotalinPoints row of pisteresults
  trainingperf (16)  q2+q3+q4+q5+q7+q8+q9+q10 (each 0..2)
  resilience (4)     q1+q6
  trainingtime (2)   pistereftrainingtime[age][hours/week]
  trainingsince (2)  pistereftrainingsince[age][years since start]
  toolenvironment(2) pisteenvironment.toolenvvalue (0..2)
  bioagevalue (±1)   athletes.bioage q1..q4 -> -1 / -0.5 / +0.5 / +1
  mirwaldvalue (±1)  pistemirwald.bioentwstand 1/2/3 -> -1 / 0 / +1

Talent card: SOC minimum (pisterefminpoints by age) AND competition team flag of the same Piste year:
  withdrawn -> noCard ; national min + CompPointsNationalTeam -> National (foreign -> Regional) ;
  regional min + CompPointsRegionalTeam -> Regional ; else noCard. (injured = information only)
All values are computed live; nothing is written unless "publish" is called (writes the v2 socadditionalvalues row).
"""

import logging
from typing import Dict, List, Optional, Tuple

from app.db.connection import DatabaseConnection
from app.services import competition_scoring as scoring

logger = logging.getLogger(__name__)

TRAININGPERF_ITEMS = ("q2", "q3", "q4", "q5", "q7", "q8", "q9", "q10")
RESILIENCE_ITEMS = ("q1", "q6")
BIOAGE_VALUES = {"q1": -1.0, "q2": -0.5, "q3": 0.5, "q4": 1.0}
MIRWALD_VALUES = {"3": 1.0, "2": 0.0, "1": -1.0}
FLAG_KINDS = {"injured": "injuryflags", "foreign": "foreignflags", "withdrawn": "withdrawflags"}
# withdrawn levels: "full" = no card at all (v2 "withdrawn"), "national" = no National card, Regional still possible
WITHDRAWN_LEVELS = {"withdrawn": "full", "withdrawn_national": "national"}
SOC_FIELDS = ("competitions", "compenhancement", "quality", "piste", "trainingperf", "resilience",
              "trainingtime", "trainingsince", "toolenvironment", "bioagevalue", "mirwaldvalue")


def _f(v) -> Optional[float]:
    return scoring._f(v)


def _norm(v) -> str:
    return scoring._norm(v)


# ---------------------------------------------------------------------------
# Inputs (training questionnaire, environment, Mirwald, flags)
# ---------------------------------------------------------------------------

def load_inputs(db: DatabaseConnection, year: int) -> Dict[Tuple[str, str], dict]:
    """(first, last) lower -> {q1..q10, trainingtime, trainingsince, environment, mirwald, injured, foreign, withdrawn}"""
    out: Dict[Tuple[str, str], dict] = {}

    def entry(first, last):
        return out.setdefault((_norm(first), _norm(last)), {
            "q": {f"q{i}": None for i in range(1, 11)}, "trainingtime": None, "trainingsince": None,
            "environment": None, "mirwald": None, "injured": False, "foreign": False, "withdrawn": None,
        })

    for r in db.execute_query(
        "SELECT first_name, last_name, q1, q2, q3, q4, q5, q6, q7, q8, q9, q10, trainingtime, trainingsince FROM trainingsperformance WHERE PisteYear = ?",
        (str(year),),
    ):
        e = entry(r["first_name"], r["last_name"])
        for i in range(1, 11):
            e["q"][f"q{i}"] = _f(r.get(f"q{i}"))
        e["trainingtime"] = _f(r.get("trainingtime"))
        ts = _f(r.get("trainingsince"))
        e["trainingsince"] = int(ts) if ts else None

    for r in db.execute_query("SELECT first_name, last_name, toolenvvalue FROM pisteenvironment WHERE PisteYear = ?", (str(year),)):
        entry(r["first_name"], r["last_name"])["environment"] = _f(r.get("toolenvvalue"))

    for r in db.execute_query("SELECT first_name, last_name, bioentwstand FROM pistemirwald WHERE PisteYear = ? ORDER BY id", (str(year),)):
        e = entry(r["first_name"], r["last_name"])
        if e["mirwald"] is None:  # v2 used the first row when duplicates exist
            v = _f(r.get("bioentwstand"))
            e["mirwald"] = int(v) if v else None

    for r in db.execute_query(
        "SELECT first_name, last_name, toolenvironment, quality FROM socadditionalvalues WHERE PisteYear = ? AND toolenvironment IN ('injuryflags','foreignflags','withdrawflags')",
        (str(year),),
    ):
        e = entry(r["first_name"], r["last_name"])
        kind = _norm(r.get("quality"))
        if kind in WITHDRAWN_LEVELS:
            e["withdrawn"] = WITHDRAWN_LEVELS[kind]
        elif kind in ("injured", "foreign"):
            e[kind] = True
    return out


def save_inputs(db: DatabaseConnection, athlete: dict, year: int, data: dict) -> None:
    """Upsert the v2 input tables for one athlete & year. `data` keys: q1..q10, trainingtime, trainingsince,
    environment, mirwald, injured, foreign, withdrawn (missing keys are left unchanged)."""
    first, last = athlete["first_name"], athlete["last_name"]
    y = str(year)

    q_keys = [f"q{i}" for i in range(1, 11)]
    if any(k in data for k in q_keys + ["trainingtime", "trainingsince"]):
        existing = db.execute_query(
            "SELECT id FROM trainingsperformance WHERE first_name = ? AND last_name = ? AND PisteYear = ?", (first, last, y)
        )
        cols = {k: data[k] for k in q_keys + ["trainingtime"] if k in data}
        if "trainingsince" in data:
            cols["trainingsince"] = None if data["trainingsince"] is None else str(int(data["trainingsince"]))
        if existing:
            if cols:
                sets = ", ".join(f"{k} = ?" for k in cols)
                db.execute_update(f"UPDATE trainingsperformance SET {sets} WHERE id = ?", tuple(list(cols.values()) + [existing[0]["id"]]))
        else:
            is_identity = db.execute_query("SELECT COLUMNPROPERTY(OBJECT_ID('trainingsperformance'), 'id', 'IsIdentity') AS i")[0]["i"]
            names = ["first_name", "last_name", "PisteYear"] + list(cols.keys())
            vals = [first, last, y] + list(cols.values())
            if not is_identity:
                new_id = (db.execute_query("SELECT ISNULL(MAX(id), 0) AS m FROM trainingsperformance")[0]["m"] or 0) + 1
                names.insert(0, "id"); vals.insert(0, new_id)
            db.execute_update(f"INSERT INTO trainingsperformance ({', '.join(names)}) VALUES ({', '.join('?' for _ in vals)})", tuple(vals))

    if "environment" in data:
        existing = db.execute_query("SELECT id FROM pisteenvironment WHERE first_name = ? AND last_name = ? AND PisteYear = ?", (first, last, y))
        val = None if data["environment"] is None else str(int(data["environment"]))
        if existing:
            db.execute_update("UPDATE pisteenvironment SET toolenvvalue = ? WHERE id = ?", (val, existing[0]["id"]))
        elif val is not None:
            is_identity = db.execute_query("SELECT COLUMNPROPERTY(OBJECT_ID('pisteenvironment'), 'id', 'IsIdentity') AS i")[0]["i"]
            if is_identity:
                db.execute_update("INSERT INTO pisteenvironment (first_name, last_name, birthdate, PisteYear, toolenvvalue) VALUES (?, ?, ?, ?, ?)",
                                  (first, last, athlete.get("birthdate"), y, val))
            else:
                new_id = (db.execute_query("SELECT ISNULL(MAX(id), 0) AS m FROM pisteenvironment")[0]["m"] or 0) + 1
                db.execute_update("INSERT INTO pisteenvironment (id, first_name, last_name, birthdate, PisteYear, toolenvvalue) VALUES (?, ?, ?, ?, ?, ?)",
                                  (new_id, first, last, athlete.get("birthdate"), y, val))

    if "mirwald" in data:
        existing = db.execute_query("SELECT id FROM pistemirwald WHERE first_name = ? AND last_name = ? AND PisteYear = ? ORDER BY id", (first, last, y))
        val = None if data["mirwald"] is None else str(int(data["mirwald"]))
        if existing:
            db.execute_update("UPDATE pistemirwald SET bioentwstand = ? WHERE id = ?", (val, existing[0]["id"]))
            for dup in existing[1:]:  # clean up v2 duplicates
                db.execute_update("DELETE FROM pistemirwald WHERE id = ?", (dup["id"],))
        elif val is not None:
            is_identity = db.execute_query("SELECT COLUMNPROPERTY(OBJECT_ID('pistemirwald'), 'id', 'IsIdentity') AS i")[0]["i"]
            if is_identity:
                db.execute_update("INSERT INTO pistemirwald (first_name, last_name, PisteYear, bioentwstand) VALUES (?, ?, ?, ?)", (first, last, y, val))
            else:
                new_id = (db.execute_query("SELECT ISNULL(MAX(id), 0) AS m FROM pistemirwald")[0]["m"] or 0) + 1
                db.execute_update("INSERT INTO pistemirwald (id, first_name, last_name, PisteYear, bioentwstand) VALUES (?, ?, ?, ?, ?)", (new_id, first, last, y, val))

    for kind, marker in FLAG_KINDS.items():
        if kind not in data:
            continue
        value = data[kind]
        if kind == "withdrawn":
            # accepted: None/False/"" (not withdrawn), True/"full", "national"
            level = "full" if value is True else (str(value).strip().lower() if value else "")
            if level not in ("", "full", "national"):
                raise ValueError("withdrawn must be 'full', 'national' or empty")
            quality = {"full": "withdrawn", "national": "withdrawn_national"}.get(level)
        else:
            quality = kind if value else None
        existing = db.execute_query(
            "SELECT id FROM socadditionalvalues WHERE first_name = ? AND last_name = ? AND PisteYear = ? AND toolenvironment = ?",
            (first, last, y, marker),
        )
        if quality and existing:
            db.execute_update("UPDATE socadditionalvalues SET quality = ? WHERE id = ?", (quality, existing[0]["id"]))
            for row in existing[1:]:
                db.execute_update("DELETE FROM socadditionalvalues WHERE id = ?", (row["id"],))
        elif quality and not existing:
            new_id = (db.execute_query("SELECT ISNULL(MAX(id), 0) AS m FROM socadditionalvalues")[0]["m"] or 0) + 1
            db.execute_update(
                "INSERT INTO socadditionalvalues (id, first_name, last_name, PisteYear, toolenvironment, quality) VALUES (?, ?, ?, ?, ?, ?)",
                (new_id, first, last, y, marker, quality),
            )
        elif not quality and existing:
            for row in existing:
                db.execute_update("DELETE FROM socadditionalvalues WHERE id = ?", (row["id"],))


# ---------------------------------------------------------------------------
# SOC computation
# ---------------------------------------------------------------------------

def _load_ref_table(db: DatabaseConnection, table: str) -> Dict[int, dict]:
    out = {}
    for r in db.execute_query(f"SELECT * FROM {table}"):
        try:
            out[int(str(r["age"]).strip())] = r
        except (TypeError, ValueError):
            pass
    return out


def _table_lookup(table: Dict[int, dict], age: Optional[int], col: Optional[int], lo: int, hi: int) -> Optional[float]:
    """Row by age, column by value. Below the table range -> None (like v2); above -> highest column."""
    if age is None or col is None or age not in table or int(col) < lo:
        return None
    col = min(hi, int(col))
    return _f(table[age].get(str(col)))


def _load_minpoints(db: DatabaseConnection) -> Dict[int, Tuple[Optional[float], Optional[float]]]:
    out = {}
    for r in db.execute_query("SELECT age, regio_min, national_min FROM pisterefminpoints"):
        try:
            out[int(str(r["age"]).strip())] = (_f(r["regio_min"]), _f(r["national_min"]))
        except (TypeError, ValueError):
            pass
    return out


def _load_piste_points(db: DatabaseConnection, year: int) -> Dict[str, float]:
    """athlete_id -> Sporttest piste points (PisteTotalinPoints row)."""
    rows = db.execute_query(
        "SELECT CAST(p.athlete_id AS NVARCHAR(36)) AS aid, p.points FROM pisteresults p JOIN pistedisciplines d ON d.id = p.discipline_id "
        "WHERE d.name = 'PisteTotalinPoints' AND p.TestYear = ?",
        (str(year),),
    )
    return {r["aid"].upper(): _f(r["points"]) for r in rows if _f(r["points"]) is not None}


def _load_team_flags(db: DatabaseConnection, year: int) -> Dict[Tuple[str, str], Tuple[bool, bool]]:
    """(first, last) lower -> (any NationalTeam yes, any RegionalTeam yes) in competitions of this Piste year."""
    out: Dict[Tuple[str, str], Tuple[bool, bool]] = {}
    for r in db.execute_query(
        "SELECT r.first_name, r.last_name, r.NationalTeam, r.RegionalTeam FROM compresults r JOIN competitions c ON c.Name = r.Competition WHERE c.PisteYear = ?",
        (str(year),),
    ):
        key = (_norm(r["first_name"]), _norm(r["last_name"]))
        nt, rt = out.get(key, (False, False))
        out[key] = (nt or _norm(r.get("nationalteam")) == "yes", rt or _norm(r.get("regionalteam")) == "yes")
    return out


def _talent_card(total: float, minima: Tuple[Optional[float], Optional[float]], nt: bool, rt: bool,
                 foreign: bool, withdrawn: Optional[str]) -> dict:
    """withdrawn: None | "full" (no card) | "national" (no National card, Regional still possible)."""
    regio_min, national_min = minima
    min_regio = regio_min is not None and total >= regio_min
    min_national = national_min is not None and total >= national_min
    comp_nt, comp_rt = nt, rt
    no_national = foreign or withdrawn == "national"
    if no_national and comp_nt:        # foreign / withdrawn-from-national athletes cannot get National
        comp_nt, comp_rt = False, True
    if withdrawn == "full":
        card = "noCard"
    elif no_national and min_national and nt:
        card = "Regional"
    elif min_national and comp_nt:
        card = "National"
    elif min_regio and comp_rt:
        card = "Regional"
    else:
        card = "noCard"
    return {
        "regio_min": regio_min, "national_min": national_min,
        "pisteminregio": min_regio, "pisteminnational": min_national,
        "comp_nationalteam": comp_nt, "comp_regionalteam": comp_rt,
        "talentcard": card,
    }


def compute_soc(db: DatabaseConnection, year: int, top3_by: str = scoring.TOP3_BY, quality_method: str = scoring.QUALITY_METHOD) -> List[dict]:
    ctx = scoring.load_context(db)
    results = scoring._load_results(db)
    season = {(_norm(s["first_name"]), _norm(s["last_name"])): s for s in scoring.evaluate_year(ctx, results, year, top3_by, quality_method)}
    inputs = load_inputs(db, year)
    piste_points = _load_piste_points(db, year)
    team_flags = _load_team_flags(db, year)
    minpoints = _load_minpoints(db)
    tt_table = _load_ref_table(db, "pistereftrainingtime")
    ts_table = _load_ref_table(db, "pistereftrainingsince")
    bioage = {(_norm(r["first_name"]), _norm(r["last_name"])): _norm(r.get("bioage")) for r in db.execute_query("SELECT first_name, last_name, bioage FROM athletes")}
    # v2 final guard: an athlete flagged as foreign in ANY year can never get a National card
    foreign_any = {
        (_norm(r["first_name"]), _norm(r["last_name"]))
        for r in db.execute_query("SELECT first_name, last_name FROM socadditionalvalues WHERE toolenvironment = 'foreignflags' AND LOWER(quality) = 'foreign'")
    }

    rows = []
    for key, a in ctx.athletes.items():
        if not a.get("vintage"):
            continue
        age = year - a["vintage"]
        category = ctx.category_for_age(age)
        if _norm(category) == "elite" or category is None:
            continue
        s = season.get(key)
        inp = inputs.get(key)
        pp = piste_points.get(a["id"])
        if s is None and inp is None and pp is None and key not in team_flags:
            continue  # nothing known for this athlete in this year

        q = (inp or {}).get("q", {})
        trainingperf = sum(q.get(k) or 0 for k in TRAININGPERF_ITEMS) if any(q.get(k) is not None for k in TRAININGPERF_ITEMS) else None
        resilience = sum(q.get(k) or 0 for k in RESILIENCE_ITEMS) if any(q.get(k) is not None for k in RESILIENCE_ITEMS) else None
        hours = (inp or {}).get("trainingtime")
        since = (inp or {}).get("trainingsince")
        values = {
            "competitions": s["competition_points"] if s else None,
            "compenhancement": s["development_points"] if s else None,
            "quality": s["quality_points"] if s else None,
            "piste": pp,
            "trainingperf": trainingperf,
            "resilience": resilience,
            "trainingtime": _table_lookup(tt_table, age, int(hours) if hours else None, 4, 30) if hours else None,
            "trainingsince": _table_lookup(ts_table, age, (year - since) if since else None, 0, 14) if since else None,
            "toolenvironment": (inp or {}).get("environment"),
            "bioagevalue": BIOAGE_VALUES.get(bioage.get(key, ""), 0.0),
            "mirwaldvalue": MIRWALD_VALUES.get(str((inp or {}).get("mirwald") or ""), 0.0) if (inp or {}).get("mirwald") else 0.0,
        }
        total = round(sum(v for v in values.values() if v is not None), 1)
        nt, rt = team_flags.get(key, (False, False))
        flags = {"injured": bool((inp or {}).get("injured")), "foreign": bool((inp or {}).get("foreign")), "withdrawn": (inp or {}).get("withdrawn")}
        card = _talent_card(total, minpoints.get(age, (None, None)), nt, rt, flags["foreign"], flags["withdrawn"])
        if card["talentcard"] == "National" and key in foreign_any:
            card["talentcard"] = "Regional"
            card["foreign_any_year"] = True
        rows.append({
            "athlete_id": a["id"],
            "first_name": a["first_name"],
            "last_name": a["last_name"],
            "sex": a["sex"],
            "age": age,
            "category": category,
            "year": year,
            "values": values,
            "total": total,
            "missing": [k for k, v in values.items() if v is None and k not in ("bioagevalue", "mirwaldvalue")],
            "inputs": {
                "q": q, "trainingtime": hours, "trainingsince": since,
                "environment": (inp or {}).get("environment"), "mirwald": (inp or {}).get("mirwald"), **flags,
            },
            "competition": {
                "refaverage": s["refaverage"] if s else None,
                "development_pct": s["development_pct"] if s else None,
                "quality_pct": s["quality_pct"] if s else None,
                "results_count": s["results_count"] if s else 0,
            } if s else None,
            **card,
        })
    rows.sort(key=lambda r: (-r["total"], r["last_name"].lower()))
    return rows


def publish_soc(db: DatabaseConnection, year: int, rows: List[dict]) -> int:
    """Write the computed values into the v2 table socadditionalvalues (one row per athlete & year), like v2 did."""
    y = str(year)
    written = 0
    for r in rows:
        v = r["values"]
        payload = {
            "competitions": v["competitions"], "compenhancement": v["compenhancement"], "quality": v["quality"], "piste": v["piste"],
            "trainingperf": v["trainingperf"], "resilience": v["resilience"], "trainingtime": v["trainingtime"], "trainingsince": v["trainingsince"],
            "toolenvironment": v["toolenvironment"], "bioagevalue": v["bioagevalue"], "mirwaldvalue": v["mirwaldvalue"],
            "totalpoints": r["total"], "Category": r["category"], "sex": r["sex"],
            "pisteminregio": "Yes" if r["pisteminregio"] else "No", "pisteminnational": "Yes" if r["pisteminnational"] else "No",
            "CompPointsNationalTeam": "yes" if r["comp_nationalteam"] else "no", "CompPointsRegionalTeam": "yes" if r["comp_regionalteam"] else "no",
            "talentcard": r["talentcard"],
        }
        params = [None if val is None else str(val) for val in payload.values()]
        existing = db.execute_query(
            "SELECT id FROM socadditionalvalues WHERE first_name = ? AND last_name = ? AND PisteYear = ? "
            "AND (toolenvironment IS NULL OR toolenvironment NOT IN ('injuryflags','foreignflags','withdrawflags','kaderthresholds'))",
            (r["first_name"], r["last_name"], y),
        )
        if existing:
            sets = ", ".join(f"[{k}] = ?" for k in payload)
            db.execute_update(f"UPDATE socadditionalvalues SET {sets} WHERE id = ?", tuple(params + [existing[0]["id"]]))
        else:
            new_id = (db.execute_query("SELECT ISNULL(MAX(id), 0) AS m FROM socadditionalvalues")[0]["m"] or 0) + 1
            cols = ", ".join(f"[{k}]" for k in payload)
            db.execute_update(
                f"INSERT INTO socadditionalvalues (id, first_name, last_name, PisteYear, {cols}) VALUES (?, ?, ?, ?, {', '.join('?' for _ in payload)})",
                tuple([new_id, r["first_name"], r["last_name"], y] + params),
            )
        written += 1
    return written
