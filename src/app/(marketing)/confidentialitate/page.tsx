/*
 * DRAFT — POLITICA DE CONFIDENȚIALITATE. Necesită revizuire juridică înainte de publicare.
 * Datele firmei și lista sub-împuterniciților vin din src/lib/company.ts.
 */
import Link from "next/link";
import { company } from "@/lib/company";
import { CompanyBlock, LegalPage } from "@/components/marketing/legal-page";
import { pageMetadata } from "@/components/marketing/seo";

export const metadata = pageMetadata({
  path: "/confidentialitate",
  title: "Politica de confidențialitate",
  description: "Ce date personale prelucrează DeAcord, în ce scop, pe ce temei, cât timp și ce drepturi ai.",
});

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Confidențialitate"
      title="Politica de confidențialitate"
      intro={
        <p>
          Explicăm aici ce date personale prelucrăm când folosești site-ul și serviciul DeAcord, de ce, pe ce temei și ce
          drepturi ai, conform Regulamentului (UE) 2016/679 (GDPR).
        </p>
      }
      sections={[
        {
          id: "operator",
          title: "Cine suntem",
          body: (
            <>
              <CompanyBlock />
              <p>Responsabil cu protecția datelor: {company.dpo}.</p>
            </>
          ),
        },
        {
          id: "roluri",
          title: "Când suntem operator și când împuternicit",
          body: (
            <>
              <p>
                <strong>Operator</strong> suntem pentru datele contului tău (Utilizatori și Clienți), pentru facturare,
                pentru securitatea serviciului și pentru mesajele trimise prin formularul de contact.
              </p>
              <p>
                <strong>Persoană împuternicită</strong> suntem pentru documentele încărcate și pentru datele semnatarilor:
                aici operatorul este firma care ți-a trimis documentul. Detaliile sunt în{" "}
                <Link href="/dpa">Acordul de prelucrare a datelor</Link>.
              </p>
            </>
          ),
        },
        {
          id: "date",
          title: "Ce date prelucrăm",
          body: (
            <ul>
              <li>
                <strong>Cont:</strong> nume, email, telefon (opțional), denumirea firmei, parola (stocată doar ca hash),
                setările de autentificare în doi pași.
              </li>
              <li>
                <strong>Facturare:</strong> datele firmei și ale plăților necesare emiterii facturilor.
              </li>
              <li>
                <strong>Utilizare și securitate:</strong> adresă IP, tipul de browser și dispozitiv, momentul
                autentificărilor, sesiunile active, jurnalele de acțiuni.
              </li>
              <li>
                <strong>Contact:</strong> numele, emailul, firma și mesajul trimise prin formular.
              </li>
              <li>
                <strong>Semnatari (ca împuternicit):</strong> nume, email sau telefon, IP, dispozitiv, imaginea semnăturii,
                momentele deschiderii și semnării, confirmarea codului OTP.
              </li>
            </ul>
          ),
        },
        {
          id: "scopuri",
          title: "Scopuri și temeiuri legale",
          body: (
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th>Scop</th>
                    <th>Temei (GDPR)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Crearea contului și furnizarea serviciului</td>
                    <td>executarea contractului, art. 6 alin. (1) lit. b)</td>
                  </tr>
                  <tr>
                    <td>Facturare și evidență contabilă</td>
                    <td>obligație legală, art. 6 alin. (1) lit. c)</td>
                  </tr>
                  <tr>
                    <td>Securitatea serviciului, prevenirea abuzurilor și a fraudei</td>
                    <td>interes legitim, art. 6 alin. (1) lit. f)</td>
                  </tr>
                  <tr>
                    <td>Mesaje despre cont și serviciu (de exemplu, schimbări de preț)</td>
                    <td>executarea contractului și interes legitim</td>
                  </tr>
                  <tr>
                    <td>Răspuns la mesajele din formularul de contact</td>
                    <td>consimțământ, art. 6 alin. (1) lit. a)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ),
        },
        {
          id: "durata",
          title: "Cât timp păstrăm datele",
          body: (
            <ul>
              <li>Datele contului: cât timp ai cont și, după închidere, cât e necesar pentru obligațiile legale.</li>
              <li>Documentele de facturare: pe durata prevăzută de legislația contabilă și fiscală.</li>
              <li>Jurnalele de securitate: [DE COMPLETAT: durata, de exemplu 12 luni].</li>
              <li>Mesajele de contact: [DE COMPLETAT: durata, de exemplu 24 de luni de la ultimul schimb de mesaje].</li>
              <li>Documentele și datele semnatarilor: după instrucțiunile Clientului, conform DPA.</li>
            </ul>
          ),
        },
        {
          id: "destinatari",
          title: "Cui transmitem datele",
          body: (
            <>
              <p>Folosim furnizori care prelucrează date în numele nostru (sub-împuterniciți):</p>
              <div className="overflow-x-auto">
                <table>
                  <thead>
                    <tr>
                      <th>Furnizor</th>
                      <th>Scop</th>
                      <th>Locație</th>
                    </tr>
                  </thead>
                  <tbody>
                    {company.subprocessors.map((s) => (
                      <tr key={s.purpose}>
                        <td>{s.name}</td>
                        <td>{s.purpose}</td>
                        <td>{s.location}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                Putem transmite date autorităților doar când legea ne obligă. Nu vindem date personale și nu le folosim
                pentru publicitate.
              </p>
            </>
          ),
        },
        {
          id: "transferuri",
          title: "Transferuri în afara SEE",
          body: (
            <p>
              Documentele și datele contului sunt stocate în Uniunea Europeană. Dacă un furnizor ar prelucra date în afara
              Spațiului Economic European, o face doar cu garanțiile prevăzute de GDPR (de exemplu, clauzele contractuale
              standard ale Comisiei Europene).
            </p>
          ),
        },
        {
          id: "securitate",
          title: "Cum protejăm datele",
          body: (
            <p>
              Comunicare criptată (HTTPS), acces separat pe organizații, parole și chei API stocate doar ca hash,
              autentificare în doi pași, jurnal de audit înlănțuit. Detalii pe pagina{" "}
              <Link href="/securitate">Valoare juridică și securitate</Link>.
            </p>
          ),
        },
        {
          id: "drepturi",
          title: "Drepturile tale",
          body: (
            <>
              <p>
                Ai dreptul de acces, de rectificare, de ștergere, de restricționare, de portabilitate și de opoziție, precum
                și dreptul de a-ți retrage consimțământul oricând. Scrie-ne la{" "}
                <a href={`mailto:${company.privacyEmail}`}>{company.privacyEmail}</a>; răspundem în cel mult o lună, cum
                prevede GDPR.
              </p>
              <p>
                Poți depune o plângere la Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal
                (ANSPDCP), www.dataprotection.ro.
              </p>
            </>
          ),
        },
        {
          id: "semnatari",
          title: "Dacă ai primit un document la semnat",
          body: (
            <p>
              Datele tale au fost introduse de firma care ți-a trimis documentul; ea este operatorul și primul tău
              interlocutor pentru exercitarea drepturilor. Dacă nu reușești să o contactezi, scrie-ne și te ajutăm să
              transmitem cererea.
            </p>
          ),
        },
        {
          id: "cookies",
          title: "Cookie-uri",
          body: (
            <p>
              Folosim un singur cookie, strict necesar pentru sesiunea de autentificare. Detalii în{" "}
              <Link href="/cookies">Politica de cookie-uri</Link>.
            </p>
          ),
        },
        {
          id: "modificari",
          title: "Modificări",
          body: (
            <p>
              Când schimbăm această politică actualizăm data de mai sus, iar pentru schimbări importante te anunțăm pe
              email.
            </p>
          ),
        },
      ]}
    />
  );
}
