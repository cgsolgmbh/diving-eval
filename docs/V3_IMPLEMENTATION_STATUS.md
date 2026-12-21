# v3 Implementation Status (as of 2026-12-19)

This document records what is **live and wired to the production database** in Diving Evaluation v3
(React + FastAPI), what was decided with the product owner, and what is still open.
It complements `PROJECT_STRUCTURE_V3.md` (architecture) and the logic docs in this folder.

> Language decision: the v3 UI is **English throughout**; dates are shown as **dd.mm.yyyy**.
> All write operations in v3 are currently **Admin-only** (decision 2026-12-19, to be widened later).

---

## 1. Database access (shared with v2)

| Item | Value |
|---|---|
| Server / DB | `sql-skthun-divingeval-prod.database.windows.net` / `sqldb-divingeval-prod` (serverless GP_S_Gen5_1) |
| Production | v3 web app `app-skthun-divingeval-v3` next to v2, see `docs/PRODUCTION_V3.md` |
| Backend login | `appsvc_user` (db_datareader + db_datawriter) – same credentials as the v2 app (`.streamlit/secrets.toml`) |
| Admin / DDL | `sqladmin` password is unknown and the Key Vault copy is stale. Instead `admin@skthun.onmicrosoft.com` is **Entra ID admin** of the server (set 2026-12-19). DDL is run with an Entra access token (see RUNBOOK) or via the Azure Portal query editor with Entra login. |
| Connection handling | `backend/app/db/connection.py` (driver `odbc` locally, `pymssql` on Azure – `DB_DRIVER`) keeps one connection (`autocommit=True`). Azure drops idle connections (`08S01 Communication link failure`) → the layer **reconnects and retries once** automatically. First request after a pause may take a few seconds (auto-resume). |
| Local dev | Vite listens on `::1`, uvicorn on `127.0.0.1` → `frontend/.env` uses `VITE_API_URL=http://127.0.0.1:8000/api`; the Vite proxy also targets `127.0.0.1:8000`. |

### v2 tables used by v3 (read **and** write)

| Table | Notes |
|---|---|
| `athletes` | id `uniqueidentifier` (no default → backend generates GUID), `sex` = `male`/`female`, `vintage` stored as text, `club` = `team.ShortName`, `category` from `agecategories` (age = year − vintage), `bioage` = birth quarter q1–q4, `nationalteam` yes/no |
| `team` | Clubs: id int (no identity → max+1), `FullName`, `ShortName`. No v2 UI existed; v3 manages it |
| `agecategories` | min_age / max_age / category (Jugend D, C, B, A, Elite) |
| `competitions` | id int (no identity → max+1), `Name`, `Date`, `qual-*` bits, `Type` (Regional/National/International), `PisteYear` text. **No location column.** |
| `compresults` | Results linked to competitions **by name** (`Competition`) and to athletes **by first_name + last_name** (no ids). All numeric values are nvarchar. |
| `pisteresults` | Deleted together with an athlete (same as v2) |

### New v3 tables (created 2026-12-19 with `sqltables/create_people_v3.sql`)

| Table | Purpose |
|---|---|
| `people` | Every **non-athlete** person (one row per person, unique `last_name + first_name`). Fields: sex, birthdate, email, phone, club, active, notes. |
| `people_roles` | Extra roles per person: `Judge`, `Coach`, `Chef of Sport`, `President`, `Club Contact`. `person_id` = `athletes.id` **or** `people.id` (no FK on purpose) → **any person can have any combination of roles**, incl. Athlete + Judge. |
| `judges` | Judge data: `judge_level` (diploma, free text), `status` active/inactive, `last_course_date` (refresher course/test due every **2 years**), notes. |
| `judge_evaluations` | Evaluations at competitions: date, competition (text, optional `competition_id`), `percent_achieved`, `passed` (not yet used), notes. |
| `athlete_contacts` | E-mail / phone of athletes (the v2 table `athletes` has no contact columns and stays untouched). Key `athlete_id`. Created 2026-12-21 with `sqltables/create_athlete_contacts_v3.sql`. |
| `piste_years` | Piste year status `open` / `closed` (+ closed_at / closed_by / note). Created 2026-12-20 with `sqltables/create_piste_years_v3.sql`; 2024–2026 seeded as closed. |

The script is idempotent and contains no destructive statements. `appsvc_user` gets access automatically (role membership).

---

## 2. People (`/people`)

**Backend** `backend/app/api/routes/people.py` (+ `athletes.py` for the athlete-specific part)

| Endpoint | Behaviour |
|---|---|
| `GET /api/people` | Athletes from `athletes` + everyone else from `people`, each with `roles[]`, judge data, `source` (`athletes`/`people`), sorted by last name |
| `POST /api/people` | Admin. `roles` contains `Athlete` → row in `athletes` (needs sex, date of birth, club; `nationalteam` defaults to `no`), extra roles in `people_roles`. Otherwise → row in `people`. Name must not exist in either table (hint to edit the existing person instead). |
| `PUT /api/people/{id}` | Admin. Athletes: fields + nationalteam + extra roles; derived fields (vintage, full_name, category, bioage) are recomputed like v2. Non-athletes: fields, roles, active, judge data. Removing `Judge` deletes judge data + evaluations. |
| `DELETE /api/people/{id}` | Admin. Athletes: `pisteresults` first, then role/judge rows, then the athlete (mirrors v2). Non-athletes: role/judge rows, then the person. |
| `GET /api/athletes`, `GET /api/clubs` | Athletes only / clubs from `team` (used by Competitions & Piste pages and the club dropdowns) |

**Frontend** `frontend/src/pages/PeoplePage.tsx`
- Columns: Last name, First name, Roles, Date of birth, Year, Category (computed for the **current** year), Sex, Club, Email, National team, Status.
- Sort by any column (click header), global search + per-column filters, "x of y" counter.
- Admin: **New Person** (also via menu *People → Add Person* and *Judges → Add Judge*, which pre-selects the Judge role), inline **edit** (pencil) and **delete** (trash, with confirmation).
- `AddPersonForm`: roles as multi-select chips; Judge fields appear when Judge is selected; **National team is intentionally not editable on creation** (to be derived from real squad membership later; still editable in the Edit form – open decision).

---

## 3. Judges (`/judges`)

**Backend** `backend/app/api/routes/judges.py`

| Endpoint | Behaviour |
|---|---|
| `GET /api/judges` | All people (athletes or not) with role `Judge`, incl. level, status, last course, `course_due_date` (+2 years), `course_overdue`, evaluation summary |
| `PUT /api/judges/{id}` | Admin. Level / status / last course / notes |
| `GET/POST /api/judges/{id}/evaluations`, `DELETE …/{evaluation_id}` | Evaluations (date, competition, % achieved 0–100, notes) |

**Frontend** `frontend/src/pages/JudgesPage.tsx`: active/inactive filter, overdue highlighting, evaluations modal (`JudgeEvaluationsModal`), edit judge details (`EditJudgeForm`).
Menu *Judges* now only has **All Judges** and **Add Judge**; the dead entries *Judge Status* and *Training Records* were removed.

**Diploma levels (multi-select, 2026-12-21):** Sprungrichter (regional competitions CH) · Schiedsrichter (judging and refereeing Swiss competitions) · Richterbrevet High Diving · TDC Cat 1/2/3 (LEN) · WA Bronze/Silver/Gold (World Aquatics). Stored in `judges.judge_level` as "; "-separated list (column widened to NVARCHAR(500) with `sqltables/alter_judges_levels_v3.sql`); list maintained in `people.py` (`JUDGE_LEVELS`), served by `GET /api/judges/options`.

**Evaluations:** competition field suggests the existing competitions and accepts free text; when the text matches a competition it is linked (`competition_id`). `passed` is set automatically: **≥ 91 % achieved = passed**, below = failed (preliminary rule, `EVALUATION_PASS_PERCENT` in `judges.py`). **Open:** rule may differ per competition / level – product owner to clarify.

---

## 4. Clubs (`/clubs`)

Backend in `athletes.py` (`/api/clubs` CRUD on `team`). Admin only.
- Create: id = max+1, unique full and short name.
- Rename of the short name **updates `athletes.club`** for all assigned athletes (the short name is the link).
- Delete is refused while athletes are assigned.
- UI in English, button **New Club**.

---

## 5. Competitions (`/competitions`)

**Backend** `backend/app/api/routes/competitions.py`

| Endpoint | Behaviour |
|---|---|
| `GET /api/competitions` | All rows of `competitions` (`qual_*` booleans, `counts_for_piste` = `qual-Piste`, `pisteyear` as int) |
| `POST /api/competitions` | Admin. id = max+1, unique name, type Regional/National/International, `PisteYear` stored as text |
| `PUT /api/competitions/{id}` | Admin. Renaming also renames `compresults.Competition` (results are linked by name) |
| `DELETE /api/competitions/{id}` | Admin. Refused while results exist |
| `GET /api/competition-results[?competition_id=]` | `compresults` mapped to the frontend shape: `competition_id` (by name), `athlete_id` (by name, `null` if the athlete no longer exists), points, Ø per dive, JEM/EM/WM % and yes/no flags, `percentage_to_limit` = first of JEM%/EM%/WM% (used for Top3) |

**Frontend** `frontend/src/pages/CompetitionsPage.tsx`: piste-year filter (defaults to the newest year), competition/athlete search, Top3 filter (per athlete, competitions that count for Piste), admin create/edit/delete.

**Not yet in v3:** creating/editing **results** – this needs the v2 points & limit calculation (part of the Piste logic, see `COMPETITION_LOGIC.md` / `PISTE_LOGIC_TEMPLATE.md`). The earlier local-only "Add Results" UI was removed to avoid confusion.

---

## 6. Piste (Sporttest, competition evaluation, inputs, SOC & Talent Card) — live since 2026-12-20

Detailed rules and decisions: **`docs/PISTE_V3_PLAN.md`**. Everything is computed on save / on view; the manual batch buttons of v2 are gone (admin "Recalculate" tools remain for rule changes).

| Page | Backend | What it does |
|---|---|---|
| Piste → Sporttest (`/piste/results`) | `routes/piste.py` | Matrix athletes × 16 disciplines per Piste year, station entry mode (per coach station), single-athlete form, `n/a` (raw 9999) for not performed. Points from `scoretables`, aggregates recomputed on every save. From 2027 a real 0 counts in the average; years ≤ 2026 frozen. |
| Competitions → results | `routes/competitions.py` + `services/competition_scoring.py` | Result entry/edit/delete (years ≥ 2027); on save: average per dive, JEM/EM/WM %, team flags, `PisteRefPoints{Y}%`. 957/957 results of 2026 reproduce v2. |
| Piste → Competition evaluation (`/piste/competitions`) | `routes/piste_evaluation.py` | Per athlete & year: Top 3 by % of the age reference (all heights), performance points (30), development vs. previous 2 seasons (6), quality per result (5). |
| Piste → Inputs (`/piste/inputs`) | `routes/piste_soc.py` + `services/soc.py` | Questionnaire Q1–Q10, hours/week, start year, environment, Mirwald, flags – stored in the v2 tables. |
| Piste → SOC & Talent Card (`/piste/soc`) | same | 11 components, total (max 87), minimums by age, competition team flags, card decision; expandable breakdown; "Publish to v2 table" writes `socadditionalvalues`. 2026 cards identical to v2. |

Frozen years: a Piste year is either **open** (live calculation, editable) or **closed** (snapshot in the v2 tables, read-only) – table `piste_years` (`sqltables/create_piste_years_v3.sql`), admin action "Close Piste year" on the SOC page; 2024–2026 are closed by migration and cannot be reopened. Status flags: injured = info only, foreign = max. Regional, withdrawn "national" = max. Regional, withdrawn "full" = no card.

## 7. Auth

- **Production** (`AUTH_MODE=easyauth`, since 2026-12-20): Microsoft / Entra sign-in via Azure App Service Authentication; roles from Entra groups
  (`sad-divingeval-admin` → admin, `sad-divingeval-federation` → federation, `sad-divingeval-club` → club; no group → no access).
  Setup, adding users, deployment and rollback: **`docs/PRODUCTION_V3.md`**.
- **Local development** (`AUTH_MODE=dev`, default): mock login, any password, role from the e-mail
  (`admin@example.com` → admin, `federation@…` → federation, otherwise athlete).

---

## 8. Open points / next steps

1. Piste: CSV import of Sporttest / results / questionnaire; reference-table maintenance UI (scoretables, agecategories, pisterefminpoints, pisterefcomppoints, selectionpoints, thresholds); questionnaire item texts; the official PISTE document must be adapted to the v2 practice (Top 3 across all heights).
2. Judge evaluation thresholds (`passed`), course reminder workflow.
3. `nationalteam` to be derived from squad membership instead of manual flag.
5. Widen write permissions beyond Admin (federation/club/coach per station) once roles are final; club-scoped data for the club role.
