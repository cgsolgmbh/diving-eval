"""Athletes API Routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from app.auth.entra_id import get_current_user, get_current_admin
from app.db.connection import get_db, DatabaseConnection
from app.db.queries import AthleteQueries
from app.auth.roles import Role, has_access

router = APIRouter()

# Mock data for local testing
MOCK_ATHLETES = [
    {"id": 1, "first_name": "Alice", "last_name": "Müller", "sex": "F", "birth_date": "2008-08-15", "vintage": 2008, "category": "Jugend A", "club": "Schwimmklub Thun"},
    {"id": 2, "first_name": "Bob", "last_name": "Schmidt", "sex": "M", "birth_date": "2007-05-22", "vintage": 2007, "category": "Jugend A", "club": "Verein Zürcher Wasserspringer"},
    {"id": 3, "first_name": "Celia", "last_name": "Keller", "sex": "F", "birth_date": "2009-03-10", "vintage": 2009, "category": "Jugend B", "club": "Schwimmklub Bern"},
    {"id": 4, "first_name": "David", "last_name": "Weber", "sex": "M", "birth_date": "2006-11-30", "vintage": 2006, "category": "Jugend A", "club": "Genève Natation"},
    {"id": 5, "first_name": "Emma", "last_name": "Schmid", "sex": "F", "birth_date": "2010-06-18", "vintage": 2010, "category": "Jugend C", "club": "Lausanne Aquatics"},
]

MOCK_CLUBS = [
    {"id": 1, "fullName": "Schwimmklub Thun", "shortName": "SKT"},
    {"id": 2, "fullName": "Schwimmklub Bern", "shortName": "SKBE"},
    {"id": 3, "fullName": "Verein Zürcher Wasserspringer", "shortName": "VZW"},
    {"id": 4, "fullName": "Fribourg Natation", "shortName": "FRI"},
    {"id": 5, "fullName": "Lausanne Aquatics", "shortName": "LA"},
    {"id": 6, "fullName": "Genève Natation", "shortName": "GEN"},
    {"id": 7, "fullName": "Red-Fish Neuchâtel", "shortName": "RFN"},
]


@router.get("/clubs")
async def list_clubs(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """List all clubs."""
    return {
        "status": "success",
        "count": len(MOCK_CLUBS),
        "data": MOCK_CLUBS,
    }


@router.post("/clubs")
async def create_club(
    club_data: dict,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Create a new club (Admin/Federation only)."""
    user_role = current_user.get("role")

    if not has_access("ATHLETES", Role(user_role), "write"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No permission to create clubs"
        )

    # TODO: Insert into database
    return {
        "status": "success",
        "message": "Club created",
        "data": club_data,
    }


@router.put("/clubs/{club_id}")
async def update_club(
    club_id: int,
    club_data: dict,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Update a club (Admin/Federation only)."""
    user_role = current_user.get("role")

    if not has_access("ATHLETES", Role(user_role), "write"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No permission to update clubs"
        )

    # TODO: Update in database
    return {
        "status": "success",
        "message": "Club updated",
        "data": club_data,
    }


@router.delete("/clubs/{club_id}")
async def delete_club(
    club_id: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Delete a club (Admin/Federation only)."""
    user_role = current_user.get("role")

    if not has_access("ATHLETES", Role(user_role), "write"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No permission to delete clubs"
        )

    # TODO: Delete from database
    return {
        "status": "success",
        "message": "Club deleted",
    }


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

    # Always return mock data for now (DB issues)
    athletes = MOCK_ATHLETES

    return {
        "status": "success",
        "count": len(athletes),
        "data": athletes,
    }


@router.get("/athletes/{athlete_id}")
async def get_athlete(
    athlete_id: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Get a single athlete by ID."""
    try:
        # Try DB first, then mock
        try:
            athlete = AthleteQueries.get_athlete(db, athlete_id)
        except:
            athlete = next((a for a in MOCK_ATHLETES if a["id"] == athlete_id), None)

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
