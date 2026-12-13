#!/usr/bin/env bash
# deploy/hetzner/bootstrap.sh — pregătire unică a boxului Hetzner pentru DeAcord.
# Instalează Docker Engine + compose (repo oficial), rotația logurilor și /opt/deacord.
# NU atinge stratus, fewcookies, Caddy sau UFW. Idempotent.
#
#   bash deploy/hetzner/bootstrap.sh [root@host]
set -euo pipefail
REMOTE="${1:-root@116.203.39.245}"
APPDIR="${APPDIR:-/opt/deacord}"
APP_PORT="${APP_PORT:-3100}"

echo "==> bootstrap DeAcord pe $REMOTE (app -> 127.0.0.1:$APP_PORT, dir $APPDIR)"

ssh "$REMOTE" APPDIR="$APPDIR" APP_PORT="$APP_PORT" bash -s <<'REMOTE_SCRIPT'
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

echo "==> port $APP_PORT liber?"
if ss -ltnp "sport = :$APP_PORT" | grep -q LISTEN && ! ss -ltnp "sport = :$APP_PORT" | grep -q docker-proxy; then
  echo "ERROR: portul $APP_PORT e folosit de alt proces:"; ss -ltnp "sport = :$APP_PORT"; exit 1
fi

echo "==> Docker Engine (repo oficial download.docker.com)"
if ! command -v docker >/dev/null 2>&1; then
  apt-get update -y
  apt-get install -y ca-certificates curl
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  cat >/etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

echo "==> rotația logurilor containerelor (implicit Docker nu le limitează)"
if [[ ! -f /etc/docker/daemon.json ]]; then
  install -d -m 0755 /etc/docker
  cat >/etc/docker/daemon.json <<'JSON'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
JSON
  systemctl restart docker
fi
systemctl enable --now docker

echo "==> director aplicație"
install -d -m 0750 "$APPDIR"
install -d -m 0750 /var/backups/deacord

docker --version
docker compose version
echo "==> bootstrap gata. UFW, Caddy, stratus, fewcookies neatinse. Următorul pas: deploy.sh"
REMOTE_SCRIPT
