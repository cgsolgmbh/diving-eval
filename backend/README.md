# Backend - Diving Evaluation v3

FastAPI backend for Diving Evaluation v3. Handles all business logic, authentication, and data persistence.

## Quick Start

### 1. Setup Environment

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Configure Environment

```bash
cp .env.example .env
# Edit .env with your settings:
# - SQL Server credentials
# - Azure Entra ID settings
# - App configuration
```

### 3. Run Server

```bash
python -m uvicorn app.main:app --reload
```

Server runs on: `http://localhost:8000`

Docs available at: `http://localhost:8000/docs` (Swagger UI)

---

## Project Structure

```
backend/
├── app/
│   ├── main.py                 # FastAPI app entry point
│   ├── config.py               # Configuration & settings
│   ├── auth/
│   │   ├── entra_id.py         # Azure Entra ID authentication
│   │   └── roles.py            # Role-Based Access Control (RBAC)
│   ├── api/
│   │   └── routes/
│   │       ├── athletes.py      # Athletes endpoints
│   │       ├── piste.py         # Piste evaluation endpoints
│   │       ├── competitions.py  # Competition endpoints
│   │       ├── judges.py        # Judges endpoints (NEW)
│   │       └── admin.py         # Admin endpoints
│   └── db/
│       ├── connection.py        # SQL Server connection
│       └── queries.py           # Database queries (from v2 logic)
├── requirements.txt             # Python dependencies
├── .env.example                 # Environment template
└── README.md                    # This file
```

---

## API Endpoints

### Authentication
- `POST /api/auth/login` - Login and get JWT token

### Athletes
- `GET /api/athletes` - List all athletes (filtered by role)
- `GET /api/athletes/{id}` - Get single athlete
- `POST /api/athletes` - Create athlete (Admin/Federation/Club)
- `PUT /api/athletes/{id}` - Update athlete

### Piste
- `GET /api/piste/results` - List Piste results
- `GET /api/piste/results/competition/{id}` - Get results for competition
- `GET /api/piste/reference/comp-results` - Get qualification benchmarks
- `GET /api/piste/reference/min-points` - Get minimum points
- `POST /api/piste/results` - Create Piste result (Admin/Federation)

### Competitions
- `GET /api/competitions` - List all competitions
- `GET /api/competitions/{id}` - Get single competition
- `POST /api/competitions` - Create competition

### Judges (NEW)
- `GET /api/judges` - List judges
- `GET /api/judges/{id}` - Get single judge
- `POST /api/judges` - Create judge
- `PUT /api/judges/{id}/status` - Update judge status
- `POST /api/judges/{id}/assignments` - Assign judge to competition

### Admin
- `GET /api/admin/settings` - Get system settings
- `PUT /api/admin/settings` - Update settings
- `GET /api/admin/users` - List users
- `POST /api/admin/users/{id}/role` - Update user role
- `POST /api/admin/guests/invite` - Invite guest via email

---

## Authentication & Authorization

### How It Works
1. User logs in via `/api/auth/login`
2. Backend returns JWT token (valid 24 hours)
3. Frontend includes token in `Authorization: Bearer <token>` header
4. Backend verifies token & extracts user role
5. Role-based middleware checks access to each endpoint

### Roles
- **Admin**: Full system access
- **Federation**: Manage competitions, judges, view all data
- **Club**: Manage own club's athletes
- **Athlete**: View own data only
- **Guest**: Limited read-only access via invite

### Adding Role Checks
```python
from app.auth.roles import has_access, Role

# In an endpoint:
if not has_access("ATHLETES", Role(user_role), "write"):
    raise HTTPException(status_code=403, detail="No permission")
```

---

## Database

### Connection
- Uses **pymssql** to connect to Azure SQL Server
- Connection string configured via `.env`
- Connection pooling handled by `DatabaseConnection` class

### Tables Used (from v2)
- `athletes` - Athlete data
- `competitions` - Competition information
- `compresults` - Competition results
- `pisteresults` - Piste evaluation results
- `pisterefcompresults` - Piste reference benchmarks
- `pisterefminpoints` - Minimum points requirements
- `scoretables` - Score conversion tables
- `agecategories` - Age category definitions
- `pistedisciplines` - Diving disciplines (1m, 3m, Synchro, etc)

### Queries
Reusable query functions in `app/db/queries.py`:
- `AthleteQueries` - Get/list athletes
- `CompetitionQueries` - Get/list competitions
- `PisteQueries` - Get piste results & reference data
- `ReferenceDataQueries` - Get lookup tables

---

## Development

### Add a New Endpoint

1. Create route in `app/api/routes/[module].py`:
```python
from fastapi import APIRouter, Depends
from app.auth.entra_id import get_current_user

router = APIRouter()

@router.get("/my-endpoint")
async def my_endpoint(current_user: dict = Depends(get_current_user)):
    return {"status": "success", "data": []}
```

2. Include router in `app/main.py`:
```python
from app.api.routes import my_module
app.include_router(my_module.router, prefix="/api")
```

3. Test via Swagger UI: `http://localhost:8000/docs`

### Add a New Query

1. Add method to appropriate class in `app/db/queries.py`
2. Use in endpoints with injected `DatabaseConnection`

---

## Testing

```bash
# Run tests (TODO: add test suite)
pytest

# Check code style
flake8 app/

# Type checking
mypy app/
```

---

## Deployment

### Local Testing
```bash
python -m uvicorn app.main:app --reload
```

### Azure App Service
```bash
# Push to feature/diving-eval-v3 branch
git push origin feature/diving-eval-v3

# CI/CD pipeline will:
# 1. Run tests
# 2. Build & deploy to staging
# 3. Run smoke tests
# 4. Deploy to production (on approval)
```

---

## Troubleshooting

### Database connection fails
- Check `.env` file has correct SQL Server credentials
- Verify firewall rules allow connection from your IP
- Test connection: `python -c "from app.db.connection import db; db.connect()"`

### Auth token invalid
- Tokens expire after 24 hours
- Login again to get new token
- Check `Authorization` header format: `Bearer <token>`

### CORS errors
- Frontend URL must be in `CORS_ORIGINS` env var
- Separate multiple URLs with comma

---

## Next Steps

- [ ] Implement Piste scoring logic (from v2)
- [ ] Add database write operations (create/update/delete)
- [ ] Implement guest access via invite links
- [ ] Add comprehensive error handling
- [ ] Add logging & monitoring
- [ ] Write unit tests for endpoints
- [ ] Add API documentation (OpenAPI/Swagger)

---

## Resources

- [FastAPI Docs](https://fastapi.tiangolo.com/)
- [Pydantic Settings](https://docs.pydantic.dev/latest/concepts/pydantic_settings/)
- [Azure Entra ID Integration](https://learn.microsoft.com/en-us/azure/active-directory/)
