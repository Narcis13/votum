# Verificare offline a documentelor semnate

Un document semnat cu DeAcord trebuie să poată fi verificat **fără DeAcord și fără internet**: peste 10 ani, într-o instanță sau de către un auditor care nu are cont. De aceea dovada nu stă doar în baza de date, ci **în PDF**.

## Ce conține un PDF sigilat

```text
<titlu>-semnat.pdf
├── documentele plicului, în ordine, cu câmpurile completate (semnături, inițiale, dată, nume, text, bife, ștampile)
│     └── pe fiecare pagină: mențiunea „DeAcord · <ID plic>” (și filigranul TEST pentru plicurile de test)
├── certificatul de finalizare (una sau mai multe pagini, font Unicode încorporat)
├── fișiere atașate:
│     ├── deacord-evidence.json          ← dovezile complete
│     └── anexa-N-<nume>.<ext>           ← anexele încărcate de semnatari
└── sigiliu electronic PAdES (ETSI.CAdES.detached, RSA / SHA-256)
      ├── acoperă TOT fișierul de mai sus (ByteRange = întregul PDF minus /Contents)
      └── opțional: marcă temporală RFC 3161 de la o TSA (dacă DEACORD_TSA_URL e configurat)
```

`deacord-evidence.json` (format `deacord-evidence/1`) conține:

- datele plicului: ID, titlu, expeditor și organizație, nivel de semnătură (`simple` / `advanced`), ordinea semnării, mod test, momentele creat / trimis / finalizat;
- `documents[]`: pentru fiecare document numele, numărul de pagini, prima pagină în PDF-ul final și **SHA-256 al PDF-ului original** trimis la semnat;
- `signers[]`: nume, email, telefon, rol (`signer` / `cc`), canal, momentele notificat / deschis / semnat, metoda (desenată / tastată), IP, user-agent, textul consimțământului exact afișat, hash-ul imaginii semnăturii, iar la nivelul avansat canalul și destinația mascată a codului OTP și momentul verificării;
- `fields[]`: fiecare câmp completat, cu document, pagină, poziție și valoare (text / bifă / dată);
- `attachments[]`: anexele încărcate, cu SHA-256 și numele fișierului încorporat;
- `audit[]`: jurnalul de audit complet, cu `hash` / `prevHash` pentru fiecare eveniment.

Fișierul este atașat **înainte** de sigilare, deci orice modificare a dovezilor invalidează sigiliul.

## Trei moduri de verificare, toate offline

| Mod | Cine îl folosește | Ce verifică |
| --- | --- | --- |
| **Adobe Acrobat Reader** (panoul Semnături) | oricine | integritatea și identitatea sigiliului; în producție, cu un certificat de sigiliu emis de un prestator din lista de încredere UE / AATL, apare recunoscut fără alte setări |
| **Pagina `/verify`** | oricine, din browser | tot: sigiliu, lanț de încredere, marcă temporală, dovezi, lanțul de audit, opțional PDF-ul original. Fișierul nu părăsește dispozitivul |
| **CLI** `npm run verify -- document-semnat.pdf --trust deacord-root.pem` | auditori, integrări, CI | la fel ca `/verify`, cu exit code (0 valid · 1 invalid · 2 emitent necunoscut) și `--json` |

Fără `--trust`, CLI-ul folosește ancora de dezvoltare `$DEACORD_DATA_DIR/keys/dev-root-ca.pem`. Cu `--original original.pdf` verifică în plus că PDF-ul original are SHA-256-ul unuia dintre documentele din dovezi.

Există și `POST /api/v1/verify` (fără autentificare, nu stochează nimic) pentru integrări care nu pot rula cod local. Ancora de încredere se descarcă de la `GET /api/v1/trust-anchors` (`deacord-root.pem`).

### Ce verifică exact (`src/lib/verify/verify-pdf.ts`)

1. **Integritate**: SHA-256 peste intervalele din `/ByteRange` = atributul `messageDigest` din CMS.
2. **Semnătură**: semnătura RSA peste atributele semnate, cu cheia publică din certificat.
3. **ESS signing-certificate-v2**: hash-ul certificatului e inclus în semnătură, deci certificatul nu poate fi înlocuit.
4. **Acoperire totală**: nimic adăugat după sigilare (fără actualizări incrementale).
5. **Lanț de încredere** până la ancora fixată, valid la momentul semnării.
6. **Marcă temporală** (dacă există): amprenta din token-ul RFC 3161 corespunde exact semnăturii sigiliului; se afișează ora și TSA-ul. Semnătura TSA-ului însuși nu este validată offline (pentru asta folosește EU DSS sau Adobe).
7. **Lanțul de audit**: recalculează `hash = SHA-256(prevHash | payload)` pentru fiecare eveniment.
8. **Opțional, PDF-ul original**: SHA-256 egal cu al unuia dintre `documents[]`.

Modulul e autonom (doar `node-forge` + `pdf-lib` + WebCrypto) și rulează identic în browser, Node și pe server.

### Validare independentă

Formatul nu e proprietar. Sigiliul se poate verifica și cu unelte terțe:

```bash
pdfsig document-semnat.pdf             # Poppler: „Signature is Valid”, „Total document signed”
pdfdetach -list document-semnat.pdf    # listează deacord-evidence.json și anexele
pdfdetach -saveall document-semnat.pdf # le extrage
```

Validatorul de referință pentru eIDAS este [EU DSS](https://ec.europa.eu/digital-building-blocks/DSS/webapp-demo/validation).

## Ancora de încredere

| Mediu | Certificat | Ancoră |
| --- | --- | --- |
| Dezvoltare | generat automat în `$DEACORD_DATA_DIR/keys/` (Root CA local „DeAcord DEV Root CA” + certificat „DeAcord Electronic Seal”) | `GET /api/v1/trust-anchors` sau `keys/dev-root-ca.pem` |
| Producție | certificat de **sigiliu electronic** emis de un prestator de servicii de încredere, configurat cu `DEACORD_SEAL_P12_PATH` + `DEACORD_SEAL_P12_PASSWORD`; ancore suplimentare în `DEACORD_TRUST_ANCHORS_PATH` | lista de încredere a emitentului |

Cheia root-ului de dezvoltare nu se păstrează după generare, deci nu poate emite alte certificate.

## Marca temporală (PAdES B-T)

Cu `DEACORD_TSA_URL` (și, opțional, `DEACORD_TSA_AUTHORIZATION` pentru TSA-uri care cer autentificare), la sigilare se cere un token RFC 3161 pentru semnătura sigiliului și se adaugă ca atribut nesemnat `signatureTimeStampToken`. Ora semnării nu mai depinde atunci doar de ceasul serverului DeAcord. Dacă TSA-ul nu răspunde, documentul se sigilează fără marcă temporală și evenimentul este jurnalizat (nu se blochează finalizarea).

## Limite cunoscute

| Limită | Consecință | Pasul următor |
| --- | --- | --- |
| Fără OCSP/CRL încorporate | după expirarea certificatului, validarea depinde de istoric | **PAdES B-LT / B-LTA**: DSS cu OCSP/CRL + marcă temporală de arhivă reînnoită periodic |
| Verificatorul respinge orice actualizare incrementală | strict corect pentru B-B / B-T; ar respinge un DSS adăugat legitim pentru LTV | permite actualizări care adaugă doar `/DSS` și `/DocTimeStamp` |
| Sigiliul atestă platforma, nu persoana | identitatea semnatarului rezultă din dovezi (email / telefon / OTP), nu dintr-un certificat personal | DeAcord **nu** emite semnături electronice calificate (QES) |
