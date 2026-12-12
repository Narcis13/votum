# Documentație DeAcord

DeAcord este o platformă de semnătură electronică pentru firmele din România: semnătură simplă în toate planurile, semnătură avansată cu confirmare OTP (SMS, WhatsApp, email) în Pro, sigiliu PAdES pe documentul final și dovezi verificabile offline. Totul e disponibil și prin API, pentru integrări și agenți AI.

## Cuprins

| Document | Descriere |
| --- | --- |
| [GHID-SEMNARE.md](./GHID-SEMNARE.md) | Procesul de semnare și cum verifici un document semnat |
| [VERIFICARE-OFFLINE.md](./VERIFICARE-OFFLINE.md) | Sigiliul PAdES, dovezile încorporate și verificarea fără internet |
| [ARHITECTURA.md](./ARHITECTURA.md) | Stack, module, fluxuri de date, structura proiectului |
| [API.md](./API.md) | Endpoint-uri REST, autentificare, webhooks, exemple |

## Pe site

- Documentație: `/docs`
- Ghid de semnare: `/docs/ghid-semnare`
- Referința API: `/docs/api` (conținut în `src/app/docs/api/reference.ts`)
- Verificare în browser: `/verify`
- OpenAPI: `/api/v1/openapi.json`
- Agenți AI: `/.well-known/agent.json`, `/llms.txt`
- Valoare juridică și securitate: `/securitate`

## Cadru legal, pe scurt

- **eIDAS**, Regulamentul (UE) nr. 910/2014: definește semnătura electronică simplă, avansată și calificată. Unei semnături electronice nu i se pot refuza efectul juridic și admisibilitatea ca probă doar pentru că e electronică (art. 25 alin. (1)).
- **Legea nr. 214/2024**: aplică eIDAS în România și stabilește când semnătura simplă sau avansată are efectul semnăturii olografe. Verifică forma în vigoare înainte să te bazezi pe un articol anume.

DeAcord oferă semnătură simplă și avansată (cu OTP), nu semnătură calificată (QES). Documentul final poartă un sigiliu electronic PAdES al platformei. Informațiile de mai sus sunt generale, nu consultanță juridică.

## Pornire rapidă

```bash
npm install
npm run sample-pdf
npm run dev
```

Cont demo (doar în afara producției): `demo@deacord.eu` / `demo1234`, cheie API de test `deacord_test_demo_key_for_agents_0000000000000001`.
