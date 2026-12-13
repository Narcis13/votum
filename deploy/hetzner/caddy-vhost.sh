#!/usr/bin/env bash
# deploy/hetzner/caddy-vhost.sh — adaugă vhost-ul DeAcord în Caddy-ul PARTAJAT de pe gazdă.
# Rulează DUPĂ ce aplicația răspunde pe 127.0.0.1:3100 și DNS-ul indică spre server.
#
#   DOMAIN=deacord.eu bash deploy/hetzner/caddy-vhost.sh                 # Let's Encrypt (DNS only)
#   DOMAIN=deacord.eu TLS_MODE=cloudflare bash deploy/hetzner/caddy-vhost.sh  # CF proxied + Origin Cert
#
# În modul cloudflare, certificatul trebuie să existe deja în /etc/caddy/cf/<domeniu>.{pem,key},
# deținut de caddy:caddy (cheie 640) — capcana documentată în proiectul cookies.
set -euo pipefail
REMOTE="${1:-root@116.203.39.245}"
DOMAIN="${DOMAIN:?setează DOMAIN, ex. DOMAIN=deacord.eu}"
TLS_MODE="${TLS_MODE:-letsencrypt}"
APP_PORT="${APP_PORT:-3100}"

ssh "$REMOTE" DOMAIN="$DOMAIN" TLS_MODE="$TLS_MODE" APP_PORT="$APP_PORT" bash -s <<'REMOTE_SCRIPT'
set -euo pipefail
CF=/etc/caddy/Caddyfile

if grep -qE "^(www\.)?${DOMAIN//./\\.}[ ,{]" "$CF"; then
  echo "vhost pentru $DOMAIN există deja în $CF — nu modific nimic."; exit 0
fi
curl -fsS "http://127.0.0.1:${APP_PORT}/api/health" >/dev/null || { echo "ERROR: aplicația nu răspunde pe :$APP_PORT"; exit 1; }

TLS_LINE=""; XFF=""
if [[ "$TLS_MODE" == cloudflare ]]; then
  for f in "/etc/caddy/cf/${DOMAIN}.pem" "/etc/caddy/cf/${DOMAIN}.key"; do
    [[ -f "$f" ]] || { echo "ERROR: lipsește $f"; exit 1; }
    [[ "$(stat -c %U "$f")" == caddy ]] || { echo "ERROR: $f trebuie deținut de caddy"; exit 1; }
  done
  TLS_LINE="	tls /etc/caddy/cf/${DOMAIN}.pem /etc/caddy/cf/${DOMAIN}.key"
  # IP-ul real al vizitatorului contează: intră în jurnalul de audit al semnăturilor.
  XFF="		header_up X-Forwarded-For {http.request.header.CF-Connecting-IP}"
fi

cp "$CF" "$CF.bak.$(date +%Y%m%d%H%M%S)"
cat >>"$CF" <<CADDY

${DOMAIN} {
	encode zstd gzip
${TLS_LINE}
	# Încărcări de documente: până la 10 fișiere × 15 MB
	request_body {
		max_size 170MB
	}
	reverse_proxy 127.0.0.1:${APP_PORT} {
${XFF}
	}
}

www.${DOMAIN} {
${TLS_LINE}
	redir https://${DOMAIN}{uri} permanent
}
CADDY

caddy validate --config "$CF" --adapter caddyfile
systemctl reload caddy
sleep 2
systemctl is-active caddy
echo "==> vhost $DOMAIN adăugat (backup: $CF.bak.*). Verifică: curl -I https://$DOMAIN/api/health"
REMOTE_SCRIPT
