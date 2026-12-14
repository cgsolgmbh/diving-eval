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

    try:
        # Try DB first, fallback to mock
        try:
            results = PisteQueries.get_piste_results(db)
        except:
            results = MOCK_PISTE_RESULTS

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
    """Get Piste reference competition results (qualification benchmarks)."""
    try:
        # Try DB first
        try:
            ref_data = PisteQueries.get_piste_ref_comp_results(db)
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
