#!/usr/bin/env bash
# =============================================================================
# Deploy Diving Evaluation v3 to Azure App Service (app-skthun-divingeval-v3).
# v2 (app-skthun-divingeval-prod) is NOT touched.
#
# Usage (Git Bash, logged in with `az login` as admin@skthun.onmicrosoft.com):
#   scripts/deploy_v3.sh
#
# What it does:
#   1. builds the React frontend (API on the same origin: /api)
#   2. packages backend/app + backend/requirements.prod.txt + frontend build (-> static/)
#   3. zip-deploys to the web app (Oryx installs the requirements on the server)
# =============================================================================
set -euo pipefail

SUBSCRIPTION="Diving Evaluation Subscription 001"
RG="rg-divingeval-prod-chn"
APP="app-skthun-divingeval-v3"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/.deploy_v3"
ZIP="$ROOT/deploy_v3.zip"

echo "==> Building frontend"
cd "$ROOT/frontend"
# MSYS_NO_PATHCONV: stop Git Bash from turning "/api" into "C:/Program Files/Git/api"
MSYS_NO_PATHCONV=1 VITE_API_URL=/api npx vite build
if grep -lq "Program Files\|127\.0\.0\.1\|localhost:8000" dist/assets/*.js; then
  echo "ERROR: built frontend contains a local API URL – aborting deploy" >&2
  exit 1
fi

echo "==> Packaging"
rm -rf "$OUT" "$ZIP"
mkdir -p "$OUT"
cp -R "$ROOT/backend/app" "$OUT/app"
find "$OUT/app" -name "__pycache__" -type d -prune -exec rm -rf {} +
cp "$ROOT/backend/requirements.prod.txt" "$OUT/requirements.txt"
cp -R "$ROOT/frontend/dist" "$OUT/static"
git -C "$ROOT" rev-parse --short HEAD > "$OUT/VERSION" 2>/dev/null || date +%Y%m%d%H%M > "$OUT/VERSION"

cd "$OUT"
# Zip with forward slashes (Windows Compress-Archive writes backslashes, which Linux does not treat as folders)
PY="$ROOT/backend/venv/Scripts/python.exe"
[ -x "$PY" ] || PY="python3"
"$PY" - "$OUT" "$ZIP" <<'PYEOF'
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as z:
    for root, _, files in os.walk(src):
        for f in files:
            full = os.path.join(root, f)
            z.write(full, os.path.relpath(full, src).replace(os.sep, "/"))
print("zip entries:", len(zipfile.ZipFile(dst).namelist()))
PYEOF

echo "==> Deploying $(cat "$OUT/VERSION") to $APP"
az account set --subscription "$SUBSCRIPTION"
az webapp deploy -g "$RG" -n "$APP" --src-path "$ZIP" --type zip --async false

echo "==> Health check"
for i in 1 2 3 4 5 6 7 8 9 10; do
  code=$(curl -s -o /dev/null -w "%{http_code}" -m 30 "https://$APP.azurewebsites.net/api/health" || true)
  echo "   attempt $i: HTTP $code"
  [ "$code" = "200" ] && break
  sleep 15
done
echo "Done: https://$APP.azurewebsites.net"
