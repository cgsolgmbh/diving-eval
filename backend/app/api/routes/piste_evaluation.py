"""Piste – competition evaluation per athlete & Piste year (Top 3, competition points, development, quality)."""

import logging
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth.entra_id import get_current_user
from app.db.connection import get_db, DatabaseConnection
from app.services import competition_scoring as scoring

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/piste/competition-evaluation")
async def competition_evaluation(
    year: int = Query(..., ge=2000, le=2100),
    top3_by: str = Query(scoring.TOP3_BY, pattern="^(ref_pct|points)$"),
    quality_method: str = Query(scoring.QUALITY_METHOD, pattern="^(per_result|top_discipline)$"),
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Per athlete: eligible results of the Piste year, Top 3 by reference %, refaverage -> competition points (max 30),
    development vs. previous seasons -> points (max 6), quality -> points (max 5). Computed live, nothing stored."""
    try:
        from app.services import piste_years
        frozen = piste_years.is_frozen(db, year)
        if frozen:
            rows = piste_years.top3_snapshot(db, year)
        else:
            ctx = scoring.load_context(db)
            results = scoring._load_results(db)
            rows = scoring.evaluate_year(ctx, results, year, top3_by, quality_method)
    except Exception as e:
        logger.error(f"Competition evaluation {year} failed: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Evaluation error: {e}")
    return {
        "status": "success",
        "year": year,
        "count": len(rows),
        "source": "snapshot" if frozen else "live",
        "frozen": frozen,
        "settings": {
            "top3_by": top3_by,
            "quality_method": quality_method,
            "development_window_seasons": scoring.DEVELOPMENT_MAX_SEASONS,
            "require_qual_piste": scoring.REQUIRE_QUAL_PISTE,
        },
        "data": rows,
    }


@router.get("/piste/competition-evaluation/years")
async def competition_evaluation_years(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    try:
        rows = db.execute_query("SELECT DISTINCT PisteYear FROM competitions WHERE PisteYear IS NOT NULL")
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    years = set()
    for r in rows:
        try:
            years.add(int(str(r["pisteyear"]).strip()))
        except ValueError:
            pass
    years.add(date.today().year)
    return {"status": "success", "data": sorted(years, reverse=True)}
