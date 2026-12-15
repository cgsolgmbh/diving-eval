# Competition & Piste Results Logic

## Competition Data Structure

### Fields
- `id`: integer (Primary Key)
- `name`: string - Name des Wettkampfes
- `start_date`: date - Datum des Wettkampfes
- `location`: string - Ort des Wettkampfes
- `type`: enum - "National" oder "International"
- `pisteyear`: integer - Für welches Piste-Jahr zählt dieser Wettkampf (z.B. 2026, 2027)
- `year`: integer - Kalender-Jahr des Wettkampfes

### Qualifikations-Flags (Checkboxen bei Erfassung)
- `qual_regional`: boolean - Zählt für Regional-Qualifikation
- `qual_national`: boolean - Zählt für National-Qualifikation
- `qual_jem`: boolean - Zählt für JEM-Qualifikation
- `qual_em`: boolean - Zählt für EM-Qualifikation
- `qual_wm`: boolean - Zählt für WM-Qualifikation
- `qual_piste`: boolean - Zählt für Piste-Qualifikation

## Competition Results Data Structure

### Fields
- `id`: integer (Primary Key)
- `athlete_id`: integer (Foreign Key to Athlete/Person)
- `competition_id`: integer (Foreign Key to Competition)
- `athlete_name`: string - Name des Springers
- `discipline`: enum - Disziplin des Sprungs:
  - "Springbrett 1m" (1m Springboard)
  - "Springbrett 3m" (3m Springboard)
  - "Plattform" (10m Platform)
  - "Synchro 1m" (Synchronized 1m)
  - "Synchro 3m" (Synchronized 3m)
  - "Synchro Plattform" (Synchronized 10m Platform)
  - "High Diving" (Kunstsprünge)
  - "High Diving 20m"
  - "High Diving 27m"
- `kategorie`: enum - Altersklasse:
  - "Jugend A" (Youth A)
  - "Jugend B" (Youth B)
  - "Jugend C" (Youth C)
  - "Jugend D" (Youth D)
  - "Elite"
- `prefin`: enum - Wettkampf-Phase:
  - "Vorkampf" (Qualification)
  - "1/2 Finale" (Semi-Final)
  - "Finale" (Final)
  - "FinalOnly" (Direct Final without qualification)
- `points`: number - Punkte erreicht durch den Springer
- `difficulty`: number (optional) - Schwierigkeitsgrad (momentan nicht gefüllt, kann aber zur Verfügung gestellt werden)
- `percentage_to_limit`: number - Prozentuale Auslastung der Limite (berechnet aus points und reference table)

## Top3 Filtering Logic

### How it Works
1. User selects a **pisteyear** (or views "All")
2. For each athlete, find all results in competitions with that **pisteyear**
3. Filter to only competitions where **qual_piste = true**
4. Sort results by **percentage_to_limit** (highest first)
5. Take the **top 3 results** (by % value)
6. Display these Top3 results highlighted

### Examples
- **Alice Müller, pisteyear 2026**:
  - Swiss National (480% → Springbrett 3m)
  - Youth Cup (490% → Springbrett 3m)
  - Regional (465% → Springbrett 1m)
  - → Top3: 490%, 480%, 465%

- **Bob Schmidt, pisteyear 2027**:
  - Winter Invitational (520% → Plattform)
  - Spring Series (500% → Springbrett 3m)
  - → Top2 only (needs 3 competitions for Top3)

## Points Calculation

### Reference Tables (SQL Database)
The existing reference tables store qualification benchmarks and points mappings:
- `pisterefcompresults` - Result references (benchmarks)
- `pisterefcomppoints` - Points by result range
- `pisterefminpoints` - Minimum points required
- `pistereftrainingtime` - Training time requirements
- `pistereftrainingsince` - Training since date

**IMPORTANT**: These tables contain existing data that MUST NOT be deleted or modified.

### Percentage to Limit Calculation

When a result is saved:
1. **User enters**: discipline, kategorie, points
2. **Backend looks up**: Max points for (discipline, kategorie) from reference table
3. **Backend calculates**: 
   ```
   percentage_to_limit = (points / max_points_for_category) * 100
   ```
4. **Backend saves**: result with calculated percentage_to_limit

### Example Lookup
- Athlete enters: "1m", "Jugend A", points = 425
- Reference table lookup: max_points for "1m" in "Jugend A" = 450
- Calculation: (425 / 450) * 100 = 94.4%
- Saves: percentage_to_limit = 94.4

### Backend API Flow for Creating Results

POST `/competition-results`
```json
{
  "competition_id": 1,
  "athlete_id": 5,
  "discipline": "1m",
  "kategorie": "Jugend A",
  "prefin": "Vorkampf",
  "points": 425.50,
  "difficulty": 3.2
}
```

Backend processing:
1. Validates all required fields
2. Looks up max points from `pisterefcompresults` (discipline='1m', kategorie='Jugend A')
3. Calculates: percentage_to_limit = (425.50 / 450) * 100 = 94.56%
4. Applies birth quarter bonus if needed
5. Saves complete result to `competition_results` table
6. Returns result with calculated percentage_to_limit

## Birth Quarter Bonus

Adjustment applied based on birth quarter:
- Q1 (Jan-Mar, months 1-3): **-1.0 point** (youngest)
- Q2 (Apr-Jun, months 4-6): **-0.5 point**
- Q3 (Jul-Sep, months 7-9): **+0.5 point**
- Q4 (Oct-Dec, months 10-12): **+1.0 point** (oldest)

Applied to final score after points calculation.

## Disciplines & Synchronized Events

### Solo Disciplines
- 1m (1m Springboard)
- 3m (3m Springboard)
- Platform (10m Platform)
- High Diving (Kunstsprünge)
- High Diving 20m
- High Diving 27m

### Synchronized Disciplines
**Same-Sex (Women or Men):**
- 1m Synchro
- 3m Synchro
- Platform Synchro

**Mixed Pairs (Man + Woman):**
- 1m Synchro Mixed
- 3m Synchro Mixed
- Platform Synchro Mixed

**Important:** Mixed pairs have DIFFERENT reference qualification values than same-sex pairs!

Example:
- 3m Synchro Elite: max_points = 530
- 3m Synchro Mixed Elite: max_points = 520 (usually lower due to different difficulty levels)

**Important**: One athlete can have MULTIPLE results per competition!

Example for Swiss National Championship 2026:
- Alice Müller → Springbrett 1m (Vorkampf) → 425 points
- Alice Müller → Springbrett 3m (Vorkampf) → 480 points
- Alice Müller → Plattform (Vorkampf) → 455 points

Each is a separate row in competition_results table with same `athlete_id` and `competition_id` but different `discipline` and `prefin`.

## Data Flow

1. **Competition Entry Form**
   - Admin/Federation enters: Name, Date, Location, Type, PisteYear
   - Checks qualifications: Regional, National, JEM, EM, WM, Piste
   - Saves to `competitions` table

2. **Result Entry Form** (Piste Results)
   - Admin/Federation selects: Competition, Discipline, Athlete, Category, PreFin, Points
   - System calculates: percentage_to_limit (from reference table)
   - Saves to `competition_results` table

3. **Display in Competitions View**
   - Shows all results filtered by competition
   - Can filter by athlete name, year, discipline (future)
   - Top3 toggle shows only the 3 best results per athlete in selected pisteyear

4. **Display in Piste Results View** (future)
   - Shows piste-specific results
   - Rankings
   - Qualification status per category
