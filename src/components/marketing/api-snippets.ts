/**
 * Exemplele de cod folosite pe site (home, /api-semnatura-electronica, /docs/api).
 * Aliniate cu docs/API.md și src/lib/webhooks.ts (antet X-DeAcord-Signature,
 * format `t=<unix>,v1=<hmac_sha256(secret, t + "." + body)>`).
 */

export const API_BASE = "https://deacord.eu/api/v1";

export const SNIPPET_CREATE_FROM_PDF = `curl ${API_BASE}/envelopes \\
  -H "Authorization: Bearer $DEACORD_KEY" \\
  -F files=@contract-prestari-128.pdf \\
  -F title="Contract de prestări servicii nr. 128" \\
  -F 'signers=[{"name":"Ana Ionescu","phone":"+40722000482","channel":"whatsapp"}]' \\
  -F signatureLevel=advanced \\
  -F send=true`;

export const SNIPPET_CREATE_RESPONSE = `{
  "id": "env_7k2m9q4x1c8d3b5a",
  "title": "Contract de prestări servicii nr. 128",
  "status": "sent",
  "signatureLevel": "advanced",
  "documents": [
    { "id": "doc_9f2c4b1e", "pageCount": 3, "hash": "9f2c4b1e07a3…0f9e41a" }
  ],
  "signers": [
    {
      "id": "sgn_3h8n1v6p0q2w4e7r",
      "name": "Ana Ionescu",
      "channel": "whatsapp",
      "status": "pending",
      "signUrl": "https://deacord.eu/sign/Qm9…"
    }
  ]
}`;

export const SNIPPET_CREATE_FROM_TEMPLATE = `curl ${API_BASE}/templates/tpl_contract_prestari/send \\
  -H "Authorization: Bearer $DEACORD_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "Contract prestări — Livada Verde SRL",
    "signers": [
      { "role": "beneficiar", "name": "Ana Ionescu",
        "email": "ana@livadaverde.ro" }
    ]
  }'`;

export const SNIPPET_WEBHOOK_PAYLOAD = `POST /webhooks/deacord HTTP/1.1
X-DeAcord-Event: envelope.completed
X-DeAcord-Delivery: whd_5t1k8c0m2n4b6v9x
X-DeAcord-Signature: t=1797062851,v1=5d0c9e…a41f

{
  "id": "whd_5t1k8c0m2n4b6v9x",
  "type": "envelope.completed",
  "createdAt": "2026-12-12T08:47:33.000Z",
  "data": {
    "envelope": {
      "id": "env_7k2m9q4x1c8d3b5a",
      "status": "completed",
      "sealedHash": "3b7e19a0c45f…c1b0a9f8"
    },
    "links": {
      "download": "https://deacord.eu/api/v1/envelopes/env_7k2m…/download"
    }
  }
}`;

export const SNIPPET_WEBHOOK_VERIFY = `import { createHmac, timingSafeEqual } from "node:crypto";

// body = corpul brut al cererii (string), exact cum a sosit
export function verifyDeAcord(body, header, secret) {
  const { t, v1 } = Object.fromEntries(
    header.split(",").map((p) => p.split("=")),
  );
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = createHmac("sha256", secret)
    .update(\`\${t}.\${body}\`)
    .digest("hex");
  return timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}`;

export const SNIPPET_EMBEDDED = `// 1. Creezi plicul cu "channel": "link": DeAcord nu trimite niciun mesaj
const env = await fetch("${API_BASE}/envelopes", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.DEACORD_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    title: "Contract client nou",
    documents: [{ fileName: "contract.pdf", contentBase64: pdf }],
    signers: [{ name: "Ana Ionescu", email: "ana@exemplu.ro", channel: "link" }],
    redirectUrl: "https://aplicatia-ta.ro/multumim",
    send: true,
  }),
}).then((r) => r.json());

// 2. Deschizi semnarea în pagina ta
iframe.src = env.signers[0].signUrl;

// 3. Afli rezultatul din webhook-ul envelope.completed`;

export const SNIPPET_QUICKSTART = `export DEACORD_KEY=deacord_test_…   # plicuri de test, nefacturate

curl ${API_BASE}/envelopes \\
  -H "Authorization: Bearer $DEACORD_KEY" \\
  -F files=@contract.pdf \\
  -F 'signers=[{"name":"Ana Ionescu","email":"ana@exemplu.ro"}]' \\
  -F send=true`;

/** Aliniat cu WEBHOOK_EVENTS din src/lib/webhooks.ts. */
export const WEBHOOK_EVENT_LIST: Array<[string, string]> = [
  ["envelope.sent", "plicul a fost trimis semnatarilor"],
  ["envelope.viewed", "un semnatar a deschis documentul"],
  ["envelope.signed", "un semnatar a semnat"],
  ["envelope.declined", "un semnatar a refuzat, cu motiv"],
  ["envelope.completed", "toți au semnat; PDF-ul sigilat e gata"],
  ["envelope.voided", "plicul a fost anulat"],
  ["envelope.expired", "termenul a expirat"],
];

export const AGENT_ENDPOINTS: Array<[string, string]> = [
  ["/api/v1/openapi.json", "specificația OpenAPI a API-ului"],
  ["/.well-known/agent.json", "descrierea serviciului pentru agenți AI"],
  ["/llms.txt", "rezumat în text simplu pentru modele de limbaj"],
];
