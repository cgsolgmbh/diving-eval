# 🏊 Diving Evaluation v3 - Complete Stack

Modern, role-based springboard & platform diving (Wasserspringen) evaluation system built with **React + FastAPI + Azure SQL**.

**Status**: ✅ People, Judges, Clubs, Competitions and Piste (Sporttest, competition evaluation, inputs, SOC & Talent Card, year closing) are live on the production DB (Admin-only writes). Piste 2027 runs in v3. Production: https://app-skthun-divingeval-v3.azurewebsites.net (Entra sign-in), v2 remains as fallback.

---

## 📂 Quick Links

- **Backend**: `backend/README.md` - FastAPI setup & API docs
- **Frontend**: `frontend/README.md` - React setup & component guide
- **Documentation**: 
  - `docs/PRODUCTION_V3.md` - **Production: URL, Entra sign-in & groups, adding users, deployment, rollback to v2**
  - `docs/V3_IMPLEMENTATION_STATUS.md` - **What is live, data model, API, decisions, open points (start here)**
  - `docs/PISTE_V3_PLAN.md` - **Piste in v3: rules, decisions, year lifecycle (Sporttest, competition evaluation, inputs, SOC & Talent Card)**
  - `docs/PISTE_LOGIC_TEMPLATE.md` - Piste workflow documentation (early draft)
  - `docs/COMPETITION_LOGIC.md` - Competition logic
  - `docs/RBAC.md` - Role-Based Access Control matrix
  - `docs/UI_DESIGN.md` - Modern UI design specs
  - `PROJECT_STRUCTURE_V3.md` - Architecture overview
  - `RUNBOOK.md` - Deployment, DB admin access (Entra), schema scripts
  - `sqltables/create_people_v3.sql` - v3 tables (people, roles, judges, evaluations)

---

## 🚀 Quick Start (5 minutes)

### Prerequisites
- Python 3.11+
- Node.js 18+
- Git

### 1. Clone & Setup Backend

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env with your settings

# Start server
python -m uvicorn app.main:app --reload
```

✅ Backend running at: `http://localhost:8000`  
📚 API docs at: `http://localhost:8000/docs`

### 2. Clone & Setup Frontend (new terminal)

```bash
cd frontend

# Install dependencies
npm install

# Start dev server
npm run dev
```

✅ Frontend running at: `http://localhost:5173`

### 3. Login

**Demo credentials** (use any email):
```
Email: admin@example.com
Password: (leave empty or any value)
```

You'll see:
- 🏠 Dashboard with stats
- 👥 Athletes - list & manage divers
- 🏊 Piste Results - evaluation scores
- 🏆 Competitions - manage events
- 👨‍⚖️ Judges - judge assignments (admin/federation only)
- ⚙️ Admin - settings & guest invites (admin only)

---

## 📊 Architecture Overview

```
Frontend (React + TypeScript)         Backend (FastAPI + Python)       Database (Azure SQL)
├─ Login Page                        ├─ POST /api/auth/login         ├─ athletes
├─ Dashboard                         ├─ GET /api/athletes            ├─ competitions
├─ Athletes (list/add/edit)    ←→    ├─ POST /api/athletes           ├─ compresults
├─ Piste Results (list/create) ←→    ├─ GET /api/piste/results       ├─ pisteresults
├─ Competitions (list/details) ←→    ├─ GET /api/competitions        ├─ pisterefcompresults
├─ Judges (list/manage)        ←→    ├─ GET /api/judges              ├─ scoretables
└─ Admin (settings/invites)    ←→    └─ GET /api/admin/settings      └─ [+ 15 more tables]
                                     
   Auth: JWT tokens stored in localStorage
   RBAC: Roles checked in middleware + frontend
   DB: Same SQL tables as v2 (zero migration risk)
```

---

## 🎯 Features

### ✅ Implemented
- [x] Modern React UI with Tailwind CSS
- [x] Responsive design (mobile-friendly)
- [x] Role-Based Access Control (5 roles)
- [x] JWT Authentication
- [x] API client with error handling
- [x] FastAPI backend with SQL connection
- [x] 5 main modules (Athletes, Piste, Competitions, Judges, Admin)
- [x] Database query functions (reuse from v2)
- [x] Dropdown navigation menu

### ⏳ TODO (Priority Order)
1. **Piste Scoring Logic** - Implement v2 scoring formulas in backend
2. **Form Validations** - Add client/server validation
3. **Data Persistence** - Wire up create/update/delete operations
4. **Guest Access** - Implement invite links
5. **Error Handling** - Comprehensive error boundaries
6. **Loading States** - Better UX during async operations
7. **Search/Filter** - Advanced filtering in tables
8. **Export** - CSV/Excel export for results
9. **Tests** - Unit & integration tests
10. **Deployment** - CI/CD pipeline to Azure

---

## 🛠️ Development Workflow

### Add a New Page

1. **Create component**:
```typescript
// frontend/src/pages/MyPage.tsx
import { MainLayout } from '../components/Layout/MainLayout';

export const MyPage: React.FC = () => (
  <MainLayout>
    <h1>My Page</h1>
  </MainLayout>
);
```

2. **Add route** in `frontend/src/App.tsx`:
```typescript
<Route path="/my-page" element={<ProtectedRoute><MyPage /></ProtectedRoute>} />
```

3. **Add menu item** in `frontend/src/components/Layout/TopNavbar.tsx`

### Add a New Backend Endpoint

1. **Create route** in `backend/app/api/routes/module.py`:
```python
@router.get("/my-endpoint")
async def my_endpoint(current_user = Depends(get_current_user)):
    return {"status": "success", "data": []}
```

2. **Include router** in `backend/app/main.py`

3. **Test** via Swagger: `http://localhost:8000/docs`

### Database Queries

Queries are in `backend/app/db/queries.py`. All use v2 logic - no changes needed!

```python
# Example usage in a route
athletes = AthleteQueries.get_all_athletes(db)
```

---

## 🔐 Authentication & Authorization

### How It Works
1. User logs in via `/api/auth/login`
2. Backend returns JWT token (valid 24 hours)
3. Frontend stores token in localStorage
4. All requests include `Authorization: Bearer <token>`
5. Backend verifies token and checks role

### Roles & Permissions

| Role | Access Level | Can Do |
|------|--------------|--------|
| **Admin** | Full | Everything - manage users, system config |
| **Federation** | High | Manage competitions, judges, view all data |
| **Club** | Medium | Manage own athletes, view own data |
| **Athlete** | Low | View own results & public data |
| **Guest** | Minimal | View public results (via invite) |

See `docs/RBAC.md` for detailed matrix.

---

## 📦 Project Structure

```
root/
├── backend/                    # FastAPI + Python
│   ├── app/
│   │   ├── auth/              # Authentication & RBAC
│   │   ├── api/routes/        # 5 API modules (athletes, piste, etc)
│   │   ├── db/                # SQL queries (from v2)
│   │   └── main.py            # FastAPI app
│   ├── requirements.txt
│   ├── .env.example
│   └── README.md
│
├── frontend/                   # React + TypeScript + Tailwind
│   ├── src/
│   │   ├── components/        # Reusable UI components
│   │   ├── pages/             # Page components
│   │   ├── services/          # API clients
│   │   ├── context/           # Global state
│   │   ├── types/             # TypeScript types
│   │   └── App.tsx            # Main router
│   ├── package.json
│   ├── vite.config.ts
│   └── README.md
│
├── docs/
│   ├── PISTE_LOGIC_TEMPLATE.md
│   ├── RBAC.md
│   ├── UI_DESIGN.md
│   └── PROJECT_STRUCTURE_V3.md
│
└── README.md                  # This file
```

---

## 🌐 Environment Variables

### Backend (`.env`)
```
# Database
DB_HOST=your-sql-server.database.windows.net
DB_PORT=1433
DB_USER=your_user
DB_PASSWORD=your_password
DB_NAME=your_database

# Azure Entra ID
ENTRA_CLIENT_ID=your-app-id
ENTRA_CLIENT_SECRET=your-secret
ENTRA_TENANT_ID=your-tenant-id

# App
APP_ENV=development
SECRET_KEY=your-secret-key
CORS_ORIGINS=http://localhost:5173
```

### Frontend (`.env.local`)
```
VITE_API_URL=http://localhost:8000/api
```

---

## 🧪 Testing

### Manual Testing
1. Start both backend & frontend
2. Click through each section
3. Check console for errors
4. Verify role-based UI changes (try different roles)

### Browser DevTools
```javascript
// Check stored auth in Console:
localStorage.getItem('auth_token')
localStorage.getItem('user')
```

---

## 🚢 Deployment

### Production Build

```bash
# Backend
cd backend
# Already Python - just upload files to Azure App Service

# Frontend
cd frontend
npm run build
# Upload dist/ to Azure Static Web App or App Service
```

### Environment Setup
- Create `.env` files for production values
- Update CORS origins for production domains
- Configure Azure SQL firewall rules
- Set Entra ID app registration for production domain

---

## 📚 Additional Resources

- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [React Documentation](https://react.dev/)
- [Tailwind CSS](https://tailwindcss.com/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [Azure SQL Database](https://docs.microsoft.com/en-us/azure/azure-sql/)

---

## 🤝 Contributing

### Code Style
- **Frontend**: TypeScript + Tailwind (utility-first)
- **Backend**: Python + FastAPI (type hints)
- **Database**: SQL queries (reuse v2 logic)

### Commit Messages
```
feat: Add new feature
fix: Fix a bug
docs: Update documentation
refactor: Restructure code
test: Add tests
```

---

## 🐛 Troubleshooting

### Backend won't start
```bash
# Check Python version
python --version  # Should be 3.11+

# Reinstall dependencies
pip install --upgrade pip
pip install -r requirements.txt

# Check database connection
# Edit .env with correct credentials
```

### Frontend won't load
```bash
# Clear node_modules
rm -rf node_modules
npm install

# Clear cache
npm run dev -- --force
```

### CORS errors
- Backend `CORS_ORIGINS` must include frontend URL
- Both `.env` files must match

### Token expired
- Clear browser localStorage: `localStorage.clear()`
- Login again

---

## 📞 Support

For issues or questions:
1. Check the README files in `backend/` and `frontend/`
2. Review `docs/` for architecture details
3. Check git commit messages for recent changes

---

**v3.0.0** | Last updated: 2026-12-14 | Built with ❤️ for Swiss Aquatics
