# Documentație Votum

Votum este o platformă SaaS de **semnătură electronică simplă (SES)**, gândită pentru fluxuri rapide între oameni și pentru integrare prin API / agenți AI.

## Cuprins

| Document | Descriere |
| --- | --- |
| [GHID-SEMNARE.md](./GHID-SEMNARE.md) | Procesul de semnare, ce presupune SES și cum verifici un document |
| [VERIFICARE-OFFLINE.md](./VERIFICARE-OFFLINE.md) | Sigiliul PAdES, dovezile încorporate și cum verifici fără internet |
| [ARHITECTURA.md](./ARHITECTURA.md) | Stack, module, fluxuri de date, structura proiectului |
| [API.md](./API.md) | Endpoint-uri REST, autentificare, exemple |

## În aplicație

Aceleași materiale sunt disponibile și în UI:

- Hub documentație: `/docs`
- Ghid semnare: `/docs/ghid-semnare`
- API: `/docs/api`
- OpenAPI machine-readable: `/api/v1/openapi.json`
- Agent card: `/.well-known/agent.json`
- `llms.txt`: `/llms.txt`

## Cadru legal (rezumat)

- **eIDAS** — Regulamentul (UE) nr. 910/2014: definește semnătura electronică și spune că nu poate fi refuzată ca probă doar pentru că este electronică sau pentru că nu este calificată (art. 25 alin. (1)).
- **Legea 214/2024** (România): creează cadrul intern de aplicare a eIDAS; definește SES; stabilește efectele și condițiile în care SES / AES au forța semnăturii olografe.

Votum implementează **semnătură electronică simplă**, nu semnătură avansată cu OTP și nu semnătură calificată (QES). Documentul final poartă însă un **sigiliu electronic PAdES al platformei**, verificabil offline.

## Pornire rapidă

```bash
cd ~/newme/votum
npm install
npm run sample-pdf
npm run dev
```

Demo: `demo@votum.app` / `demo1234`  
API key: `votum_live_demo_key_for_agents_000000000001`
