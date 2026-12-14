# Role-Based Access Control (RBAC) - v3 Design

## Overview
This document defines which roles can read/write to which features.
**Design principle**: Easy to adjust without code changes.

---

## Roles (4 core + Guest)

```
Admin       → Full system access
Federation  → Manage competitions, judges, view all data
Club        → Manage own athletes, view results
Athlete     → View own results only
Guest       → Limited read-only (via invite link)
```

---

## Feature Access Matrix

### Wettkampfresultate (Competition Results)
| Role | Read | Write | Notes |
|------|------|-------|-------|
| Admin | ✓ | ✓ | Full access, all competitions |
| Federation | ✓ | ✓ | Full access, all competitions |
| Club | ✓ (own) | ✓ (own) | Only for their club's athletes |
| Athlete | ✓ (own) | - | Read own results only |
| Guest | ✓ (public) | - | Read-only via invite |

**Current Status**: Clubs can read "Piste Results", maybe also "Wettkampfresultate" if not sensitive?

---

### Piste Results
| Role | Read | Write | Notes |
|------|------|-------|-------|
| Admin | ✓ | ✓ | Full access |
| Federation | ✓ | ✓ | Full access |
| Club | ✓ | - | Read-only (club requested) |
| Athlete | ✓ (own) | - | Own results only |
| Guest | - | - | No access |

---

### Athletes Management
| Role | Read | Write | Notes |
|------|------|-------|-------|
| Admin | ✓ | ✓ | Full access |
| Federation | ✓ | ✓ | Full access |
| Club | ✓ (own) | ✓ (own) | Manage own club's athletes |
| Athlete | ✓ (own) | ✓ (own) | View & update own profile |
| Guest | - | - | No access |

---

### Competitions Management
| Role | Read | Write | Notes |
|------|------|-------|-------|
| Admin | ✓ | ✓ | Full access, create/edit/delete |
| Federation | ✓ | ✓ | Full access |
| Club | ✓ | - | View only, register athletes |
| Athlete | ✓ | - | View only |
| Guest | ✓ (public) | - | View public competitions only |

---

### Judges Management (NEW in v3)
| Role | Read | Write | Notes |
|------|------|-------|-------|
| Admin | ✓ | ✓ | Full access, manage all judges |
| Federation | ✓ | ✓ | Manage judge status, assignments |
| Club | ✓ (own) | - | View own club's judges |
| Athlete | - | - | No access |
| Guest | - | - | No access |

---

### Admin Panel
| Role | Read | Write | Notes |
|------|------|-------|-------|
| Admin | ✓ | ✓ | Full access to system settings |
| Federation | - | - | No access |
| Club | - | - | No access |
| Athlete | - | - | No access |
| Guest | - | - | No access |

---

## How to Implement in v3

### Backend (FastAPI)
```python
# In app/auth/roles.py

from enum import Enum

class Role(Enum):
    ADMIN = "admin"
    FEDERATION = "federation"
    CLUB = "club"
    ATHLETE = "athlete"
    GUEST = "guest"

# Example route protection
from fastapi import Depends
from app.auth.roles import Role, require_role

@app.get("/api/piste-results")
def get_piste_results(current_user = Depends(require_role([Role.ADMIN, Role.FEDERATION, Role.CLUB]))):
    # Only admin/federation/club can access
    ...
```

### Frontend (React)
```typescript
// In src/context/AuthContext.tsx

export type UserRole = 'admin' | 'federation' | 'club' | 'athlete' | 'guest';

// Use in components:
{userRole === 'admin' && <AdminPanel />}
{(userRole === 'admin' || userRole === 'federation') && <CompetitionManager />}
```

---

## Adding New Roles Later

**Super simple in v3**:
1. Add to `Role` enum in backend
2. Update matrices above
3. Update role checks in routes/components
4. No database migration needed (roles stored in Entra ID)

---

## Guest Access (via Email Invite)

**Example**: Invite `president@vzw.ch` to view Piste Results

**How it works**:
1. Admin sends invite link
2. Guest signs in with their email (via Entra ID)
3. App checks if email is in guest access list
4. Guest sees read-only results

**Implementation**: Guest emails stored in `guestaccess` table, checked on login

---

## To Be Decided

- [ ] Should "Wettkampfresultate" be readable by clubs?
- [ ] Should "Judges" be a separate section or under "Admin"?
- [ ] Can athletes edit their own profile?
- [ ] Do guests need different access per competition?

**Note**: All decisions can be changed later without touching code (just update this matrix).
