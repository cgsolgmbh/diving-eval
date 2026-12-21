# v3 in production – setup, access, rollback

> Set up 2026-12-20. v3 runs **next to** v2; v2 is untouched and remains the fallback.

## URLs

| | URL | Status |
|---|---|---|
| **v3 (new)** | https://app-skthun-divingeval-v3.azurewebsites.net | production since 2026-12-20 |
| v2 (old, fallback) | https://app-skthun-divingeval-prod.azurewebsites.net | unchanged, still running |

Both use the **same database**. Data entered in v3 is immediately visible in v2 and vice versa
(v3 writes the v2 tables with the v2 conventions, see `docs/V3_IMPLEMENTATION_STATUS.md`).

**Rollback = simply use the v2 URL again.** Nothing has to be switched or redeployed. To take v3 offline completely:
`az webapp stop -g rg-divingeval-prod-chn -n app-skthun-divingeval-v3` (start again with `az webapp start`).

## Azure resources (subscription "Diving Evaluation Subscription 001", RG `rg-divingeval-prod-chn`)

| Resource | Purpose |
|---|---|
| Web app `app-skthun-divingeval-v3` | FastAPI backend + built React frontend (one origin), Python 3.11, on the existing B1 plan `asp-divingeval-prod-weu` (no extra cost), always-on, HTTPS only |
| App registration `app-skthun-divingeval-v3-auth` (appId `0c607ac3-af41-4133-a60e-1b2c5dc4dbe4`) | Entra sign-in for v3 only; **single tenant** (skthun), group claims enabled, client secret valid 2 years (stored as app setting `MICROSOFT_PROVIDER_AUTHENTICATION_SECRET`) |
| App Service Authentication | Entra ID provider, issuer = skthun tenant, unauthenticated requests allowed (the API answers 401 and the UI shows "Sign in with Microsoft") |

v2 keeps its own app registration (`app-skthun-divingeval-prod-auth`) – nothing was changed there.

App settings of the v3 web app: `DB_*` (user `appsvc_user`, driver `pymssql` – the App Service host has no ODBC driver),
`AUTH_MODE=easyauth`, `ADMIN_GROUP_IDS`, `FEDERATION_GROUP_IDS`, `CLUB_GROUP_IDS`, `SECRET_KEY`, `APP_ENV=production`.
Startup: `gunicorn -w 2 -k uvicorn.workers.UvicornWorker --timeout 180 --bind 0.0.0.0:8000 app.main:app`.

## Access = Entra groups

| Entra group | Object ID | Role in v3 |
|---|---|---|
| `sad-divingeval-admin` (existing, also used by v2) | `65f2ee7b-bdc8-4137-9bad-6da372008116` | **admin** – everything incl. all writes |
| `sad-divingeval-federation` | `4285125c-c782-4942-b7c5-c186f611963f` | **federation** – read everything (writes are admin-only for now) |
| `sad-divingeval-club` | `7aa3ad89-7e00-4023-95e4-ce6f444d5d22` | **club** – read (club-specific filtering not implemented yet) |

A person who can sign in but is in none of these groups sees "no access – ask an administrator".
Group changes take effect at the next sign-in (sign out / sign in).

### Adding a person
1. **Has an account in the skthun tenant** (`…@skthun.ch`): Entra admin center → Groups → the group → Members → Add.
2. **External person** (coach of another club, federation member): Entra admin center → Users → **Invite external user** with their e-mail,
   then add the guest to the group. They sign in with their own Microsoft account or, if they have none, with a one-time code sent by e-mail.
   CLI: `az rest --method post --url https://graph.microsoft.com/v1.0/invitations --body '{"invitedUserEmailAddress":"x@y.ch","inviteRedirectUrl":"https://app-skthun-divingeval-v3.azurewebsites.net","sendInvitationMessage":true}'`

## Deploying a new version

```bash
az login                       # admin@skthun.onmicrosoft.com
scripts/deploy_v3.sh           # builds the frontend, packages backend + static, zip-deploys, health check
```
Deploys go only to the v3 web app. **Do not push to `main`** – that triggers the v2 deployment workflow.

## Checks / troubleshooting
- **2026-12-21: first productive sign-in with `christian.greuter@skthun.ch` (admin) confirmed working.**
- Login page shows an e-mail/password form instead of "Sign in with Microsoft" → the frontend cannot reach the API
  (wrong `VITE_API_URL` in the build). The deploy script sets `MSYS_NO_PATHCONV=1` because Git Bash otherwise rewrites
  `/api` to `C:/Program Files/Git/api`, and it aborts if the bundle contains a local API URL. Production builds never fall back to the mock login.
- "No access" after sign-in → the account is in none of the three groups; add it and sign out / in again.
- Health: `https://app-skthun-divingeval-v3.azurewebsites.net/api/health` → `{"status":"ok","auth_mode":"easyauth"}`
- Who am I / which role: `/api/auth/me` (after sign-in)
- Logs: `az webapp log tail -g rg-divingeval-prod-chn -n app-skthun-divingeval-v3`
- First request after a longer pause may take up to a minute (serverless SQL auto-resume) – the backend waits and retries.
