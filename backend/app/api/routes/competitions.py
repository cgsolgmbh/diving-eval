"""Competitions API Routes – live data from the v2 tables `competitions` and `compresults`."""

import logging
from datetime import date, datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.auth.entra_id import get_current_user
from app.db.connection import get_db, DatabaseConnection
from app.api.routes.athletes import _require_admin

logger = logging.getLogger(__name__)
router = APIRouter()

COMPETITION_TYPES = ("Regional", "National", "International")


class CompetitionPayload(BaseModel):
    name: str
    start_date: str                 # ISO yyyy-mm-dd
    pisteyear: int
    type: str = "National"          # Regional | National | International
    qual_regional: bool = False
    qual_national: bool = False
    qual_jem: bool = False
    qual_em: bool = False
    qual_wm: bool = False
    qual_piste: bool = False
    location: Optional[str] = None  # accepted for compatibility, not stored (no column in v2)


def _iso(value) -> Optional[str]:
    if value is None:
        return None
    return value.isoformat() if hasattr(value, "isoformat") else str(value)[:10]


def _to_float(value) -> Optional[float]:
    if value in (None, "", "None", "nan"):
        return None
    try:
        return float(str(value).replace(",", "."))
    except ValueError:
        return None


def _to_int(value) -> Optional[int]:
    try:
        return int(str(value).strip()) if value not in (None, "") else None
    except ValueError:
        return None


def _map_competition(r: dict) -> dict:
    """pypyodbc lowercases column names: 'qual-regional', 'pisteyear', ..."""
    comp_date = r.get("date")
    pisteyear = _to_int(r.get("pisteyear"))
    return {
        "id": r.get("id"),
        "name": r.get("name"),
        "start_date": _iso(comp_date),
        "year": comp_date.year if hasattr(comp_date, "year") else None,
        "pisteyear": pisteyear,
        "type": r.get("type"),
        "location": "",  # no location column in the v2 table
        "qual_regional": bool(r.get("qual-regional")),
        "qual_national": bool(r.get("qual-national")),
        "qual_jem": bool(r.get("qual-jem")),
        "qual_em": bool(r.get("qual-em")),
        "qual_wm": bool(r.get("qual-wm")),
        "qual_piste": bool(r.get("qual-piste")),
        "counts_for_piste": bool(r.get("qual-piste")),
    }


def _load_competitions(db: DatabaseConnection) -> list:
    rows = db.execute_query(
        'SELECT id, Name, Date, [qual-Regional], [qual-National], [qual-JEM], [qual-EM], [qual-WM], [qual-Piste], Type, PisteYear '
        "FROM competitions ORDER BY Date DESC, id DESC"
    )
    return [_map_competition(r) for r in rows]


def _get_competition_row(db: DatabaseConnection, competition_id: int) -> Optional[dict]:
    rows = db.execute_query(
        'SELECT id, Name, Date, [qual-Regional], [qual-National], [qual-JEM], [qual-EM], [qual-WM], [qual-Piste], Type, PisteYear '
        "FROM competitions WHERE id = ?",
        (competition_id,),
    )
    return _map_competition(rows[0]) if rows else None


def _validate_payload(db: DatabaseConnection, payload: CompetitionPayload, exclude_id: Optional[int] = None) -> dict:
    name = (payload.name or "").strip()
    if not name:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Competition name is required")
    try:
        start = date.fromisoformat(payload.start_date[:10])
    except (TypeError, ValueError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Invalid date (expected dd.mm.yyyy)")
    comp_type = next((t for t in COMPETITION_TYPES if t.lower() == (payload.type or "").strip().lower()), None)
    if not comp_type:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Type must be one of {', '.join(COMPETITION_TYPES)}")
    if not (2000 <= payload.pisteyear <= 2100):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Piste year must be between 2000 and 2100")
    # Results are linked to competitions by NAME (compresults.Competition) -> names must be unique
    dup = db.execute_query("SELECT id FROM competitions WHERE LOWER(Name) = LOWER(?)", (name,))
    dup = [d for d in dup if exclude_id is None or d["id"] != exclude_id]
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=f"Competition '{name}' already exists")
    return {"name": name, "start": start, "type": comp_type}


@router.get("/competitions")
async def list_competitions(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """List all competitions from the live `competitions` table."""
    try:
        competitions = _load_competitions(db)
    except Exception as e:
        logger.error(f"DB error loading competitions: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "count": len(competitions), "data": competitions}


@router.get("/competitions/{competition_id}")
async def get_competition(
    competition_id: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    try:
        competition = _get_competition_row(db, competition_id)
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    if not competition:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=f"Competition {competition_id} not found")
    return {"status": "success", "data": competition}


@router.post("/competitions", status_code=status.HTTP_201_CREATED)
async def create_competition(
    payload: CompetitionPayload,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Create a competition in the live `competitions` table (Admin only)."""
    _require_admin(current_user)
    try:
        v = _validate_payload(db, payload)
        # `competitions.id` is a plain int PK without identity -> max+1 (same as v2 table_insert)
        new_id = (db.execute_query("SELECT ISNULL(MAX(id), 0) AS max_id FROM competitions")[0]["max_id"] or 0) + 1
        db.execute_update(
            'INSERT INTO competitions (id, Name, Date, [qual-Regional], [qual-National], [qual-JEM], [qual-EM], [qual-WM], [qual-Piste], Type, PisteYear) '
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                new_id,
                v["name"],
                v["start"].isoformat(),
                1 if payload.qual_regional else 0,
                1 if payload.qual_national else 0,
                1 if payload.qual_jem else 0,
                1 if payload.qual_em else 0,
                1 if payload.qual_wm else 0,
                1 if payload.qual_piste else 0,
                v["type"],
                str(payload.pisteyear),  # v2 stores PisteYear as text
            ),
        )
        logger.info(f"Created competition {v['name']} ({new_id})")
        created = _get_competition_row(db, new_id)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error creating competition: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Competition created", "data": created}


@router.put("/competitions/{competition_id}")
async def update_competition(
    competition_id: int,
    payload: CompetitionPayload,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Update a competition (Admin only). Renaming also renames the linked results (compresults.Competition)."""
    _require_admin(current_user)
    try:
        existing = _get_competition_row(db, competition_id)
        if not existing:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Competition not found")
        v = _validate_payload(db, payload, exclude_id=competition_id)
        db.execute_update(
            "UPDATE competitions SET Name = ?, Date = ?, [qual-Regional] = ?, [qual-National] = ?, [qual-JEM] = ?, [qual-EM] = ?, "
            "[qual-WM] = ?, [qual-Piste] = ?, Type = ?, PisteYear = ? WHERE id = ?",
            (
                v["name"],
                v["start"].isoformat(),
                1 if payload.qual_regional else 0,
                1 if payload.qual_national else 0,
                1 if payload.qual_jem else 0,
                1 if payload.qual_em else 0,
                1 if payload.qual_wm else 0,
                1 if payload.qual_piste else 0,
                v["type"],
                str(payload.pisteyear),
                competition_id,
            ),
        )
        results_renamed = 0
        if existing["name"] != v["name"]:
            results_renamed = db.execute_update("UPDATE compresults SET Competition = ? WHERE Competition = ?", (v["name"], existing["name"]))
            # v2 Top3 summaries also reference competitions by name
            for col in ("competition1", "competition2", "competition3"):
                db.execute_update(f"UPDATE pisterefcompresults SET {col} = ? WHERE {col} = ?", (v["name"], existing["name"]))
        logger.info(f"Updated competition {competition_id}; results renamed: {results_renamed}")
        updated = _get_competition_row(db, competition_id)
        updated["results_renamed"] = results_renamed
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error updating competition {competition_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Competition updated", "data": updated}


@router.delete("/competitions/{competition_id}")
async def delete_competition(
    competition_id: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Delete a competition (Admin only). Refused while results exist for it."""
    _require_admin(current_user)
    try:
        existing = _get_competition_row(db, competition_id)
        if not existing:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Competition not found")
        in_use = db.execute_query("SELECT COUNT(*) AS n FROM compresults WHERE Competition = ?", (existing["name"],))[0]["n"]
        if in_use:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail=f"Cannot delete '{existing['name']}': {in_use} result(s) are linked to it",
            )
        db.execute_update("DELETE FROM competitions WHERE id = ?", (competition_id,))
        logger.info(f"Deleted competition {competition_id} ({existing['name']})")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error deleting competition {competition_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Competition deleted", "data": {"id": competition_id}}


@router.get("/competition-results")
async def list_competition_results(
    competition_id: Optional[int] = None,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Results from the live `compresults` table, linked to competitions (by name) and athletes (by name)."""
    try:
        competitions = _load_competitions(db)
        comp_by_name = {(c["name"] or "").strip().lower(): c for c in competitions}
        athletes = db.execute_query("SELECT CAST(id AS NVARCHAR(36)) AS id, first_name, last_name FROM athletes")
        athlete_by_name = {((a["first_name"] or "").strip().lower(), (a["last_name"] or "").strip().lower()): a["id"].upper() for a in athletes}

        sql = (
            "SELECT id, first_name, last_name, Competition, Discipline, CategoryStart, PreFin, Points, Difficulty, AveragePoints, "
            "JEM, [JEM%], EM, [EM%], WM, [WM%], sex, timestamp, RegionalTeam, NationalTeam FROM compresults"
        )
        params = ()
        if competition_id is not None:
            comp = next((c for c in competitions if c["id"] == competition_id), None)
            if not comp:
                raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Competition not found")
            sql += " WHERE Competition = ?"
            params = (comp["name"],)
        sql += " ORDER BY Competition, Discipline, CategoryStart, TRY_CAST(Points AS FLOAT) DESC"
        rows = db.execute_query(sql, params if params else None)

        results = []
        for r in rows:
            comp = comp_by_name.get((r.get("competition") or "").strip().lower())
            first = (r.get("first_name") or "").strip()
            last = (r.get("last_name") or "").strip()
            jem_pct = _to_float(r.get("jem%"))
            em_pct = _to_float(r.get("em%"))
            wm_pct = _to_float(r.get("wm%"))
            results.append({
                "id": r.get("id"),
                "competition_id": comp["id"] if comp else None,
                "competition_name": r.get("competition"),
                "athlete_id": athlete_by_name.get((first.lower(), last.lower())),
                "athlete_name": f"{first} {last}".strip(),
                "first_name": first,
                "last_name": last,
                "discipline": r.get("discipline"),
                "kategorie": r.get("categorystart"),
                "prefin": r.get("prefin"),
                "points": _to_float(r.get("points")),
                "difficulty": _to_float(r.get("difficulty")),
                "average_points": _to_float(r.get("averagepoints")),
                "jem_pct": jem_pct,
                "em_pct": em_pct,
                "wm_pct": wm_pct,
                "jem": r.get("jem"),
                "em": r.get("em"),
                "wm": r.get("wm"),
                # first available limit percentage (JEM, then EM, then WM) – used for Top3 sorting
                "percentage_to_limit": next((p for p in (jem_pct, em_pct, wm_pct) if p is not None), 0.0),
                "sex": r.get("sex"),
                "timestamp": r.get("timestamp"),
                "regionalteam": r.get("regionalteam"),
                "nationalteam": r.get("nationalteam"),
            })
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error loading competition results: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "count": len(results), "data": results}


# ---------------------------------------------------------------------------
# Result entry (writes compresults; derived fields computed immediately)
# ---------------------------------------------------------------------------

RESULT_DISCIPLINES = ["1m", "3m", "platform", "1m synchro", "3m synchro", "platform synchro", "high diving", "high diving 20m", "high diving 27m"]
RESULT_CATEGORIES = ["Jugend D", "Jugend C", "Jugend B", "Jugend A", "Elite"]
RESULT_ROUNDS = ["Preliminary", "1/2 Finale", "Final", "FinalOnly"]
FROZEN_UNTIL_YEAR = 2026  # Piste years <= this are frozen (no recalculation), see docs/PISTE_V3_PLAN.md


class ResultPayload(BaseModel):
    athlete_id: str
    competition_id: int
    discipline: str
    category_start: str
    prefin: str = "FinalOnly"
    points: float
    difficulty: Optional[float] = None


def _validate_result_payload(db: DatabaseConnection, payload: ResultPayload) -> dict:
    disc = next((d for d in RESULT_DISCIPLINES if d.lower() == (payload.discipline or "").strip().lower()), None)
    if not disc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Discipline must be one of {', '.join(RESULT_DISCIPLINES)}")
    cat = next((c for c in RESULT_CATEGORIES if c.lower() == (payload.category_start or "").strip().lower()), None)
    if not cat:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Category must be one of {', '.join(RESULT_CATEGORIES)}")
    rnd = next((r for r in RESULT_ROUNDS if r.lower() == (payload.prefin or "").strip().lower()), None)
    if not rnd:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Round must be one of {', '.join(RESULT_ROUNDS)}")
    if payload.points is None or payload.points <= 0 or payload.points > 1000:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Points must be between 0 and 1000")
    comp = _get_competition_row(db, payload.competition_id)
    if not comp:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Competition not found")
    ath = db.execute_query(
        "SELECT CAST(id AS NVARCHAR(36)) AS id, first_name, last_name, sex FROM athletes WHERE id = ?", (payload.athlete_id.upper(),)
    )
    if not ath:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Athlete not found")
    return {"discipline": disc, "category": cat, "prefin": rnd, "competition": comp, "athlete": ath[0]}


def _result_row(db: DatabaseConnection, result_id: int) -> Optional[dict]:
    rows = db.execute_query("SELECT * FROM compresults WHERE id = ?", (result_id,))
    return rows[0] if rows else None


def _evaluate_and_persist(db: DatabaseConnection, result_id: int) -> dict:
    """Recompute all derived fields of one compresults row from the current reference data."""
    from app.services import competition_scoring as scoring  # local import keeps module load light

    row = _result_row(db, result_id)
    if not row:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Result not found")
    ctx = scoring.load_context(db)
    ev = scoring.evaluate_result(
        ctx,
        competition=row.get("competition"),
        first_name=row.get("first_name"),
        last_name=row.get("last_name"),
        discipline=row.get("discipline"),
        category_start=row.get("categorystart"),
        points=_to_float(row.get("points")),
        sex=row.get("sex"),
    )
    scoring.persist_result_evaluation(db, result_id, ev)
    return ev


def _result_pisteyear(db: DatabaseConnection, competition_name: str) -> Optional[int]:
    rows = db.execute_query("SELECT PisteYear FROM competitions WHERE Name = ?", (competition_name,))
    return _to_int(rows[0]["pisteyear"]) if rows else None


def _require_not_frozen(pisteyear: Optional[int]) -> None:
    if pisteyear is not None and pisteyear <= FROZEN_UNTIL_YEAR:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail=f"Piste year {pisteyear} is frozen – results of historic years cannot be changed in v3.",
        )


@router.post("/competition-results", status_code=status.HTTP_201_CREATED)
async def create_result(
    payload: ResultPayload,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Create a competition result (Admin only). Average points, limits (%), team flags and reference % are computed immediately."""
    _require_admin(current_user)
    try:
        v = _validate_result_payload(db, payload)
        _require_not_frozen(v["competition"]["pisteyear"])
        a = v["athlete"]
        dup = db.execute_query(
            "SELECT id FROM compresults WHERE first_name = ? AND last_name = ? AND Competition = ? AND Discipline = ? AND PreFin = ?",
            (a["first_name"], a["last_name"], v["competition"]["name"], v["discipline"], v["prefin"]),
        )
        if dup:
            raise HTTPException(status.HTTP_409_CONFLICT, detail="This result already exists (same athlete, competition, discipline and round)")
        is_identity = db.execute_query("SELECT COLUMNPROPERTY(OBJECT_ID('compresults'), 'id', 'IsIdentity') AS i")[0]["i"]
        cols = "first_name, last_name, Competition, Discipline, CategoryStart, PreFin, Points, Difficulty, sex"
        vals = [a["first_name"], a["last_name"], v["competition"]["name"], v["discipline"], v["category"], v["prefin"],
                str(payload.points), None if payload.difficulty is None else str(payload.difficulty), (a.get("sex") or "").lower()]
        if is_identity:
            db.execute_update(f"INSERT INTO compresults ({cols}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", tuple(vals))
            new_id = db.execute_query("SELECT MAX(id) AS m FROM compresults WHERE first_name = ? AND last_name = ? AND Competition = ?", (a["first_name"], a["last_name"], v["competition"]["name"]))[0]["m"]
        else:
            new_id = (db.execute_query("SELECT ISNULL(MAX(id), 0) AS m FROM compresults")[0]["m"] or 0) + 1
            db.execute_update(f"INSERT INTO compresults (id, {cols}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", tuple([new_id] + vals))
        ev = _evaluate_and_persist(db, new_id)
        logger.info(f"Created result {new_id}: {a['first_name']} {a['last_name']} {v['competition']['name']} {v['discipline']} {payload.points}")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error creating result: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Result created", "data": {"id": new_id, **ev}}


@router.put("/competition-results/{result_id}")
async def update_result(
    result_id: int,
    payload: ResultPayload,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Update a competition result (Admin only); derived fields are recomputed."""
    _require_admin(current_user)
    try:
        existing = _result_row(db, result_id)
        if not existing:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Result not found")
        _require_not_frozen(_result_pisteyear(db, existing.get("competition")))
        v = _validate_result_payload(db, payload)
        _require_not_frozen(v["competition"]["pisteyear"])
        a = v["athlete"]
        db.execute_update(
            "UPDATE compresults SET first_name = ?, last_name = ?, Competition = ?, Discipline = ?, CategoryStart = ?, PreFin = ?, Points = ?, Difficulty = ?, sex = ? WHERE id = ?",
            (a["first_name"], a["last_name"], v["competition"]["name"], v["discipline"], v["category"], v["prefin"],
             str(payload.points), None if payload.difficulty is None else str(payload.difficulty), (a.get("sex") or "").lower(), result_id),
        )
        ev = _evaluate_and_persist(db, result_id)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error updating result {result_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Result updated", "data": {"id": result_id, **ev}}


@router.delete("/competition-results/{result_id}")
async def delete_result(
    result_id: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Delete a competition result (Admin only, not for frozen years)."""
    _require_admin(current_user)
    try:
        existing = _result_row(db, result_id)
        if not existing:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Result not found")
        _require_not_frozen(_result_pisteyear(db, existing.get("competition")))
        db.execute_update("DELETE FROM compresults WHERE id = ?", (result_id,))
        logger.info(f"Deleted result {result_id} ({existing.get('first_name')} {existing.get('last_name')}, {existing.get('competition')})")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error deleting result {result_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Result deleted", "data": {"id": result_id}}


@router.post("/competition-results/recalculate/{year}")
async def recalculate_results(
    year: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Admin tool: recompute the derived fields of all results of a Piste year (after limit/reference changes). Frozen years refused."""
    _require_admin(current_user)
    _require_not_frozen(year)
    try:
        from app.services import competition_scoring as scoring

        ctx = scoring.load_context(db)
        rows = db.execute_query(
            "SELECT r.id, r.first_name, r.last_name, r.Competition, r.Discipline, r.CategoryStart, r.Points, r.sex FROM compresults r "
            "JOIN competitions c ON c.Name = r.Competition WHERE c.PisteYear = ?",
            (str(year),),
        )
        ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        for r in rows:
            ev = scoring.evaluate_result(
                ctx, competition=r["competition"], first_name=r["first_name"], last_name=r["last_name"],
                discipline=r["discipline"], category_start=r["categorystart"], points=_to_float(r["points"]), sex=r["sex"],
            )
            scoring.persist_result_evaluation(db, r["id"], ev, ts)
        logger.info(f"Recalculated {len(rows)} results for Piste year {year}")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error recalculating results {year}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Results recalculated", "data": {"year": year, "results": len(rows)}}


@router.get("/competition-results/options")
async def result_options(current_user: dict = Depends(get_current_user)):
    """Allowed values for the result form."""
    return {"status": "success", "data": {"disciplines": RESULT_DISCIPLINES, "categories": RESULT_CATEGORIES, "rounds": RESULT_ROUNDS, "frozen_until_year": FROZEN_UNTIL_YEAR}}
