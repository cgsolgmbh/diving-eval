"""Competitions API Routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from app.auth.entra_id import get_current_user
from app.db.connection import get_db, DatabaseConnection
from app.db.queries import CompetitionQueries

router = APIRouter()

# Mock data for local testing
MOCK_COMPETITIONS = [
    {
        "id": 1,
        "name": "Swiss National Championship",
        "year": 2026,
        "pisteyear": 2026,
        "location": "Zurich",
        "start_date": "2026-06-15",
        "counts_for_piste": True,
    },
    {
        "id": 2,
        "name": "Regional Championships East",
        "year": 2026,
        "pisteyear": 2026,
        "location": "St. Gallen",
        "start_date": "2026-05-20",
        "counts_for_piste": True,
    },
    {
        "id": 3,
        "name": "Youth Cup Finals",
        "year": 2026,
        "pisteyear": 2027,
        "location": "Bern",
        "start_date": "2026-12-10",
        "counts_for_piste": True,
    },
    {
        "id": 4,
        "name": "Winter Invitational",
        "year": 2026,
        "pisteyear": 2027,
        "location": "Basel",
        "start_date": "2026-02-28",
        "counts_for_piste": False,
    },
]

MOCK_COMPETITION_RESULTS = [
    {"id": 1, "athlete_id": 1, "competition_id": 1, "athlete_name": "Alice Müller", "raw_result": 85, "points": 425, "percentage_to_limit": 95.0},
    {"id": 2, "athlete_id": 1, "competition_id": 2, "athlete_name": "Alice Müller", "raw_result": 92, "points": 465, "percentage_to_limit": 104.0},
    {"id": 3, "athlete_id": 1, "competition_id": 3, "athlete_name": "Alice Müller", "raw_result": 78, "points": 390, "percentage_to_limit": 87.0},
    {"id": 4, "athlete_id": 2, "competition_id": 1, "athlete_name": "Bob Schmidt", "raw_result": 88, "points": 445, "percentage_to_limit": 85.0},
    {"id": 5, "athlete_id": 2, "competition_id": 2, "athlete_name": "Bob Schmidt", "raw_result": 90, "points": 455, "percentage_to_limit": 87.0},
    {"id": 6, "athlete_id": 2, "competition_id": 3, "athlete_name": "Bob Schmidt", "raw_result": 76, "points": 380, "percentage_to_limit": 73.0},
    {"id": 7, "athlete_id": 3, "competition_id": 1, "athlete_name": "Celia Keller", "raw_result": 82, "points": 410, "percentage_to_limit": 92.0},
    {"id": 8, "athlete_id": 3, "competition_id": 2, "athlete_name": "Celia Keller", "raw_result": 88, "points": 445, "percentage_to_limit": 99.5},
]


@router.get("/competitions")
async def list_competitions(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """List all competitions."""
    # Always return mock data for now (DB issues)
    competitions = MOCK_COMPETITIONS

    return {
        "status": "success",
        "count": len(competitions),
        "data": competitions,
    }


@router.get("/competitions/{competition_id}")
async def get_competition(
    competition_id: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Get a single competition by ID."""
    try:
        # Try DB first
        try:
            competition = CompetitionQueries.get_competition(db, competition_id)
        except:
            competition = next((c for c in MOCK_COMPETITIONS if c["id"] == competition_id), None)

        if not competition:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Competition {competition_id} not found"
            )

        return {
            "status": "success",
            "data": competition,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.get("/competition-results")
async def list_competition_results(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """List all competition results."""
    results = MOCK_COMPETITION_RESULTS

    return {
        "status": "success",
        "count": len(results),
        "data": results,
    }


@router.post("/competitions")
async def create_competition(
    competition_data: dict,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Create a new competition (Admin/Federation only)."""
    # TODO: Check role
    # TODO: Validate data
    # TODO: Insert into database

    return {
        "status": "success",
        "message": "Competition created",
        "data": competition_data,
    }
