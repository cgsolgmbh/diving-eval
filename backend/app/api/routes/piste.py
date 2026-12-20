"""Piste – Sporttest API.

Data model (v2 tables, unchanged):
  * pistedisciplines(id GUID, name, unit)        – test disciplines + aggregate pseudo-disciplines
  * scoretables(discipline_id, category, sex 'Male'/'Female', result_min, result_max (text), points)
  * pisteresults(id GUID default, athlete_id, discipline_id, raw_result, points, category, sex 'male'/'female', TestYear text)
      -> one row per athlete × discipline × year; aggregates are extra rows (PisteTotalPoints, PistePointsDurchschnitt,
         PisteTotalinPoints, NumberOfDisc)

v3 rules (see docs/PISTE_V3_PLAN.md):
  * points = scoretable band (inclusive) for discipline × category × sex; raw rounded to 1 decimal first; no band -> 0
  * no points for the measurement disciplines (BodySize, UpperBodySize, BodyWeight)
  * aggregates are recomputed immediately after every save/delete (no manual "recalculate" needed)
  * "not performed" = no row (never 9999)
"""

import logging
from datetime import date
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from app.auth.entra_id import get_current_user
from app.db.connection import get_db, DatabaseConnection
from app.api.routes.athletes import _require_admin, _load_age_categories, _category_for_vintage

logger = logging.getLogger(__name__)
router = APIRouter()

# ---------------------------------------------------------------------------
# Discipline configuration (names must match pistedisciplines.name)
# ---------------------------------------------------------------------------

STATIONS = [
    {"key": "measurements", "label": "Measurements"},
    {"key": "jump", "label": "Jump"},
    {"key": "dives", "label": "Dive notes"},
    {"key": "strength", "label": "Strength & endurance"},
    {"key": "mobility", "label": "Mobility"},
]

# order, name, label, station, scored (has scoretable points), input hint
DISCIPLINES = [
    {"name": "BodySize", "label": "Body size", "station": "measurements", "scored": False, "step": 1},
    {"name": "UpperBodySize", "label": "Upper body size", "station": "measurements", "scored": False, "step": 1},
    {"name": "BodyWeight", "label": "Body weight", "station": "measurements", "scored": False, "step": 0.1},
    {"name": "JumpHeight", "label": "Jump height", "station": "jump", "scored": True, "step": 0.1},
    {"name": "102c", "label": "102c", "station": "dives", "scored": True, "step": 0.1, "min": 0, "max": 5},
    {"name": "202c", "label": "202c", "station": "dives", "scored": True, "step": 0.1, "min": 0, "max": 5},
    # 302c / 402c are not part of the test for Jugend C and D (they only do 102c / 202c)
    {"name": "302c", "label": "302c", "station": "dives", "scored": True, "step": 0.1, "min": 0, "max": 5, "not_applicable_for": ["Jugend C", "Jugend D"]},
    {"name": "402c", "label": "402c", "station": "dives", "scored": True, "step": 0.1, "min": 0, "max": 5, "not_applicable_for": ["Jugend C", "Jugend D"]},
    {"name": "ABSWallbar", "label": "ABS wall bar", "station": "strength", "scored": True, "step": 1},
    {"name": "PullUp", "label": "Pull-ups", "station": "strength", "scored": True, "step": 1},
    {"name": "Handstand", "label": "Handstand", "station": "strength", "scored": True, "step": 0.1},
    {"name": "GlobalCore", "label": "Global core", "station": "strength", "scored": True, "step": 1},
    {"name": "ShoulderEvel", "label": "Shoulder elevation", "station": "mobility", "scored": True, "step": 1},
    {"name": "ShoulderExt", "label": "Shoulder extension", "station": "mobility", "scored": True, "step": 1},
    {"name": "PikePosition", "label": "Pike position", "station": "mobility", "scored": True, "step": 1},
    {"name": "Split", "label": "Split", "station": "mobility", "scored": True, "step": 1},
]
DISCIPLINE_BY_NAME = {d["name"]: d for d in DISCIPLINES}
SCORED_NAMES = [d["name"] for d in DISCIPLINES if d["scored"]]

AGG_TOTAL = "PisteTotalPoints"
AGG_AVG = "PistePointsDurchschnitt"
AGG_PISTE = "PisteTotalinPoints"
AGG_COUNT = "NumberOfDisc"
AGGREGATE_NAMES = (AGG_TOTAL, AGG_AVG, AGG_PISTE, AGG_COUNT)

# v3 decision (product owner, 2026-12-20): from Piste year 2027 on, a performed discipline with 0 points COUNTS
# in the average; only "not performed" (9999) is excluded. Years <= 2026 keep the v2 rule (0-point disciplines
# dropped from sum and count) so that historic totals are never changed by a later correction.
NEW_AVERAGE_RULE_FROM_YEAR = 2027


def _exclude_zero_points(year: int) -> bool:
    return year < NEW_AVERAGE_RULE_FROM_YEAR
# v2 convention kept for compatibility with the old tool: raw 9999 = "not performed / injured" -> 0 points,
# excluded from sum, count and average. "Not entered yet" = no row at all.
NOT_PERFORMED = 9999.0
JUNIOR_CATEGORIES = ("Jugend D", "Jugend C", "Jugend B", "Jugend A")


class SporttestPayload(BaseModel):
    athlete_id: str
    year: int
    # discipline name -> raw value; None/"" removes the entry for that discipline
    values: Dict[str, Optional[float]]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _guid(value) -> str:
    """pypyodbc returns uniqueidentifiers as b'...' strings in some paths; normalise to upper-case text."""
    s = str(value)
    if s.startswith("b'") and s.endswith("'"):
        s = s[2:-1]
    return s.upper()


def _f(value) -> Optional[float]:
    if value in (None, "", "None"):
        return None
    try:
        return float(str(value).replace(",", "."))
    except ValueError:
        return None


def _discipline_ids(db: DatabaseConnection) -> Dict[str, str]:
    rows = db.execute_query("SELECT CAST(id AS NVARCHAR(36)) AS id, name FROM pistedisciplines")
    return {r["name"]: r["id"].upper() for r in rows}


def _load_scoretables(db: DatabaseConnection) -> Dict[str, list]:
    """discipline_id -> sorted list of (category|None, sex|None, min, max, points)."""
    rows = db.execute_query(
        "SELECT CAST(discipline_id AS NVARCHAR(36)) AS did, category, sex, result_min, result_max, points FROM scoretables"
    )
    out: Dict[str, list] = {}
    for r in rows:
        lo, hi = _f(r.get("result_min")), _f(r.get("result_max"))
        if lo is None or hi is None:
            continue
        out.setdefault(r["did"].upper(), []).append(
            ((r.get("category") or "").strip() or None, (r.get("sex") or "").strip().lower() or None, lo, hi, float(r["points"] or 0))
        )
    for k in out:
        out[k].sort(key=lambda b: b[2])
    return out


def _band_points(bands: list, value: float, category: Optional[str], sex: Optional[str]) -> Optional[float]:
    """Inclusive band match; category/sex filter only when the table has them (aggregates have NULLs)."""
    for cat, sx, lo, hi, pts in bands:
        if cat is not None and category is not None and cat.lower() != category.lower():
            continue
        if sx is not None and sex is not None and sx != sex.lower():
            continue
        if lo <= value <= hi:
            return pts
    return None


def _next_higher_points(bands: list, value: float) -> Optional[float]:
    """v2 get_points_with_next_higher: inclusive match, else the band with the smallest result_min >= value."""
    hit = _band_points(bands, value, None, None)
    if hit is not None:
        return hit
    higher = [b for b in bands if b[2] >= value]
    return min(higher, key=lambda b: b[2])[4] if higher else None


def _score(bands_by_id: Dict[str, list], disc_id: str, name: str, raw: float, category: str, sex: str) -> float:
    if raw >= NOT_PERFORMED or not DISCIPLINE_BY_NAME.get(name, {}).get("scored", False):
        return 0.0
    value = round(raw, 1)  # table precision – avoids falling into gaps between bands (e.g. 31.05)
    pts = _band_points(bands_by_id.get(disc_id, []), value, category, sex)
    return float(pts) if pts is not None else 0.0


def _athletes_map(db: DatabaseConnection) -> Dict[str, dict]:
    rows = db.execute_query(
        "SELECT CAST(id AS NVARCHAR(36)) AS id, first_name, last_name, sex, vintage, birthdate, club, category FROM athletes"
    )
    out = {}
    for r in rows:
        vintage = None
        try:
            vintage = int(str(r.get("vintage")).strip()) if r.get("vintage") not in (None, "") else None
        except ValueError:
            pass
        if vintage is None and hasattr(r.get("birthdate"), "year"):
            vintage = r["birthdate"].year
        out[r["id"].upper()] = {
            "id": r["id"].upper(),
            "first_name": r.get("first_name"),
            "last_name": r.get("last_name"),
            "sex": (r.get("sex") or "").lower(),
            "vintage": vintage,
            "club": r.get("club"),
        }
    return out


def _category_for(db_cats: list, vintage: Optional[int], year: int) -> Optional[str]:
    return _category_for_vintage(vintage, year, db_cats) if vintage else None


def _load_year_rows(db: DatabaseConnection, year: int, athlete_id: Optional[str] = None) -> list:
    sql = (
        "SELECT CAST(p.id AS NVARCHAR(36)) AS id, CAST(p.athlete_id AS NVARCHAR(36)) AS athlete_id, d.name, "
        "p.raw_result, p.points, p.category, p.sex FROM pisteresults p JOIN pistedisciplines d ON d.id = p.discipline_id "
        "WHERE p.TestYear = ?"
    )
    params = [str(year)]
    if athlete_id:
        sql += " AND p.athlete_id = ?"
        params.append(athlete_id)
    return db.execute_query(sql, tuple(params))


def _recompute_aggregates(db: DatabaseConnection, athlete_id: str, year: int, category: str, sex: str,
                          disc_ids: Dict[str, str], bands_by_id: Dict[str, list]) -> dict:
    """Recompute PisteTotalPoints / PistePointsDurchschnitt / PisteTotalinPoints / NumberOfDisc for one athlete & year."""
    rows = _load_year_rows(db, year, athlete_id)
    points = [float(r["points"] or 0) for r in rows if r["name"] in SCORED_NAMES and (_f(r["raw_result"]) or 0) < NOT_PERFORMED]
    if _exclude_zero_points(year):
        points = [p for p in points if p > 0]
    count = len(points)
    total = round(sum(points), 2) if count else 0.0
    avg = round(total / count, 2) if count else 0.0

    if count == 0:
        for agg in AGGREGATE_NAMES:
            if agg in disc_ids:
                db.execute_update(
                    "DELETE FROM pisteresults WHERE athlete_id = ? AND discipline_id = ? AND TestYear = ?",
                    (athlete_id, disc_ids[agg], str(year)),
                )
        return {"total": None, "average": None, "piste_points": None, "count": 0}

    avg_pts = _band_points(bands_by_id.get(disc_ids.get(AGG_AVG, ""), []), avg, None, None)
    piste_pts = _next_higher_points(bands_by_id.get(disc_ids.get(AGG_PISTE, ""), []), avg)

    for agg, raw, pts in (
        (AGG_TOTAL, total, total),
        (AGG_AVG, avg, avg_pts),
        (AGG_PISTE, avg, piste_pts),
        (AGG_COUNT, float(count), 0.0),
    ):
        if agg not in disc_ids:
            continue
        _upsert_row(db, athlete_id, disc_ids[agg], year, raw, pts, category, sex)

    return {"total": total, "average": avg, "piste_points": piste_pts, "count": count}


def _upsert_row(db: DatabaseConnection, athlete_id: str, disc_id: str, year: int, raw: float,
                points: Optional[float], category: str, sex: str) -> None:
    existing = db.execute_query(
        "SELECT CAST(id AS NVARCHAR(36)) AS id FROM pisteresults WHERE athlete_id = ? AND discipline_id = ? AND TestYear = ?",
        (athlete_id, disc_id, str(year)),
    )
    if existing:
        db.execute_update(
            "UPDATE pisteresults SET raw_result = ?, points = ?, category = ?, sex = ? WHERE id = ?",
            (raw, points, category, sex, existing[0]["id"]),
        )
    else:
        db.execute_update(
            "INSERT INTO pisteresults (id, athlete_id, discipline_id, raw_result, points, category, sex, TestYear) "
            "VALUES (NEWID(), ?, ?, ?, ?, ?, ?, ?)",
            (athlete_id, disc_id, raw, points, category, sex, str(year)),
        )


def _build_rows(db: DatabaseConnection, year: int, include_all: bool, athlete_filter: Optional[str] = None) -> list:
    athletes = _athletes_map(db)
    cats = _load_age_categories(db)
    year_rows = _load_year_rows(db, year, athlete_filter)
    by_athlete: Dict[str, dict] = {}
    for r in year_rows:
        aid = r["athlete_id"].upper()
        raw = _f(r["raw_result"])
        by_athlete.setdefault(aid, {})[r["name"]] = {
            "raw": raw,
            "points": _f(r["points"]),
            "category": r.get("category"),
            "not_performed": raw is not None and raw >= NOT_PERFORMED,
        }

    result = []
    for aid, a in athletes.items():
        if athlete_filter and aid != athlete_filter.upper():
            continue
        values = by_athlete.get(aid)
        category = _category_for(cats, a["vintage"], year)
        is_junior = category in JUNIOR_CATEGORIES
        if not values and not (include_all and is_junior):
            continue
        vals = values or {}
        count = int(_f((vals.get(AGG_COUNT) or {}).get("raw")) or 0) if vals.get(AGG_COUNT) else None
        result.append({
            "athlete_id": aid,
            "first_name": a["first_name"],
            "last_name": a["last_name"],
            "full_name": f"{a['first_name']} {a['last_name']}",
            "club": a["club"],
            "sex": "M" if a["sex"] == "male" else "F" if a["sex"] == "female" else a["sex"],
            "vintage": a["vintage"],
            "category": category,
            "age": (year - a["vintage"]) if a["vintage"] else None,
            "values": {d["name"]: vals.get(d["name"]) for d in DISCIPLINES},
            "total": _f((vals.get(AGG_TOTAL) or {}).get("raw")),
            "average": _f((vals.get(AGG_AVG) or {}).get("raw")),
            "piste_points": _f((vals.get(AGG_PISTE) or {}).get("points")),
            "count": count if count is not None else sum(1 for n in SCORED_NAMES if vals.get(n) and (vals[n].get("points") or 0) > 0 and not vals[n].get("not_performed")),
            "has_results": bool(values),
        })
    result.sort(key=lambda r: ((r["last_name"] or "").lower(), (r["first_name"] or "").lower()))
    return result


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@router.get("/piste/disciplines")
async def list_disciplines(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Sporttest stations and disciplines (with units from pistedisciplines)."""
    try:
        units = {r["name"]: r.get("unit") for r in db.execute_query("SELECT name, unit FROM pistedisciplines")}
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    disciplines = [{**d, "unit": units.get(d["name"]), "order": i, "exists": d["name"] in units} for i, d in enumerate(DISCIPLINES)]
    return {"status": "success", "data": {"stations": STATIONS, "disciplines": disciplines}}


@router.get("/piste/years")
async def list_years(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    try:
        rows = db.execute_query("SELECT DISTINCT TestYear FROM pisteresults WHERE TestYear IS NOT NULL")
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    years = set()
    for r in rows:
        try:
            years.add(int(str(r["testyear"]).strip()))
        except ValueError:
            pass
    years.update({date.today().year, date.today().year + 1})
    return {"status": "success", "data": sorted(years, reverse=True)}


@router.get("/piste/sporttest")
async def list_sporttest(
    year: int = Query(..., ge=2000, le=2100),
    include_all: bool = Query(False, description="Also list junior athletes without results for this year"),
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Sporttest matrix for a year: one row per athlete with raw/points per discipline and aggregates."""
    try:
        rows = _build_rows(db, year, include_all)
    except Exception as e:
        logger.error(f"DB error loading sporttest {year}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "count": len(rows), "year": year, "data": rows}


@router.post("/piste/sporttest")
async def save_sporttest(
    payload: SporttestPayload,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Save (upsert) Sporttest values for one athlete & year. Only the disciplines present in `values` are touched;
    a null value removes that discipline. Aggregates are recomputed immediately. Admin only."""
    _require_admin(current_user)
    from app.services import piste_years
    piste_years.require_open(db, payload.year, "Sporttest values")
    try:
        athletes = _athletes_map(db)
        athlete = athletes.get(payload.athlete_id.upper())
        if not athlete:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Athlet nicht gefunden")
        if not athlete["vintage"]:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Athlet hat keinen Jahrgang – Kategorie kann nicht bestimmt werden")
        if athlete["sex"] not in ("male", "female"):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Athlet hat kein gültiges Geschlecht")
        category = _category_for(_load_age_categories(db), athlete["vintage"], payload.year)
        if not category:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Keine Alterskategorie für dieses Jahr gefunden")

        disc_ids = _discipline_ids(db)
        bands = _load_scoretables(db)
        unknown = [k for k in payload.values if k not in DISCIPLINE_BY_NAME]
        if unknown:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Unbekannte Disziplin(en): {', '.join(unknown)}")

        saved, removed = 0, 0
        for name, raw in payload.values.items():
            disc_id = disc_ids.get(name)
            if not disc_id:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Disziplin '{name}' fehlt in pistedisciplines")
            if raw is None:
                removed += db.execute_update(
                    "DELETE FROM pisteresults WHERE athlete_id = ? AND discipline_id = ? AND TestYear = ?",
                    (athlete["id"], disc_id, str(payload.year)),
                )
                continue
            if raw < 0:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"{name}: Wert darf nicht negativ sein")
            d = DISCIPLINE_BY_NAME[name]
            if category in d.get("not_applicable_for", []):
                raw = NOT_PERFORMED  # discipline is not part of the test for this category -> stored as n/a
            if raw >= NOT_PERFORMED:
                raw = NOT_PERFORMED  # explicit "not performed" marker
            elif "max" in d and raw > d["max"]:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"{name}: maximal {d['max']}")
            pts = _score(bands, disc_id, name, float(raw), category, athlete["sex"])
            _upsert_row(db, athlete["id"], disc_id, payload.year, float(raw), pts, category, athlete["sex"])
            saved += 1

        agg = _recompute_aggregates(db, athlete["id"], payload.year, category, athlete["sex"], disc_ids, bands)
        logger.info(f"Sporttest {payload.year} {athlete['first_name']} {athlete['last_name']}: saved={saved} removed={removed} agg={agg}")
        row = _build_rows(db, payload.year, True, athlete["id"])
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error saving sporttest: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Sporttest saved", "data": row[0] if row else None}


@router.delete("/piste/sporttest/{athlete_id}/{year}")
async def delete_sporttest(
    athlete_id: str,
    year: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Delete all Sporttest rows (incl. aggregates) of one athlete for one year. Admin only."""
    _require_admin(current_user)
    from app.services import piste_years
    piste_years.require_open(db, year, "Sporttest values")
    try:
        n = db.execute_update("DELETE FROM pisteresults WHERE athlete_id = ? AND TestYear = ?", (athlete_id.upper(), str(year)))
        logger.info(f"Deleted sporttest {year} for athlete {athlete_id}: {n} rows")
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Sporttest deleted", "data": {"deleted_rows": n}}


@router.post("/piste/recalculate/{year}")
async def recalculate_year(
    year: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Admin tool: recompute points, categories and aggregates for a whole year (after scoretable/agecategory changes).
    Historic years (< NEW_AVERAGE_RULE_FROM_YEAR) are frozen and cannot be recalculated."""
    _require_admin(current_user)
    from app.services import piste_years
    if year < NEW_AVERAGE_RULE_FROM_YEAR:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail=f"Jahr {year} ist eingefroren – Neuberechnung ist erst ab {NEW_AVERAGE_RULE_FROM_YEAR} möglich.",
        )
    piste_years.require_open(db, year, "Sporttest values")
    try:
        athletes = _athletes_map(db)
        cats = _load_age_categories(db)
        disc_ids = _discipline_ids(db)
        bands = _load_scoretables(db)
        rows = _load_year_rows(db, year)
        touched = set()
        updated = 0
        for r in rows:
            if r["name"] not in DISCIPLINE_BY_NAME:
                continue
            a = athletes.get(r["athlete_id"].upper())
            if not a or not a["vintage"]:
                continue
            category = _category_for(cats, a["vintage"], year) or r.get("category")
            raw = _f(r["raw_result"])
            if raw is None:
                continue
            pts = _score(bands, disc_ids[r["name"]], r["name"], raw, category, a["sex"])
            db.execute_update("UPDATE pisteresults SET points = ?, category = ?, sex = ? WHERE id = ?", (pts, category, a["sex"], r["id"]))
            updated += 1
            touched.add((a["id"], category, a["sex"]))
        for aid, category, sex in touched:
            _recompute_aggregates(db, aid, year, category, sex, disc_ids, bands)
        logger.info(f"Recalculated sporttest {year}: {updated} rows, {len(touched)} athletes")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Year recalculated", "data": {"rows_updated": updated, "athletes": len(touched)}}
