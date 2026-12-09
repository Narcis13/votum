# Votum

Semnătură electronică simplă (SES) — SaaS API-first pentru oameni și agenți AI.

Conform **eIDAS (UE) 910/2014** și **Legii 214/2024** (România): SES cu consimțământ, dovezi (IP, UA, timestamp), hash SHA-256 și jurnal de audit înlănțuit.

## Documentație

| Resursă | Unde |
| --- | --- |
| Index docs | [`docs/README.md`](./docs/README.md) · UI `/docs` |
| **Verificare offline** | [`docs/VERIFICARE-OFFLINE.md`](./docs/VERIFICARE-OFFLINE.md) · UI `/verify` · `npm run verify` |
| **Ghid semnare & verificare** | [`docs/GHID-SEMNARE.md`](./docs/GHID-SEMNARE.md) · UI `/docs/ghid-semnare` |
| Arhitectură | [`docs/ARHITECTURA.md`](./docs/ARHITECTURA.md) |
| API | [`docs/API.md`](./docs/API.md) · UI `/docs/api` |
| OpenAPI | `/api/v1/openapi.json` |
| Agent card | `/.well-known/agent.json` |

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind
- SQLite (better-sqlite3) + Drizzle
- pdf-lib pentru sigilare / certificat de semnare
- Sigiliu PAdES (ETSI.CAdES.detached) + dovezi JSON încorporate → verificare offline
- OpenAPI + `/.well-known/agent.json` + `llms.txt`

## Quick start

```bash
cd ~/newme/votum
npm install
npm run sample-pdf
npm run dev
```

Deschide [http://localhost:3000](http://localhost:3000).

### Demo

- Email: `demo@votum.app`
- Parolă: `demo1234`
- API key: `votum_live_demo_key_for_agents_000000000001`

## Verificare offline

```bash
npm run verify -- sealed.pdf --trust data/keys/dev-root-ca.pem --original original.pdf
```

Sau deschide `/verify` (rulează în browser, fără upload) ori PDF-ul în Adobe Reader.

## API (exemplu)

```bash
curl -X POST http://localhost:3000/api/v1/envelopes \
  -H "Authorization: Bearer votum_live_demo_key_for_agents_000000000001" \
  -H "Content-Type: application/json" \
  -d "{\"title\":\"NDA\",\"fileName\":\"nda.pdf\",\"fileBase64\":\"$(base64 -i public/sample-contract.pdf | tr -d '\n')\",\"signers\":[{\"name\":\"Ana\",\"email\":\"ana@acme.ro\"}],\"send\":true}"
```
