# Piste Logic & Workflow

> **Status**: Draft - will be refined as requirements become clearer
> **Last Updated**: 2026-12-14
> **Owner**: Christian Greuter

---

## Overview

**Piste** is a comprehensive athlete evaluation system that combines multiple data sources:

1. **Sporttest** - Training-based athletic assessment
2. **Resultatsverbesserungen** - Performance improvements tracking
3. **Qualitätsverbesserungen** - Quality improvements tracking
4. **Wettkampfresultate** - Competition results (from competitions module)

All these components contribute **points** that determine **Talentcard Status** (Regional or National).

**Important**: Piste is SEPARATE from Competitions, but competition results feed into Piste evaluation.

---

## Main Workflows

### Workflow 1: Wettkampfresultate (Competition Results)
_Enter and manage competition diving results_

**Steps** (to be detailed):
1. Select competition
2. Select athlete & discipline
3. Enter scores/results
4. System calculates final score
5. Submit/Save results

**Who can access**: Admin, Federation, Club (read-only)
**Current pain point**: _[To be documented - e.g., "need too many clicks to get from athlete list to scoring"]_

---

### Workflow 2: Piste (Platform Management)
_Core Piste evaluation system - Sporttest, Results improvements, Quality improvements_

**Components:**
1. Sporttest scores (training-based assessment)
2. Resultatsverbesserungen (performance improvements)
3. Qualitätsverbesserungen (quality improvements)
4. Wettkampfresultate (competition results feed in)

All components = **Piste Points** → Determines if **qual_piste=Regional** or **qual_piste=National**

**Who can access**: Admin, Federation (write), Club/Athlete (read-only)

---

### Talentcard Status Logic (CRITICAL!)

**Talentcard determination requires BOTH conditions:**

✅ **Condition 1 (Piste)**: qual_piste must be True
- Regional: Piste regional qualification reached
- National: Piste national qualification reached

✅ **Condition 2 (Competition)**: Competition result in PisteYear must reach qualification
- Regional: Wettkampfresultat reaches Regional threshold (via reference table)
- National: Wettkampfresultat reaches National threshold (via reference table)

**Result Combinations:**
- 2x Yes National → **Talentcard National** ✅
- 2x Yes Regional → **Talentcard Regional** ✅
- 1x Yes National + 1x Yes Regional → **Talentcard Regional** (worst-case)
- Any "No" → No Talentcard

**Example:**
- Athlete reaches `qual_piste=National` ✓
- AND athlete achieves National-level competition result in PisteYear ✓
- → **Talentcard National**

---

**IMPORTANT**: This logic links Piste module with Competitions module!
- Piste qualification alone is NOT sufficient
- Competition result alone is NOT sufficient
- BOTH must be achieved in the same PisteYear

## Role-Based Access Control (RBAC) - v3 Design

### Quick Reference Matrix
_This is flexible and can be adjusted per workflow_

| Feature | Admin | Federation | Club | Athlete | Guest |
|---------|-------|-----------|------|---------|-------|
| **Wettkampfresultate** | R/W | R/W | R (own club) | R (own) | - |
| **Piste Results** | R/W | R/W | R | - | - |
| **Athletes** | R/W | R | R (own club) | R (own) | - |
| **Competitions** | R/W | R/W | R | R | - |
| **Admin Panel** | R/W | - | - | - | - |

**Legend**: R = Read, W = Write, R (own) = Can only see own data

### How Roles Work in v3
- **Admin**: Full system access (setting up competitions, managing users, system config)
- **Federation**: Manage competitions, judge assignments, view all results
- **Club**: Manage own athletes, view own results & public competitions
- **Athlete**: View personal results only
- **Guest**: Limited read-only access via invite link (e.g., `president@vzw.ch`)

**How to add new roles**: New roles just need a row in the RBAC table + middleware checks in backend

---

## Reference Tables (Database)

| Table | Purpose | Status |
|-------|---------|--------|
| `pisterefcompresults` | Competition qualification benchmarks | Used in v2 |
| `pisterefminpoints` | Minimum points required | Used in v2 |
| `pisterefcomppoints` | Competition points mapping | Used in v2 |
| `pistereftrainingtime` | Training duration requirements | Used in v2 |
| `pistereftrainingsince` | Min training time before eligibility | Used in v2 |
| `pisteresults` | Actual competition results | Used in v2 |
| `scoretables` | Scoring conversion tables | Used in v2 |

**Note**: v3 will use these unchanged from v2. No DB migration needed.

---

## Scoring & Calculation Rules

### Birth Date Quarter (Q1-Q4) & Bonus/Malus Points
**CONFIRMED from v2 code (app.py:4753)**

Birth quarter determines **bioagevalue** (bonus/malus points):

| Quarter | Months | Points | Category |
|---------|--------|--------|----------|
| **Q1** | Jan-Mar (1-3) | **-1.0** | Nachteil (Youngest in age group) |
| **Q2** | Apr-Jun (4-6) | **-0.5** | Leicht Nachteil |
| **Q3** | Jul-Sep (7-9) | **+0.5** | Leicht Vorteil |
| **Q4** | Oct-Dec (10-12) | **+1.0** | Vorteil (Oldest in age group) |

**Storage:** `socadditionalvalues` table, field `bioagevalue`

**Calculation:**
```python
bioage_map = {"q1": -1, "q2": -0.5, "q3": 0.5, "q4": 1}
bioagevalue = bioage_map.get(str(bioage).lower(), 0)
```

**Applied in:** Final score calculation as adjustment factor

### Current Understanding (from v2)
_[To be detailed with formulas]_

**Examples needed**:
- How is final score calculated?
- What role do `pisterefcomppoints` play?
- Are there minimum qualifying scores?
- Special rules for synchro events?
- When/how is quarter bonus applied?

---

## Current Pain Points (Anforderungen)

### UI/UX Issues
1. _[To be documented - e.g., "Too many scattered clicks to enter results"]_
2. _[To be documented]_

### Business Logic Issues
1. _[To be documented]_

---

## Design Principle for v3

**"Grouped workflows, not scattered features"**

The new menu should organize by:
- **Athletes** - manage athlete data
- **Piste** - manage platform diving
- **Competitions** - manage & view competition results
- **Judges** - manage judge assignments & status (new module)
- **Admin** - system configuration

Each section can expand later without cluttering the main menu.

---

## Athletes Data Model

### Athlete Fields (for Add/Edit)
- `first_name` - Vorname (text, required)
- `last_name` - Nachname (text, required)
- `sex` - Geschlecht (M/F, dropdown, required)
- `birth_date` - Geburtsdatum (date input, YYYY-MM-DD)
  - Fallback: `01.01.YYYY` if unknown
  - **Used in:** Quarter calculation (Q1-Q4) for Piste scoring
- `club` - Klub (dropdown from clubs table, required)
- `category` - Age Category (auto-calculated from birth_date)

### Club Selection
Clubs are loaded from `clubs` table (or similar reference table)

