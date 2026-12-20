# Piste in v3 – Plan & Decisions

> Status: Plan (2026-12-20). Source: v2 `app.py` analysis, `HowTo.docx` (v2 user manual), live DB inspection.
> Piste = selection basis for the **Swiss Olympic Talent Card** (Regional / National) of juniors.
> Guiding rule from the product owner: **v2 may be simplified – compute on save, store in one obvious place, no manual "recalculate" buttons in daily use.**

> ⚠️ `docs/PISTE_TABLE_SCHEMAS.md` describes the Sporttest storage **wrongly** (it assumed wide columns in `socadditionalvalues`). The real model is below. The real DDL is in `sqltables/create_tables_azure.sql`.

---

## 1. What Piste consists of (v2 reality)

| Element | Input | Stored in (v2) | Converted to points via |
|---|---|---|---|
| **Sporttest** | 15 physical tests per athlete & year | `pisteresults` (one row per athlete × discipline × TestYear: `raw_result`, `points`, `category`, `sex`) | `scoretables` (discipline × category × sex → 1..5 points) → aggregate rows `PisteTotalPoints`, `PistePointsDurchschnitt`, `PisteTotalinPoints` → SOC field `piste` |
| Competition performance | `compresults` (Top3 of the year vs. age reference `pisterefcomppoints`) | `pisterefcompresults` (refaverage, pointsaverageref%, performance) | scoretables `CompPerfPointsCalc` → `competitions`, `CompPerfQualityCalc` → `quality`, `CompPerfEnhance` → `compenhancement` |
| Training questionnaire | q1..q10 (0–5), hours/week, training since | `trainingsperformance` | `trainingperf = q2+q3+q4+q5+q7+q8+q9+q10`, `resilience = q1+q6`, `pistereftrainingtime`, `pistereftrainingsince` |
| Environment | 0–100 | `pisteenvironment.toolenvvalue` | taken as is |
| Biology | birth quarter (q1..q4), Mirwald stage (1/2/3) | `athletes.bioage`, `pistemirwald` | `{q1:-1,q2:-0.5,q3:+0.5,q4:+1}`, `{3:+1,2:0,1:-1}` |
| Status flags | injured / foreign / withdrawn per year | pseudo-rows in `socadditionalvalues` (`toolenvironment` = `injuryflags`/`foreignflags`/`withdrawflags`) | withdrawn → noCard; foreign → max. Regional; injured → display only |
| **SOC total** | sum of the 11 fields above | `socadditionalvalues` (one row per athlete × PisteYear) | `pisterefminpoints` by age → `pisteminregio` / `pisteminnational` |
| **Talent Card** | SOC minimum **and** competition team flag (`CompPointsNationalTeam` / `CompPointsRegionalTeam` from `compresults.NationalTeam/RegionalTeam`, 90 % / 70 % of reference) | `socadditionalvalues.talentcard` = National / Regional / noCard | both conditions in the same PisteYear |

v2 order of operations: Sporttest entry → "Piste Punkte neu berechnen" (creates the aggregate rows!) → competition results → "Wettkampfbewertung" (team flags) → "Piste RefPoint Analyse" (percent, Top3, development) → optional inputs → "SOC Full Calculation" (deletes & rebuilds the year).

---

## 2. Sporttest rules (exact, from v2 code)

- **Category** = `agecategories` row with `min_age ≤ (TestYear − vintage) ≤ max_age` (Jugend D 1–11, C 12–13, B 14–15, A 16–18, Elite 19+).
- **Sex** from `athletes.sex` (`male`/`female`); `scoretables.sex` is `Male`/`Female`.
- **Points**: exact match on `discipline_id`, `category`, `sex`; first range (ascending `result_min`) with `result_min ≤ raw ≤ result_max` (inclusive) → `points`; no interpolation, no rounding; **no match → 0**.
- **No points** for `BodySize`, `UpperBodySize`, `BodyWeight` (measurements only).
- `raw = 9999` meant "not performed" → 0 points (the guard was effectively broken in v2).
- Values `≤ 0` are not saved.
- Storage: upsert on `(athlete_id, discipline_id, TestYear)`; `TestYear` stored as text; no timestamp.
- **Aggregates** (v2 only in the recalculation step): `single = points of non-excluded disciplines where points ≠ 0`;
  `PisteTotalPoints = round(sum, 2)`; `avg = round(sum / count, 2)`; `PistePointsDurchschnitt.raw = avg`;
  `PisteTotalinPoints.points = scoretable(PisteTotalinPoints, avg)` with "next higher band if in a gap" → this is the **`piste`** value of the SOC.
- 2026 reality check: 68 athletes, 17 test disciplines; `PisteTotalPoints` 20–60, `PistePointsDurchschnitt` 1.8–4.6.

### Known v2 inconsistencies → **v3 decisions (proposed)**

| Topic | v2 | v3 proposal |
|---|---|---|
| "not performed" | raw 9999 | **kept: raw 9999 = "n/a" (not performed / injured)** – v2 still reads the same table. UI offers an `n/a` button / accepts `n/a`, `x`, `-`; CSV import: empty cell = n/a. "Not entered yet" = no row. |
| zero-point disciplines in the average | excluded from sum **and** count | **DECIDED 2026-12-20:** from **Piste year 2027** a performed discipline with 0 points **counts** (0 is a real result); only n/a is excluded. **Years ≤ 2026 are frozen**: they keep the v2 rule (also when a value is corrected later) and cannot be recalculated in v3. Background: 2026 has 60 raw-0 rows for 302c/402c in Jugend C/D (= not performed; 302c/402c are not part of their test) and 10 real zeros in Jugend A/B. |
| 302c / 402c for Jugend C / D | entered as 0 | **not part of the test** → fields disabled in the UI, stored as n/a if sent |
| Rounding of avg for `piste` | 2 decimals (recalc) vs 1 decimal (SOC) | **2 decimals everywhere** |
| Scoretable gaps (e.g. 31.05 between band max 31.0 and next min 31.1) | 0 points | round raw to the table's precision (1 decimal) **before** matching |
| When aggregates are computed | only via manual "recalculate" | **immediately on every save/delete** of a Sporttest (per athlete & year); admin-only "recalculate year" stays as a tool for rule changes |
| Test name / test date | not stored | **dropped from the form** (no columns; TestYear = PisteYear) |
| TestYear vs PisteYear | implicitly equal | one field "Piste year" |

---

## 3. Implementation steps

### Step 1 – Sporttest (first)
Backend (`routes/piste.py`, new module):
- `GET /api/piste/disciplines` – the 15 input disciplines with unit, order, "scored" flag.
- `GET /api/piste/sporttest?year=` – one row per athlete: raw + points per discipline, total, average, `piste` points, category.
- `POST /api/piste/sporttest` – `{athlete_id, year, values:{disciplineName: raw|null}}` → category/sex → points → upsert `pisteresults` → recompute the 3 aggregate rows for that athlete & year. Admin only.
- `DELETE /api/piste/sporttest/{athlete_id}/{year}` – removes the athlete's rows for that year (+ aggregates).
- `POST /api/piste/recalculate/{year}` – admin tool after scoretable/agecategory changes.
Frontend (`PisteResultsPage` → "Sporttest" tab): year selector, matrix athletes × disciplines (points, raw as tooltip), totals, add / edit (reuse `AddSporttestForm` without test name/date, prefilled on edit), delete.

### Step 2 – Competition evaluation (feeds Piste) — **implemented 2026-12-20**
Service `backend/app/services/competition_scoring.py`, routes in `competitions.py` (result entry) and `piste_evaluation.py` (evaluation).
- **Per result (computed on save, stored in the v2 columns of `compresults`)**: AveragePoints = Points / dives (`agedives`), JEM/EM/WM status + % (`selectionpoints`, year = competition PisteYear, fallback calendar year), NationalTeam (qual-National required; Jugend C/D: % of age reference ≥ 90; others: best of JEM/EM/WM % ≥ 90; age-13 Jugend C: 100 %), RegionalTeam (qual-Regional required; % of age reference ≥ 70, fallback JEM %; no synchro for C/D), `PisteRefPoints{Y}%` = Points / `pisterefcomppoints[age]` (age at competition calendar year, 8–19, no Elite, no 1m/3m synchro for C/D), foreign athletes downgraded National → Regional. Verified: 957/957 results of 2026 match for AveragePoints, all limit % and reference %; team flags match except 20 Elite rows that v2 flagged without qual-National and 1 boundary case.
- **Per athlete & Piste year (computed live, nothing stored)**: eligible results → **Top 3 by % of the age reference, across all heights** (product owner 2026-12-20: v2 practice stays, 30 points possible with one height; the official document will be adapted) → refaverage → competition points via `CompPerfPointsCalc` (max 30) · **development** = refaverage vs. mean of the previous seasons, **window = 3 seasons** (current + 2 previous) → `CompPerfEnhance` (max 6) · **quality** = per top-3 result: average points per dive / quality reference of its own discipline, averaged → `CompPerfQualityCalc` (max 5). v2 compared the mean with the reference of the best result's discipline only; both methods are switchable (`top3_by`, `quality_method`), v3 defaults are the more exact ones.
- Historic Piste years (≤ 2026) are **frozen**: results cannot be created/edited/deleted and cannot be recalculated. The stored v2 Top3 summaries of 2026 (`pisterefcompresults`) are a stale snapshot (68/77 reproducible) and are not used by v3.
- UI: Competitions page → New Result / per-competition "+ Result", edit/delete per row (non-frozen years), "Recalculate {year}" admin tool · Piste → **Competition evaluation** page (per athlete: Top3 Ø %, performance points, development, quality, expandable details).

### Step 3 – Additional inputs — **implemented 2026-12-20**
Page **Piste → Inputs** (admin/federation; writes admin-only, Piste years ≤ 2026 frozen). One row per junior athlete, saved per row:
questionnaire Q1–Q10 (0–2 in 0.5 steps; Q2–Q5 + Q7–Q10 = training performance max 16, Q1 + Q6 = resilience max 4), hours/week, training start year,
environment 0–2, Mirwald stage 1–3, flags injured / foreign / withdrawn.
Storage stays in the v2 tables (`trainingsperformance`, `pisteenvironment`, `pistemirwald`; flags as the v2 pseudo-rows in `socadditionalvalues`) so the old tool keeps working; Mirwald duplicates are cleaned on save.

### Step 4 – SOC total & Talent Card — **implemented 2026-12-20**
Service `backend/app/services/soc.py`, page **Piste → SOC & Talent Card** (computed live, nothing stored):
`competitions` (30) + `compenhancement` (6) + `quality` (5) + `piste` (18, Sporttest PisteTotalinPoints) + `trainingperf` (16) + `resilience` (4) + `trainingtime` (2, `pistereftrainingtime[age][hours]`) + `trainingsince` (2, `pistereftrainingsince[age][years]`) + `toolenvironment` (2) + `bioagevalue` (±1) + `mirwaldvalue` (±1) = max 87 (= `pisterefminpoints.points_max`).
Card: `pisteminregio/national` from `pisterefminpoints[age]` **and** competition team flag of the same Piste year (`compresults.RegionalTeam/NationalTeam`); withdrawn → noCard; foreign (any year) → max Regional; injured = information only.
Verified: for 2026 the live v3 result gives **the same talent card as v2 for all 76 comparable athletes**; the v2-reproducible components (training, resilience, since, environment, bio, Mirwald) match exactly.
Differences to v2: athletes with a Sporttest but without competition results are included (v2 skipped them); no delete-and-rebuild; admin **"Publish {year} to v2 table"** writes the live values into `socadditionalvalues` for the old tool's views (years ≥ 2027 only).

### Piste year lifecycle (open → closed) — **implemented 2026-12-20**
Table `piste_years` (`sqltables/create_piste_years_v3.sql`; 2024–2026 seeded as closed = "evaluated with v2").
- **Open year**: everything is computed live on every page view (Sporttest aggregates are stored on save; Top 3 / development / quality / SOC / card are calculated from the current data and the current reference tables).
- **Close Piste year** (admin, Piste → SOC & Talent Card): writes the final snapshot into the v2 tables (`socadditionalvalues` for SOC + card, `pisterefcompresults` for the Top 3) and sets the year to `closed`. From then on the year is **read-only** (no Sporttest / result / input changes, no recalculation) and the SOC and Competition-evaluation pages show the **snapshot**, so later changes to score or reference tables never alter a finished year. **Reopen** is possible for years ≥ 2027 (recomputes live again until closed anew). Years ≤ 2026 are hard-frozen.
- "Publish to v2 table" (open years) writes the live SOC values without closing – only needed while the old tool's SOC views are still used.
- Performance: live SOC for ~80 athletes takes 1–3 s; closed years are plain reads.

### Status flags (Inputs) — rules
| Flag | Effect on the card |
|---|---|
| Injured | information only (as in v2) |
| Foreign | no National card; if the National conditions are met the athlete gets Regional. Applies if the athlete was flagged foreign in **any** year (v2 guard kept). |
| Withdrawn – **National only** | no National card, Regional still possible (new 2026-12-20; stored as `quality = withdrawn_national` in the v2 flag row) |
| Withdrawn – **Full** | no card (v2 "withdrawn") |

### Step 5 – Reference data maintenance (admin)
- scoretables, agecategories, pisterefminpoints, pisterefcomppoints, selectionpoints, thresholds – editable tables with history.

---

## 4. Open questions for the product owner
1. Average: exclude disciplines with 0 points (v2) or count them as 0?
2. Is `BodyWeight` still collected? (not in the v2 form, but a discipline exists)
3. Elite athletes: Sporttest is junior-only (no scoretable rows for Elite) – hide Elite in the Sporttest UI?
4. Step 2 thresholds (90 % / 70 %, age-13 rule) – unchanged?
