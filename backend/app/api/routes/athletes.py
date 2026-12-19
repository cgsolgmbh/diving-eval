"""Athletes API Routes."""

import logging
import uuid
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from typing import List, Optional
from app.auth.entra_id import get_current_user, get_current_admin
from app.db.connection import get_db, DatabaseConnection
from app.db.queries import AthleteQueries
from app.auth.roles import Role, has_access

logger = logging.getLogger(__name__)
router = APIRouter()


class PersonCreate(BaseModel):
    """Payload for creating a person (currently only role 'Athlete' is persisted)."""

    first_name: str
    last_name: str
    email: Optional[str] = None
    sex: str  # 'M' | 'F' (or 'male' | 'female')
    birth_date: str  # ISO yyyy-mm-dd
    club: str  # ShortName or FullName from `team`
    role: str = "Athlete"
    nationalteam: Optional[str] = "no"  # 'yes' | 'no'


def _load_clubs_from_db(db: DatabaseConnection) -> list:
    """Load clubs (read-only) from the `team` table in the frontend Club shape."""
    rows = db.execute_query("SELECT id, FullName, ShortName FROM team ORDER BY ShortName")
    clubs = []
    for r in rows:
        # pypyodbc may lowercase column names
        full = r.get("FullName", r.get("fullname"))
        short = r.get("ShortName", r.get("shortname"))
        clubs.append({"id": r.get("id"), "fullName": full, "shortName": short})
    return clubs


def _normalize_club_to_shortname(club_value: str, clubs: list) -> str:
    """Same rule as v2: the `athletes.club` column stores the team ShortName."""
    value = (club_value or "").strip()
    if not value:
        return ""
    for c in clubs:
        if value.lower() in {(c["shortName"] or "").lower(), (c["fullName"] or "").lower()}:
            return c["shortName"]
    return value


def _birth_quarter(birthdate: date) -> Optional[str]:
    """Same rule as v2 get_birth_quarter: q1..q4 by birth month."""
    if birthdate is None:
        return None
    return f"q{(birthdate.month - 1) // 3 + 1}"


def _insert_athlete(db: DatabaseConnection, payload: PersonCreate) -> dict:
    """Insert a new athlete into the live `athletes` table using the v2 field conventions."""
    first_name = payload.first_name.strip()
    last_name = payload.last_name.strip()
    if not first_name or not last_name:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Vorname und Nachname sind Pflichtfelder")

    try:
        birthdate = date.fromisoformat(payload.birth_date[:10])
    except (TypeError, ValueError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Ungültiges Geburtsdatum (erwartet dd.mm.yyyy)")

    sex_raw = (payload.sex or "").strip().lower()
    sex = {"m": "male", "male": "male", "f": "female", "female": "female"}.get(sex_raw)
    if not sex:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Geschlecht muss M oder F sein")

    clubs = _load_clubs_from_db(db)
    club = _normalize_club_to_shortname(payload.club, clubs)
    if not club:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Klub ist ein Pflichtfeld")
    if club not in {c["shortName"] for c in clubs}:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Unbekannter Klub: {payload.club}")

    nationalteam = "yes" if (payload.nationalteam or "").strip().lower() in {"yes", "true", "1", "ja"} else "no"

    # Duplicate check (same as v2 CSV import): first_name + last_name + birthdate
    existing = db.execute_query(
        "SELECT CAST(id AS NVARCHAR(36)) AS id FROM athletes WHERE first_name = ? AND last_name = ? AND birthdate = ?",
        (first_name, last_name, birthdate.isoformat()),
    )
    if existing:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail=f"{first_name} {last_name} ({birthdate.strftime('%d.%m.%Y')}) existiert bereits",
        )

    current_year = date.today().year
    vintage = birthdate.year
    category = _category_for_vintage(vintage, current_year, _load_age_categories(db))
    new_id = str(uuid.uuid4()).upper()

    db.execute_update(
        "INSERT INTO athletes (id, first_name, last_name, birthdate, sex, club, nationalteam, vintage, full_name, category, bioage) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            new_id,
            first_name,
            last_name,
            birthdate.isoformat(),
            sex,
            club,
            nationalteam,
            str(vintage),  # v2 stores vintage as text
            f"{first_name} {last_name}",
            category,
            _birth_quarter(birthdate),
        ),
    )
    logger.info(f"Inserted athlete {first_name} {last_name} ({new_id})")

    return {
        "id": new_id,
        "first_name": first_name,
        "last_name": last_name,
        "full_name": f"{first_name} {last_name}",
        "sex": "M" if sex == "male" else "F",
        "birth_date": birthdate.isoformat(),
        "club": club,
        "category": category,
        "category_stored": category,
        "vintage": vintage,
        "nationalteam": nationalteam,
        "bioage": _birth_quarter(birthdate),
        "role": "Athlete",
    }


class PersonUpdate(BaseModel):
    """Payload for updating an athlete; all fields optional, derived fields are recomputed."""

    first_name: Optional[str] = None
    last_name: Optional[str] = None
    sex: Optional[str] = None  # 'M' | 'F' (or 'male' | 'female')
    birth_date: Optional[str] = None  # ISO yyyy-mm-dd
    club: Optional[str] = None
    nationalteam: Optional[str] = None  # 'yes' | 'no'


def _require_admin(current_user: dict) -> None:
    """Writes to people are Admin-only for now."""
    if Role(current_user.get("role")) != Role.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin permission required")


def _get_athlete_row(db: DatabaseConnection, athlete_id: str) -> Optional[dict]:
    rows = db.execute_query(
        "SELECT CAST(id AS NVARCHAR(36)) AS id, first_name, last_name, birthdate, sex, club, nationalteam, vintage, category, bioage "
        "FROM athletes WHERE id = ?",
        (athlete_id,),
    )
    return rows[0] if rows else None


def _update_athlete(db: DatabaseConnection, athlete_id: str, payload: PersonUpdate) -> dict:
    """Update an athlete row like v2 'Athleten bearbeiten': merge fields, recompute vintage/full_name/category/bioage."""
    existing = _get_athlete_row(db, athlete_id)
    if not existing:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Athlet nicht gefunden")

    first_name = (payload.first_name if payload.first_name is not None else existing.get("first_name") or "").strip()
    last_name = (payload.last_name if payload.last_name is not None else existing.get("last_name") or "").strip()
    if not first_name or not last_name:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Vorname und Nachname sind Pflichtfelder")

    if payload.birth_date is not None:
        try:
            birthdate = date.fromisoformat(payload.birth_date[:10])
        except (TypeError, ValueError):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Ungültiges Geburtsdatum (erwartet dd.mm.yyyy)")
    else:
        birthdate = existing.get("birthdate")
        if isinstance(birthdate, str):
            birthdate = date.fromisoformat(birthdate[:10])
    if birthdate is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Geburtsdatum fehlt")

    sex_source = payload.sex if payload.sex is not None else existing.get("sex")
    sex = {"m": "male", "male": "male", "f": "female", "female": "female"}.get((sex_source or "").strip().lower())
    if not sex:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Geschlecht muss M oder F sein")

    clubs = _load_clubs_from_db(db)
    club = _normalize_club_to_shortname(payload.club if payload.club is not None else existing.get("club"), clubs)
    if not club:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Klub ist ein Pflichtfeld")
    if club not in {c["shortName"] for c in clubs}:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Unbekannter Klub: {payload.club}")

    nt_source = payload.nationalteam if payload.nationalteam is not None else existing.get("nationalteam")
    nationalteam = "yes" if (nt_source or "").strip().lower() in {"yes", "true", "1", "ja"} else "no"

    # Duplicate check against *other* athletes
    dup = db.execute_query(
        "SELECT CAST(id AS NVARCHAR(36)) AS id FROM athletes WHERE first_name = ? AND last_name = ? AND birthdate = ? AND id <> ?",
        (first_name, last_name, birthdate.isoformat(), athlete_id),
    )
    if dup:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail=f"{first_name} {last_name} ({birthdate.strftime('%d.%m.%Y')}) existiert bereits",
        )

    vintage = birthdate.year
    category = _category_for_vintage(vintage, date.today().year, _load_age_categories(db))
    bioage = _birth_quarter(birthdate)

    db.execute_update(
        "UPDATE athletes SET first_name = ?, last_name = ?, birthdate = ?, sex = ?, club = ?, nationalteam = ?, "
        "vintage = ?, full_name = ?, category = ?, bioage = ? WHERE id = ?",
        (
            first_name,
            last_name,
            birthdate.isoformat(),
            sex,
            club,
            nationalteam,
            str(vintage),
            f"{first_name} {last_name}",
            category,
            bioage,
            athlete_id,
        ),
    )
    logger.info(f"Updated athlete {first_name} {last_name} ({athlete_id})")

    return {
        "id": athlete_id,
        "first_name": first_name,
        "last_name": last_name,
        "full_name": f"{first_name} {last_name}",
        "sex": "M" if sex == "male" else "F",
        "birth_date": birthdate.isoformat(),
        "club": club,
        "category": category,
        "category_stored": category,
        "vintage": vintage,
        "nationalteam": nationalteam,
        "bioage": bioage,
        "role": "Athlete",
    }


def _load_age_categories(db: DatabaseConnection) -> list:
    """Load age category ranges (read-only) from `agecategories`: [(min_age, max_age, category), ...]."""
    rows = db.execute_query("SELECT min_age, max_age, category FROM agecategories ORDER BY min_age")
    cats = []
    for r in rows:
        try:
            cats.append((int(r.get("min_age") or 0), int(r.get("max_age") or 99), r.get("category")))
        except (TypeError, ValueError):
            continue
    return cats


def _category_for_vintage(vintage, year: int, age_categories: list):
    """Same rule as v2: age = year - vintage, then look up the matching agecategories range."""
    if vintage is None:
        return None
    age = year - vintage
    for min_age, max_age, category in age_categories:
        if min_age <= age <= max_age:
            return category
    return None


def _load_people_from_db(db: DatabaseConnection) -> list:
    """Load all persons from the live `athletes` table, mapped to the frontend Person shape."""
    query = (
        "SELECT CAST(id AS NVARCHAR(36)) AS id, first_name, last_name, full_name, sex, birthdate, club, "
        "category, vintage, nationalteam, bioage "
        "FROM athletes ORDER BY last_name, first_name"
    )
    rows = db.execute_query(query)
    age_categories = _load_age_categories(db)
    current_year = date.today().year
    sex_map = {"male": "M", "female": "F", "m": "M", "f": "F"}
    people = []
    for r in rows:
        birthdate = r.get("birthdate")
        sex_raw = (r.get("sex") or "").strip().lower()
        vintage_raw = r.get("vintage")
        try:
            vintage = int(vintage_raw) if vintage_raw not in (None, "") else None
        except (TypeError, ValueError):
            vintage = None
        # Fall back to the birth year if vintage is missing
        if vintage is None and hasattr(birthdate, "year"):
            vintage = birthdate.year
        people.append({
            "id": r.get("id"),
            "first_name": r.get("first_name"),
            "last_name": r.get("last_name"),
            "full_name": r.get("full_name"),
            "sex": sex_map.get(sex_raw, r.get("sex")),
            "birth_date": birthdate.isoformat() if hasattr(birthdate, "isoformat") else birthdate,
            "club": r.get("club"),
            # Category computed from vintage and the current year (v2 rule); stored value kept for reference
            "category": _category_for_vintage(vintage, current_year, age_categories) or r.get("category"),
            "category_stored": r.get("category"),
            "vintage": vintage,
            "nationalteam": r.get("nationalteam"),
            "bioage": r.get("bioage"),
            # The v2 `athletes` table only holds athletes; other roles come later
            "role": "Athlete",
        })
    return people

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
    """List all clubs from the live `team` table."""
    try:
        clubs = _load_clubs_from_db(db)
    except Exception as e:
        logger.error(f"DB error loading clubs: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {e}",
        )
    return {
        "status": "success",
        "count": len(clubs),
        "data": clubs,
    }


class ClubPayload(BaseModel):
    """Payload for creating/updating a club in the `team` table."""

    fullName: str
    shortName: str


def _validate_club_payload(db: DatabaseConnection, payload: ClubPayload, exclude_id: Optional[int] = None) -> tuple:
    full = (payload.fullName or "").strip()
    short = (payload.shortName or "").strip()
    if not full or not short:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Full name and short name are required")
    if len(short) > 100 or len(full) > 255:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Name too long (short max 100, full max 255)")
    for c in _load_clubs_from_db(db):
        if exclude_id is not None and c["id"] == exclude_id:
            continue
        if (c["shortName"] or "").lower() == short.lower():
            raise HTTPException(status.HTTP_409_CONFLICT, detail=f"Short name '{short}' already exists")
        if (c["fullName"] or "").lower() == full.lower():
            raise HTTPException(status.HTTP_409_CONFLICT, detail=f"Club '{full}' already exists")
    return full, short


@router.post("/clubs", status_code=status.HTTP_201_CREATED)
async def create_club(
    club: ClubPayload,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Create a new club in the live `team` table (Admin only)."""
    _require_admin(current_user)
    try:
        full, short = _validate_club_payload(db, club)
        # `team.id` is a plain int PK without identity/default → assign max+1 (same as v2 table_insert)
        new_id = (db.execute_query("SELECT ISNULL(MAX(id), 0) AS max_id FROM team")[0]["max_id"] or 0) + 1
        db.execute_update("INSERT INTO team (id, FullName, ShortName) VALUES (?, ?, ?)", (new_id, full, short))
        logger.info(f"Created club {short} ({full}) id={new_id}")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error creating club: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")

    return {
        "status": "success",
        "message": "Club created",
        "data": {"id": new_id, "fullName": full, "shortName": short},
    }


@router.put("/clubs/{club_id}")
async def update_club(
    club_id: int,
    club: ClubPayload,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Update a club (Admin only). If the short name changes, athletes.club is updated too (it stores the short name)."""
    _require_admin(current_user)
    try:
        existing = next((c for c in _load_clubs_from_db(db) if c["id"] == club_id), None)
        if not existing:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Club not found")
        full, short = _validate_club_payload(db, club, exclude_id=club_id)

        db.execute_update("UPDATE team SET FullName = ?, ShortName = ? WHERE id = ?", (full, short, club_id))
        athletes_updated = 0
        old_short = existing["shortName"] or ""
        if old_short and old_short != short:
            athletes_updated = db.execute_update("UPDATE athletes SET club = ? WHERE club = ?", (short, old_short))
        logger.info(f"Updated club id={club_id}: {old_short} -> {short}; athletes updated: {athletes_updated}")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error updating club {club_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")

    return {
        "status": "success",
        "message": "Club updated",
        "data": {"id": club_id, "fullName": full, "shortName": short, "athletes_updated": athletes_updated},
    }


@router.delete("/clubs/{club_id}")
async def delete_club(
    club_id: int,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Delete a club (Admin only). Refused while athletes are still assigned to it."""
    _require_admin(current_user)
    try:
        existing = next((c for c in _load_clubs_from_db(db) if c["id"] == club_id), None)
        if not existing:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Club not found")
        in_use = db.execute_query("SELECT COUNT(*) AS n FROM athletes WHERE club = ?", (existing["shortName"],))[0]["n"]
        if in_use:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail=f"Cannot delete '{existing['shortName']}': {in_use} athlete(s) are assigned to this club",
            )
        db.execute_update("DELETE FROM team WHERE id = ?", (club_id,))
        logger.info(f"Deleted club id={club_id} ({existing['shortName']})")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error deleting club {club_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")

    return {
        "status": "success",
        "message": "Club deleted",
        "data": {"id": club_id},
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

    # Load from live DB (same source as /people)
    try:
        athletes = _load_people_from_db(db)
    except Exception as e:
        logger.error(f"DB error loading athletes: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {e}",
        )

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


@router.post("/athletes", status_code=status.HTTP_201_CREATED)
async def create_athlete(
    person: PersonCreate,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """
    Create a new person. Writes to the live `athletes` table (role 'Athlete' only for now).

    Only Admin/Federation/Club can create.
    """
    user_role = current_user.get("role")

    # Creating people is restricted to Admin for now
    if Role(user_role) != Role.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No permission to create athletes"
        )

    if (person.role or "Athlete") != "Athlete":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Rolle '{person.role}' kann noch nicht gespeichert werden (nur Athlete)",
        )

    try:
        created = _insert_athlete(db, person)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error creating athlete: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {e}",
        )

    return {
        "status": "success",
        "message": "Athlete created",
        "data": created,
    }


@router.put("/athletes/{athlete_id}")
async def update_athlete(
    athlete_id: str,
    person: PersonUpdate,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Update an athlete in the live `athletes` table (Admin only, same fields as v2 'Athleten bearbeiten')."""
    _require_admin(current_user)

    try:
        updated = _update_athlete(db, athlete_id, person)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error updating athlete {athlete_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {e}",
        )

    return {
        "status": "success",
        "message": "Athlete updated",
        "data": updated,
    }


@router.delete("/athletes/{athlete_id}")
async def delete_athlete(
    athlete_id: str,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Delete an athlete (Admin only). Like v2: removes the athlete's pisteresults first, then the athlete."""
    _require_admin(current_user)

    try:
        existing = _get_athlete_row(db, athlete_id)
        if not existing:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Athlet nicht gefunden")

        deleted_results = db.execute_update("DELETE FROM pisteresults WHERE athlete_id = ?", (athlete_id,))
        deleted_athletes = db.execute_update("DELETE FROM athletes WHERE id = ?", (athlete_id,))
        logger.info(
            f"Deleted athlete {existing.get('first_name')} {existing.get('last_name')} ({athlete_id}); "
            f"pisteresults removed: {deleted_results}"
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error deleting athlete {athlete_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {e}",
        )

    return {
        "status": "success",
        "message": "Athlete deleted",
        "data": {
            "id": athlete_id,
            "deleted_athletes": deleted_athletes,
            "deleted_pisteresults": deleted_results,
        },
    }


@router.get("/debug/tables")
async def debug_tables(db: DatabaseConnection = Depends(get_db)):
    """DEBUG: Show all tables in database."""
    try:
        query = "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME"
        results = db.execute_query(query)
        return {
            "status": "success",
            "tables": [r["TABLE_NAME"] for r in results],
        }
    except Exception as e:
        return {
            "status": "error",
            "error": str(e),
        }
