# Deploy DeAcord pe deacord.eu

DeAcord rulează ca **un singur container** (Next.js standalone) cu **SQLite și
fișierele pe un volum**. De aceea are nevoie de un server cu disc persistent —
platformele „serverless” (Vercel, Netlify, Cloudflare Pages) nu sunt potrivite:
nu păstrează fișiere locale și nu rulează sarcinile periodice (remindere,
expirări, reîncercări de webhook).

## Varianta recomandată (cea mai ieftină): un VPS mic în UE

| Componentă | Recomandare | Cost orientativ |
| --- | --- | --- |
| Server | Hetzner Cloud, cel mai mic plan x86 cu 2 vCPU / 4 GB RAM (gama CX), în Germania sau Finlanda | ~4–5 €/lună |
| Backup server | opțiunea „Backups” Hetzner (+20%) | ~1 €/lună |
| HTTPS | Caddy + Let's Encrypt (inclus în `deploy/`) | gratuit |
| Email tranzacțional | orice SMTP: Brevo / Resend / Amazon SES (nivel gratuit sau câțiva cenți la mia de emailuri) | 0–5 €/lună la început |
| SMS / WhatsApp | Twilio sau un gateway românesc prin `SMS_GATEWAY_URL` | per mesaj |
| DNS | la registrarul domeniului | gratuit |

Total de pornire: **~5–6 €/lună** plus mesajele SMS trimise. Verifică prețurile
curente înainte de comandă. Datele rămân în UE, ceea ce contează pentru GDPR.

2 GB RAM ajung pentru rulare; build-ul imaginii cu LibreOffice (conversia
Word/Excel) este mai comod pe 4 GB. Fără Word/Excel poți construi cu
`WITH_OFFICE=0` și merge și pe cel mai mic server.

Alternativă fără administrare de server: Fly.io sau Railway cu un volum
persistent și **o singură instanță** — mai simplu, dar de regulă mai scump și
cu aceeași constrângere (SQLite = o singură instanță).

## Pași

1. **DNS**: înregistrări `A` (și `AAAA`) pentru `deacord.eu` și `www.deacord.eu`
   către IP-ul serverului.
2. **Server** (Ubuntu 24.04): instalează Docker Engine + pluginul compose,
   deschide porturile 80 și 443.
3. **Cod**:
   ```bash
   git clone <repo> /opt/deacord && cd /opt/deacord
   cp .env.example .env
   ```
4. **`.env`** — minimul pentru producție:
   ```bash
   DOMAIN=deacord.eu
   NEXT_PUBLIC_APP_URL=https://deacord.eu
   DEACORD_SECRET=<openssl rand -hex 32>   # nu-l mai schimba după lansare
   CRON_SECRET=<openssl rand -hex 24>
   SMTP_URL=smtps://utilizator:parola@smtp.exemplu.ro:465
   MAIL_FROM="DeAcord <no-reply@deacord.eu>"
   CONTACT_EMAIL=contact@deacord.eu
   ```
   Opțional: Twilio / gateway SMS, Stripe (`STRIPE_*`), sigiliu propriu
   (`DEACORD_SEAL_P12_*`), marcă temporală (`DEACORD_TSA_URL`). Toate sunt
   explicate în `.env.example`.
5. **Pornire**:
   ```bash
   docker compose -f deploy/docker-compose.yml --env-file .env up -d --build
   ```
   Caddy obține singur certificatul TLS. Verifică `https://deacord.eu/api/health`.
6. **Backup**: programează `deploy/backup.sh` în cron și copiază arhivele și în
   afara serverului (Storage Box, S3). Volumul `deacord-data` conține baza de
   date, documentele, PDF-urile sigilate și cheile sigiliului — **pierderea lui
   înseamnă pierderea dovezilor**.
7. **Actualizare**: `git pull && docker compose -f deploy/docker-compose.yml --env-file .env up -d --build`.
   Migrările bazei de date se aplică automat la pornire.

## Înainte de lansarea publică

- **Datele firmei**: completează `src/lib/company.ts` (denumire, CUI, adresă,
  contact) — apar în subsol, termeni, confidențialitate, DPA.
- **Texte juridice**: `/termeni`, `/confidentialitate`, `/cookies`, `/dpa` sunt
  drafturi marcate ca atare; trebuie revizuite de un jurist.
- **Sigiliul**: fără `DEACORD_SEAL_P12_PATH`, aplicația își generează propria
  autoritate de certificare (marcată „DEV”). Sigiliul detectează orice
  modificare și se verifică pe `/verify`, dar Adobe Reader îl arată ca
  „necunoscut”. Pentru bifa verde în Adobe cumperi un certificat de sigiliu /
  semnare documente de la un furnizor din lista AATL sau EUTL și îl montezi ca
  fișier P12. Recomandat și un serviciu de marcă temporală (`DEACORD_TSA_URL`).
- **Email**: configurează SPF, DKIM și DMARC pentru `deacord.eu`, altfel
  invitațiile ajung în spam.
- **Plăți**: creează produsele și prețurile în Stripe, pune ID-urile în `.env`
  și adaugă webhook-ul `https://deacord.eu/api/stripe/webhook`. Fără Stripe,
  în producție schimbarea planului afișează adresa de contact.
- **Prețuri**: `src/lib/plans.ts` este sursa unică; site-ul, facturarea și
  limitele se actualizează din ea.
- **Cont demo**: în producție nu se creează (doar cu `DEACORD_SEED_DEMO=1`).

## Limite cunoscute ale acestei arhitecturi

- O singură instanță (SQLite, limitare de rată în memorie). Suficient pentru
  mii de documente pe lună; pentru scalare orizontală se trece la Postgres +
  stocare de obiecte.
- Semnătura oferită este simplă sau avansată cu OTP, **nu calificată (QES)**.
