# DeAcord pe boxul Hetzner partajat (Docker)

Plan pentru a rula DeAcord pe serverul care găzduiește deja **stratus** și
**fewcookies**, fără să le deranjăm. Modelul urmează scripturile din
`~/newme/cookies/infra` (bootstrap unic + deploy repetabil prin rsync/ssh),
dar aplicația rulează în **Docker**, nu ca serviciu systemd nativ.

## Starea serverului (verificată 2026-12-13, doar citire)

| | |
|---|---|
| Gazdă | `root@116.203.39.245`, Ubuntu 24.04.3, x86_64 |
| Resurse | 3.7 GB RAM (~2.8 GB disponibili), swap 2 GB, disc 38 GB (28 GB liberi) |
| Caddy 2.11 (gazdă) | deține `:80`/`:443`; vhost-uri `stratus-narcis.duckdns.org` → `:3000`, `fewcookies.com` → `:3333` (Cloudflare Origin Cert) |
| Porturi ocupate | 3000 (stratus/bun, pe `*`!), 3333 (fewcookies), 6379 (redis, loopback), 2019 (admin Caddy) |
| UFW | 22/80/443 deschise |
| Docker | **neinstalat** |

## Ce preluăm din cookies și ce schimbăm

| cookies (fewcookies) | DeAcord |
|---|---|
| `bootstrap-*.sh` unic, idempotent, prin `ssh … bash -s` | la fel: `deploy/hetzner/bootstrap.sh` |
| `deploy-*.sh`: rsync al working tree + `.env.production` sincronizat prin sha256 | la fel: `deploy/hetzner/deploy.sh` |
| build pe server (pnpm + `node ace build`) | build pe server, dar **`docker compose build`** (Dockerfile-ul existent) |
| systemd + utilizator dedicat | container `deacord-app-1`, `restart: unless-stopped` |
| vhost adăugat în Caddy-ul partajat, cu `grep` de protecție | la fel, script separat: `deploy/hetzner/caddy-vhost.sh` (+ backup al Caddyfile) |
| DB la distanță (Turso), nimic pe disc | **SQLite + documente + chei de sigiliu pe volumul `deacord_deacord-data`** → backup obligatoriu |
| rollback = rebuild din commit vechi | imagini etichetate cu git sha → `rollback.sh <tag>`, fără rebuild |

`deploy/docker-compose.yml` (cu Caddy în container) rămâne pentru un VPS gol;
pe acest box nu se poate folosi: două instanțe Caddy nu pot asculta amândouă pe 443.

## Topologie

```
Internet ─► Caddy (gazdă, :443)
             ├─ stratus-narcis.duckdns.org ─► 127.0.0.1:3000  (bun, systemd)
             ├─ fewcookies.com            ─► 127.0.0.1:3333  (node, systemd)
             └─ deacord.eu                ─► 127.0.0.1:3100  ─► container deacord-app-1 :3000
                                                                 └─ volum deacord_deacord-data → /data
```

## Decizii

- **Port 3100, doar pe loopback** (`127.0.0.1:3100:3000`). Porturile publicate de
  Docker **ocolesc UFW**; fără IP-ul explicit, aplicația ar fi expusă direct pe internet.
- **Build pe server.** Mac-ul local e arm64 și nu are Docker; serverul e x86_64.
  Cu 2.8 GB disponibili plus swap, build-ul Next merge. Mai târziu: build în GitHub
  Actions → GHCR, iar serverul doar face `pull`.
- **`mem_limit: 1536m`** pe container, ca un vârf LibreOffice să nu omoare fewcookies.
- **Rotația logurilor** (`/etc/docker/daemon.json` + per serviciu), ca discul să nu se umple.
- **Un singur container.** Cron-ul intern (remindere, expirări) rulează în proces;
  SQLite cere o singură instanță.
- **IP-ul real al clientului** contează (jurnal de audit al semnăturilor, limitare de rată).
  Fără Cloudflare, Caddy setează singur `X-Forwarded-For`. Cu Cloudflare proxied,
  `caddy-vhost.sh` adaugă `header_up X-Forwarded-For {CF-Connecting-IP}`, ca la fewcookies.

## Pași (îi facem pe rând)

### 0. De hotărât înainte
Hotărât (2026-12-13): `deacord.eu`, DNS la **Namecheap** → TLS `letsencrypt`; `WITH_OFFICE=1`;
email prin **Resend** (de configurat după lansare; până atunci emailurile rămân în outbox).
Bootstrap rulat 2026-12-13: Docker 29.10 + Compose v5.8 instalate. Ieșirea SMTP pe 465 e blocată
de Hetzner; 587/2465/2587 sunt deschise.
Primul deploy + vhost Caddy (Let's Encrypt) 2026-12-13: https://deacord.eu live; fewcookies și stratus neafectate.
Backup zilnic 03:15 în cron (root), arhive în /var/backups/deacord (14 păstrate); restaurare testată
(integrity_check ok). **Lipsește încă copia off-site.**

### 1. `.env.production` local (gitignored)
```bash
DOMAIN=deacord.eu
NEXT_PUBLIC_APP_URL=https://deacord.eu
DEACORD_SECRET=<openssl rand -hex 32>    # NU se mai schimbă după lansare
CRON_SECRET=<openssl rand -hex 24>
SMTP_URL=smtps://resend:re_CHEIA_API@smtp.resend.com:2465   # 465 e blocat de Hetzner!
MAIL_FROM="DeAcord <no-reply@deacord.eu>"
CONTACT_EMAIL=contact@deacord.eu
WITH_OFFICE=1
```
`DEACORD_DATA_DIR` și `DEACORD_MIGRATIONS_DIR` sunt deja setate în imagine.
Evită `$` în valori: Compose îl interpretează.

### 2. Bootstrap (o singură dată)
```bash
bash deploy/hetzner/bootstrap.sh
```
Instalează Docker din repo-ul oficial, rotația logurilor și `/opt/deacord`.
Nu atinge Caddy, UFW, stratus sau fewcookies.

### 3. Primul deploy
```bash
bash deploy/hetzner/deploy.sh
```
rsync → `.env` → `docker compose build` (primul build durează câteva minute) →
`up -d` → așteaptă `healthy` → `curl 127.0.0.1:3100/api/health`. Aplicația nu e
încă publică.

### 4. DNS
Înregistrări `A` pentru `deacord.eu` și `www` → `116.203.39.245` (grey cloud dacă
folosești `letsencrypt`).

### 5. Vhost în Caddy
```bash
DOMAIN=deacord.eu bash deploy/hetzner/caddy-vhost.sh
# sau, cu Cloudflare (după ce copiezi certificatul în /etc/caddy/cf/deacord.eu.{pem,key}, chown caddy):
DOMAIN=deacord.eu TLS_MODE=cloudflare bash deploy/hetzner/caddy-vhost.sh
```
Apoi verifică faptul că celelalte site-uri merg în continuare: `curl -I https://fewcookies.com`
și `https://stratus-narcis.duckdns.org/healthz`.

### 6. Backup
```bash
ssh root@116.203.39.245 bash -s <<'EOF'
t=$(mktemp); crontab -l 2>/dev/null | grep -v '^#' > "$t" || true
grep -qF /opt/deacord/deploy/backup.sh "$t" || echo '15 3 * * * /opt/deacord/deploy/backup.sh >> /var/log/deacord-backup.log 2>&1' >> "$t"
crontab "$t"; rm -f "$t"; crontab -l
EOF
```
Apoi o copie în afara serverului (Hetzner Storage Box / S3 prin rclone): volumul
conține DB-ul, PDF-urile sigilate și **cheile sigiliului**.

## Operare

```bash
bash deploy/hetzner/deploy.sh                       # release nou
bash deploy/hetzner/rollback.sh                     # listează release-urile
bash deploy/hetzner/rollback.sh <tag>               # revine fără rebuild
ssh root@116.203.39.245 'docker logs -f --tail 100 deacord-app-1'
ssh root@116.203.39.245 'docker stats --no-stream'
ssh root@116.203.39.245 'ls -lh /var/backups/deacord; tail /var/log/deacord-backup.log'
ssh root@116.203.39.245 'cd /opt/deacord && docker compose -f deploy/hetzner/docker-compose.yml --env-file .env restart'
```

## Riscuri

| Risc | Măsură |
|---|---|
| Dockerfile-ul nu a fost încă rulat pe Linux (local nu există Docker) | primul build de la pasul 3 e testul real; aplicația rămâne privată până la pasul 5 |
| Build-ul consumă RAM cât rulează fewcookies | swap 2 GB; dacă nu ajunge, build în CI |
| Editarea Caddyfile-ului partajat | backup automat, `caddy validate` înainte de `reload`, verificarea `is-active` |
| Pierderea volumului = pierderea dovezilor | backup zilnic + copie off-site (pasul 6) |
| `DEACORD_SECRET` schimbat | invalidează token-urile și 2FA; îl generezi o singură dată și îl păstrezi în manager de parole |
| Sigiliu „DEV” (fără P12) | acceptabil pentru beta; pentru bifa verde în Adobe e nevoie de certificat AATL/EUTL |
