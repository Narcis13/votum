# DeAcord — arhitectură și contract de lucru

DeAcord (deacord.eu) este o platformă de semnătură electronică pentru piața din
România: trimiți documente la semnat prin email / SMS / WhatsApp, semnatarii
semnează în browser fără cont, iar documentul final este sigilat PAdES și
însoțit de un jurnal de audit verificabil offline.

## Stack

- Next.js 16 (App Router, Turbopack) + React 19 + TypeScript. **Citește
  `node_modules/next/dist/docs/` înainte să scrii cod Next** — versiunea are
  schimbări față de ce știi (ex. `params` e Promise, `proxy.ts` în loc de
  `middleware.ts`, `LayoutProps`/`PageProps` globale).
- Tailwind CSS v4 (tokeni în `src/app/globals.css`, fără `tailwind.config`).
- SQLite (better-sqlite3) + Drizzle. Schema: `src/lib/db/schema.ts`. Migrările
  SQL sunt generate în `drizzle/` și aplicate automat la pornire.
  **Schema e înghețată**: dacă ai nevoie de o coloană/tabelă nouă, modifici
  `schema.ts`, rulezi `npx drizzle-kit generate --name <ce_adaugi>` și
  menționezi schimbarea în raportul final. Nu edita migrările existente.
- Fișiere pe disc sub `DATA_DIR` (`src/lib/paths.ts`).
- PDF: pdf-lib (+ @signpdf pentru sigiliul PAdES), pdf.js în browser.

## Module comune deja scrise (nu le rescrie, extinde-le doar dacă deții fișierul)

| Modul | Ce oferă |
| --- | --- |
| `src/lib/db` | `getDb()`, `getSqlite()`, `schema`; cont demo `demo@deacord.eu` / `demo1234` (org „Demo SRL”, plan Pro), cheie API demo `DEMO_API_KEY` |
| `src/lib/paths.ts` | `DATA_DIR`, `UPLOAD_DIR`, `SEALED_DIR`, `TEMPLATE_DIR`, `ATTACHMENT_DIR`, `KEYS_DIR`, `appUrl()` |
| `src/lib/ids.ts` | `id(prefix)`, `signToken()`, `apiKeyPlain(mode)`, `webhookSecret()` |
| `src/lib/crypto.ts` | `sha256`, `hmac`, `hashApiKey`, `hashToken`, `randomToken`, `safeEqual`, `encryptSecret`/`decryptSecret` |
| `src/lib/plans.ts` | `PLANS`, `getPlan`, `PLAN_ORDER`, `TRIAL_DAYS`, `API_OVERAGE_RON` — sursa unică pentru prețuri și limite |
| `src/lib/auth.ts` | `getAuthContext(req?)`, `requireAuthContext()`, `AuthContext` (`user`, `org`, `role`, `plan`, `via`, `testMode`), `createSession`, `destroySession`, `getSessionRow`, `createUserWithOrg`, `verifyPassword`, `canManageOrg`, `clientMeta`, `effectivePlan` |
| `src/lib/notify` | `sendMessage({ channel, kind, to, subject, html, text, … })` (email SMTP / SMS+WhatsApp Twilio sau gateway; fără provider → status `logged`, mesajul rămâne în tabela `messages` = outbox), `renderEmail({ heading, paragraphs, cta, facts, note })`, `configuredChannels()` |
| `src/lib/webhooks.ts` | `emitEvent(orgId, event, data)`, `WEBHOOK_EVENTS`, `signPayload`, `deliver`, `retryPendingDeliveries` |

## Convenții

- **Multi-tenant**: totul aparține unei organizații (`orgId`). Orice interogare
  din zona autentificată filtrează după `ctx.org.id`. Membrii aceleiași
  organizații văd plicurile și șabloanele organizației (echipe).
- **Autorizare**: rutele API încep cu `const ctx = await getAuthContext(req)`;
  fără context → `401 { error }`. Acțiunile de administrare cer
  `canManageOrg(ctx)` → altfel `403`.
- **Limite de plan**: se verifică în backend cu `ctx.plan.limits` /
  `ctx.plan.features`; depășire → `402 { error, code: "plan_limit", upgrade: true }`.
- **API**: JSON; erori `{ error: string, code?: string }` cu mesaj în română.
  Validare cu zod. Un singur API: `/api/v1/**` este folosit și de interfață
  (cookie de sesiune) și de integrări (cheie API). Rutele care nu au sens
  pentru integrări stau sub `/api/auth/**` și `/api/account/**`.
- **Coordonate câmpuri**: procente (0–100) din pagină, origine stânga-sus,
  `page` de la 1, per `documentId`.
- **Limbă**: toată interfața și toate mesajele sunt în română, cu diacritice
  corecte (ă â î ș ț — cu virgulă, nu sedilă).
- **Fără dependențe grele noi** fără motiv; nicio bibliotecă de componente UI.

## Design (stratus-design, adaptat)

Ghidul complet: `.claude/skills/stratus-design/README.md`. Pe scurt:

- Întunecat, canvas `#0e1014`, suprafețe `bg-elev`/`bg-hover`, **hairline 1px**
  `#262c36` ca element structural. **Un singur accent**: albastru `#4f8cff`.
- **Fără gradiente, fără umbre** (doar modalul), fără imagini decorative, fără
  texturi. Plat. Carduri: `bg-elev` + hairline + rază 6–8px. Niciodată card cu
  bandă colorată pe stânga.
- **Inter** peste tot. Aplicația e densă: bază 13px, scara 9–26px. Marketingul
  folosește aceeași familie la scară mare (`.display`, `.headline`, `.lead`).
  Cifrele folosesc `tabular-nums` (`.num`). Eyebrow-uri uppercase cu tracking 0.04em.
- **Aproape fără iconițe**: etichete text; dacă e nevoie de un glif, caracter
  Unicode (`✓ ○ ✕ ↑ ↓ ▾ ▸ ⚠ →`). Nicio bibliotecă de iconițe, niciun emoji decorativ.
  Statusul se comunică prin culoare (badge-uri), nu prin simboluri.
- Mișcare minimă: hover = schimbare de fundal/culoare în ~120ms. Fără animații
  de intrare, fără bounce, fără scale.
- Voce: concisă, de la operator la operator, persoana a II-a, cifrele sunt
  argumentul, liniștitoare despre control. Fără hype („Revoluționează…”, „🚀”).
  Middot `·` separă metadatele. Marca în wordmark: `deacord` (minuscule, Inter
  ExtraBold); în text curent: „DeAcord”.
- **Documentul (hârtia) e singura suprafață albă** (`.paper`).
- Folosește clasele din `globals.css` (`.btn`, `.btn-primary`, `.input`,
  `.card`, `.badge-*`, `.chip`, `.msg-*`, `.table`, `.eyebrow`, `.modal` …) și
  culorile Tailwind generate din tokeni (`bg-elev`, `border-line`, `text-muted`,
  `text-accent` …). Nu introduce culori noi.
- Responsive real: totul trebuie să arate impecabil la 375px, 768px și 1440px.

## Onestitate (obligatoriu, mai ales pe site)

- Fără testimoniale, logo-uri de clienți, note/recenzii sau cifre de utilizare
  inventate. Fără certificări pe care nu le avem (ISO 27001, AATL etc.).
- Nu promitem semnătură calificată (QES). Oferim: semnătură electronică simplă
  și semnătură avansată cu confirmare OTP; documentul final poartă un sigiliu
  PAdES care face vizibilă orice modificare ulterioară.
- Spunem clar unde NU e potrivit produsul: acte care cer formă autentică
  (notar) sau semnătură calificată.
- Nu copiem texte de la competitori.

## Rulare în paralel (mai mulți agenți pe același checkout)

Fiecare agent își pornește propriul server, cu propriul director de build și
propriile date:

```bash
NEXT_DIST_DIR=.next-<nume> DEACORD_DATA_DIR=./data-<nume> npx next dev -p <port>
```

Oprește-ți serverul la final (doar procesul pornit de tine). Nu rula
`next build` și nu atinge `.next/` sau `data/`. Dacă Next îți modifică
`tsconfig.json` (adaugă `.next-<nume>/types`), lasă schimbarea — se curăță la
integrare. Nu face commit; nu schimba branch-ul. Modifică doar fișierele din
zona ta; dacă ai nevoie de ceva în zona altcuiva, scrie în raportul final.
