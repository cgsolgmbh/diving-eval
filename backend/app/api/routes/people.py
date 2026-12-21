"""People API Routes – unified view over athletes (dbo.athletes) and non-athlete persons (dbo.people).

Design (see sqltables/create_people_v3.sql):
  * Athletes live in the v2 table `athletes` (implicit role "Athlete").
  * Everyone else lives in `people`.
  * Extra roles (Judge, Coach, Chef of Sport, President, Club Contact) live in `people_roles`,
    keyed by person_id = athletes.id OR people.id  -> an athlete can also be a judge.
  * Judge-specific data: `judges` and `judge_evaluations` (same person_id convention).
"""

import logging
import uuid
from datetime import date
from typing import List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.auth.entra_id import get_current_user
from app.db.connection import get_db, DatabaseConnection
from app.api.routes.athletes import (
    PersonCreate,
    PersonUpdate,
    _require_admin,
    _load_clubs_from_db,
    _normalize_club_to_shortname,
    _load_people_from_db as _load_athletes_from_db,
    _insert_athlete,
    _update_athlete,
    _get_athlete_row,
)

logger = logging.getLogger(__name__)
router = APIRouter()

EXTRA_ROLES = ["Judge", "Coach", "Chef of Sport", "President", "Club Contact"]
ALL_ROLES = ["Athlete"] + EXTRA_ROLES
JUDGE_STATUSES = ("active", "inactive")
# Judge diploma levels (multi-select). Stored in judges.judge_level as "; "-separated list.
JUDGE_LEVELS = [
    "Sprungrichter",                 # judging regional competitions in Switzerland
    "Schiedsrichter",                # judging and refereeing Swiss competitions
    "Richterbrevet High Diving",
    "TDC Cat 1 (LEN)",
    "TDC Cat 2 (LEN)",
    "TDC Cat 3 (LEN)",
    "WA Bronze (World Aquatics)",
    "WA Silver (World Aquatics)",
    "WA Gold (World Aquatics)",
]
LEVEL_SEPARATOR = "; "


def split_levels(value) -> List[str]:
    if not value:
        return []
    if isinstance(value, list):
        items = value
    else:
        items = str(value).split(";")
    out = []
    for item in items:
        item = str(item).strip()
        if item and item not in out:
            out.append(item)
    return out


def normalize_levels(value) -> Optional[str]:
    """Accept a list or a ;-separated string, validate against JUDGE_LEVELS (case-insensitive), keep the official order."""
    items = split_levels(value)
    unknown = [i for i in items if i.lower() not in {l.lower() for l in JUDGE_LEVELS}]
    if unknown:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Unknown judge level(s): {', '.join(unknown)}")
    chosen = {i.lower() for i in items}
    ordered = [l for l in JUDGE_LEVELS if l.lower() in chosen]
    return LEVEL_SEPARATOR.join(ordered) or None
JUDGE_COURSE_INTERVAL_YEARS = 2


# ----------------------------------------------------------------------------
# Models
# ----------------------------------------------------------------------------

class JudgeFields(BaseModel):
    judge_level: Optional[Union[str, List[str]]] = None   # list of JUDGE_LEVELS (or ;-separated string)
    status: Optional[str] = None            # 'active' | 'inactive'
    last_course_date: Optional[str] = None  # ISO yyyy-mm-dd
    notes: Optional[str] = None


class PeopleCreate(BaseModel):
    """Create payload. If "Athlete" in roles -> athletes table (+ extra roles), else -> people table."""

    first_name: str
    last_name: str
    roles: List[str]
    sex: Optional[str] = None            # 'M' | 'F'
    birth_date: Optional[str] = None     # ISO yyyy-mm-dd (required for athletes)
    email: Optional[str] = None
    phone: Optional[str] = None
    club: Optional[str] = None           # team ShortName or FullName
    notes: Optional[str] = None
    judge: Optional[JudgeFields] = None  # only used when "Judge" in roles
    # backward compatibility with the old single-role payload
    role: Optional[str] = None
    nationalteam: Optional[str] = None


class PeopleUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    roles: Optional[List[str]] = None
    sex: Optional[str] = None
    birth_date: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    club: Optional[str] = None
    active: Optional[bool] = None
    notes: Optional[str] = None
    judge: Optional[JudgeFields] = None
    # athlete-only
    nationalteam: Optional[str] = None


# ----------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------

def _people_tables_exist(db: DatabaseConnection) -> bool:
    rows = db.execute_query(
        "SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME IN ('people','people_roles','judges','judge_evaluations')"
    )
    return bool(rows) and rows[0]["n"] == 4


def _require_people_tables(db: DatabaseConnection) -> None:
    if not _people_tables_exist(db):
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Tabellen für Personen/Rollen fehlen noch. Bitte sqltables/create_people_v3.sql als Admin ausführen.",
        )


def _iso(value) -> Optional[str]:
    if value is None:
        return None
    return value.isoformat() if hasattr(value, "isoformat") else str(value)[:10]


def _parse_date(value: Optional[str], field: str, required: bool = False) -> Optional[date]:
    if value in (None, ""):
        if required:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"{field} ist ein Pflichtfeld")
        return None
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Ungültiges Datum für {field} (erwartet dd.mm.yyyy)")


def _normalize_sex(value: Optional[str]) -> Optional[str]:
    if value in (None, ""):
        return None
    sex = {"m": "male", "male": "male", "f": "female", "female": "female"}.get(str(value).strip().lower())
    if not sex:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Geschlecht muss M oder F sein")
    return sex


def _normalize_roles(roles: Optional[List[str]], fallback_role: Optional[str] = None) -> List[str]:
    raw = list(roles or [])
    if not raw and fallback_role:
        raw = [fallback_role]
    cleaned: List[str] = []
    for r in raw:
        r = (r or "").strip()
        if not r:
            continue
        match = next((x for x in ALL_ROLES if x.lower() == r.lower()), None)
        if not match:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Unbekannte Rolle: {r}")
        if match not in cleaned:
            cleaned.append(match)
    if not cleaned:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Mindestens eine Rolle wählen")
    return sorted(cleaned, key=ALL_ROLES.index)


def _extra_roles(roles: List[str]) -> List[str]:
    return [r for r in roles if r != "Athlete"]


def _validate_club(db: DatabaseConnection, club_value: Optional[str], required: bool) -> Optional[str]:
    clubs = _load_clubs_from_db(db)
    club = _normalize_club_to_shortname(club_value or "", clubs)
    if not club:
        if required:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Klub ist ein Pflichtfeld")
        return None
    if club not in {c["shortName"] for c in clubs}:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=f"Unbekannter Klub: {club_value}")
    return club


def _judge_course_due(last_course: Optional[date]) -> dict:
    """Refresher course/test is due every 2 years."""
    if last_course is None:
        return {"course_due_date": None, "course_overdue": True}
    try:
        due = last_course.replace(year=last_course.year + JUDGE_COURSE_INTERVAL_YEARS)
    except ValueError:  # 29 Feb
        due = last_course.replace(year=last_course.year + JUDGE_COURSE_INTERVAL_YEARS, day=28)
    return {"course_due_date": due.isoformat(), "course_overdue": due < date.today()}


def _load_roles_map(db: DatabaseConnection) -> dict:
    rows = db.execute_query("SELECT CAST(person_id AS NVARCHAR(36)) AS person_id, role FROM people_roles")
    roles: dict = {}
    for r in rows:
        roles.setdefault(r["person_id"].upper(), []).append(r["role"])
    for k in roles:
        roles[k].sort(key=lambda x: ALL_ROLES.index(x) if x in ALL_ROLES else 99)
    return roles


def _load_judges_map(db: DatabaseConnection) -> dict:
    rows = db.execute_query(
        "SELECT CAST(j.person_id AS NVARCHAR(36)) AS person_id, j.judge_level, j.status, j.last_course_date, j.notes, "
        "(SELECT COUNT(*) FROM judge_evaluations e WHERE e.person_id = j.person_id) AS evaluation_count, "
        "(SELECT TOP 1 e.percent_achieved FROM judge_evaluations e WHERE e.person_id = j.person_id ORDER BY e.evaluation_date DESC, e.id DESC) AS last_evaluation_percent, "
        "(SELECT TOP 1 e.evaluation_date FROM judge_evaluations e WHERE e.person_id = j.person_id ORDER BY e.evaluation_date DESC, e.id DESC) AS last_evaluation_date "
        "FROM judges j"
    )
    out = {}
    for r in rows:
        last_course = r.get("last_course_date")
        if isinstance(last_course, str):
            last_course = date.fromisoformat(last_course[:10])
        pct = r.get("last_evaluation_percent")
        out[r["person_id"].upper()] = {
            "judge_level": r.get("judge_level"),
            "judge_levels": split_levels(r.get("judge_level")),
            "judge_status": r.get("status") or "active",
            "last_course_date": _iso(last_course),
            "judge_notes": r.get("notes"),
            "evaluation_count": r.get("evaluation_count") or 0,
            "last_evaluation_percent": float(pct) if pct is not None else None,
            "last_evaluation_date": _iso(r.get("last_evaluation_date")),
            **_judge_course_due(last_course),
        }
    return out


def _attach_judge_data(person: dict, judges_map: dict) -> None:
    if "Judge" in (person.get("roles") or []):
        person.update(judges_map.get(person["id"], {"judge_status": "active", **_judge_course_due(None)}))


# ---------------------------------------------------------------------------
# Athlete contact data (v3 table athlete_contacts; dbo.athletes has no contact columns)
# ---------------------------------------------------------------------------

def _contacts_table_exists(db: DatabaseConnection) -> bool:
    return bool(db.execute_query("SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'athlete_contacts'")[0]["n"])


def _load_athlete_contacts(db: DatabaseConnection) -> dict:
    if not _contacts_table_exists(db):
        return {}
    rows = db.execute_query("SELECT CAST(athlete_id AS NVARCHAR(36)) AS aid, email, phone FROM athlete_contacts")
    return {r["aid"].upper(): {"email": r.get("email"), "phone": r.get("phone")} for r in rows}


def _save_athlete_contact(db: DatabaseConnection, athlete_id: str, email: Optional[str], phone: Optional[str]) -> None:
    """Upsert e-mail / phone of an athlete. None = leave unchanged, "" = clear."""
    if (email is None and phone is None) or not _contacts_table_exists(db):
        return
    existing = db.execute_query("SELECT email, phone FROM athlete_contacts WHERE athlete_id = ?", (athlete_id,))
    new_email = (email.strip() or None) if email is not None else (existing[0]["email"] if existing else None)
    new_phone = (phone.strip() or None) if phone is not None else (existing[0]["phone"] if existing else None)
    if existing:
        if new_email is None and new_phone is None:
            db.execute_update("DELETE FROM athlete_contacts WHERE athlete_id = ?", (athlete_id,))
        else:
            db.execute_update("UPDATE athlete_contacts SET email = ?, phone = ?, updated_at = SYSUTCDATETIME() WHERE athlete_id = ?",
                              (new_email, new_phone, athlete_id))
    elif new_email is not None or new_phone is not None:
        db.execute_update("INSERT INTO athlete_contacts (athlete_id, email, phone) VALUES (?, ?, ?)", (athlete_id, new_email, new_phone))


def _load_all_people(db: DatabaseConnection) -> list:
    """Athletes (from `athletes`) + everyone else (from `people`), each with all roles and judge data."""
    tables_ready = _people_tables_exist(db)
    roles_map = _load_roles_map(db) if tables_ready else {}
    judges_map = _load_judges_map(db) if tables_ready else {}

    contacts = _load_athlete_contacts(db)
    result = []
    for a in _load_athletes_from_db(db):
        a["id"] = (a.get("id") or "").upper()
        a["email"] = (contacts.get(a["id"]) or {}).get("email")
        a["phone"] = (contacts.get(a["id"]) or {}).get("phone")
        a["roles"] = ["Athlete"] + roles_map.get(a["id"], [])
        a["role"] = "Athlete"
        a["source"] = "athletes"
        a["active"] = True
        _attach_judge_data(a, judges_map)
        result.append(a)

    if tables_ready:
        rows = db.execute_query(
            "SELECT CAST(id AS NVARCHAR(36)) AS id, first_name, last_name, sex, birthdate, email, phone, club, active, notes "
            "FROM people ORDER BY last_name, first_name"
        )
        sex_map = {"male": "M", "female": "F"}
        for r in rows:
            pid = r["id"].upper()
            birthdate = r.get("birthdate")
            roles = roles_map.get(pid, [])
            person = {
                "id": pid,
                "first_name": r.get("first_name"),
                "last_name": r.get("last_name"),
                "full_name": f"{r.get('first_name')} {r.get('last_name')}",
                "sex": sex_map.get((r.get("sex") or "").lower(), r.get("sex")),
                "birth_date": _iso(birthdate),
                "vintage": birthdate.year if hasattr(birthdate, "year") else None,
                "email": r.get("email"),
                "phone": r.get("phone"),
                "club": r.get("club"),
                "category": None,
                "active": bool(r.get("active")) if r.get("active") is not None else True,
                "notes": r.get("notes"),
                "roles": roles,
                "role": roles[0] if roles else None,
                "source": "people",
            }
            _attach_judge_data(person, judges_map)
            result.append(person)

    result.sort(key=lambda p: ((p.get("last_name") or "").lower(), (p.get("first_name") or "").lower()))
    return result


def _find_person(db: DatabaseConnection, person_id: str) -> Optional[dict]:
    pid = person_id.upper()
    return next((p for p in _load_all_people(db) if p["id"] == pid), None)


def _get_person_row(db: DatabaseConnection, person_id: str) -> Optional[dict]:
    rows = db.execute_query(
        "SELECT CAST(id AS NVARCHAR(36)) AS id, first_name, last_name, sex, birthdate, email, phone, club, active, notes FROM people WHERE id = ?",
        (person_id,),
    )
    return rows[0] if rows else None


def _name_exists_elsewhere(db: DatabaseConnection, first_name: str, last_name: str, exclude_id: Optional[str] = None) -> Optional[str]:
    """No duplicate persons across both tables. Returns a hint text if the name already exists."""
    params = (first_name, last_name)
    athlete = db.execute_query(
        "SELECT CAST(id AS NVARCHAR(36)) AS id FROM athletes WHERE LOWER(first_name) = LOWER(?) AND LOWER(last_name) = LOWER(?)", params
    )
    athlete = [a for a in athlete if not exclude_id or a["id"].upper() != exclude_id.upper()]
    if athlete:
        return f"{first_name} {last_name} existiert bereits als Athlet. Bitte den Athleten bearbeiten und dort die Rolle ergänzen."
    if _people_tables_exist(db):
        person = db.execute_query(
            "SELECT CAST(id AS NVARCHAR(36)) AS id FROM people WHERE LOWER(first_name) = LOWER(?) AND LOWER(last_name) = LOWER(?)", params
        )
        person = [p for p in person if not exclude_id or p["id"].upper() != exclude_id.upper()]
        if person:
            return f"{first_name} {last_name} existiert bereits. Bitte die bestehende Person bearbeiten und die Rolle ergänzen."
    return None


def _set_extra_roles(db: DatabaseConnection, person_id: str, roles: List[str]) -> None:
    """Replace the extra roles (everything except Athlete) of a person; drops judge data when Judge is removed."""
    extra = _extra_roles(roles)
    db.execute_update("DELETE FROM people_roles WHERE person_id = ?", (person_id,))
    for role in extra:
        db.execute_update("INSERT INTO people_roles (person_id, role) VALUES (?, ?)", (person_id, role))
    if "Judge" not in extra:
        db.execute_update("DELETE FROM judge_evaluations WHERE person_id = ?", (person_id,))
        db.execute_update("DELETE FROM judges WHERE person_id = ?", (person_id,))


def _delete_role_data(db: DatabaseConnection, person_id: str) -> None:
    """Remove roles, judge data and evaluations of a person (used when deleting athletes or people)."""
    if not _people_tables_exist(db):
        return
    db.execute_update("DELETE FROM judge_evaluations WHERE person_id = ?", (person_id,))
    db.execute_update("DELETE FROM judges WHERE person_id = ?", (person_id,))
    db.execute_update("DELETE FROM people_roles WHERE person_id = ?", (person_id,))


def _upsert_judge(db: DatabaseConnection, person_id: str, fields: Optional[JudgeFields]) -> None:
    fields = fields or JudgeFields()
    exists = db.execute_query("SELECT 1 AS x FROM judges WHERE person_id = ?", (person_id,))
    status_value = (fields.status or "").strip().lower() or None
    if status_value and status_value not in JUDGE_STATUSES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Status muss 'active' oder 'inactive' sein")
    last_course = _parse_date(fields.last_course_date, "Letzter Kurs")
    if exists:
        sets, params = [], []
        if fields.judge_level is not None:
            sets.append("judge_level = ?"); params.append(normalize_levels(fields.judge_level))
        if status_value:
            sets.append("status = ?"); params.append(status_value)
        if fields.last_course_date is not None:
            sets.append("last_course_date = ?"); params.append(last_course.isoformat() if last_course else None)
        if fields.notes is not None:
            sets.append("notes = ?"); params.append(fields.notes.strip() or None)
        if sets:
            sets.append("updated_at = SYSUTCDATETIME()")
            params.append(person_id)
            db.execute_update(f"UPDATE judges SET {', '.join(sets)} WHERE person_id = ?", tuple(params))
    else:
        db.execute_update(
            "INSERT INTO judges (person_id, judge_level, status, last_course_date, notes) VALUES (?, ?, ?, ?, ?)",
            (
                person_id,
                normalize_levels(fields.judge_level),
                status_value or "active",
                last_course.isoformat() if last_course else None,
                (fields.notes or "").strip() or None,
            ),
        )


def _apply_extra_roles(db: DatabaseConnection, person_id: str, roles: List[str], judge: Optional[JudgeFields]) -> None:
    """Store extra roles + judge data for an athlete or a person (requires the v3 tables)."""
    _require_people_tables(db)
    _set_extra_roles(db, person_id, roles)
    if "Judge" in roles:
        _upsert_judge(db, person_id, judge)


def _create_non_athlete(db: DatabaseConnection, payload: PeopleCreate, roles: List[str]) -> str:
    _require_people_tables(db)
    first_name = payload.first_name.strip()
    last_name = payload.last_name.strip()
    if not first_name or not last_name:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Vorname und Nachname sind Pflichtfelder")
    hint = _name_exists_elsewhere(db, first_name, last_name)
    if hint:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=hint)

    sex = _normalize_sex(payload.sex)
    birthdate = _parse_date(payload.birth_date, "Geburtsdatum")
    club = _validate_club(db, payload.club, required=False)
    new_id = str(uuid.uuid4()).upper()

    db.execute_update(
        "INSERT INTO people (id, first_name, last_name, sex, birthdate, email, phone, club, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            new_id,
            first_name,
            last_name,
            sex,
            birthdate.isoformat() if birthdate else None,
            (payload.email or "").strip() or None,
            (payload.phone or "").strip() or None,
            club,
            (payload.notes or "").strip() or None,
        ),
    )
    _apply_extra_roles(db, new_id, roles, payload.judge)
    logger.info(f"Created person {first_name} {last_name} ({new_id}) roles={roles}")
    return new_id


def _update_non_athlete(db: DatabaseConnection, person_id: str, payload: PeopleUpdate) -> None:
    existing = _get_person_row(db, person_id)
    if not existing:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Person nicht gefunden")

    first_name = (payload.first_name if payload.first_name is not None else existing["first_name"] or "").strip()
    last_name = (payload.last_name if payload.last_name is not None else existing["last_name"] or "").strip()
    if not first_name or not last_name:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Vorname und Nachname sind Pflichtfelder")
    hint = _name_exists_elsewhere(db, first_name, last_name, exclude_id=person_id)
    if hint:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=hint)

    sex = _normalize_sex(payload.sex) if payload.sex is not None else existing.get("sex")
    birthdate = _parse_date(payload.birth_date, "Geburtsdatum") if payload.birth_date is not None else existing.get("birthdate")
    if isinstance(birthdate, str):
        birthdate = date.fromisoformat(birthdate[:10])
    club = _validate_club(db, payload.club, required=False) if payload.club is not None else existing.get("club")
    email = (payload.email.strip() or None) if payload.email is not None else existing.get("email")
    phone = (payload.phone.strip() or None) if payload.phone is not None else existing.get("phone")
    notes = (payload.notes.strip() or None) if payload.notes is not None else existing.get("notes")
    active = payload.active if payload.active is not None else existing.get("active")

    db.execute_update(
        "UPDATE people SET first_name = ?, last_name = ?, sex = ?, birthdate = ?, email = ?, phone = ?, club = ?, notes = ?, active = ?, "
        "updated_at = SYSUTCDATETIME() WHERE id = ?",
        (
            first_name,
            last_name,
            sex,
            birthdate.isoformat() if birthdate else None,
            email,
            phone,
            club,
            notes,
            1 if active in (True, 1, None) else 0,
            person_id,
        ),
    )

    if payload.roles is not None:
        roles = _normalize_roles(payload.roles)
        if "Athlete" in roles:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Diese Person kann nicht zum Athleten gemacht werden (Athleten werden separat erfasst)")
        _set_extra_roles(db, person_id, roles)
    current_roles = _load_roles_map(db).get(person_id.upper(), [])
    if "Judge" in current_roles and (payload.judge is not None or not db.execute_query("SELECT 1 AS x FROM judges WHERE person_id = ?", (person_id,))):
        _upsert_judge(db, person_id, payload.judge)
    logger.info(f"Updated person {first_name} {last_name} ({person_id})")


# ----------------------------------------------------------------------------
# Routes
# ----------------------------------------------------------------------------

@router.get("/people")
async def list_people(
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """All persons: athletes (from `athletes`) + everyone else (from `people`), each with all their roles."""
    try:
        data = _load_all_people(db)
        ready = _people_tables_exist(db)
    except Exception as e:
        logger.error(f"DB error loading people: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "count": len(data), "data": data, "people_tables_ready": ready}


@router.get("/people/roles")
async def list_roles(current_user: dict = Depends(get_current_user)):
    return {"status": "success", "data": ALL_ROLES}


@router.get("/people/{person_id}")
async def get_person(
    person_id: str,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    try:
        person = _find_person(db, person_id)
    except Exception as e:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    if not person:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Person nicht gefunden")
    return {"status": "success", "data": person}


@router.post("/people", status_code=status.HTTP_201_CREATED)
async def create_person(
    payload: PeopleCreate,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Create a person (Admin only). "Athlete" in roles -> `athletes` (+ extra roles); otherwise -> `people`."""
    _require_admin(current_user)
    roles = _normalize_roles(payload.roles, payload.role)
    extra = _extra_roles(roles)
    try:
        if "Athlete" in roles:
            if not payload.sex or not payload.birth_date or not payload.club:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Athleten brauchen Geschlecht, Geburtsdatum und Klub")
            if extra:
                _require_people_tables(db)  # fail before writing the athlete
            hint = _name_exists_elsewhere(db, payload.first_name.strip(), payload.last_name.strip())
            if hint and "als Athlet" not in hint:
                raise HTTPException(status.HTTP_409_CONFLICT, detail=hint)
            created = _insert_athlete(
                db,
                PersonCreate(
                    first_name=payload.first_name,
                    last_name=payload.last_name,
                    email=payload.email,
                    sex=payload.sex,
                    birth_date=payload.birth_date,
                    club=payload.club,
                    role="Athlete",
                    nationalteam=payload.nationalteam or "no",
                ),
            )
            new_id = created["id"]
            _save_athlete_contact(db, new_id, payload.email, payload.phone)
            if extra:
                _apply_extra_roles(db, new_id, roles, payload.judge)
        else:
            new_id = _create_non_athlete(db, payload, roles)
        person = _find_person(db, new_id)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error creating person: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Person created", "data": person}


@router.put("/people/{person_id}")
async def update_person(
    person_id: str,
    payload: PeopleUpdate,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Update a person (Admin only). Works for athletes (incl. extra roles) and non-athletes."""
    _require_admin(current_user)
    try:
        athlete_row = _get_athlete_row(db, person_id)
        if athlete_row:
            roles = _normalize_roles(payload.roles) if payload.roles is not None else None
            if roles is not None and "Athlete" not in roles:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Die Rolle Athlete kann nicht entfernt werden (Athleten werden separat geführt)")
            if payload.first_name is not None or payload.last_name is not None:
                new_first = (payload.first_name or "").strip() or athlete_row["first_name"]
                new_last = (payload.last_name or "").strip() or athlete_row["last_name"]
                hint = _name_exists_elsewhere(db, new_first, new_last, exclude_id=person_id)
                if hint:
                    raise HTTPException(status.HTTP_409_CONFLICT, detail=hint)
            _update_athlete(
                db,
                person_id,
                PersonUpdate(
                    first_name=payload.first_name,
                    last_name=payload.last_name,
                    sex=payload.sex,
                    birth_date=payload.birth_date,
                    club=payload.club,
                    nationalteam=payload.nationalteam,
                ),
            )
            _save_athlete_contact(db, person_id, payload.email, payload.phone)
            if roles is not None:
                _apply_extra_roles(db, person_id, roles, payload.judge)
            elif payload.judge is not None and _people_tables_exist(db) and "Judge" in _load_roles_map(db).get(person_id.upper(), []):
                _upsert_judge(db, person_id, payload.judge)
        else:
            _require_people_tables(db)
            _update_non_athlete(db, person_id, payload)
        person = _find_person(db, person_id)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error updating person {person_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Person updated", "data": person}


@router.delete("/people/{person_id}")
async def delete_person(
    person_id: str,
    current_user: dict = Depends(get_current_user),
    db: DatabaseConnection = Depends(get_db),
):
    """Delete a person (Admin only). Athletes: like v2 (pisteresults first). Role/judge data is removed for both kinds."""
    _require_admin(current_user)
    try:
        athlete = _get_athlete_row(db, person_id)
        if athlete:
            deleted_results = db.execute_update("DELETE FROM pisteresults WHERE athlete_id = ?", (person_id,))
            _delete_role_data(db, person_id)
            if _contacts_table_exists(db):
                db.execute_update("DELETE FROM athlete_contacts WHERE athlete_id = ?", (person_id,))
            db.execute_update("DELETE FROM athletes WHERE id = ?", (person_id,))
            logger.info(f"Deleted athlete {athlete.get('first_name')} {athlete.get('last_name')} ({person_id}); pisteresults: {deleted_results}")
            return {"status": "success", "message": "Athlete deleted", "data": {"id": person_id, "deleted_pisteresults": deleted_results}}

        _require_people_tables(db)
        person = _get_person_row(db, person_id)
        if not person:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Person nicht gefunden")
        _delete_role_data(db, person_id)
        db.execute_update("DELETE FROM people WHERE id = ?", (person_id,))
        logger.info(f"Deleted person {person.get('first_name')} {person.get('last_name')} ({person_id})")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DB error deleting person {person_id}: {e}")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error: {e}")
    return {"status": "success", "message": "Person deleted", "data": {"id": person_id}}
