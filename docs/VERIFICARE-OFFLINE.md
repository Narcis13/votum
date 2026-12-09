# Verificare offline a documentelor semnate

Un document semnat cu Votum trebuie să poată fi verificat **fără Votum și fără internet**: peste 10 ani, într-o instanță sau de către un auditor care nu are cont. De aceea dovada nu mai stă doar în baza de date. Stă **în PDF**.

## Ce conține un PDF sigilat

```text
sealed.pdf
├── paginile originale + semnăturile vizibile
├── pagina „Certificat de semnare”
├── fișier atașat: votum-evidence.json        ← dovezile complete
└── sigiliu electronic PAdES (ETSI.CAdES.detached, RSA-3072 / SHA-256)
      └── acoperă TOT fișierul de mai sus (ByteRange = întregul PDF minus /Contents)
```

`votum-evidence.json` (format `votum-evidence/1`) conține:

- `documentHash`: SHA-256 al PDF-ului original trimis la semnat
- semnatarii: nume, email, momentul semnării, metoda (desen / text), IP, user-agent, textul consimțământului
- jurnalul de audit complet, cu `hash` / `prevHash` pentru fiecare eveniment

Pentru că fișierul e atașat **înainte** de sigilare, orice modificare a dovezilor invalidează sigiliul.

## Trei moduri de verificare, toate offline

| Mod | Cine îl folosește | Ce verifică |
| --- | --- | --- |
| **Adobe Acrobat Reader** (panoul Semnături) | oricine | integritatea și identitatea sigiliului; în producție, cu certificat QTSP din lista AATL / EUTL, apare bifa verde fără alte setări |
| **Pagina `/verify`** | oricine, din browser | tot: sigiliu, lanț de încredere, dovezi, lanțul de audit, opțional PDF-ul original. Fișierul nu părăsește dispozitivul; după încărcarea paginii merge fără rețea |
| **CLI** `npm run verify -- sealed.pdf --trust votum-root.pem` | auditori, integrări, CI | la fel ca `/verify`, cu exit code (0 valid · 1 invalid · 2 emitent necunoscut) și `--json` |

Există și `POST /api/v1/verify` (fără autentificare, nu stochează nimic) pentru agenți care nu pot rula cod local.

### Ce verifică exact (`src/lib/verify/verify-pdf.ts`)

1. **Integritate**: SHA-256 peste intervalele din `/ByteRange` = atributul `messageDigest` din CMS.
2. **Semnătură**: semnătura RSA peste atributele semnate, cu cheia publică din certificat.
3. **ESS signing-certificate-v2**: hash-ul certificatului e inclus în semnătură, deci certificatul nu poate fi înlocuit.
4. **Acoperire totală**: nimic adăugat după sigilare (fără actualizări incrementale).
5. **Lanț de încredere** până la ancora fixată (`votum-root.pem`), valid la momentul `/M`.
6. **Lanțul de audit**: recalculează `hash = SHA-256(prevHash | payload)` pentru fiecare eveniment.
7. **Opțional, PDF-ul original**: SHA-256 = `documentHash`.

Modul e autonom (doar `node-forge` + `pdf-lib` + WebCrypto) și rulează identic în browser, Node și pe server.

### Validare independentă

Formatul nu e proprietar. Am verificat sigiliul și cu unelte terțe:

```bash
pdfsig sealed.pdf            # Poppler: "Signature is Valid", "Total document signed"
pdfdetach -save 1 sealed.pdf # extrage votum-evidence.json
```

Validatorul de referință pentru eIDAS este [EU DSS](https://ec.europa.eu/digital-building-blocks/DSS/webapp-demo/validation).

## Ancora de încredere

| Mediu | Certificat | Ancoră |
| --- | --- | --- |
| Dezvoltare | generat automat în `data/keys/` (Root CA local + certificat de sigiliu) | `GET /api/v1/trust-anchors` sau `data/keys/dev-root-ca.pem` |
| Producție | certificat de **sigiliu electronic** emis de un QTSP (ex. certSIGN, DigiSign, Trans Sped), `VOTUM_SEAL_P12_PATH` + `VOTUM_SEAL_P12_PASSWORD` | lista de încredere UE (EUTL) / AATL, deci Adobe îl recunoaște direct |

Cheia root-ului de dev nu se păstrează după generare, deci nu poate emite alte certificate.

## Ce NU garantează încă (și cum se rezolvă)

| Limită | Consecință | Pasul următor |
| --- | --- | --- |
| Ora din `/M` e declarată de Votum | un verificator trebuie să aibă încredere în ceasul Votum | **PAdES B-T**: timestamp RFC 3161 de la o TSA calificată, pus ca atribut nesemnat (spațiul de 16 KB e deja rezervat) |
| Fără OCSP/CRL încorporate | după expirarea certificatului, validarea depinde de istoric | **PAdES B-LT / B-LTA**: DSS cu OCSP/CRL + timestamp de arhivă reînnoit periodic |
| Verificatorul respinge orice actualizare incrementală | strict corect pentru B-B; ar respinge un DSS adăugat legitim pentru LTV | permite actualizări care adaugă doar `/DSS` și `/DocTimeStamp` |
| Sigiliul atestă platforma, nu persoana | rămâne SES pentru semnatar | vezi nivelurile AES / QES în [ARHITECTURA.md](./ARHITECTURA.md#roadmap-ses--aes--qes) |
