"""Piste year status: open vs. closed (frozen).

A closed year cannot be changed (Sporttest, results, inputs) or recalculated, and the SOC / Top3 pages show the
snapshot written at closing time – in the same v2 tables (`socadditionalvalues`, `pisterefcompresults`) the old
tool uses, so both tools agree. Years 2024–2026 were evaluated with v2 and are closed by migration.
"""

import logging
from datetime import datetime
from typing import Dict, List, Optional

from fastapi import HTTPException, status

from app.db.connection import DatabaseConnection
from app.services import competition_scoring as scoring
from app.services import soc as soc_service

logger = logging.getLogger(__name__)

HARD_FROZEN_UNTIL = 2026   # safety net if the piste_years table is missing


def _table_exists(db: DatabaseConnection) -> bool:
    return bool(db.execute_query("SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'piste_years'")[0]["n"])


def list_status(db: DatabaseConnection) -> Dict[int, dict]:
    if not _table_exists(db):
        return {}
    out = {}
    for r in db.execute_query("SELECT year, status, closed_at, closed_by, note FROM piste_years"):
        out[int(r["year"])] = {
            "year": int(r["year"]),
            "status": r["status"],
            "closed_at": r["closed_at"].isoformat() if hasattr(r["closed_at"], "isoformat") else r["closed_at"],
            "closed_by": r["closed_by"],
            "note": r["note"],
        }
    return out


def is_frozen(db: DatabaseConnection, year: Optional[int]) -> bool:
    if year is None:
        return False
    if year <= HARD_FROZEN_UNTIL:
        return True
    row = list_status(db).get(year)
    return bool(row and row["status"] == "closed")


def require_open(db: DatabaseConnection, year: Optional[int], what: str = "data") -> None:
    if is_frozen(db, year):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail=f"Piste year {year} is closed – {what} of a closed year cannot be changed. Reopen the year first (admin).",
        )


def _write_top3_snapshot(db: DatabaseConnection, year: int, rows: List[dict]) -> int:
    """Store the live Top3 evaluation in the v2 table pisterefcompresults (replaces the year's rows)."""
    db.execute_update("DELETE FROM pisterefcompresults WHERE PisteYear = ?", (str(year),))
    next_id = (db.execute_query("SELECT ISNULL(MAX(id), 0) AS m FROM pisterefcompresults")[0]["m"] or 0) + 1
    written = 0
    for r in rows:
        top3 = r["top3"]
        data = {
            "first_name": r["first_name"], "last_name": r["last_name"], "age": str(r["age"]), "PisteYear": str(year),
            "refaverage": r["refaverage"], "performance": r["development_pct"],
            "pointsaverageaverage": None, "pointsaverageref%": r["quality_pct"], "quality": None,
        }
        avgs = [x["average_points"] for x in top3 if x["average_points"] is not None]
        data["pointsaverageaverage"] = round(sum(avgs) / len(avgs), 2) if avgs else None
        for i in range(1, 4):
            x = top3[i - 1] if len(top3) >= i else None
            data[f"competition{i}"] = x["competition"] if x else None
            data[f"discipline{i}"] = x["discipline"] if x else None
            data[f"points{i}"] = x["points"] if x else None
            data[f"reference{i}"] = x["ref_pct"] if x else None
            data[f"pointsaverage{i}"] = x["average_points"] if x else None
        cols = ", ".join(f"[{k}]" for k in data)
        params = [next_id] + [None if v is None else str(v) for v in data.values()]
        db.execute_update(f"INSERT INTO pisterefcompresults (id, {cols}) VALUES ({', '.join('?' for _ in params)})", tuple(params))
        next_id += 1
        written += 1
    return written


def close_year(db: DatabaseConnection, year: int, user: str, note: Optional[str] = None) -> dict:
    if not _table_exists(db):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="Table piste_years is missing – run sqltables/create_piste_years_v3.sql")
    if is_frozen(db, year):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Piste year {year} is already closed")

    soc_rows = soc_service.compute_soc(db, year)
    soc_written = soc_service.publish_soc(db, year, soc_rows)
    ctx = scoring.load_context(db)
    top3_rows = scoring.evaluate_year(ctx, scoring._load_results(db), year)
    top3_written = _write_top3_snapshot(db, year, top3_rows)

    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    if db.execute_query("SELECT year FROM piste_years WHERE year = ?", (year,)):
        db.execute_update("UPDATE piste_years SET status = 'closed', closed_at = ?, closed_by = ?, note = ? WHERE year = ?", (now, user, note, year))
    else:
        db.execute_update("INSERT INTO piste_years (year, status, closed_at, closed_by, note) VALUES (?, 'closed', ?, ?, ?)", (year, now, user, note))
    logger.info(f"Closed Piste year {year} by {user}: SOC rows {soc_written}, Top3 rows {top3_written}")
    return {"year": year, "status": "closed", "closed_at": now, "closed_by": user, "soc_rows": soc_written, "top3_rows": top3_written}


def reopen_year(db: DatabaseConnection, year: int, user: str) -> dict:
    if year <= HARD_FROZEN_UNTIL:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Piste year {year} was evaluated with v2 and cannot be reopened")
    if not _table_exists(db):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="Table piste_years is missing")
    db.execute_update("UPDATE piste_years SET status = 'open', note = ? WHERE year = ?", (f"reopened by {user} on {datetime.now():%Y-%m-%d %H:%M}", year))
    logger.info(f"Reopened Piste year {year} by {user}")
    return {"year": year, "status": "open"}


# ---------------------------------------------------------------------------
# Snapshots (read for closed years)
# ---------------------------------------------------------------------------

def soc_snapshot(db: DatabaseConnection, year: int) -> List[dict]:
    """socadditionalvalues rows of a closed year in the shape of soc_service.compute_soc()."""
    athletes = {(scoring._norm(a["first_name"]), scoring._norm(a["last_name"])): a for a in scoring.load_context(db).athletes.values()}
    inputs = soc_service.load_inputs(db, year)
    rows = []
    for r in db.execute_query(
        "SELECT * FROM socadditionalvalues WHERE PisteYear = ? AND (toolenvironment IS NULL OR toolenvironment NOT IN ('injuryflags','foreignflags','withdrawflags','kaderthresholds'))",
        (str(year),),
    ):
        key = (scoring._norm(r["first_name"]), scoring._norm(r["last_name"]))
        a = athletes.get(key, {})
        inp = inputs.get(key) or {}
        f = scoring._f
        values = {k: f(r.get(k.lower())) for k in soc_service.SOC_FIELDS}
        age = (year - a["vintage"]) if a.get("vintage") else None
        rows.append({
            "athlete_id": a.get("id") or f"{r['first_name']}|{r['last_name']}",
            "first_name": r["first_name"], "last_name": r["last_name"], "sex": r.get("sex") or a.get("sex"),
            "age": age, "category": r.get("category"), "year": year,
            "values": values, "total": f(r.get("totalpoints")) or 0.0,
            "missing": [k for k, v in values.items() if v is None and k not in ("bioagevalue", "mirwaldvalue")],
            "inputs": {"q": inp.get("q", {}), "trainingtime": inp.get("trainingtime"), "trainingsince": inp.get("trainingsince"),
                       "environment": inp.get("environment"), "mirwald": inp.get("mirwald"),
                       "injured": bool(inp.get("injured")), "foreign": bool(inp.get("foreign")), "withdrawn": bool(inp.get("withdrawn"))},
            "competition": None,
            "regio_min": None, "national_min": None,
            "pisteminregio": scoring._norm(r.get("pisteminregio")) == "yes",
            "pisteminnational": scoring._norm(r.get("pisteminnational")) == "yes",
            "comp_nationalteam": scoring._norm(r.get("comppointsnationalteam")) == "yes",
            "comp_regionalteam": scoring._norm(r.get("comppointsregionalteam")) == "yes",
            "talentcard": r.get("talentcard") or "noCard",
            "snapshot": True,
        })
    rows.sort(key=lambda x: (-(x["total"] or 0), (x["last_name"] or "").lower()))
    return rows


def top3_snapshot(db: DatabaseConnection, year: int) -> List[dict]:
    """pisterefcompresults rows of a closed year in the shape of scoring.evaluate_year()."""
    ctx = scoring.load_context(db)
    athletes = ctx.athletes
    f = scoring._f
    rows = []
    for r in db.execute_query("SELECT * FROM pisterefcompresults WHERE PisteYear = ?", (str(year),)):
        key = (scoring._norm(r["first_name"]), scoring._norm(r["last_name"]))
        a = athletes.get(key, {})
        top3 = []
        for i in range(1, 4):
            if r.get(f"competition{i}"):
                top3.append({
                    "result_id": -i, "competition": r.get(f"competition{i}"), "competition_id": None,
                    "discipline": r.get(f"discipline{i}"), "category": None, "prefin": None,
                    "points": f(r.get(f"points{i}")) or 0.0, "ref_value": 0.0, "ref_pct": f(r.get(f"reference{i}")) or 0.0,
                    "average_points": f(r.get(f"pointsaverage{i}")), "quality_ref": None, "quality_pct": None,
                })
        refavg = f(r.get("refaverage"))
        dev = f(r.get("performance"))
        q = f(r.get("pointsaverageref%"))
        age = int(f(r.get("age")) or 0) or ((year - a["vintage"]) if a.get("vintage") else None)
        rows.append({
            "athlete_id": a.get("id") or f"{r['first_name']}|{r['last_name']}",
            "first_name": r["first_name"], "last_name": r["last_name"], "sex": a.get("sex"),
            "age": age, "category": ctx.category_for_age(age) if age else None, "year": year,
            "results_count": len(top3), "top3": top3, "all_results": top3,
            "refaverage": refavg,
            "competition_points": scoring.band_points(ctx.bands.get("CompPerfPointsCalc", []), refavg),
            "quality_pct": q, "quality_points": scoring.band_points(ctx.bands.get("CompPerfQualityCalc", []), q),
            "previous_refaverages": [], "development_pct": dev,
            "development_points": scoring.band_points(ctx.bands.get("CompPerfEnhance", []), dev),
            "snapshot": True,
        })
    rows.sort(key=lambda x: (-(x["refaverage"] or 0), (x["last_name"] or "").lower()))
    return rows
