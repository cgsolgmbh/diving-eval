# Piste Logic & Workflow

> **Status**: Draft - will be refined as requirements become clearer
> **Last Updated**: 2026-12-14
> **Owner**: Christian Greuter

---

## Overview

**Piste** is the platform diving evaluation system for Swiss Aquatics competitions. It manages:
- Athlete registration for platform diving events
- Competition results tracking
- Reference data (scoring benchmarks, training requirements, qualification rules)
- Role-based access to results and administration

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
_Core Piste evaluation system_

**Steps** (to be detailed):
1. TBD

**Who can access**: Admin, Federation
**Current pain point**: _[To be documented]_

---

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

### Current Understanding (from v2)
_[To be detailed with formulas]_

**Examples needed**:
- How is final score calculated?
- What role do `pisterefcomppoints` play?
- Are there minimum qualifying scores?
- Special rules for synchro events?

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

## Next Steps to Complete This Document

1. ✅ Workflow structure created
2. ⏳ Detail each workflow step-by-step
3. ⏳ Document specific scoring formulas
4. ⏳ List current pain points with examples
5. ⏳ Confirm role-based access rules
6. ⏳ Add validation rules & edge cases

**When ready**: Backend developer uses this doc to build API endpoints + business logic

