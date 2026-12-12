# DeAcord

Semnătură electronică simplă și avansată pentru firmele din România: documente trimise la semnat pe email, SMS sau WhatsApp, semnare fără cont, PDF final cu sigiliu PAdES, certificat de audit și dovezi verificabile offline. API REST pentru integrări și agenți AI.

Cadru: Regulamentul (UE) nr. 910/2014 (eIDAS) și Legea nr. 214/2024. DeAcord nu oferă semnătură calificată (QES).

## Documentație

| Resursă | Unde |
| --- | --- |
| Index | [`docs/README.md`](./docs/README.md) · `/docs` |
| Ghid de semnare și verificare | [`docs/GHID-SEMNARE.md`](./docs/GHID-SEMNARE.md) · `/docs/ghid-semnare` |
| Verificare offline | [`docs/VERIFICARE-OFFLINE.md`](./docs/VERIFICARE-OFFLINE.md) · `/verify` · `npm run verify` |
| API | [`docs/API.md`](./docs/API.md) · `/docs/api` · `/api/v1/openapi.json` |
| Arhitectură | [`docs/ARHITECTURA.md`](./docs/ARHITECTURA.md) |
| Agenți AI | `/.well-known/agent.json` · `/llms.txt` |

## Stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- SQLite (better-sqlite3) + Drizzle
- pdf-lib + node-forge: sigiliu PAdES (ETSI.CAdES.detached) și dovezi JSON încorporate în PDF
- Deploy: `Dockerfile` + `deploy/` (Docker Compose, Caddy)

## Pornire rapidă

```bash
npm install
npm run sample-pdf
npm run dev
```

Deschide [http://localhost:3000](http://localhost:3000).

### Cont demo (doar în afara producției)

- Email: `demo@deacord.eu`
- Parolă: `demo1234`
- Cheie API de test: `deacord_test_demo_key_for_agents_0000000000000001`

## Verificare offline

```bash
npm run verify -- document-semnat.pdf --trust data/keys/dev-root-ca.pem --original original.pdf
```

Sau deschide `/verify` (rulează în browser, fără upload) ori PDF-ul în Adobe Acrobat Reader.

## API (exemplu)

```bash
curl -s http://localhost:3000/api/v1/envelopes \
  -H "Authorization: Bearer deacord_test_demo_key_for_agents_0000000000000001" \
  -F files=@public/sample-contract.pdf \
  -F title="Contract demo" \
  -F 'signers=[{"name":"Ana Ionescu","email":"ana@exemplu.ro"}]' \
  -F send=true
```

## Site public

Paginile de marketing sunt în `src/app/(marketing)/`, componentele în `src/components/marketing/`. Datele firmei (denumire, CUI, adresă, sub-împuterniciți) se completează în `src/lib/company.ts`; valorile `[DE COMPLETAT]` apar vizibil pe site până sunt înlocuite. Prețurile vin din `src/lib/plans.ts`.
