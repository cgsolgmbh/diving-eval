# Piste Table Schemas (v3 Blueprint)

> **Purpose**: Document the database tables used in Piste calculation
> **Updated**: 2026-12-16
> **Source**: Analysis of v2 code (app.py, db.py)

---

## Overview

Piste uses multiple interconnected tables:
1. **scoretables** - Maps test results to points (Scoring-Tabelle)
2. **socadditionalvalues** - Stores actual athlete test results
3. **pisterefcompresults** - Competition qualification benchmarks
4. **pisterefcomppoints** - Competition-to-points mapping

---

## Table 1: `scoretables` (Scoring-Tabelle)

**Purpose**: Convert test measurements into points

**Used for**: 
- Converting sporttest values (height, strength tests, etc.) into standardized points
- Different scoring ranges per discipline, category, and sex

**Schema (v2 structure)**:
```sql
CREATE TABLE scoretables (
  id INT PRIMARY KEY,
  discipline_id INT,          -- e.g., 1m, 3m, Platform, etc.
  category VARCHAR(50),       -- e.g., "Jugend A", "Jugend B", "Elite"
  sex CHAR(1),               -- "M" or "F"
  result_min DECIMAL(10,2),  -- Minimum measurement value
  result_max DECIMAL(10,2),  -- Maximum measurement value
  points DECIMAL(10,2)       -- Points awarded for this range
);
```

**Examples**:
| discipline_id | category | sex | result_min | result_max | points |
|---|---|---|---|---|---|
| 102c | Jugend A | F | 2.0 | 2.5 | 1.0 |
| 102c | Jugend A | F | 2.5 | 3.0 | 2.0 |
| 102c | Jugend A | F | 3.0 | 3.5 | 3.0 |

**v3 Usage**:
- When saving Sporttest result with value "2.7" for "102c" in "Jugend A" (Female)
- System looks up scoretables for matching range
- Returns corresponding points (e.g., 2.0)

---

## Table 2: `socadditionalvalues` (Actual Results)

**Purpose**: Store athlete's test results with calculated points

**Schema (v2 structure)**:
```sql
CREATE TABLE socadditionalvalues (
  id INT PRIMARY KEY,
  athlete_id INT,            -- Foreign key to People
  PisteYear INT,            -- e.g., 2026, 2027
  test_name VARCHAR(255),    -- e.g., "Pistetest 2026"
  test_date DATE,           -- When test was performed
  
  -- Physical Measurements (CM)
  bodysize DECIMAL(10,2),
  upper_body_size DECIMAL(10,2),
  jump_height DECIMAL(10,2),
  pike_position DECIMAL(10,2),
  
  -- Diving Notes (0-5, Points)
  c102 DECIMAL(10,1),
  c202 DECIMAL(10,1),
  c302 DECIMAL(10,1),
  c402 DECIMAL(10,1),
  
  -- Strength Tests (0-5, Points)
  shoulder_level INT,
  shoulder_ext INT,
  split INT,
  
  -- Endurance (Counts/Seconds)
  abs_wallbar INT,
  handstand INT,
  pullup INT,
  global_core INT,
  
  -- Meta
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  bioagevalue DECIMAL(10,1)  -- Birth quarter bonus/malus (-1.0 to +1.0)
);
```

**v3 Integration**:
- Sporttest entry form saves directly to this table
- One row per athlete per test session (per PisteYear)
- Points already calculated or stored as entered

---

## Table 3: `pisterefcompresults` (Competition Benchmarks)

**Purpose**: Define qualification thresholds for competition results

**Schema (v2 structure)**:
```sql
CREATE TABLE pisterefcompresults (
  id INT PRIMARY KEY,
  category VARCHAR(50),              -- e.g., "Jugend A", "Elite"
  sex CHAR(1),                      -- "M" or "F"
  
  -- Top 3 competition results thresholds
  competition1 DECIMAL(10,2),       -- Best competition result points needed
  competition2 DECIMAL(10,2),       -- 2nd best result points needed
  competition3 DECIMAL(10,2),       -- 3rd best result points needed
  
  -- Qualification levels
  qual_regional DECIMAL(10,2),      -- Regional qualification threshold
  qual_national DECIMAL(10,2),      -- National qualification threshold
  qual_jem DECIMAL(10,2),           -- Junior European Championship
  qual_em DECIMAL(10,2),            -- European Championship
  qual_wm DECIMAL(10,2)             -- World Championship
);
```

**Example**:
| category | sex | competition1 | qual_regional | qual_national |
|---|---|---|---|---|
| Jugend A | F | 400.0 | 450.0 | 550.0 |
| Jugend A | M | 420.0 | 480.0 | 580.0 |
| Elite | F | 500.0 | 600.0 | 700.0 |

**v3 Usage**:
- When athlete completes competition result
- System looks up threshold for their category/sex
- Determines if they achieved regional/national qualification

---

## Table 4: `pisterefcomppoints` (Points Mapping)

**Purpose**: Convert competition scores to standardized points

**Schema (v2 structure)**:
```sql
CREATE TABLE pisterefcomppoints (
  id INT PRIMARY KEY,
  discipline VARCHAR(50),           -- e.g., "1m", "3m", "Platform"
  category VARCHAR(50),            -- e.g., "Jugend A", "Elite"
  sex CHAR(1),                      -- "M" or "F"
  
  -- Scoring range
  score_min DECIMAL(10,2),          -- Minimum competition score
  score_max DECIMAL(10,2),          -- Maximum competition score
  points DECIMAL(10,2),             -- Points awarded
  
  max_points DECIMAL(10,2)          -- Maximum possible points for this combo
);
```

**v3 Usage**:
- Calculates `percentage_to_limit` in Competition Results
- Formula: `(achieved_points / max_points) * 100`
- Determines Top3 filtering in Competitions module

---

## Data Flow in v3 Piste

```
1. Athlete takes Sporttest
   ↓
2. Scores entered in AddSporttestForm
   ↓
3. Scores saved to socadditionalvalues table
   ↓
4. Points calculated using scoretables lookup
   ↓
5. Results aggregated for Piste qualification
   ↓
6. Combined with competition results (pisterefcompresults)
   ↓
7. Talentcard status determined
```

---

## Key Differences v2 → v3

| Aspect | v2 | v3 |
|--------|----|----|
| **Sporttest Entry** | Streamlit app | React form in Piste module |
| **Storage** | Direct SQL insert | API endpoint + DB |
| **Points Calc** | Backend calculation | Backend (lookup + math) |
| **Display** | Streamlit table | React tables/dashboards |

---

## Next Steps

1. Create API endpoints for Sporttest CRUD (`/api/piste/sporttest`)
2. Implement scoretables lookup in backend
3. Build Sporttest Results display/ranking view
4. Integrate Talentcard calculator (Piste + Competition combo)
5. Create Qualification Dashboard

