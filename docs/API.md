# API Votum

Base URL: `http://localhost:3000/api/v1`  
Auth: `Authorization: Bearer votum_live_…`

OpenAPI: `/api/v1/openapi.json`  
Agent card: `/.well-known/agent.json`

## Autentificare

Trimite cheia în header:

```http
Authorization: Bearer votum_live_demo_key_for_agents_000000000001
```

Aceleași endpoint-uri acceptă și sesiunea din browser (cookie), pentru UI.

## Endpoint-uri

### `GET /envelopes`

Listează envelope-urile utilizatorului autentificat.

### `POST /envelopes`

Creează (și, implicit, trimite) o cerere de semnare.

**JSON**

```json
{
  "title": "NDA Acme",
  "fileName": "nda.pdf",
  "fileBase64": "<base64 pdf>",
  "message": "Te rog semnează până vineri.",
  "send": true,
  "signers": [{ "name": "Ana Pop", "email": "ana@acme.ro" }],
  "fields": [
    {
      "signerEmail": "ana@acme.ro",
      "type": "signature",
      "page": 1,
      "x": 12,
      "y": 78,
      "width": 28,
      "height": 8
    }
  ]
}
```

Coordonatele câmpurilor sunt **procente** din lățimea/înălțimea paginii (0–100).

**Răspuns 201**

```json
{
  "id": "env_…",
  "status": "sent",
  "documentHash": "…",
  "signers": [
    {
      "id": "sgn_…",
      "name": "Ana Pop",
      "email": "ana@acme.ro",
      "signUrl": "http://localhost:3000/sign/…"
    }
  ]
}
```

Poți trimite și `multipart/form-data` cu `file`, `title`, `signers` (JSON string), `send`.

### `GET /envelopes/{id}`

Detalii: status, hash-uri, semnatari, câmpuri, `downloadUrl` dacă e finalizat.

### `GET /envelopes/{id}/audit`

Jurnalul de audit înlănțuit.

### `GET /envelopes/{id}/download`

PDF-ul sigilat (`application/pdf`), disponibil doar după `completed`.

## Flux recomandat pentru agenți

1. `POST /envelopes` cu PDF + signers  
2. Transmite `signUrl` către om (email, chat, UI)  
3. Poll `GET /envelopes/{id}` până la `status=completed`  
4. `GET /envelopes/{id}/download`  
5. Opțional: `GET /envelopes/{id}/audit` pentru dovezi

## Endpoint-uri auxiliare (semnatar)

Nu folosesc API key; folosesc token-ul din URL.

| Metodă | Path | Rol |
| --- | --- | --- |
| GET | `/api/sign/{token}` | încarcă sesiunea + PDF (marchează viewed) |
| POST | `/api/sign/{token}` | aplică semnătura (`typedName`, `signaturePng?`, `consent`) |

## Exemplu curl

```bash
B64=$(base64 -i public/sample-contract.pdf | tr -d '\n')

curl -s -X POST http://localhost:3000/api/v1/envelopes \
  -H "Authorization: Bearer votum_live_demo_key_for_agents_000000000001" \
  -H "Content-Type: application/json" \
  -d "{\"title\":\"NDA\",\"fileName\":\"nda.pdf\",\"fileBase64\":\"$B64\",\"signers\":[{\"name\":\"Ana\",\"email\":\"ana@acme.ro\"}],\"send\":true}"
```


## Verificare (public, fără autentificare)

`POST /api/v1/verify`: trimite PDF-ul sigilat ca `application/pdf` (corp brut) sau multipart cu `file` (+ opțional `original`). Nu se stochează nimic.

```bash
curl -s -X POST http://localhost:3000/api/v1/verify \
  -H "Content-Type: application/pdf" --data-binary @sealed.pdf
```

Răspuns: `verdict` (`valid` · `valid_untrusted` · `invalid` · `unsigned`), `signatures[].checks`, `evidence` (dovezi încorporate + verificarea lanțului de audit).

`GET /api/v1/trust-anchors`: certificatul root (PEM) pentru verificare offline.
