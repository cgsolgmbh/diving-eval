"""Athletes API Routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from app.auth.entra_id import get_current_user, get_current_admin
from app.db.connection import get_db, DatabaseConnection
from app.db.queries import AthleteQueries
from app.auth.roles import Role, has_access

router = APIRouter()


@router.get("/athletes")
async def list_athletes(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """
    List all athletes (filtered by role).

    - Admin/Federation: See all athletes
    - Club: See own club's athletes
    - Athlete: See own profile only
    """
    user_role = current_user.get("role")
    email = current_user.get("email")

    # Check if user has read access to athletes
    if not has_access("ATHLETES", Role(user_role), "read"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No access to athletes"
        )

    try:
        # For now, return all athletes (TODO: filter by club)
        athletes = AthleteQueries.get_all_athletes(db)
        return {
            "status": "success",
            "count": len(athletes),
            "data": athletes,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.get("/athletes/{athlete_id}")
async def get_athlete(
    athlete_id: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Get a single athlete by ID."""
    try:
        athlete = AthleteQueries.get_athlete(db, athlete_id)

        if not athlete:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Athlete {athlete_id} not found"
            )

        return {
            "status": "success",
            "data": athlete,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.post("/athletes")
async def create_athlete(
    athlete_data: dict,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """
    Create a new athlete.

    Only Admin/Federation/Club can create.
    """
    user_role = current_user.get("role")

    # Check if user can write to athletes
    if not has_access("ATHLETES", Role(user_role), "write"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No permission to create athletes"
        )

    try:
        # TODO: Validate athlete_data
        # TODO: Insert into database

        return {
            "status": "success",
            "message": "Athlete created",
            "data": athlete_data,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.put("/athletes/{athlete_id}")
async def update_athlete(
    athlete_id: int,
    athlete_data: dict,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Update an athlete."""
    user_role = current_user.get("role")

    if not has_access("ATHLETES", Role(user_role), "write"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No permission to update athletes"
        )

    try:
        # TODO: Validate athlete exists
        # TODO: Update in database

        return {
            "status": "success",
            "message": "Athlete updated",
            "data": athlete_data,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )
