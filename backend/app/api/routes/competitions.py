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
        "name": "Swiss National Championships",
        "year": 2026,
        "location": "Zurich",
        "start_date": "2026-06-15",
    },
    {
        "id": 2,
        "name": "Regional Championships East",
        "year": 2026,
        "location": "St. Gallen",
        "start_date": "2026-05-20",
    },
    {
        "id": 3,
        "name": "Youth Cup Finals",
        "year": 2026,
        "location": "Bern",
        "start_date": "2026-07-10",
    },
]


@router.get("/competitions")
async def list_competitions(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """List all competitions."""
    try:
        # Try DB first, fallback to mock
        try:
            competitions = CompetitionQueries.get_all_competitions(db)
        except:
            competitions = MOCK_COMPETITIONS

        return {
            "status": "success",
            "count": len(competitions),
            "data": competitions,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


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
