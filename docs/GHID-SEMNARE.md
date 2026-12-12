# Ghid: procesul de semnare și verificare

Acest ghid explică, pas cu pas, ce înseamnă o semnare în DeAcord, ce dovezi rămân în urmă și cum poți verifica un document semnat.

---

## 1. Ce tip de semnătură folosește DeAcord?

DeAcord oferă două niveluri:

| Nivel | Cum se confirmă semnatarul | Disponibil pe |
| --- | --- | --- |
| **Simplu** (`simple`) | link unic trimis pe email / SMS / WhatsApp sau transmis direct, consimțământ explicit, semnătură desenată sau tastată | toate planurile |
| **Avansat** (`advanced`) | ca mai sus + cod de unică folosință (OTP) de 6 cifre trimis pe SMS, WhatsApp sau email, verificat înainte de semnare | planurile care includ semnătura avansată |

Conform eIDAS (art. 3 pct. 10), semnătura electronică înseamnă date în format electronic, atașate sau asociate logic altor date electronice, pe care semnatarul le folosește pentru a semna. Nu se cere o tehnologie anume.

Nivelul avansat este construit pentru cerințele art. 26 eIDAS (legătura unică cu semnatarul, identificarea lui, control exclusiv prin codul OTP, detectarea oricărei modificări ulterioare prin sigiliul aplicat documentului). Încadrarea juridică a unei semnături concrete se apreciază, la nevoie, de instanță.

### Ce NU este DeAcord

DeAcord **nu** emite semnături electronice calificate (QES): acestea cer un certificat calificat emis pe numele persoanei și un dispozitiv calificat de creare a semnăturii. Pentru actele care cer formă autentică (notarială) sau QES, folosește procedura cerută de lege.

### Efecte juridice

**Orice semnătură electronică** (inclusiv cea simplă) produce efecte juridice și poate fi folosită ca mijloc de probă; efectele nu pot fi refuzate doar pentru că semnătura este în format electronic (art. 25 alin. (1) eIDAS; Legea nr. 214/2024).

Legea nr. 214/2024 (art. 4 alin. (9)) enumeră cazurile în care semnătura electronică simplă are aceleași efecte ca semnătura olografă, între altele:

1. valoarea actului este sub jumătate din salariul minim brut pe economie, sau
2. documentul este recunoscut de partea căreia i se opune (inclusiv prin executare), sau
3. ambele părți sunt profesioniști și au convenit expres asta printr-un **înscris distinct** semnat olograf sau cu semnătură calificată.

> Acest ghid este informativ. Nu înlocuiește consultanța juridică pe un caz concret.

---

## 2. Actorii din flux

| Rol | Ce face |
| --- | --- |
| **Expeditor** | Are cont DeAcord. Încarcă documentele, definește destinatarii și câmpurile, trimite plicul. |
| **Semnatar** (`signer`) | Primește un link unic. Nu are nevoie de cont. Citește, confirmă, semnează sau refuză. |
| **Destinatar în copie** (`cc`) | Nu semnează. Primește documentul final sigilat. |
| **DeAcord** | Generează linkuri, trimite notificări și reamintiri, jurnalizează fiecare acțiune, aplică semnăturile pe PDF, emite certificatul și sigilează documentul. |
| **Integrare** | Poate face același lucru ca expeditorul, prin API (`/api/v1/envelopes`). |

---

## 3. Procesul de semnare, pas cu pas

### Pasul A: pregătirea (expeditor)

1. Creează un plic: titlu, mesaj opțional, unul sau mai multe documente. Se acceptă PDF, JPG / PNG (încadrate automat pe pagini A4) și, dacă serverul are LibreOffice, Word / Excel / ODT / RTF (convertite în PDF). PDF-urile criptate sau deteriorate sunt respinse.
2. Adaugă destinatarii: nume, email și / sau telefon, rol (semnatar / în copie), canal de invitație (email, SMS, WhatsApp sau link transmis direct).
3. Opțional:
   - ordinea semnării: **paralelă** (toți odată) sau **secvențială** (pe grupe de ordine);
   - nivelul de semnătură (simplu / avansat);
   - câmpuri pe document: semnătură, inițiale, dată, nume, text, bifă, ștampilă, anexă;
   - etichete, reamintiri automate la N zile, termen de expirare, adresă de redirecționare după semnare.
4. Trimite plicul. Până la trimitere este **ciornă** și poate fi modificat sau șters.

**Ce se întâmplă tehnic:**

- Fiecare document este salvat sub un nume generat de server (nu se folosește numele trimis de client) și i se calculează SHA-256.
- Fiecare semnatar primește un token opac și un link `/sign/{token}`.
- Sunt notificați doar semnatarii al căror rând a venit; fiecare notificare este jurnalizată.
- Se verifică limitele planului (plicuri pe lună, documente și destinatari pe plic, mărimea fișierelor, funcționalități).

### Pasul B: deschiderea linkului (semnatar)

1. Semnatarul deschide linkul pe telefon sau desktop.
2. Vede documentele, câmpurile care îi revin lui și lista semnatarilor (doar nume și stare, fără date de contact).
3. Prima deschidere este jurnalizată (`signer.viewed`), cu ora, IP-ul și dispozitivul.

Dacă nu e încă rândul lui (ordine secvențială), dacă plicul a fost anulat, refuzat sau a expirat, linkul arată starea și nu permite semnarea.

### Pasul C: confirmarea prin cod (doar la nivelul avansat)

1. Semnatarul cere codul; acesta pleacă pe canalul stabilit, la o destinație afișată mascat (ex. `+40 7•• ••• 456`).
2. Codul are 6 cifre, este valabil 10 minute și permite 5 încercări. Un cod nou poate fi cerut după 45 de secunde și îl invalidează pe cel vechi.
3. Codul este stocat doar ca hash. Trimiterea, reușita și fiecare încercare greșită sunt jurnalizate.

### Pasul D: consimțământul și semnarea

1. Semnatarul completează câmpurile (text, bife, ștampilă, anexe; data și numele se completează automat).
2. Alege metoda: **desenează** semnătura sau o **tastează**.
3. Bifează consimțământul (textul exact afișat este salvat în dovezi).
4. Apasă **Semnează**.

Alternativ, poate **refuza**, cu un motiv. Refuzul oprește plicul și îl anunță pe expeditor.

**Ce se întâmplă tehnic:** se salvează semnătura, valorile câmpurilor, IP-ul, user-agent-ul, consimțământul și momentul semnării, într-o tranzacție care verifică din nou starea plicului (două semnări simultane nu pot produce două finalizări). Apoi sunt notificați semnatarii din grupul următor sau, dacă au semnat toți, începe finalizarea.

### Pasul E: sigilarea (automată)

Când toți semnatarii au semnat:

1. Documentele sunt unite într-un singur PDF, iar câmpurile sunt desenate la pozițiile lor (inclusiv pe pagini rotite).
2. Se adaugă **certificatul de finalizare**: documente cu SHA-256, semnatari cu toate dovezile, destinatari în copie, anexe, jurnalul de audit complet, nota juridică și pașii de verificare.
3. Se încorporează `deacord-evidence.json` și anexele încărcate de semnatari.
4. Se aplică sigiliul electronic PAdES („DeAcord Electronic Seal”), cu marcă temporală RFC 3161 dacă este configurată.
5. Plicul trece în starea **finalizat**; expeditorul, semnatarii și destinatarii în copie primesc documentul (atașat dacă are cel mult 10 MB, altfel prin link).

Dacă sigilarea eșuează temporar, este reluată automat la următoarea rulare a sarcinilor periodice.

---

## 4. Ce se poate întâmpla după trimitere

| Acțiune | Efect |
| --- | --- |
| **Reamintire** (manuală sau automată la N zile) | semnatarii care nu au semnat primesc din nou linkul |
| **Retrimitere link** | un semnatar primește din nou invitația; opțional cu link nou (cel vechi nu mai funcționează) |
| **Modificare destinatar** (pe planurile care permit) | la schimbarea emailului / telefonului, linkul vechi se invalidează și se trimite unul nou; diferența apare în jurnal |
| **Adăugare / eliminare semnatar** (pe planurile care permit) | doar pentru cei care nu au semnat încă |
| **Anulare** | cu motiv; semnatarii deja notificați sunt anunțați, linkurile nu mai funcționează |
| **Expirare** | la termen, plicul trece în starea expirat și expeditorul este anunțat |
| **Duplicare** | creează o ciornă nouă cu aceleași documente, destinatari și câmpuri |

Plicurile create în **modul test** (chei API de test) poartă filigranul TEST, au subiectul notificărilor marcat `[TEST]` și nu consumă din limita lunară.

---

## 5. Ce dovezi rămân după semnare?

| Dovadă | Unde o găsești | La ce folosește |
| --- | --- | --- |
| SHA-256 al fiecărui document original | Detaliile plicului, certificatul, `deacord-evidence.json` | Proba versiunii trimise la semnat |
| PDF sigilat | Descărcare | Documentul final, cu semnături vizibile, certificat și dovezi încorporate |
| SHA-256 al PDF-ului sigilat | Detaliile plicului, antetul `X-DeAcord-SHA256` la descărcare | Detectarea oricărei modificări ulterioare |
| Sigiliul PAdES | În PDF | Integritate verificabilă cu Adobe Reader, Poppler, EU DSS sau verificatorul DeAcord |
| Jurnal de audit înlănțuit | Aplicație, `GET /api/v1/envelopes/{id}/audit`, certificat, dovezi | Cronologia completă: creat, trimis, notificat, deschis, cod trimis / verificat, semnat, finalizat |
| IP, dispozitiv, consimțământ, metoda de semnare | Certificat și dovezi | Contextul fiecărei semnări |
| Cod OTP (nivel avansat) | Certificat și dovezi (canal, destinație mascată, moment) | Confirmarea controlului asupra canalului de contact |

### Cum funcționează lanțul de audit

Fiecare eveniment are:

```text
hash = SHA-256( prevHash | payloadJSON )
```

unde `payloadJSON` include tipul evenimentului, detaliul, semnatarul, IP-ul și momentul. Primul eveniment pornește de la `genesis`. Dacă cineva modifică sau șterge un eveniment, hash-urile următoare nu mai coincid, iar verificarea arată primul eveniment afectat.

---

## 6. Cum verifici un document semnat

### Verificare offline (recomandat)

PDF-ul sigilat se verifică fără cont și fără internet: în Adobe Reader, pe pagina `/verify` sau cu:

```bash
npm run verify -- document-semnat.pdf --trust deacord-root.pem
```

Detalii în [VERIFICARE-OFFLINE.md](./VERIFICARE-OFFLINE.md).

### Verificare prin recalcularea hash-ului

```bash
shasum -a 256 document-semnat.pdf   # trebuie să coincidă cu sealedHash
```

### Verificare prin API

```bash
# Detaliile plicului (stare, documente cu hash, semnatari, sealedHash)
curl -s -H "Authorization: Bearer $DEACORD_API_KEY" https://<server>/api/v1/envelopes/{id}

# Jurnalul de audit și integritatea lanțului
curl -s -H "Authorization: Bearer $DEACORD_API_KEY" https://<server>/api/v1/envelopes/{id}/audit

# PDF-ul sigilat
curl -s -o document-semnat.pdf -H "Authorization: Bearer $DEACORD_API_KEY" https://<server>/api/v1/envelopes/{id}/download
```

### Ce poți (și ce nu poți) concluziona

**Poți spune, pe baza dovezilor DeAcord:**

- documentele X, Y (identificate prin hash) au fost trimise la semnat;
- persoana care a deschis linkul (și, la nivelul avansat, care a controlat telefonul sau adresa de email) a exprimat consimțământul și a semnat;
- semnarea s-a făcut la un moment dat, de pe un IP și un dispozitiv înregistrate;
- PDF-ul final și jurnalul nu au fost modificate după sigilare.

**Nu poți spune doar pe baza dovezilor DeAcord:**

- că identitatea a fost verificată cu un certificat calificat;
- că semnătura este calificată (QES);
- că actul are automat forța olografei în orice context (vezi art. 4 alin. (9) din Legea nr. 214/2024).

---

## 7. Diagrama fluxului

```text
[Expeditor / Integrare]
        |  documente + destinatari + câmpuri
        v
   plic (ciornă) --trimite--> plic (trimis)
        |  link unic pentru semnatarii al căror rând a venit
        v
   [Semnatar] --deschide--> (cod OTP, la nivel avansat) --consimțământ + semnătură--> semnat
        |                                       \--refuz--> plic refuzat
        |  au semnat toți?
        v
   PDF unit + câmpuri + certificat + dovezi + sigiliu PAdES
        |
        v
   plic (finalizat) + notificări + jurnal de audit
```

---

## 8. Checklist practic

**Înainte de a trimite**

- [ ] Documentele sunt versiunile finale negociate
- [ ] Destinatarii și datele de contact sunt corecte
- [ ] Ai ales nivelul potrivit (simplu / avansat) și știi dacă actul cere QES sau formă autentică

**La verificare**

- [ ] Starea plicului este „finalizat”
- [ ] Verificatorul arată „valid” cu ancora corectă
- [ ] SHA-256 al fișierului descărcat este egal cu `sealedHash`
- [ ] Jurnalul este intact și conține `creat → trimis → deschis → semnat → finalizat`

---

## 9. Unde citești mai departe

- Arhitectură tehnică: [ARHITECTURA.md](./ARHITECTURA.md)
- API: [API.md](./API.md)
- Verificare offline: [VERIFICARE-OFFLINE.md](./VERIFICARE-OFFLINE.md)
