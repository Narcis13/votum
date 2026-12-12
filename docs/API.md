# API DeAcord

API REST pentru semnătură electronică: plicuri, șabloane, trimitere în masă, webhook-uri și verificare.

- Bază: `https://<domeniu>/api/v1`
- Specificație OpenAPI 3.1: [`/api/v1/openapi.json`](/api/v1/openapi.json)
- Card pentru agenți AI: [`/.well-known/agent.json`](/.well-known/agent.json) · [`/llms.txt`](/llms.txt)

## Autentificare

Fiecare cerere poartă o cheie API:

```http
Authorization: Bearer deacord_live_…
```

- Cheile se creează din **Setări → API** (planul Pro), de către proprietarul sau un administrator al organizației. Cheia completă se afișează **o singură dată**; după aceea vezi doar prefixul și ultima utilizare.
- `deacord_live_…` — plicuri reale, numărate la consumul lunar.
- `deacord_test_…` — plicuri de test: nu se numără, PDF-ul final poartă filigranul TEST. Ideal pentru integrare.
- O cheie aparține unei organizații; toate operațiile sunt limitate la datele acelei organizații.
- Dacă planul organizației nu mai include API (ex. după trecerea la Personal), cheile răspund `402`.

Aplicația web folosește aceleași endpoint-uri cu cookie-ul de sesiune.

## Convenții

| Subiect | Regulă |
| --- | --- |
| Format | JSON (UTF-8); încărcările de fișiere acceptă și `multipart/form-data` |
| Date calendaristice | ISO 8601 (UTC), ex. `2026-12-12T09:30:00.000Z` |
| Telefoane | E.164 (`+40722123456`); `0722 123 456` este acceptat și normalizat |
| Câmpuri | coordonate în **procente** (0–100) din lățimea/înălțimea paginii, originea stânga-sus; paginile încep de la 1 |
| Documente | PDF, JPG, PNG; Word/Excel/OpenDocument dacă serverul are LibreOffice. Totul este convertit în PDF |
| ID-uri | cu prefix: `env_`, `sgn_`, `doc_`, `fld_`, `att_`, `tpl_`, `tdoc_`, `blk_`, `whk_`, `whd_` |

### Erori

```json
{ "error": "Mesaj în română, potrivit pentru afișare", "code": "invalid_state" }
```

| Status | Când | Coduri |
| --- | --- | --- |
| 400 | validare | `invalid_request`, `invalid_json`, `validation_error`, `invalid_document`, `too_many_files`, `no_documents`, `no_signers`, `invalid_signer`, `invalid_field`, `invalid_order`, `field_required`, `otp_required`, `otp_invalid` (+ `attemptsLeft`), `otp_expired`, `otp_too_many`, `otp_none` |
| 401 | cheie lipsă / invalidă / revocată | `unauthorized` |
| 402 | limita planului sau funcție neinclusă | `plan_limit` (vezi mai jos) |
| 403 | rol insuficient sau operație doar din aplicație | `forbidden`, `session_required` |
| 404 | resursa nu există în organizația ta | `not_found` |
| 409 | stare incompatibilă (plic deja trimis, nu e rândul semnatarului, PDF încă nesigilat) | `invalid_state`, `not_sealed` |
| 429 | prea multe cereri (antetul `Retry-After` sau câmpul `retryAfter`) | `rate_limited` |
| 502 | furnizorul SMS/WhatsApp/email a eșuat | `otp_delivery_failed` |

**402 — limita planului**:

```json
{ "error": "Ordinea de semnare nu este inclusă în planul Personal.", "code": "plan_limit", "upgrade": true, "limit": "signingOrder" }
```

`limit` poate fi: `envelopesPerMonth`, `signersPerEnvelope`, `documentsPerEnvelope`, `maxFileMb`, `templates`, `signingOrder`, `advancedSignature`, `tags`, `smsWhatsapp`, `api`, `bulkSend`, `webhooks`, `teams`, `editAfterSend`.

## Plicuri

Un plic = unul sau mai multe documente + semnatari + câmpuri. Statusuri: `draft` → `sent` → `completed` (sau `declined`, `voided`, `expired`). Statusul semnatarului: `pending` → `notified` → `viewed` → `signed` (sau `declined`).

### `POST /envelopes` — creează un plic

**JSON cu documente în base64:**

```bash
B64=$(base64 -i contract.pdf | tr -d '\n')
curl -s https://<domeniu>/api/v1/envelopes \
  -H "Authorization: Bearer $DEACORD_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Contract prestări servicii 128",
    "message": "Te rog semnează până vineri.",
    "documents": [{ "fileName": "contract.pdf", "contentBase64": "'"$B64"'" }],
    "signers": [
      { "name": "Ana Popescu", "email": "ana@client.ro" },
      { "name": "Ion Ionescu", "phone": "+40722123456", "channel": "sms" }
    ],
    "fields": [
      { "documentIndex": 0, "signerIndex": 0, "type": "signature", "page": 2, "x": 10, "y": 78, "width": 30, "height": 8 },
      { "documentIndex": 0, "signerIndex": 1, "type": "signature", "page": 2, "x": 60, "y": 78, "width": 30, "height": 8 }
    ],
    "signingOrder": "sequential",
    "send": true
  }'
```

`contentBase64` acceptă și un data URL (`data:application/pdf;base64,…`); sinonime: `base64`, `data`, `fileBase64`. Pentru un singur document poți trimite direct `fileBase64` + `fileName`.

**Multipart:**

```bash
curl -s https://<domeniu>/api/v1/envelopes \
  -H "Authorization: Bearer $DEACORD_KEY" \
  -F files=@contract.pdf -F files=@anexa.docx \
  -F 'data={"title":"Contract 128","signers":[{"name":"Ana Popescu","email":"ana@client.ro"}],"send":true}'
```

Fișierele merg în `files` (repetat; sunt acceptate și `file`, `files[]`, `documents`). Restul câmpurilor pot fi în `data` (JSON) sau individual: `title`, `message`, `signers` (JSON), `fields` (JSON), `tags` (JSON sau listă cu virgulă), `signingOrder`, `signatureLevel`, `reminderDays`, `expiresInDays`, `redirectUrl`, `send` (`true`/`1`). Maximum 20 de fișiere per cerere.

| Câmp | Regulă |
| --- | --- |
| `title` | obligatoriu, maximum 200 de caractere |
| `message` | maximum 2000 |
| `signers[]` | `name` (obligatoriu), `email`, `phone`, `role` (`signer` \| `cc`), `channel` (`email` \| `sms` \| `whatsapp` \| `link`; implicit email → sms → link), `otpChannel` (`sms` \| `whatsapp` \| `email`), `order` (0–1000). Maximum 100 |
| `fields[]` | `documentIndex`, `signerIndex`, `type`, `page`, `x`, `y`, `width`, `height`, opțional `required`, `label`. Maximum 2000 |
| `type` | `signature`, `initials`, `date`, `name`, `text`, `checkbox`, `stamp`, `attachment` |
| `signingOrder` | `parallel` (implicit) \| `sequential` (Business+) |
| `signatureLevel` | `simple` (implicit) \| `advanced` — cod OTP înainte de semnare (Pro) |
| `tags` | maximum 20, fiecare ≤ 40 de caractere (Business+) |
| `reminderDays` | 0–60 (0 = fără reamintiri automate) |
| `expiresInDays` | 1–365 |
| `redirectUrl` | http/https; semnatarul ajunge aici după semnare |
| `send` | `true` = trimite imediat; implicit ciornă |

Pentru trimitere sunt necesare cel puțin un document și un semnatar, iar fiecare semnatar are nevoie de datele de contact cerute de canalul lui.

**Răspuns 201** — detaliul complet al plicului (aceeași formă ca la `GET /envelopes/{id}`):

```json
{
  "id": "env_…",
  "title": "Contract prestări servicii 128",
  "status": "sent",
  "signingOrder": "sequential",
  "signatureLevel": "simple",
  "tags": [],
  "source": "api",
  "testMode": false,
  "createdAt": "…", "sentAt": "…", "completedAt": null, "expiresAt": null,
  "sender": { "id": "usr_…", "name": "…", "email": "…" },
  "progress": { "signed": 0, "total": 2 },
  "documents": [{ "id": "doc_…", "fileName": "contract.pdf", "orderIndex": 0, "pageCount": 2, "sizeBytes": 48211, "hash": "…", "url": "/api/v1/envelopes/env_…/documents/doc_…" }],
  "signers": [
    { "id": "sgn_…", "name": "Ana Popescu", "email": "ana@client.ro", "phone": null, "role": "signer", "orderIndex": 0, "status": "notified", "channel": "email", "isCurrent": true, "signUrl": "https://<domeniu>/sign/…" }
  ],
  "fields": [{ "id": "fld_…", "documentId": "doc_…", "signerId": "sgn_…", "type": "signature", "page": 2, "x": 10, "y": 78, "width": 30, "height": 8, "required": true, "label": null, "value": null }],
  "attachments": [],
  "messages": [{ "id": "msg_…", "signerId": "sgn_…", "channel": "email", "kind": "invite", "recipient": "ana@client.ro", "status": "sent", "createdAt": "…" }],
  "audit": [{ "id": "…", "event": "envelope.sent", "label": "…", "hash": "…", "prevHash": "…", "createdAt": "…" }],
  "links": { "self": "/api/v1/envelopes/env_…", "audit": "/api/v1/envelopes/env_…/audit", "download": null, "app": "/app/envelopes/env_…" }
}
```

`signUrl` (null pentru `cc`) poate fi trimis pe orice canal sau încorporat într-un `iframe`.

### Listă — `GET /envelopes`

Parametri: `q` (titlu, ID, nume/email/telefon semnatar), `status` (listă cu virgulă), `tag`, `page` (implicit 1), `pageSize` (1–100, implicit 20), `sort` (`created_desc` | `created_asc` | `updated_desc`).

```json
{
  "data": [{ "id": "env_…", "title": "…", "status": "sent", "tags": [], "source": "api", "testMode": false, "createdAt": "…", "sentAt": "…", "sender": { "id": "usr_…", "name": "…" }, "documentsCount": 1, "progress": { "signed": 1, "total": 2 }, "signers": [{ "id": "sgn_…", "name": "…", "status": "signed", "orderIndex": 0 }] }],
  "pagination": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 },
  "counts": { "all": 1, "draft": 0, "sent": 1, "completed": 0, "declined": 0, "voided": 0, "expired": 0 }
}
```

### Alte operații

Dacă nu e menționat altfel, răspunsul este detaliul actualizat al plicului.

| Metodă | Cale | Corp | Răspuns |
| --- | --- | --- | --- |
| GET | `/envelopes/stats` | — | `{ plan, counts, awaitingSignatures, averageCompletionHours, thisMonth: { periodStart, envelopesSent, envelopesLimit, envelopesRemaining, apiSends, apiSendsIncluded, apiOverage, apiOverageRon, completed } }` |
| GET | `/envelopes/{id}` | — | detaliu |
| PATCH | `/envelopes/{id}` | ciornă: `title`, `message`, `signingOrder`, `signatureLevel`, `tags`, `reminderDays`, `expiresInDays`, `redirectUrl`, `signers` (cu `id` pentru cei existenți), `fields`, `documentOrder`; după trimitere doar `tags` | detaliu |
| DELETE | `/envelopes/{id}` | — (doar ciorne) | `{ "id", "deleted": true }` |
| POST | `/envelopes/{id}/send` | — | detaliu |
| POST | `/envelopes/{id}/void` | `{ "reason" }` (minimum 3 caractere) | detaliu |
| POST | `/envelopes/{id}/remind` | `{ "signerId"? }` — fără: toți cei la rând | `{ "results": [{ "signerId", "name", "channel", "status" }] }` |
| POST | `/envelopes/{id}/duplicate` | — | 201, ciorna nouă |
| POST | `/envelopes/{id}/signers` | un semnatar (ca în `signers[]`); după trimitere cere planul cu editare după trimitere | 201, detaliu |
| PATCH | `/envelopes/{id}/signers/{signerId}` | `name`, `email`, `phone`, `channel`, `otpChannel`, `order`, `role` | detaliu |
| DELETE | `/envelopes/{id}/signers/{signerId}` | — | detaliu |
| POST | `/envelopes/{id}/signers/{signerId}/resend` | `{ "rotateToken"?: true }` — link nou, cel vechi nu mai merge | `{ "delivery": "sent"\|"logged"\|"failed"\|"skipped", "envelope" }` |
| POST | `/envelopes/{id}/documents` | JSON `documents[]` sau multipart `files` (ciornă) | 201, detaliu |
| GET | `/envelopes/{id}/documents/{docId}` | — | PDF-ul original |
| DELETE | `/envelopes/{id}/documents/{docId}` | — (ciornă) | detaliu |
| PUT | `/envelopes/{id}/fields` | `{ "fields": [...] }`: `documentId` sau `documentIndex`, `signerId` sau `signerIndex`, geometrie (ciornă) | detaliu |
| GET | `/envelopes/{id}/attachments/{attachmentId}` | — | fișierul încărcat de semnatar |
| GET | `/envelopes/{id}/download` | — | PDF-ul sigilat (după `completed`, altfel 409 `not_sealed`); antetul `X-DeAcord-SHA256` |
| GET | `/envelopes/{id}/audit` | — | `{ "envelopeId", "chain": { "ok", "count", "brokenAt" }, "events": [...] }` |

`status` la reamintiri și livrări: `sent` (trimis), `logged` (niciun furnizor configurat — mesajul rămâne în outbox), `failed`, `skipped`.

## Șabloane

Un șablon păstrează documentele, **rolurile** (ex. `client`, `garant`) și câmpurile fiecărui rol. La trimitere, fiecărui rol i se asociază o persoană.

### `POST /templates` — creează

Multipart:

```bash
curl -s https://<domeniu>/api/v1/templates \
  -H "Authorization: Bearer $DEACORD_KEY" \
  -F name="Contract închiriere" \
  -F 'roles=[{"key":"chirias","label":"Chiriaș"},{"key":"proprietar","label":"Proprietar"}]' \
  -F tags="imobiliare, chirii" \
  -F files=@contract.pdf
```

sau JSON: `{ "name", "description"?, "message"?, "signingOrder"?, "signatureLevel"?, "roles"?, "tags"?, "documents": [{ "fileName", "contentBase64" }] }`. Fără `roles`, șablonul are un singur rol: `{ "key": "semnatar", "label": "Semnatar" }`. Cheile de rol: litere mici, cifre și `_` (sunt derivate din etichetă dacă lipsesc).

**Răspuns 201** — șablonul complet:

```json
{
  "id": "tpl_…",
  "name": "Contract închiriere",
  "signingOrder": "parallel",
  "signatureLevel": "simple",
  "roles": [{ "key": "chirias", "label": "Chiriaș", "order": 1 }, { "key": "proprietar", "label": "Proprietar", "order": 2 }],
  "tags": ["imobiliare", "chirii"],
  "documents": [{ "id": "tdoc_…", "fileName": "contract.pdf", "orderIndex": 0, "pageCount": 2, "sizeBytes": 48211, "hash": "…", "url": "/api/v1/templates/tpl_…/documents/tdoc_…" }],
  "fields": [],
  "archivedAt": null
}
```

### Câmpuri — `PUT /templates/{id}/fields`

Înlocuiește toate câmpurile:

```json
{
  "fields": [
    { "documentId": "tdoc_…", "roleKey": "chirias", "type": "signature", "page": 2, "x": 10, "y": 80, "width": 30, "height": 8 },
    { "documentId": "tdoc_…", "roleKey": "proprietar", "type": "date", "page": 1, "x": 60, "y": 80, "width": 20, "height": 5, "required": true }
  ]
}
```

### Trimitere — `POST /templates/{id}/send`

```json
{
  "title": "Contract închiriere — Ap. 12",
  "signers": [
    { "role": "chirias", "name": "Ion Pop", "email": "ion@exemplu.ro" },
    { "role": "proprietar", "name": "Maria Ionescu", "phone": "+40722123456" }
  ]
}
```

Fiecare rol primește exact o persoană. Plicul este trimis imediat (`"send": false` creează o ciornă). Opțional: `message`, `tags`, `reminderDays`, `expiresInDays`, `redirectUrl`, `channel`/`otpChannel` per semnatar.

**Răspuns 201** (formă scurtă; detaliul complet: `GET /envelopes/{envelopeId}`):

```json
{
  "envelopeId": "env_…",
  "status": "sent",
  "signers": [
    { "id": "sgn_…", "name": "Ion Pop", "email": "ion@exemplu.ro", "phone": null, "signUrl": "https://<domeniu>/sign/…" }
  ]
}
```

### Celelalte operații

| Metodă | Cale | Ce face |
| --- | --- | --- |
| GET | `/templates?q=&archived=1&limit=50&offset=0` | `{ data, total, limit, offset }` |
| GET | `/templates/{id}` | șablonul complet |
| PATCH | `/templates/{id}` | nume, descriere, mesaj, ordine, nivel, roluri, etichete, `archived` |
| DELETE | `/templates/{id}` | șterge (sau arhivează, dacă a fost folosit într-o trimitere în masă) |
| GET | `/templates/{id}/fields` | `{ data: [...] }` |
| POST | `/templates/{id}/documents` | adaugă documente |
| GET / DELETE | `/templates/{id}/documents/{docId}` | PDF-ul (`?download=1` pentru descărcare) / elimină |
| POST | `/templates/{id}/duplicate` | copie „(copie)” |
| GET | `/templates/{id}/csv-sample` | CSV exemplu pentru trimiterea în masă |

## Trimitere în masă (Pro)

Un șablon + un CSV → un plic separat pentru fiecare rând (maximum 500 de rânduri).

**Format CSV**: antet obligatoriu, delimitator `;` sau `,` (detectat automat), UTF-8 (cu sau fără BOM), valori între ghilimele dacă conțin delimitatorul. Coloane:

- șablon cu un singur rol: `nume`, `email`, `telefon` (opțional `canal`);
- mai multe roluri: `<rol>_nume`, `<rol>_email`, `<rol>_telefon` (ex. `chirias_nume`);
- opțional, pentru tot plicul: `titlu`, `mesaj`.

Sunt acceptate și denumirile în engleză (`name`, `email`, `phone`, `channel`, `title`, `message`). Fiecare semnatar are nevoie de email sau telefon.

```bash
# 1. validează (nu trimite nimic)
curl -s https://<domeniu>/api/v1/bulk/preview -H "Authorization: Bearer $DEACORD_KEY" \
  -F templateId=tpl_… -F file=@clienti.csv
# 2. pornește
curl -s https://<domeniu>/api/v1/bulk -H "Authorization: Bearer $DEACORD_KEY" \
  -F templateId=tpl_… -F name="Contracte decembrie" -F file=@clienti.csv
# 3. urmărește progresul
curl -s https://<domeniu>/api/v1/bulk/blk_… -H "Authorization: Bearer $DEACORD_KEY"
```

În JSON: `{ "templateId", "name"?, "rows": [{ "<rol>": { "name", "email"?, "phone"?, "channel"? }, "title"?, "message"? }] }` sau `{ "templateId", "csv": "<text>" }`.

`POST /bulk` răspunde `202` cu lotul (`status: "processing"`); procesarea continuă în fundal. `GET /bulk/{id}`:

```json
{
  "id": "blk_…", "status": "done", "total": 3, "created": 2, "failed": 1, "processed": 3,
  "errors": [{ "row": 3, "error": "completează emailul sau telefonul" }],
  "envelopes": [{ "id": "env_…", "title": "Contract — Ion Pop", "status": "sent", "createdAt": "…" }]
}
```

Dacă limita lunară a planului se atinge în timpul lotului, rândurile rămase sunt marcate „Neprocesat”. `GET /bulk` listează loturile.

## Webhook-uri (Pro)

Se administrează din **Setări → Webhook-uri** sau prin API (aceeași cheie):

| Metodă | Cale | Ce face |
| --- | --- | --- |
| GET / POST | `/api/account/webhooks` | listă / creează `{ url, events?, active? }` |
| GET / PATCH / DELETE | `/api/account/webhooks/{id}` | detaliu / modifică / șterge |
| POST | `/api/account/webhooks/{id}/rotate-secret` | secret nou (afișat o singură dată) |
| POST | `/api/account/webhooks/{id}/test` | trimite un eveniment `ping` |
| GET | `/api/account/webhooks/{id}/deliveries?status=failed&limit=50` | istoricul livrărilor |
| POST | `/api/account/webhooks/{id}/deliveries/{deliveryId}/redeliver` | retrimite o livrare |

Evenimente: `envelope.sent`, `envelope.viewed`, `envelope.signed`, `envelope.declined`, `envelope.completed`, `envelope.voided`, `envelope.expired` (sau `*` pentru toate). URL-ul trebuie să fie public (`http`/`https`); adresele interne sunt refuzate.

Când sunt emise:

| Eveniment | Când | `data.signer` | `data.reason` |
| --- | --- | --- | --- |
| `envelope.sent` | plicul a fost trimis | null | null |
| `envelope.viewed` | un semnatar a deschis linkul prima dată | semnatarul | null |
| `envelope.signed` | un semnatar a semnat | semnatarul | null |
| `envelope.declined` | un semnatar a refuzat | semnatarul | motivul |
| `envelope.completed` | toți au semnat și PDF-ul a fost sigilat | null | null |
| `envelope.voided` | expeditorul a anulat plicul | null | motivul |
| `envelope.expired` | termenul a trecut | null | null |

Fiecare livrare este un `POST` JSON:

```json
{
  "id": "whd_…",
  "type": "envelope.signed",
  "createdAt": "2026-12-12T09:30:00.000Z",
  "data": {
    "envelope": {
      "id": "env_…", "title": "Contract 128", "status": "sent",
      "signatureLevel": "simple", "signingOrder": "parallel", "source": "api", "testMode": false,
      "tags": [], "templateId": null, "bulkBatchId": null,
      "createdAt": "…", "sentAt": "…", "completedAt": null, "voidedAt": null, "expiresAt": null, "sealedHash": null
    },
    "signer": { "id": "sgn_…", "name": "Ana Popescu", "email": "ana@client.ro", "phone": null, "role": "signer", "status": "signed", "orderIndex": 0, "signedAt": "…" },
    "signers": [{ "id": "sgn_…", "name": "Ana Popescu", "email": "ana@client.ro", "phone": null, "role": "signer", "status": "signed", "orderIndex": 0, "signedAt": "…" }],
    "reason": null,
    "links": { "api": "https://<domeniu>/api/v1/envelopes/env_…", "app": "https://<domeniu>/app/envelopes/env_…", "download": null }
  }
}
```

La `envelope.completed`, `links.download` indică PDF-ul sigilat, iar `envelope.sealedHash` conține hash-ul lui. Evenimentul de test are `type: "ping"` și `data: { "webhookId", "message" }`.

cu antetele `X-DeAcord-Event`, `X-DeAcord-Delivery` și `X-DeAcord-Signature: t=<unix>,v1=<hex>`. Verificarea semnăturii (Node.js):

```js
import crypto from "node:crypto";

function verify(rawBody, header, secret) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const expected = crypto.createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest("hex");
  const fresh = Math.abs(Date.now() / 1000 - Number(parts.t)) < 300;
  return fresh && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}
```

Orice răspuns `2xx` confirmă livrarea. Altfel reîncercăm după 1, 5, 30, 120 și 720 de minute (maximum 6 încercări). Folosește `id` pentru idempotență.

## Verificare (public)

`POST /api/v1/verify` — fără autentificare, nu se stochează nimic. Trimite PDF-ul sigilat ca `application/pdf` sau multipart `file` (+ opțional `original`).

```bash
curl -s -X POST https://<domeniu>/api/v1/verify -H "Content-Type: application/pdf" --data-binary @semnat.pdf
```

Maximum 30 MB; 30 de cereri pe minut per IP. Răspuns:

```json
{
  "verdict": "valid",
  "summary": "…",
  "fileSha256": "…",
  "signatures": [{
    "signerSubject": "…", "issuerSubject": "…", "subFilter": "ETSI.CAdES.detached", "signingTime": "…",
    "timestamp": null,
    "checks": { "integrity": { "ok": true, "label": "…" }, "signature": { "ok": true, "label": "…" }, "signingCertificate": { "ok": true, "label": "…" }, "coversWholeFile": { "ok": true, "label": "…" }, "trustedChain": { "ok": true, "label": "…" } }
  }],
  "evidence": { "data": { "envelopeId": "env_…", "title": "…", "signers": [], "audit": [] }, "checks": { "auditChain": { "ok": true, "label": "…" } } }
}
```

`verdict`: `valid` · `valid_untrusted` (semnătură corectă, certificat fără ancoră de încredere) · `invalid` · `unsigned`. Cu `original`, `evidence.checks.originalDocument` compară documentul inițial.

`GET /api/v1/trust-anchors` întoarce certificatul rădăcină (PEM) pentru verificare offline; antetul `X-DeAcord-Seal-Mode` arată sursa certificatului de sigilare.

## Contul curent

`GET /api/account/me` (funcționează și cu cheie API) întoarce organizația, planul și consumul lunii:

```json
{
  "user": { "id": "usr_…", "name": "Ana Popescu", "email": "ana@firma.ro", "phone": null, "emailVerified": true, "totpEnabled": false },
  "org": { "id": "org_…", "name": "Firma SRL", "plan": "pro", "planStatus": "active", "seats": 3 },
  "role": "admin",
  "plan": { "id": "pro", "limits": { "envelopesPerMonth": null, "apiSendsIncluded": 50 } },
  "usage": { "envelopesThisMonth": 12, "apiSendsThisMonth": 4, "templates": 3, "members": 3, "apiOverage": 0 },
  "via": "apikey",
  "testMode": false
}
```

Luna de consum începe pe 1, la ora 00:00 (ora României). Trimiterile prin API peste cele incluse în plan se facturează separat.

## Semnatari (fără cheie)

Fluxul semnatarului folosește tokenul din link (`/sign/{token}`), nu o cheie API. Pagina poate fi încorporată într-un `iframe`. Linkurile invalide sau înlocuite întorc 404.

| Metodă | Cale | Corp | Răspuns |
| --- | --- | --- | --- |
| GET | `/api/sign/{token}` | — | `{ state, envelope, documents[{ id, fileName, pageCount, url }], signer{ …, canSign, otp{ required, verified, channel, destination } }, fields, attachments, signers, consentText, downloadUrl }` |
| POST | `/api/sign/{token}/view` | — | `{ "viewed": true }` (emite `envelope.viewed` la prima deschidere) |
| GET | `/api/sign/{token}/documents/{docId}` | — | PDF-ul de semnat |
| POST | `/api/sign/{token}/otp` | — | `{ sent, channel, destination, expiresAt, resendAfter }` (semnătură avansată) |
| POST | `/api/sign/{token}/otp/verify` | `{ "code": "123456" }` | `{ "verified": true, "verifiedAt" }` |
| POST | `/api/sign/{token}/attachments` | multipart `file` (PDF/JPG/PNG, max. 10 MB) + `fieldId` | 201 `{ id, fieldId, fileName, mimeType, sizeBytes, hash }` |
| POST | `/api/sign/{token}/sign` | vezi mai jos | `{ signed, signerStatus, envelopeStatus, completed, redirectUrl, downloadUrl }` |
| POST | `/api/sign/{token}/decline` | `{ "reason" }` (minimum 3 caractere) | `{ "declined": true, "envelopeStatus" }` |
| GET | `/api/sign/{token}/download` | — | PDF-ul sigilat, după ce au semnat toți |

`state`: `ready` (poate semna), `waiting` (nu e încă rândul lui), `signed`, `cc`, `completed`, `declined`, `voided`, `expired`.

```json
{
  "signature": { "type": "drawn", "dataUrl": "data:image/png;base64,…", "typedName": "Ana Popescu" },
  "initials": "data:image/png;base64,…",
  "fields": { "fld_…": "SC Client SRL", "fld_…2": true },
  "consent": true
}
```

`type`: `drawn` sau `uploaded` (cu `dataUrl` PNG/JPEG, max. 2 MB) ori `typed` (doar `typedName`). La semnătura avansată, codul OTP trebuie verificat înainte (altfel 400 `otp_required`).

## Operare

`POST /api/cron/tick` cu `Authorization: Bearer $CRON_SECRET` rulează sarcinile periodice (expirări, reamintiri, sigilări restante, reîncercări webhook) și întoarce `{ startedAt, durationMs, expired, reminded, sealed, webhooksRetried, errors }`. Fără `CRON_SECRET` configurat răspunde 503. Implicit aceste sarcini rulează oricum în proces, la fiecare 5 minute.

## Flux recomandat pentru agenți

1. `POST /envelopes` (sau `POST /templates/{id}/send`) cu `send: true`.
2. Transmite `signUrl` omului (email, chat, iframe).
3. Așteaptă webhook-ul `envelope.completed` sau interoghează `GET /envelopes/{id}`.
4. `GET /envelopes/{id}/download` pentru PDF-ul sigilat; `GET /envelopes/{id}/audit` pentru dovezi.

Folosește o cheie `deacord_test_…` în timpul dezvoltării.
