"""Judges API Routes – people with role "Judge" plus judge-specific data and evaluations."""

import logging
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.auth.entra_id import get_current_user
from app.db.connection import get_db, DatabaseConnection
from app.api.routes.athletes import _require_admin
from app.api.routes.people import (
    JudgeFields,
    _load_all_people,
    _find_person,
    _require_people_tables,
    _upsert_judge,
    _parse_date,
    _iso,
)

logger = logging.getLogger(__name__)
router = APIRouter()


# Evaluation result: passed when the % achieved reaches this threshold (preliminary rule, 2026-12-21;
# may differ per competition / level – to be clarified by the product owner).
EVALUATION_PASS_PERCENT = 91.0


class EvaluationCreate(BaseModel):
    evaluation_date: str          # ISO yyyy-mm-dd
    competition: Optional[str] = None
    competition_id: Optional[int] = None
    percent: Optional[float] = None
    passed: Optional[bool] = None
    notes: Optional[str] = None


def _require_judge(db: DatabaseConnection, person_id: str) -> dict:
    _require_people_tables(db)
    person = _find_person(db, person_id)
    if not person:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Person nicht gefunden")
    if "Judge" not in (person.get("roles") or []):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Diese Person hat nicht die Rolle Judge")
    return person


def _load_evaluations(db: DatabaseConnection, person_id: str) -> list:
    rows = db.execute_query(
        "SELECT id, evaluation_date, competition, competition_id, percent_achieved AS [percent], passed, notes, created_at "
        "FROM judge_evaluations WHERE person_id = ? ORDER BY evaluation_date DESC, id DESC",
        (person_id,),
    )
    out = []
    for r in rows:
        pct = r.get("percent")
        out.append({
            "id": r["id"],
            "evaluation_date": _iso(r.get("evaluation_date")),
            "competition": r.get("competition"),
            "competition_id": r.get("competition_id"),
            "percent": float(pct) if pct is not None else None,
            "passed": None if r.get("passed") is None else bool(r.get("passed")),
            "notes": r.get("notes"),
            "created_at": _iso(r.get("created_at")),
        })
    return out


@router.get("/judges/options")
async def judge_options(current_user: dict = Depends(get_current_user)):
    """Diploma levels (multi-select) and the evaluation pass threshold."""
    from app.api.routes.people import JUDGE_LEVELS
    return {"status": "success", "data": {"levels": JUDGE_LEVELS, "pass_percent": EVALUATION_PASS_PERCENT}}


@router.get("/judges")
async def list_judges(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """All people with role Judge, including level/status/last course and evaluation summary."""
    try:
        judges = [p for p in _load_all_people(db) if "Judge" in (p.get("roles") or [])]
    except Exception as e:
        logger.error(f"DB error loading judges: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "count": len(judges), "data": judges}


@router.get("/judges/{person_id}")
async def get_judge(
    person_id: str,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    try:
        judge = _require_judge(db, person_id)
        judge["evaluations"] = _load_evaluations(db, person_id)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "data": judge}


@router.put("/judges/{person_id}")
async def update_judge(
    person_id: str,
    fields: JudgeFields,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Update judge level / status / last course date (Admin only)."""
    _require_admin(current_user)
    try:
        _require_judge(db, person_id)
        _upsert_judge(db, person_id, fields)
        judge = _find_person(db, person_id)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error updating judge {person_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Judge updated", "data": judge}


@router.get("/judges/{person_id}/evaluations")
async def list_evaluations(
    person_id: str,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    try:
        _require_judge(db, person_id)
        data = _load_evaluations(db, person_id)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "count": len(data), "data": data}


@router.post("/judges/{person_id}/evaluations", status_code=status.HTTP_201_CREATED)
async def add_evaluation(
    person_id: str,
    payload: EvaluationCreate,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Record an evaluation (date, competition, % achieved). Admin only."""
    _require_admin(current_user)
    try:
        _require_judge(db, person_id)
        eval_date = _parse_date(payload.evaluation_date, "Datum", required=True)
        if payload.percent is not None and not (0 <= payload.percent <= 100):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Prozent muss zwischen 0 und 100 liegen")
        # competition: free text; if it matches an existing competition (or an id is given) link it
        comp_name = (payload.competition or "").strip() or None
        comp_id = payload.competition_id
        if comp_id is not None:
            row = db.execute_query("SELECT Name FROM competitions WHERE id = ?", (comp_id,))
            if row:
                comp_name = comp_name or row[0]["name"]
            else:
                comp_id = None
        elif comp_name:
            row = db.execute_query("SELECT id FROM competitions WHERE LOWER(Name) = LOWER(?)", (comp_name,))
            comp_id = row[0]["id"] if row else None
        passed = payload.passed
        if passed is None and payload.percent is not None:
            passed = payload.percent >= EVALUATION_PASS_PERCENT
        db.execute_update(
            "INSERT INTO judge_evaluations (person_id, evaluation_date, competition, competition_id, percent_achieved, passed, notes) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                person_id,
                eval_date.isoformat(),
                comp_name,
                comp_id,
                payload.percent,
                None if passed is None else (1 if passed else 0),
                (payload.notes or "").strip() or None,
            ),
        )
        data = _load_evaluations(db, person_id)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error adding evaluation for {person_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Evaluation added", "data": data}


@router.delete("/judges/{person_id}/evaluations/{evaluation_id}")
async def delete_evaluation(
    person_id: str,
    evaluation_id: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    _require_admin(current_user)
    try:
        _require_judge(db, person_id)
        n = db.execute_update("DELETE FROM judge_evaluations WHERE id = ? AND person_id = ?", (evaluation_id, person_id))
        if not n:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Evaluation nicht gefunden")
        data = _load_evaluations(db, person_id)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error deleting evaluation {evaluation_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Evaluation deleted", "data": data}
