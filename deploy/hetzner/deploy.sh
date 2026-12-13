#!/usr/bin/env bash
# deploy/hetzner/deploy.sh — trimite codul, construiește imaginea PE SERVER, pornește, verifică.
# Rulabil la fiecare release. Migrările SQLite se aplică automat la pornirea containerului.
#
#   bash deploy/hetzner/deploy.sh [root@host]
set -euo pipefail
REMOTE="${1:-root@116.203.39.245}"
APPDIR=/opt/deacord
APP_PORT=3100
CONTAINER=deacord-app-1
COMPOSE="docker compose -f deploy/hetzner/docker-compose.yml --env-file .env"
LOCAL_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$LOCAL_ROOT"

[[ -f .env.production ]] || { echo "ERROR: creează local .env.production (vezi docs/DEPLOY-HETZNER.md)."; exit 1; }
for k in DEACORD_SECRET NEXT_PUBLIC_APP_URL CRON_SECRET; do
  grep -qE "^${k}=.+" .env.production || { echo "ERROR: $k lipsește/e gol în .env.production"; exit 1; }
done
if grep -nE '=[[:space:]]*<|changeme|placeholder' .env.production; then
  echo "ERROR: .env.production conține valori-șablon (vezi liniile de mai sus)."; exit 1
fi

TAG="$(git rev-parse --short HEAD)"
[[ -z "$(git status --porcelain)" ]] || TAG="${TAG}-dirty-$(date +%Y%m%d%H%M%S)"
echo "==> release $TAG"

echo "==> rsync cod -> $REMOTE:$APPDIR"
# Fișierele excluse sunt protejate și de --delete (deci .env de pe server rămâne).
rsync -az --delete --no-owner --no-group \
  --exclude '.git' --exclude 'node_modules' --exclude '.next' --exclude '.next-*' \
  --exclude 'data' --exclude 'data-*' --exclude 'tests' --exclude 'test-results' \
  --exclude 'playwright-report' --exclude '.claude' --exclude '.env' --exclude '.env.*' \
  --exclude '*.pem' --exclude '*.tsbuildinfo' --exclude '.DS_Store' \
  ./ "$REMOTE":"$APPDIR/"

echo "==> sincronizare .env (doar dacă s-a schimbat)"
LOCAL_SUM="$(shasum -a 256 .env.production | awk '{print $1}')"
REMOTE_SUM="$(ssh "$REMOTE" "test -f $APPDIR/.env && sha256sum $APPDIR/.env | cut -d' ' -f1 || echo none")"
if [[ "$LOCAL_SUM" != "$REMOTE_SUM" ]]; then
  scp -q .env.production "$REMOTE":"$APPDIR/.env"
  ssh "$REMOTE" "chmod 600 $APPDIR/.env"
  echo "    .env actualizat (${REMOTE_SUM:0:12} -> ${LOCAL_SUM:0:12})"
else
  echo "    .env deja sincronizat."
fi

echo "==> build imagine pe server + pornire"
ssh "$REMOTE" "set -euo pipefail; cd $APPDIR
  APP_TAG=$TAG $COMPOSE build
  docker tag deacord-app:$TAG deacord-app:latest
  $COMPOSE up -d
  echo \"\$(date -Is) $TAG\" >> .releases"

echo "==> aștept healthcheck"
STATUS=""
for _ in $(seq 1 45); do
  STATUS="$(ssh "$REMOTE" "docker inspect -f '{{.State.Health.Status}}' $CONTAINER 2>/dev/null || echo missing")"
  [[ "$STATUS" == healthy || "$STATUS" == unhealthy ]] && break
  sleep 2
done
if [[ "$STATUS" != healthy ]] || ! ssh "$REMOTE" "curl -fsS http://127.0.0.1:$APP_PORT/api/health >/dev/null"; then
  echo "ERROR: aplicația nu e sănătoasă (status: $STATUS). Loguri:"
  ssh "$REMOTE" "cd $APPDIR && $COMPOSE logs --tail 80 app"
  echo "Rollback: bash deploy/hetzner/rollback.sh <tag-anterior>"
  exit 1
fi
echo "    healthy: http://127.0.0.1:$APP_PORT/api/health"

echo "==> curățenie: păstrez ultimele 5 imagini"
ssh "$REMOTE" "docker image ls deacord-app --format '{{.Tag}}' | grep -v '^latest\$' | tail -n +6 | xargs -r -I{} docker rmi deacord-app:{} >/dev/null 2>&1 || true
  docker image prune -f >/dev/null
  docker builder prune -f --filter until=168h >/dev/null"

echo "==> deployed $TAG"
