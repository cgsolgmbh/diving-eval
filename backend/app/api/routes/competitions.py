"""Competitions API Routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from app.auth.entra_id import get_current_user
from app.db.connection import get_db, DatabaseConnection
from app.db.queries import CompetitionQueries

router = APIRouter()


@router.get("/competitions")
async def list_competitions(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """List all competitions."""
    try:
        competitions = CompetitionQueries.get_all_competitions(db)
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
        competition = CompetitionQueries.get_competition(db, competition_id)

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
