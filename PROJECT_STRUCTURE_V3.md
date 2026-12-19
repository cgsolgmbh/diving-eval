# Diving Evaluation v3 - Architecture

## Tech Stack
- **Frontend**: React 18 + TypeScript + Vite
- **Backend**: FastAPI (Python 3.11+)
- **Database**: Azure SQL Database (same as v2)
- **Auth**: Azure Entra ID + Guest Users
- **Hosting**: Azure App Service (no containers needed)

## Directory Structure

```
diving-eval-v3/
├── frontend/                    # React App
│   ├── src/
│   │   ├── components/         # Reusable UI components
│   │   │   ├── Layout/
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── Navbar.tsx
│   │   │   │   └── MainLayout.tsx
│   │   │   ├── Auth/
│   │   │   │   ├── LoginView.tsx
│   │   │   │   └── RoleGuard.tsx
│   │   │   ├── Athletes/
│   │   │   ├── Piste/
│   │   │   ├── Competitions/
│   │   │   ├── Judges/
│   │   │   └── Admin/
│   │   ├── pages/              # Page containers
│   │   ├── services/           # API calls
│   │   │   ├── authService.ts
│   │   │   ├── athleteService.ts
│   │   │   ├── pisteService.ts
│   │   │   └── api.ts           # Base API config
│   │   ├── hooks/              # Custom React hooks
│   │   ├── context/            # Role & Auth context
│   │   ├── types/              # TypeScript interfaces
│   │   ├── styles/             # CSS/Tailwind
│   │   └── App.tsx
│   ├── package.json
│   ├── vite.config.ts
│   └── tsconfig.json
│
├── backend/                     # FastAPI App
│   ├── app/
│   │   ├── main.py             # FastAPI app entry
│   │   ├── config.py           # Config & env vars
│   │   ├── auth/
│   │   │   ├── entra_id.py      # Azure Entra ID auth
│   │   │   └── roles.py         # Role-based access
│   │   ├── api/
│   │   │   ├── routes/
│   │   │   │   ├── athletes.py
│   │   │   │   ├── piste.py
│   │   │   │   ├── competitions.py
│   │   │   │   ├── judges.py
│   │   │   │   └── admin.py
│   │   │   └── dependencies.py
│   │   ├── db/
│   │   │   ├── connection.py    # SQL connection
│   │   │   ├── models.py        # SQLAlchemy ORM models
│   │   │   └── queries.py       # DB queries (same logic as v2)
│   │   ├── services/           # Business logic
│   │   │   ├── piste_service.py # Piste scoring logic
│   │   │   ├── athlete_service.py
│   │   │   └── scoring_service.py
│   │   └── middleware/         # Role enforcement
│   ├── requirements.txt
│   ├── .env.example
│   └── Dockerfile              # Optional for deployment
│
├── docs/
│   ├── ARCHITECTURE.md         # Design decisions
│   ├── PISTE_LOGIC.md         # Piste workflow documentation
│   ├── API.md                 # API endpoints
│   └── ROLES.md               # Role-based access matrix
│
├── .github/
│   └── workflows/             # CI/CD pipelines
│       ├── test.yml
│       └── deploy.yml
│
└── README.md
```

## Key Features v3

### 1. Role-Based Access Control (RBAC)
- **Admin**: Full access, manage users, system config
- **Federation**: View all data, manage competitions/judges
- **Club**: Manage own athletes, view competitions
- **Athlete**: View own data, submit results
- **Guest**: Limited read-only (via invite link)

### 2. Modern UI/UX
- Grouped navigation: Athletes | Piste | Competitions | Judges | Admin
- Workflow-guided forms (step by step, not scattered clicks)
- Real-time validation & feedback
- Responsive design (mobile-friendly)

### 3. Separation of Concerns
- Frontend handles UI only
- Backend handles all business logic
- DB queries isolated & reusable
- Clear API contracts

### 4. Azure Integration
- Entra ID login (+ guest email invites)
- App Service hosting (simple `git push deploy`)
- SQL Database (same as v2, no migration needed)
- Application Insights for monitoring

---

## Development Workflow

**Current Status**: v2 running on `main` branch
**New Status**: v3 development on `feature/diving-eval-v3` branch

### How to Run v3 Locally

#### Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate  # or: venv\Scripts\activate on Windows
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```
Runs on: http://127.0.0.1:8000 (Swagger: /docs). DB credentials in `backend/.env`
(`DB_USER=appsvc_user`, same as the v2 app – see `.streamlit/secrets.toml`).

#### Frontend
```bash
cd frontend
npm install
npm run dev
```
Runs on: http://localhost:5173. `frontend/.env` points the API to `http://127.0.0.1:8000/api`
(explicit IPv4 – Vite listens on `::1`, uvicorn on `127.0.0.1`).

Login (mock): any e-mail, any password; role from the e-mail (`admin@example.com` → admin,
`federation@…` → federation, otherwise athlete).

### Deployment
```bash
# Push to feature/diving-eval-v3 → runs tests
# When ready → PR to main → merge → auto-deploy v3 alongside v2
```

---

## Database (shared with v2, plus v3 tables)
- All v2 tables stay as they are; v3 reads **and writes** them with the same conventions as v2
  (`athletes`, `team`, `competitions`, `compresults`, `pisteresults`, …).
- New v3 tables (2026-12-19): `people`, `people_roles`, `judges`, `judge_evaluations`
  – created with `sqltables/create_people_v3.sql` (idempotent, additive, run as DB admin).
- Access: plain SQL via pypyodbc (`backend/app/db/connection.py`, auto-reconnect on dropped
  Azure connections). No ORM.
- Details, conventions and gotchas: **`docs/V3_IMPLEMENTATION_STATUS.md`**.

## Status (2026-12-19)
1. ✅ Branch `feature/diving-eval-v3`
2. ✅ People (athletes + multi-role persons), Judges (level/status/courses/evaluations), Clubs, Competitions – live on the production DB, Admin-only writes
3. ⏳ Piste: scoring, reference tables, result entry (`compresults`) – see `docs/PISTE_LOGIC_TEMPLATE.md`
4. ⏳ Real Entra ID login (currently mock login, role by e-mail)
5. ⏳ Judge evaluation thresholds, nationalteam from squad membership
