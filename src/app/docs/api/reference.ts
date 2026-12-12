/**
 * Conținutul paginii /docs/api. Sursa de adevăr: docs/API.md + OpenAPI
 * (/api/v1/openapi.json). Actualizează aici când se schimbă API-ul; pagina
 * doar randează aceste date.
 */
import { API_BASE, SNIPPET_WEBHOOK_VERIFY } from "@/components/marketing/api-snippets";

export type Endpoint = { method: string; path: string; desc: string };
export type Example = { title: string; lang: "bash" | "json" | "js"; code: string };
export type RefSection = {
  id: string;
  title: string;
  plan?: string;
  intro: string[];
  bullets?: string[];
  table?: { head: [string, string]; rows: Array<[string, string]> };
  endpoints?: Endpoint[];
  examples?: Example[];
  notes?: string[];
};

export const REFERENCE: RefSection[] = [
  {
    id: "autentificare",
    title: "Autentificare",
    plan: "Pro",
    intro: [
      "Fiecare cerere poartă o cheie API în antetul Authorization. Cheile se creează din aplicație, din setările API, de proprietarul sau un administrator al organizației. Cheia completă se afișează o singură dată.",
    ],
    bullets: [
      "deacord_live_… creează plicuri reale, numărate la consumul lunar.",
      "deacord_test_… creează plicuri de test: nu se numără, iar PDF-ul final poartă filigranul TEST.",
      "O cheie aparține unei organizații; vezi doar datele acelei organizații.",
      "Dacă planul organizației nu mai include API, cheile răspund 402.",
    ],
    examples: [{ title: "Antet", lang: "bash", code: `Authorization: Bearer deacord_live_…` }],
  },
  {
    id: "conventii",
    title: "Convenții și erori",
    intro: ["Bază: " + API_BASE + ". Toate răspunsurile sunt JSON (UTF-8)."],
    table: {
      head: ["Subiect", "Regulă"],
      rows: [
        ["Format", "JSON; încărcările de fișiere acceptă și multipart/form-data"],
        ["Date calendaristice", "ISO 8601, UTC: 2026-12-12T09:30:00.000Z"],
        ["Telefoane", "E.164 (+40722123456); 0722 123 456 e acceptat și normalizat"],
        ["Câmpuri", "coordonate în procente (0–100) din pagină, originea stânga-sus; paginile încep de la 1"],
        ["Documente", "PDF, JPG, PNG; Word și Excel convertite automat în PDF"],
        ["ID-uri", "cu prefix: env_, sgn_, doc_, tpl_, tdoc_, blk_, whk_, whd_"],
      ],
    },
    examples: [
      {
        title: "Formatul erorilor",
        lang: "json",
        code: `{ "error": "Mesaj în română, potrivit pentru afișare", "code": "invalid_request" }`,
      },
    ],
    endpoints: [
      { method: "400", path: "invalid_request", desc: "validare: câmp lipsă sau greșit, JSON invalid, document invalid" },
      { method: "401", path: "unauthorized", desc: "cheie lipsă, invalidă sau revocată" },
      { method: "402", path: "plan_limit", desc: "limită de plan sau funcție neinclusă (upgrade: true)" },
      { method: "403", path: "forbidden", desc: "rol insuficient sau operație disponibilă doar din aplicație" },
      { method: "404", path: "not_found", desc: "resursa nu există în organizația ta" },
      { method: "409", path: "invalid_state", desc: "stare incompatibilă, de exemplu plic deja trimis" },
      { method: "429", path: "rate_limited", desc: "prea multe cereri; vezi antetul Retry-After" },
    ],
  },
  {
    id: "plicuri",
    title: "Plicuri",
    intro: [
      "Un plic înseamnă unul sau mai multe documente, semnatarii și câmpurile lor. Statusuri: draft → sent → completed, sau declined, voided, expired.",
      "POST /envelopes creează un plic. Implicit e ciornă; cu send: true îl trimite imediat. În multipart, fișierele merg în files (repetat), iar restul în data (JSON) sau în câmpuri separate.",
    ],
    bullets: [
      "Plic: title, message, signingOrder (parallel | sequential), signatureLevel (simple | advanced, cu OTP la semnare), tags, reminderDays, expiresInDays, redirectUrl, send.",
      "Semnatar: name, email, phone, role (signer | cc), channel (email | sms | whatsapp | link), otpChannel, order.",
      "Câmp: documentIndex, signerIndex, type (signature, initials, date, name, text, checkbox, stamp, attachment), page, x, y, width, height.",
      "Răspunsul conține signUrl pentru fiecare semnatar: îl poți trimite pe orice canal sau încorpora într-un iframe.",
    ],
    examples: [
      {
        title: "POST /envelopes (JSON)",
        lang: "bash",
        code: `B64=$(base64 -i contract.pdf | tr -d '\\n')
curl -s ${API_BASE}/envelopes \\
  -H "Authorization: Bearer $DEACORD_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "Contract prestări servicii 128",
    "documents": [{ "fileName": "contract.pdf", "contentBase64": "'"$B64"'" }],
    "signers": [
      { "name": "Ana Popescu", "email": "ana@client.ro" },
      { "name": "Ion Ionescu", "phone": "+40722123456", "channel": "sms" }
    ],
    "fields": [
      { "documentIndex": 0, "signerIndex": 0, "type": "signature",
        "page": 2, "x": 10, "y": 78, "width": 30, "height": 8 },
      { "documentIndex": 0, "signerIndex": 1, "type": "signature",
        "page": 2, "x": 60, "y": 78, "width": 30, "height": 8 }
    ],
    "signingOrder": "sequential",
    "send": true
  }'`,
      },
    ],
    endpoints: [
      { method: "POST", path: "/envelopes", desc: "creează un plic (ciornă sau trimis)" },
      { method: "GET", path: "/envelopes?q=&status=&tag=&page=1&pageSize=20", desc: "listă, cu paginare și numărători pe status" },
      { method: "GET", path: "/envelopes/stats", desc: "plicuri pe status și consumul lunii" },
      { method: "GET", path: "/envelopes/{id}", desc: "detaliu: documente, semnatari, câmpuri" },
      { method: "PATCH", path: "/envelopes/{id}", desc: "modifică ciorna (după trimitere: doar tags)" },
      { method: "DELETE", path: "/envelopes/{id}", desc: "șterge o ciornă" },
      { method: "POST", path: "/envelopes/{id}/send", desc: "trimite ciorna" },
      { method: "POST", path: "/envelopes/{id}/void", desc: "anulează, cu { reason }" },
      { method: "POST", path: "/envelopes/{id}/remind", desc: "reamintire, opțional pentru un singur semnatar" },
      { method: "POST", path: "/envelopes/{id}/duplicate", desc: "copie ca ciornă nouă" },
      { method: "POST", path: "/envelopes/{id}/signers", desc: "adaugă un semnatar" },
      { method: "PATCH", path: "/envelopes/{id}/signers/{signerId}", desc: "modifică un semnatar (DELETE îl elimină)" },
      { method: "POST", path: "/envelopes/{id}/signers/{signerId}/resend", desc: "retrimite linkul, opțional cu token nou" },
      { method: "POST", path: "/envelopes/{id}/documents", desc: "adaugă documente la ciornă" },
      { method: "PUT", path: "/envelopes/{id}/fields", desc: "înlocuiește câmpurile ciornei" },
      { method: "GET", path: "/envelopes/{id}/download", desc: "PDF-ul final sigilat (după completed)" },
      { method: "GET", path: "/envelopes/{id}/audit", desc: "jurnalul de audit înlănțuit și verificarea lanțului" },
    ],
  },
  {
    id: "sabloane",
    title: "Șabloane",
    intro: [
      "Un șablon păstrează documentele, rolurile (de exemplu chirias, proprietar) și câmpurile fiecărui rol. La trimitere, fiecărui rol i se asociază exact o persoană.",
    ],
    examples: [
      {
        title: "POST /templates (multipart)",
        lang: "bash",
        code: `curl -s ${API_BASE}/templates \\
  -H "Authorization: Bearer $DEACORD_KEY" \\
  -F name="Contract închiriere" \\
  -F 'roles=[{"key":"chirias","label":"Chiriaș"},{"key":"proprietar","label":"Proprietar"}]' \\
  -F files=@contract.pdf`,
      },
      {
        title: "POST /templates/{id}/send",
        lang: "json",
        code: `{
  "title": "Contract închiriere — Ap. 12",
  "signers": [
    { "role": "chirias", "name": "Ion Pop", "email": "ion@exemplu.ro" },
    { "role": "proprietar", "name": "Maria Ionescu", "phone": "+40722123456" }
  ]
}`,
      },
    ],
    endpoints: [
      { method: "POST", path: "/templates", desc: "creează un șablon (multipart sau JSON cu contentBase64)" },
      { method: "GET", path: "/templates?q=&archived=1&limit=50&offset=0", desc: "listă" },
      { method: "GET", path: "/templates/{id}", desc: "șablonul complet" },
      { method: "PATCH", path: "/templates/{id}", desc: "nume, descriere, mesaj, ordine, nivel, roluri, etichete, arhivare" },
      { method: "DELETE", path: "/templates/{id}", desc: "șterge (sau arhivează, dacă a fost folosit în masă)" },
      { method: "PUT", path: "/templates/{id}/fields", desc: "înlocuiește câmpurile (documentId, roleKey, geometrie)" },
      { method: "POST", path: "/templates/{id}/send", desc: "trimite: același răspuns ca POST /envelopes" },
      { method: "POST", path: "/templates/{id}/duplicate", desc: "copie" },
      { method: "GET", path: "/templates/{id}/csv-sample", desc: "CSV exemplu pentru trimiterea în masă" },
    ],
  },
  {
    id: "masa",
    title: "Trimitere în masă",
    plan: "Pro",
    intro: [
      "Un șablon și un CSV produc câte un plic separat pentru fiecare rând, până la 500 de rânduri. CSV-ul are antet, delimitator ; sau , (detectat automat), UTF-8.",
    ],
    bullets: [
      "Șablon cu un singur rol: coloanele nume, email, telefon (opțional canal).",
      "Mai multe roluri: <rol>_nume, <rol>_email, <rol>_telefon.",
      "Opțional, pentru tot plicul: titlu, mesaj. Sunt acceptate și denumirile în engleză.",
    ],
    examples: [
      {
        title: "Validare, pornire, progres",
        lang: "bash",
        code: `# 1. validează (nu trimite nimic)
curl -s ${API_BASE}/bulk/preview -H "Authorization: Bearer $DEACORD_KEY" \\
  -F templateId=tpl_… -F file=@clienti.csv
# 2. pornește (răspunde 202, procesarea continuă în fundal)
curl -s ${API_BASE}/bulk -H "Authorization: Bearer $DEACORD_KEY" \\
  -F templateId=tpl_… -F name="Contracte decembrie" -F file=@clienti.csv
# 3. urmărește progresul
curl -s ${API_BASE}/bulk/blk_… -H "Authorization: Bearer $DEACORD_KEY"`,
      },
    ],
    notes: ["Dacă limita lunară a planului se atinge în timpul lotului, rândurile rămase sunt marcate „Neprocesat”."],
  },
  {
    id: "webhooks",
    title: "Webhooks",
    plan: "Pro",
    intro: [
      "Se administrează din aplicație sau prin API, cu aceeași cheie. URL-ul trebuie să fie public; adresele interne sunt refuzate.",
      "Fiecare livrare e un POST JSON cu antetele X-DeAcord-Event, X-DeAcord-Delivery și X-DeAcord-Signature: t=<unix>,v1=<hex>, unde v1 = HMAC-SHA256(secret, t + \".\" + corp).",
    ],
    bullets: [
      "Evenimente: envelope.sent, envelope.viewed, envelope.signed, envelope.declined, envelope.completed, envelope.voided, envelope.expired, sau * pentru toate.",
      "Orice răspuns 2xx confirmă livrarea. Altfel reîncercăm după 1, 5, 30, 120 și 720 de minute (cel mult 6 încercări).",
      "Folosește id-ul livrării pentru idempotență.",
    ],
    examples: [{ title: "Verificarea semnăturii (Node.js)", lang: "js", code: SNIPPET_WEBHOOK_VERIFY }],
    endpoints: [
      { method: "GET", path: "/api/account/webhooks", desc: "listă (POST creează: { url, events?, active? })" },
      { method: "PATCH", path: "/api/account/webhooks/{id}", desc: "modifică (GET detaliu, DELETE șterge)" },
      { method: "POST", path: "/api/account/webhooks/{id}/rotate-secret", desc: "secret nou, afișat o singură dată" },
      { method: "POST", path: "/api/account/webhooks/{id}/test", desc: "trimite un eveniment ping" },
      { method: "GET", path: "/api/account/webhooks/{id}/deliveries", desc: "istoricul livrărilor" },
      { method: "POST", path: "/api/account/webhooks/{id}/deliveries/{deliveryId}/redeliver", desc: "retrimite o livrare" },
    ],
  },
  {
    id: "verificare",
    title: "Verificare",
    intro: [
      "POST /api/v1/verify e public, fără autentificare, și nu stochează nimic. Trimite PDF-ul sigilat ca application/pdf sau multipart file (opțional și original, pentru compararea cu documentul inițial).",
      "Răspunsul conține verdict (valid, valid_untrusted, invalid, unsigned), verificările fiecărei semnături și dovezile din PDF. Pentru verificare complet offline, folosește pagina /verify, care rulează în browser.",
    ],
    examples: [
      {
        title: "POST /verify",
        lang: "bash",
        code: `curl -s -X POST ${API_BASE}/verify \\
  -H "Content-Type: application/pdf" --data-binary @semnat.pdf`,
      },
    ],
    endpoints: [
      { method: "POST", path: "/verify", desc: "verifică un PDF sigilat" },
      { method: "GET", path: "/trust-anchors", desc: "certificatul rădăcină (PEM) pentru verificare offline" },
      { method: "GET", path: "/api/account/me", desc: "organizația, planul și consumul lunii (merge și cu cheie API)" },
    ],
  },
  {
    id: "agenti",
    title: "Flux recomandat pentru agenți",
    intro: [
      "Agenții AI pot descoperi API-ul din /.well-known/agent.json, /llms.txt și specificația OpenAPI. Fluxul tipic are patru pași.",
    ],
    bullets: [
      "POST /envelopes (sau POST /templates/{id}/send) cu send: true.",
      "Transmite signUrl omului: email, chat sau iframe.",
      "Așteaptă webhook-ul envelope.completed sau interoghează GET /envelopes/{id}.",
      "GET /envelopes/{id}/download pentru PDF-ul sigilat; GET /envelopes/{id}/audit pentru dovezi.",
    ],
    notes: ["Folosește o cheie deacord_test_… în timpul dezvoltării."],
  },
];
