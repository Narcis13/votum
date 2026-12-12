/*
 * DRAFT — ACORD DE PRELUCRARE A DATELOR (art. 28 GDPR). Necesită revizuire juridică
 * înainte de publicare. Datele firmei și sub-împuterniciții vin din src/lib/company.ts.
 */
import Link from "next/link";
import { company } from "@/lib/company";
import { CompanyBlock, LegalPage } from "@/components/marketing/legal-page";
import { pageMetadata } from "@/components/marketing/seo";

export const metadata = pageMetadata({
  path: "/dpa",
  title: "Acord de prelucrare a datelor (DPA)",
  description: "Acordul de prelucrare a datelor cu caracter personal dintre Clienții DeAcord (operatori) și DeAcord (persoană împuternicită), conform art. 28 GDPR.",
});

export default function DpaPage() {
  return (
    <LegalPage
      eyebrow="DPA"
      title="Acord de prelucrare a datelor cu caracter personal"
      intro={
        <p>
          Acest acord descrie cum prelucrează DeAcord datele personale din documentele trimise la semnat, în numele
          Clientului, conform art. 28 din Regulamentul (UE) 2016/679 (GDPR). Face parte din{" "}
          <Link href="/termeni">Termenii și condițiile</Link> serviciului și se aplică automat. Dacă ai nevoie de o versiune
          semnată, scrie-ne la <a href={`mailto:${company.privacyEmail}`}>{company.privacyEmail}</a>.
        </p>
      }
      sections={[
        {
          id: "parti",
          title: "Părțile",
          body: (
            <>
              <p>
                <strong>Operatorul</strong> este Clientul care folosește DeAcord. <strong>Persoana împuternicită</strong>{" "}
                este:
              </p>
              <CompanyBlock />
            </>
          ),
        },
        {
          id: "obiect",
          title: "Obiectul și durata prelucrării",
          body: (
            <div className="overflow-x-auto">
              <table>
                <tbody>
                  <tr>
                    <th scope="row">Natura și scopul</th>
                    <td>
                      Găzduirea documentelor, trimiterea invitațiilor și a codurilor OTP, colectarea semnăturilor,
                      generarea dovezilor și a documentului sigilat, păstrarea lor în contul Clientului.
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Persoane vizate</th>
                    <td>Semnatari, persoane puse în copie, persoane menționate în documente, Utilizatorii Clientului.</td>
                  </tr>
                  <tr>
                    <th scope="row">Categorii de date</th>
                    <td>
                      Nume, email, telefon, IP, informații despre dispozitiv, imaginea semnăturii, momentele acțiunilor,
                      confirmarea OTP și orice date conținute în documentele încărcate de Client.
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Date sensibile</th>
                    <td>
                      Nu sunt necesare pentru serviciu. Dacă documentele le conțin, Clientul răspunde de existența unui
                      temei legal.
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Durata</th>
                    <td>Pe durata contractului și, după încetare, până la ștergerea sau returnarea datelor (secțiunea 9).</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ),
        },
        {
          id: "imputernicit",
          title: "Obligațiile DeAcord",
          body: (
            <ul>
              <li>prelucrează datele numai pe baza instrucțiunilor documentate ale Clientului, inclusiv prin setările din aplicație și prin API;</li>
              <li>asigură confidențialitatea: persoanele care au acces la date sunt obligate la confidențialitate;</li>
              <li>aplică măsurile tehnice și organizatorice din secțiunea 6;</li>
              <li>ajută Clientul să răspundă cererilor persoanelor vizate și să își îndeplinească obligațiile din art. 32–36 GDPR;</li>
              <li>pune la dispoziția Clientului informațiile necesare pentru a demonstra respectarea art. 28 GDPR;</li>
              <li>informează Clientul dacă o instrucțiune pare să încalce legea.</li>
            </ul>
          ),
        },
        {
          id: "operator",
          title: "Obligațiile Clientului",
          body: (
            <ul>
              <li>are un temei legal pentru prelucrarea datelor pe care le încarcă și le trimite prin DeAcord;</li>
              <li>informează semnatarii despre prelucrare, conform art. 13–14 GDPR;</li>
              <li>alege nivelul de semnătură potrivit pentru fiecare document și păstrează datele de autentificare în siguranță.</li>
            </ul>
          ),
        },
        {
          id: "subimputerniciti",
          title: "Sub-împuterniciți",
          body: (
            <>
              <p>Clientul autorizează folosirea următorilor sub-împuterniciți:</p>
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
                Anunțăm orice schimbare a sub-împuterniciților cu cel puțin 30 de zile înainte, pe email. Clientul se poate
                opune motivat; dacă nu găsim o soluție, poate închide contul. Impunem sub-împuterniciților obligații de
                protecție a datelor cel puțin echivalente cu cele din acest acord.
              </p>
            </>
          ),
        },
        {
          id: "masuri",
          title: "Măsuri tehnice și organizatorice",
          body: (
            <ul>
              <li>găzduire în Uniunea Europeană ({company.hosting});</li>
              <li>comunicare criptată prin HTTPS;</li>
              <li>separarea datelor pe organizații și acces doar pentru membrii organizației și semnatarii fiecărui plic;</li>
              <li>parole și chei API stocate doar ca hash; webhook-uri semnate HMAC-SHA256;</li>
              <li>autentificare în doi pași (TOTP) disponibilă pentru toți Utilizatorii;</li>
              <li>jurnal de audit înlănțuit prin hash-uri pentru fiecare plic; sigiliu PAdES pe documentul final;</li>
              <li>[DE COMPLETAT: copii de siguranță, criptarea datelor stocate, controlul accesului personalului].</li>
            </ul>
          ),
        },
        {
          id: "incidente",
          title: "Încălcarea securității datelor",
          body: (
            <p>
              DeAcord notifică Clientul fără întârzieri nejustificate după ce constată o încălcare a securității datelor
              personale care îl privește, cu informațiile disponibile despre natura incidentului, datele afectate și
              măsurile luate, ca să îl ajute să își îndeplinească obligațiile din art. 33–34 GDPR.
            </p>
          ),
        },
        {
          id: "transferuri",
          title: "Transferuri internaționale",
          body: (
            <p>
              Datele sunt prelucrate în Spațiul Economic European. Orice transfer în afara SEE se face doar cu garanțiile
              din capitolul V GDPR, de exemplu clauzele contractuale standard.
            </p>
          ),
        },
        {
          id: "incetare",
          title: "Încetare: ștergerea sau returnarea datelor",
          body: (
            <p>
              La încetarea contractului, Clientul își poate descărca documentele semnate. După aceea, DeAcord șterge datele
              în [DE COMPLETAT: termen, de exemplu 30 de zile], cu excepția celor pe care legea ne obligă să le păstrăm.
              Documentele sigilate descărcate rămân verificabile independent.
            </p>
          ),
        },
        {
          id: "audit",
          title: "Audit",
          body: (
            <p>
              Clientul poate cere informațiile necesare pentru a verifica respectarea acestui acord. Auditurile la fața
              locului se convin în prealabil, cu un preaviz rezonabil și pe cheltuiala Clientului, fără a afecta securitatea
              datelor altor clienți.
            </p>
          ),
        },
        {
          id: "final",
          title: "Dispoziții finale",
          body: (
            <p>
              Acordul se completează cu Termenii și condițiile. În caz de contradicție privind protecția datelor, prevalează
              acest acord. Legea aplicabilă este legea română.
            </p>
          ),
        },
      ]}
    />
  );
}
