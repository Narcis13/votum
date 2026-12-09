# Arhitectură Votum

## Decizie de stack

| Strat | Alegere | De ce |
| --- | --- | --- |
| App | Next.js 16 (App Router) + TypeScript | UI + API într-un singur proiect, deploy simplu |
| Stil | Tailwind 4 + CSS variables | UI polished, fără kit generic |
| Fonturi | Newsreader (display) + Outfit (UI) | Personalitate legală, fără Inter/default |
| DB | SQLite (`better-sqlite3`) + Drizzle | Zero ops local, potrivit MVP / demo |
| PDF | pdf-lib | Aplicare semnături + pagină certificat + atașare dovezi |
| Sigiliu | PAdES B-B (`src/lib/pades/`): CMS construit cu node-forge + @signpdf | Verificabil offline în Adobe / Poppler / EU DSS |
| Verificare | `src/lib/verify/verify-pdf.ts` (izomorf) | Același cod în browser (`/verify`), CLI și API |
| Auth UI | sesiuni cookie httpOnly | Simplu pentru dashboard |
| Auth API | Bearer `votum_live_…` | Agent-first, fără OAuth pentru MVP |
| ID-uri | nanoid cu prefix (`env_`, `sgn_`, …) | Ușor de urmărit în loguri |

> Prisma a fost scos din dependențe (era instalat, nefolosit, pe un RC). La fel `jose`, `uuid`, `date-fns`.

## Evaluarea stack-ului pentru semnătură electronică

**Verdict: stack-ul e potrivit pentru MVP și poate rămâne nucleul în producție.** Lipsea un singur lucru esențial pentru acest tip de produs: o dovadă criptografică *în* document. Acum există (sigiliu PAdES + dovezi încorporate). Ce trebuie schimbat înainte de producție:

| Strat | Acum | Producție | De ce |
| --- | --- | --- | --- |
| App | Next.js 16 | rămâne | UI + API + verificator client-side într-un singur cod |
| DB | SQLite | **PostgreSQL** (Drizzle face trecerea ușoară) + trigger care interzice `UPDATE`/`DELETE` pe `audit_events` | concurență, backup, append-only impus de DB |
| Fișiere | disc local `data/` | **S3-compatibil cu Object Lock (WORM)**, regiune UE | dovezile nu pot fi șterse/modificate nici de admin; GDPR |
| Cheie sigiliu | PEM în `data/keys/` (dev) | **HSM / QSCD la distanță** (CSC API de la QTSP) | sigiliu calificat; cheia nu iese niciodată din HSM. `signDigest` din `cms.ts` e punctul de înlocuire |
| Timp | ceasul serverului | **TSA calificată** RFC 3161 | ora semnării opozabilă |
| Sigilare | sincronă, în request | coadă (ex. pg-boss) | PDF-uri mari, retry, TSA lentă |
| PDF | pdf-lib | pdf-lib + `@pdf-lib/fontkit` cu un font Unicode | acum diacriticele (ș, ț) sunt eliminate din certificat; pdf-lib nu mai e întreținut activ, deci izolează-l în `lib/pdf` |
| Validare conformă eIDAS | verificator propriu | + **EU DSS** (Java) ca sidecar pentru rapoarte ETSI | verificatorul propriu e pentru UX/offline; DSS e referința juridică |

### Probleme de securitate observate (nerezolvate încă)

- `X-Forwarded-For` e acceptat orbește (`api/sign/[token]`). IP-ul din dovezi poate fi falsificat de semnatar. Ia IP-ul doar de la proxy-ul de încredere.
- Linkurile de semnare nu expiră și nu au OTP. Oricine are linkul poate semna.
- Cookie-ul de sesiune nu are `secure`, nu există rate limiting la login, iar `VOTUM_SECRET` are o valoare implicită.

## Structura proiectului

```text
votum/
├── docs/                  # documentație markdown
├── data/                  # sqlite + uploads + sealed (local, gitignored)
├── public/                # sample-contract.pdf, llms.txt
├── scripts/               # make-sample-pdf.mjs
└── src/
    ├── app/
    │   ├── page.tsx                 # landing
    │   ├── login|signup/            # auth UI
    │   ├── app/                     # dashboard + new + envelope detail
    │   ├── sign/[token]/            # flux semnatar (fără cont)
    │   ├── docs/                    # hub + ghid + API (UI)
    │   ├── api/auth/                # login/signup/logout
    │   ├── api/sign/[token]/        # GET session / POST sign
    │   ├── api/v1/envelopes/        # REST public pentru agenți
    │   └── .well-known/agent.json/  # agent card
    ├── components/                  # UI
    └── lib/
        ├── db/                      # schema + sqlite bootstrap + seed
        ├── auth.ts
        ├── audit.ts                 # lanț hash pe evenimente
        ├── envelopes.ts             # domain: create/send/sign/seal
        ├── crypto.ts
        ├── ids.ts
        └── pdf/seal.ts              # sigilare PDF + certificat
```

## Model de date (rezumat)

- **users** — conturi expeditor
- **sessions** — cookie sessions
- **api_keys** — chei hash-uite pentru API
- **envelopes** — cereri de semnare (document + status + hash-uri)
- **signers** — destinatari + token + status + dovezi de semnare
- **fields** — poziții relative pe pagină (procente)
- **audit_events** — jurnal append-only cu `hash` / `prev_hash`

## Fluxuri principale

### 1) UI expeditor

`login → /app → /app/new → POST /api/v1/envelopes (cookie) → /app/envelopes/{id}`

### 2) Semnatar

`GET /sign/{token} → GET /api/sign/{token} → POST /api/sign/{token} → sealed PDF`

### 3) Agent

`POST /api/v1/envelopes` cu Bearer key → poll `GET …/{id}` → `GET …/download`

## Securitate (MVP)

- Parole: bcrypt
- API keys: stocate ca SHA-256, nu în clar
- Token-uri de semnare: lungi, opace, unice
- Cookie session: httpOnly, SameSite=Lax
- Audit: hash înlănțuit

Limitări cunoscute ale MVP-ului: fără email/SMS real, fără OTP (AES), sigiliu PAdES doar B-B cu CA de dev (nu AATL / calificat), fără multi-tenant enterprise.

## Roadmap SES → AES → QES

Ca să ajungă la nivelul unei platforme ca esemneaza.ro, nivelurile se construiesc unul peste altul:

1. **SES + sigiliu platformă** (acum): consimțământ, dovezi, PAdES B-B, verificare offline.
2. **SES robustă**: OTP pe email/SMS la semnare, expirarea linkurilor, PAdES B-T cu TSA, Postgres + WORM.
3. **AES** (art. 26 eIDAS): identificarea unică a semnatarului (verificare act de identitate + liveness), certificat per semnatar emis la cerere, cheie sub controlul exclusiv al semnatarului (OTP + HSM), semnătură PAdES *a semnatarului*, nu doar a platformei.
4. **QES**: integrare cu un QTSP pentru semnătură calificată la distanță (CSC API + identificare video conformă). Are forța olografei fără condițiile din art. 4 alin. (9) Legea 214/2024.

## Seed demo

La primul start, baza creează:

- user `demo@votum.app` / `demo1234`
- API key `votum_live_demo_key_for_agents_000000000001`
- fișier `data/DEMO.md`
