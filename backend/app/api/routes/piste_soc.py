"""Piste – additional inputs (training questionnaire, environment, Mirwald, flags) and SOC total / Talent Card."""

import logging
from datetime import date
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from app.auth.entra_id import get_current_user
from app.db.connection import get_db, DatabaseConnection
from app.api.routes.athletes import _require_admin, _load_age_categories, _category_for_vintage
from app.api.routes.piste import NEW_AVERAGE_RULE_FROM_YEAR, JUNIOR_CATEGORIES, _athletes_map
from app.services import soc as soc_service
from app.services import competition_scoring as scoring

logger = logging.getLogger(__name__)
router = APIRouter()

QUESTIONNAIRE = [
    {"key": "q1", "label": "Q1 (resilience)", "group": "resilience"},
    {"key": "q2", "label": "Q2", "group": "trainingperf"},
    {"key": "q3", "label": "Q3", "group": "trainingperf"},
    {"key": "q4", "label": "Q4", "group": "trainingperf"},
    {"key": "q5", "label": "Q5", "group": "trainingperf"},
    {"key": "q6", "label": "Q6 (resilience)", "group": "resilience"},
    {"key": "q7", "label": "Q7", "group": "trainingperf"},
    {"key": "q8", "label": "Q8", "group": "trainingperf"},
    {"key": "q9", "label": "Q9", "group": "trainingperf"},
    {"key": "q10", "label": "Q10", "group": "trainingperf"},
]


class InputsPayload(BaseModel):
    q1: Optional[float] = None
    q2: Optional[float] = None
    q3: Optional[float] = None
    q4: Optional[float] = None
    q5: Optional[float] = None
    q6: Optional[float] = None
    q7: Optional[float] = None
    q8: Optional[float] = None
    q9: Optional[float] = None
    q10: Optional[float] = None
    trainingtime: Optional[float] = None     # hours per week
    trainingsince: Optional[int] = None      # year the athlete started training
    environment: Optional[int] = None        # 0..2
    mirwald: Optional[int] = None            # 1..3
    injured: Optional[bool] = None
    foreign: Optional[bool] = None
    withdrawn: Optional[bool] = None


def _require_not_frozen(year: int) -> None:
    if year < NEW_AVERAGE_RULE_FROM_YEAR:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Piste year {year} is frozen – inputs of historic years cannot be changed in v3.")


@router.get("/piste/inputs/config")
async def inputs_config(current_user: dict = Depends(get_current_user)):
    return {
        "status": "success",
        "data": {
            "questionnaire": QUESTIONNAIRE,
            "item_min": 0, "item_max": 2, "item_step": 0.5,
            "environment": [0, 1, 2],
            "mirwald": [1, 2, 3],
            "frozen_until_year": NEW_AVERAGE_RULE_FROM_YEAR - 1,
        },
    }


@router.get("/piste/inputs")
async def list_inputs(
    year: int = Query(..., ge=2000, le=2100),
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """All junior athletes of the year with their questionnaire / environment / Mirwald / flag values."""
    try:
        athletes = _athletes_map(db)
        cats = _load_age_categories(db)
        inputs = soc_service.load_inputs(db, year)
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    rows = []
    for a in athletes.values():
        category = _category_for_vintage(a["vintage"], year, cats) if a["vintage"] else None
        if category not in JUNIOR_CATEGORIES:
            continue
        key = (scoring._norm(a["first_name"]), scoring._norm(a["last_name"]))
        inp = inputs.get(key) or {"q": {f"q{i}": None for i in range(1, 11)}, "trainingtime": None, "trainingsince": None,
                                  "environment": None, "mirwald": None, "injured": False, "foreign": False, "withdrawn": False}
        rows.append({
            "athlete_id": a["id"], "first_name": a["first_name"], "last_name": a["last_name"], "club": a["club"],
            "sex": "M" if a["sex"] == "male" else "F", "age": year - a["vintage"], "category": category,
            **{k: inp["q"][k] for k in inp["q"]},
            "trainingtime": inp["trainingtime"], "trainingsince": inp["trainingsince"],
            "environment": inp["environment"], "mirwald": inp["mirwald"],
            "injured": inp["injured"], "foreign": inp["foreign"], "withdrawn": inp["withdrawn"],
            "has_data": key in inputs,
        })
    rows.sort(key=lambda r: ((r["last_name"] or "").lower(), (r["first_name"] or "").lower()))
    return {"status": "success", "year": year, "count": len(rows), "data": rows}


@router.put("/piste/inputs/{athlete_id}/{year}")
async def save_inputs(
    athlete_id: str,
    year: int,
    payload: InputsPayload,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Save inputs for one athlete & year (Admin only). Only fields present in the body are changed."""
    _require_admin(current_user)
    _require_not_frozen(year)
    athlete = _athletes_map(db).get(athlete_id.upper())
    if not athlete:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Athlete not found")
    data = payload.model_dump(exclude_unset=True)
    for k in [f"q{i}" for i in range(1, 11)]:
        if k in data and data[k] is not None and not (0 <= data[k] <= 2):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"{k} must be between 0 and 2")
    if "environment" in data and data["environment"] is not None and data["environment"] not in (0, 1, 2):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Environment must be 0, 1 or 2")
    if "mirwald" in data and data["mirwald"] is not None and data["mirwald"] not in (1, 2, 3):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Mirwald stage must be 1, 2 or 3")
    if "trainingtime" in data and data["trainingtime"] is not None and not (0 <= data["trainingtime"] <= 60):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Training hours must be between 0 and 60")
    if "trainingsince" in data and data["trainingsince"] is not None and not (1990 <= data["trainingsince"] <= year):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Training since must be a year between 1990 and {year}")
    try:
        birth = db.execute_query("SELECT birthdate FROM athletes WHERE id = ?", (athlete["id"],))
        athlete["birthdate"] = birth[0]["birthdate"].isoformat() if birth and hasattr(birth[0]["birthdate"], "isoformat") else None
        soc_service.save_inputs(db, athlete, year, data)
        logger.info(f"Saved piste inputs {year} for {athlete['first_name']} {athlete['last_name']}: {list(data.keys())}")
        row = next((r for r in soc_service.compute_soc(db, year) if r["athlete_id"] == athlete["id"]), None)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error saving inputs: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Inputs saved", "data": row}


@router.get("/piste/soc")
async def soc(
    year: int = Query(..., ge=2000, le=2100),
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """SOC total and Talent Card per junior athlete for a Piste year – computed live from all inputs."""
    try:
        rows = soc_service.compute_soc(db, year)
    except Exception as e:
        logger.error(f"SOC computation {year} failed: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Computation error: {e}")
    return {"status": "success", "year": year, "count": len(rows), "fields": list(soc_service.SOC_FIELDS), "data": rows}


@router.post("/piste/soc/{year}/publish")
async def publish_soc(
    year: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Admin: write the live SOC values into the v2 table socadditionalvalues (keeps the old tool's views in sync)."""
    _require_admin(current_user)
    _require_not_frozen(year)
    try:
        rows = soc_service.compute_soc(db, year)
        written = soc_service.publish_soc(db, year, rows)
        logger.info(f"Published SOC {year}: {written} athletes")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"SOC publish {year} failed: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "SOC published", "data": {"year": year, "athletes": written}}
