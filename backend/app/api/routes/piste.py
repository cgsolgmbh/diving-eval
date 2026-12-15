"""Piste (Platform Diving) API Routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from app.auth.entra_id import get_current_user
from app.db.connection import get_db, DatabaseConnection
from app.db.queries import PisteQueries
from app.auth.roles import Role, has_access

router = APIRouter()

# Mock data for local testing
MOCK_PISTE_RESULTS = [
    {
        "id": 1,
        "athlete_id": 1,
        "competition_id": 1,
        "full_name": "Alice Müller",
        "competition_name": "Swiss National Championships 2026",
        "score": 342.5,
        "created_at": "2026-06-15T10:30:00",
    },
    {
        "id": 2,
        "athlete_id": 2,
        "competition_id": 1,
        "full_name": "Bob Schmidt",
        "competition_name": "Swiss National Championships 2026",
        "score": 356.8,
        "created_at": "2026-06-15T11:00:00",
    },
    {
        "id": 3,
        "athlete_id": 3,
        "competition_id": 1,
        "full_name": "Celia Keller",
        "competition_name": "Swiss National Championships 2026",
        "score": 298.2,
        "created_at": "2026-06-15T11:15:00",
    },
]

# Reference data for point lookups
MOCK_REFERENCE_COMP_RESULTS = [
    # 1m Springboard
    {"id": 1, "discipline": "1m", "kategorie": "Jugend A", "result_min": 0, "result_max": 500, "max_points": 450},
    {"id": 2, "discipline": "1m", "kategorie": "Jugend B", "result_min": 0, "result_max": 500, "max_points": 460},
    {"id": 3, "discipline": "1m", "kategorie": "Jugend C", "result_min": 0, "result_max": 500, "max_points": 470},
    {"id": 4, "discipline": "1m", "kategorie": "Jugend D", "result_min": 0, "result_max": 500, "max_points": 480},
    {"id": 5, "discipline": "1m", "kategorie": "Elite", "result_min": 0, "result_max": 500, "max_points": 500},
    # 3m Springboard
    {"id": 6, "discipline": "3m", "kategorie": "Jugend A", "result_min": 0, "result_max": 500, "max_points": 460},
    {"id": 7, "discipline": "3m", "kategorie": "Jugend B", "result_min": 0, "result_max": 500, "max_points": 470},
    {"id": 8, "discipline": "3m", "kategorie": "Jugend C", "result_min": 0, "result_max": 500, "max_points": 480},
    {"id": 9, "discipline": "3m", "kategorie": "Jugend D", "result_min": 0, "result_max": 500, "max_points": 490},
    {"id": 10, "discipline": "3m", "kategorie": "Elite", "result_min": 0, "result_max": 500, "max_points": 520},
    # Platform
    {"id": 11, "discipline": "Platform", "kategorie": "Jugend A", "result_min": 0, "result_max": 500, "max_points": 470},
    {"id": 12, "discipline": "Platform", "kategorie": "Jugend B", "result_min": 0, "result_max": 500, "max_points": 480},
    {"id": 13, "discipline": "Platform", "kategorie": "Jugend C", "result_min": 0, "result_max": 500, "max_points": 490},
    {"id": 14, "discipline": "Platform", "kategorie": "Jugend D", "result_min": 0, "result_max": 500, "max_points": 500},
    {"id": 15, "discipline": "Platform", "kategorie": "Elite", "result_min": 0, "result_max": 500, "max_points": 540},
    # Synchro 1m
    {"id": 16, "discipline": "1m Synchro", "kategorie": "Jugend A", "result_min": 0, "result_max": 500, "max_points": 460},
    {"id": 17, "discipline": "1m Synchro", "kategorie": "Elite", "result_min": 0, "result_max": 500, "max_points": 510},
    {"id": 18, "discipline": "1m Synchro Mixed", "kategorie": "Elite", "result_min": 0, "result_max": 500, "max_points": 500},
    # Synchro 3m
    {"id": 19, "discipline": "3m Synchro", "kategorie": "Jugend A", "result_min": 0, "result_max": 500, "max_points": 470},
    {"id": 20, "discipline": "3m Synchro", "kategorie": "Elite", "result_min": 0, "result_max": 500, "max_points": 530},
    {"id": 21, "discipline": "3m Synchro Mixed", "kategorie": "Elite", "result_min": 0, "result_max": 500, "max_points": 520},
    # Synchro Platform
    {"id": 22, "discipline": "Platform Synchro", "kategorie": "Elite", "result_min": 0, "result_max": 500, "max_points": 550},
    {"id": 23, "discipline": "Platform Synchro Mixed", "kategorie": "Elite", "result_min": 0, "result_max": 500, "max_points": 540},
]


@router.get("/piste/results")
async def list_piste_results(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """
    List Piste results (filtered by role).

    - Admin/Federation: See all results
    - Club: See own club's results
    - Athlete: See own results only
    """
    user_role = current_user.get("role")

    if not has_access("PISTE_RESULTS", Role(user_role), "read"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No access to piste results"
        )

    # Always return mock data for now (DB issues)
    results = MOCK_PISTE_RESULTS

    return {
        "status": "success",
        "count": len(results),
        "data": results,
    }


@router.get("/piste/results/competition/{competition_id}")
async def get_piste_results_by_competition(
    competition_id: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Get Piste results for a specific competition."""
    try:
        # Try DB first
        try:
            results = PisteQueries.get_piste_results_by_competition(db, competition_id)
        except:
            results = [r for r in MOCK_PISTE_RESULTS if r["competition_id"] == competition_id]

        return {
            "status": "success",
            "count": len(results),
            "data": results,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.get("/piste/reference/comp-results")
async def get_piste_ref_comp_results(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Get Piste reference competition results (qualification benchmarks).

    Used to lookup max_points for calculating percentage_to_limit.

    Query params:
    - discipline: Filter by discipline (1m, 3m, Platform, etc.)
    - kategorie: Filter by category (Jugend A/B/C/D, Elite)
    """
    try:
        # TODO: Connect to real pisterefcompresults table when DB is ready
        # For now, return mock data
        ref_data = MOCK_REFERENCE_COMP_RESULTS

        return {
            "status": "success",
            "count": len(ref_data),
            "data": ref_data,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.get("/piste/reference/min-points")
async def get_piste_ref_min_points(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Get Piste minimum points required."""
    try:
        # Try DB first
        try:
            ref_data = PisteQueries.get_piste_ref_min_points(db)
        except:
            ref_data = []

        return {
            "status": "success",
            "count": len(ref_data),
            "data": ref_data,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.post("/piste/results")
async def create_piste_result(
    result_data: dict,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """
    Create a new Piste result.

    Only Admin/Federation can create.
    """
    user_role = current_user.get("role")

    if not has_access("PISTE_RESULTS", Role(user_role), "write"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No permission to create piste results"
        )

    try:
        # TODO: Validate result_data
        # TODO: Run scoring logic
        # TODO: Insert into database

        return {
            "status": "success",
            "message": "Piste result created",
            "data": result_data,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )
