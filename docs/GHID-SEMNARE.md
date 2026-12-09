# Ghid: procesul de semnare și verificare

Acest ghid explică, pas cu pas, ce înseamnă o semnare în Votum, ce dovezi rămân în urmă și cum poți verifica un document semnat.

---

## 1. Ce tip de semnătură folosește Votum?

Votum aplică o **semnătură electronică simplă (SES)**.

Conform eIDAS (art. 3 pct. 10), semnătura electronică înseamnă date în format electronic, atașate sau asociate logic altor date electronice, pe care semnatarul le folosește pentru a semna. Nu se cere o tehnologie anume: o semnătură desenată pe ecran sau un nume confirmat, legate de document, pot fi SES.

Legea 214/2024 (art. 2 alin. (2) lit. b)) definește SES ca semnătura electronică ale cărei elemente **nu îndeplinesc cel puțin una** dintre condițiile semnăturii avansate din art. 26 eIDAS.

### Ce NU este Votum (în versiunea actuală)

| Tip | Ce cere | În Votum |
| --- | --- | --- |
| SES | Date electronice + asociere cu documentul + consimțământ / dovezi | Da |
| AES (avansată) | Identificare unică, control exclusiv, detectare modificări + de regulă OTP | Nu încă |
| QES (calificată) | Certificat calificat + dispozitiv calificat | Nu |

### Când are SES forța semnăturii olografe (Legea 214/2024, art. 4 alin. (9))

SES poate avea aceleași efecte ca semnătura de mână, între altele, când:

1. valoarea actului este sub jumătate din salariul minim brut pe economie, sau  
2. documentul este recunoscut de partea căreia i se opune (inclusiv prin executare), sau  
3. ambele părți sunt profesioniști și au convenit expres asta printr-un **înscris distinct** semnat olograf sau cu semnătură calificată.

Independent de echivalența cu olografa, **orice semnătură electronică** (inclusiv SES) produce efecte juridice și poate fi folosită ca mijloc de probă (art. 3 alin. (1) Legea 214/2024; art. 25 alin. (1) eIDAS).

> Acest ghid este informativ. Nu înlocuiește consultanța juridică pe un caz concret.

---

## 2. Actorii din flux

| Rol | Ce face |
| --- | --- |
| **Expeditor** | Are cont Votum. Încarcă PDF-ul, definește semnatarii, trimite cererea (envelope). |
| **Semnatar** | Primește un link unic. Nu are nevoie de cont. Citește, confirmă, semnează. |
| **Sistemul Votum** | Generează token-uri, înregistrează auditul, aplică semnătura pe PDF, calculează hash-uri, emite certificatul de semnare. |
| **Agent / integrare** | Poate face același lucru ca expeditorul, prin API (`POST /api/v1/envelopes`). |

---

## 3. Procesul de semnare, pas cu pas

### Pasul A — Pregătirea (expeditor)

1. Expeditorul se autentifică în `/app` (sau folosește API key).
2. Încarcă un PDF (sau folosește contractul demo).
3. Adaugă cel puțin un semnatar (nume + email).
4. Opțional: mesaj pentru semnatar; câmpuri de semnătură (implicit: un câmp pe pagina 1).
5. Trimite cererea → status `sent`.

**Ce se întâmplă tehnic:**

- PDF-ul este salvat în `data/uploads/`.
- Se calculează `documentHash = SHA-256(conținut PDF original)`.
- Se creează un `envelope` cu status `sent`.
- Pentru fiecare semnatar se generează un `token` opac și un `signUrl` de forma `/sign/{token}`.
- Se scriu evenimente de audit: `envelope.created`, `envelope.sent`.

### Pasul B — Deschiderea linkului (semnatar)

1. Semnatarul deschide `signUrl` pe telefon sau desktop.
2. Vede documentul și panoul de semnare.
3. La prima deschidere, statusul trece din `pending` în `viewed`.

**Dovezi capturate:**

- timestamp
- adresă IP
- user-agent
- eveniment `signer.viewed` în jurnalul de audit

### Pasul C — Exprimarea consimțământului și semnarea

Semnatarul alege una din metodele SES:

1. **Desenez** — traseu pe canvas (PNG atașat logic documentului).
2. **Tastez** — confirmă / editează numele afișat ca semnătură.

Apoi:

1. Confirmă numele.
2. Bifează consimțământul legal (text explicit despre SES / eIDAS / Legea 214/2024).
3. Apasă **Semnează documentul**.

Fără consimțământ, semnarea este respinsă.

**Ce se întâmplă tehnic:**

- Status semnatar → `signed`.
- Se salvează `signatureData` (tip: drawn/typed, PNG opțional, nume).
- Se salvează IP, user-agent, textul de consimțământ.
- Eveniment audit: `signer.signed`.
- Dacă toți semnatarii au semnat → începe finalizarea.

### Pasul D — Sigilarea (automată)

Când toți semnatarii sunt `signed`:

1. Semnăturile / datele sunt aplicate pe PDF la pozițiile câmpurilor.
2. Se adaugă o pagină **Certificat de semnare** (titlu, envelope ID, hash original, semnatari, extras din audit, notă juridică SES).
3. PDF-ul rezultat este scris în `data/sealed/`.
4. Se calculează `sealedHash = SHA-256(PDF sigilat)`.
5. Status envelope → `completed`.
6. Eveniment audit: `envelope.completed`.

Expeditorul poate descărca PDF-ul din UI sau prin `GET /api/v1/envelopes/{id}/download`.

---

## 4. Ce dovezi rămân după semnare?

| Dovadă | Unde o găsești | La ce folosește |
| --- | --- | --- |
| PDF original hash | Detalii envelope / API | Proba că știi versiunea trimisă la semnat |
| PDF sigilat | Download | Documentul „final”, cu semnături vizibile + certificat |
| sealedHash | Detalii envelope / API | Detectarea oricărei modificări ulterioare a PDF-ului sigilat |
| Jurnal de audit | UI + `/audit` | Cronologia: creat, trimis, vizualizat, semnat, finalizat |
| Hash-uri înlănțuite pe evenimente | Fiecare rând din audit | Integritatea jurnalului (fiecare eveniment depinde de anterior) |
| IP + user-agent | Audit / semnatar | Context tehnic al sesiunii de semnare |
| Consimțământ | Înregistrat la semnatar | Confirmarea intenției de a semna electronic |
| Certificat de semnare (pagină PDF) | Ultima pagină a PDF-ului sigilat | Rezumat uman-lizibil al dovezilor |

### Cum funcționează lanțul de audit

Fiecare eveniment are:

```text
hash = SHA-256( prevHash | payloadJSON )
```

unde `payloadJSON` include tipul evenimentului, detaliul, signerId, IP și timestamp.  
Dacă cineva alterează un eveniment din mijloc, hash-urile următoare nu mai coincid.

---

## 5. Cum verifici un document semnat

### Verificare rapidă (UI)

1. Intră în contul expeditorului → **Documente**.
2. Deschide envelope-ul cu status **Finalizat**.
3. Verifică:
   - lista semnatariilor (`signed` + data)
   - `Hash document` (original)
   - `Hash sigilat`
   - jurnalul de audit în ordine
4. Descarcă PDF-ul sigilat și deschide-l într-un cititor PDF.
5. Pe ultima pagină, citește certificatul Votum.

### Verificare offline (recomandat)

PDF-ul sigilat poartă un sigiliu electronic PAdES și dovezile complete atașate. Se verifică fără cont și fără internet: în Adobe Reader, pe pagina `/verify` sau cu `npm run verify`. Detalii în [VERIFICARE-OFFLINE.md](./VERIFICARE-OFFLINE.md).

### Verificare prin recalcularea hash-ului PDF

Pe macOS / Linux:

```bash
# Hash-ul PDF-ului descărcat trebuie să coincidă cu sealedHash din Votum
shasum -a 256 votum-env_xxxxx.pdf
```

Dacă hash-ul diferă, fișierul a fost modificat după sigilare (sau nu este același fișier).

### Verificare prin API

```bash
# Status + hash-uri + semnatari
curl -s \
  -H "Authorization: Bearer votum_live_demo_key_for_agents_000000000001" \
  http://localhost:3000/api/v1/envelopes/{id}

# Jurnal de audit
curl -s \
  -H "Authorization: Bearer votum_live_demo_key_for_agents_000000000001" \
  http://localhost:3000/api/v1/envelopes/{id}/audit

# PDF sigilat
curl -L -o sealed.pdf \
  -H "Authorization: Bearer votum_live_demo_key_for_agents_000000000001" \
  http://localhost:3000/api/v1/envelopes/{id}/download

shasum -a 256 sealed.pdf
```

Compară `sealedHash` din răspunsul JSON cu rezultatul `shasum`.

### Ce poți (și ce nu poți) concluziona

**Poți spune, pe baza dovezilor Votum:**

- documentul X (identificat prin hash) a fost trimis la semnat;
- persoana care a deschis linkul a confirmat un nume și a exprimat consimțământul;
- semnarea s-a făcut la un moment dat, de pe un IP/UA înregistrat;
- PDF-ul final are un hash stabil; orice modificare ulterioară se vede.

**Nu poți spune doar pe baza SES Votum:**

- că identitatea a fost verificată cu un certificat calificat;
- că semnătura este AES/QES;
- că actul are automat forța olografei în orice context (vezi art. 4 alin. (9) Legea 214/2024).

---

## 6. Diagrama fluxului

```text
[Expeditor / Agent]
        |
        |  upload PDF + signers
        v
   envelope (sent)
        |
        |  signUrl unic
        v
   [Semnatar] --view--> viewed --sign+consent--> signed
        |
        |  toți semnatarii signed?
        v
   seal PDF + certificat + sealedHash
        |
        v
   envelope (completed) + audit chain
```

---

## 7. Checklist practic

**Înainte de a trimite**

- [ ] PDF-ul este versiunea finală negociată
- [ ] Semnatarii sunt corecți (nume + email)
- [ ] Știi dacă documentul merită SES sau cere AES/QES (ex. CIM, ONRC)

**La semnare**

- [ ] Semnatarul a citit documentul
- [ ] A confirmat numele
- [ ] A bifat consimțământul
- [ ] A semnat (desen sau text)

**La verificare**

- [ ] Status `completed`
- [ ] `sealedHash` = SHA-256 al fișierului descărcat
- [ ] Jurnalul conține `created → sent → viewed → signed → completed`
- [ ] Certificatul din PDF menționează envelope ID și semnatarii

---

## 8. Unde citești mai departe

- Arhitectură tehnică: [ARHITECTURA.md](./ARHITECTURA.md)
- API: [API.md](./API.md)
- În UI: `/docs/ghid-semnare`
