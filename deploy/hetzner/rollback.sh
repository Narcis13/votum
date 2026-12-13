#!/usr/bin/env bash
# deploy/hetzner/rollback.sh — revine la o imagine construită anterior (fără rebuild).
# Atenție: migrările DB sunt doar înainte; o versiune veche trebuie să suporte schema nouă.
#
#   bash deploy/hetzner/rollback.sh              # listează release-urile disponibile
#   bash deploy/hetzner/rollback.sh <tag> [root@host]
set -euo pipefail
TAG="${1:-}"
REMOTE="${2:-root@116.203.39.245}"
APPDIR=/opt/deacord
COMPOSE="docker compose -f deploy/hetzner/docker-compose.yml --env-file .env"

if [[ -z "$TAG" ]]; then
  echo "Release-uri (cele mai noi sus):"
  ssh "$REMOTE" "tail -n 10 $APPDIR/.releases | tac; echo; docker image ls deacord-app"
  exit 0
fi

ssh "$REMOTE" "set -euo pipefail; cd $APPDIR
  docker image inspect deacord-app:$TAG >/dev/null
  docker tag deacord-app:$TAG deacord-app:latest
  $COMPOSE up -d --no-build --force-recreate
  echo \"\$(date -Is) $TAG (rollback)\" >> .releases"
sleep 15
ssh "$REMOTE" "docker inspect -f '{{.State.Health.Status}}' deacord-app-1; curl -fsS http://127.0.0.1:3100/api/health && echo"
