/*
 * DRAFT — TERMENI ȘI CONDIȚII. Necesită revizuire juridică înainte de publicare.
 * Datele firmei vin din src/lib/company.ts; prețurile și limitele din src/lib/plans.ts.
 */
import Link from "next/link";
import { company } from "@/lib/company";
import { API_OVERAGE_RON, TRIAL_DAYS } from "@/lib/plans";
import { CompanyBlock, LegalPage } from "@/components/marketing/legal-page";
import { pageMetadata } from "@/components/marketing/seo";

export const metadata = pageMetadata({
  path: "/termeni",
  title: "Termeni și condiții",
  description: "Termenii de utilizare a serviciului DeAcord de semnătură electronică.",
});

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Termeni și condiții"
      title="Termeni și condiții de utilizare"
      intro={
        <p>
          Acești termeni se aplică folosirii site-ului deacord.eu și a serviciului DeAcord de trimitere și semnare
          electronică a documentelor. Creând un cont sau folosind serviciul, accepți termenii de mai jos, împreună cu{" "}
          <Link href="/confidentialitate">Politica de confidențialitate</Link> și{" "}
          <Link href="/dpa">Acordul de prelucrare a datelor</Link>.
        </p>
      }
      sections={[
        {
          id: "furnizor",
          title: "Cine furnizează serviciul",
          body: (
            <>
              <p>Serviciul DeAcord este furnizat de:</p>
              <CompanyBlock />
            </>
          ),
        },
        {
          id: "definitii",
          title: "Definiții",
          body: (
            <ul>
              <li>
                <strong>Client</strong>: persoana juridică sau fizică ce își creează un cont și folosește serviciul.
              </li>
              <li>
                <strong>Utilizator</strong>: persoana care are acces la contul Clientului și poate trimite documente.
              </li>
              <li>
                <strong>Semnatar</strong>: persoana căreia Clientul îi trimite un document la semnat; nu are nevoie de cont.
              </li>
              <li>
                <strong>Plic</strong>: unul sau mai multe documente trimise împreună la semnat, cu semnatarii, câmpurile și
                setările lor.
              </li>
            </ul>
          ),
        },
        {
          id: "serviciul",
          title: "Ce oferă serviciul și ce nu",
          body: (
            <>
              <p>
                DeAcord permite trimiterea documentelor la semnat prin email, SMS sau WhatsApp, semnarea lor cu semnătură
                electronică simplă sau cu semnătură electronică avansată confirmată prin cod unic (OTP), sigilarea
                documentului final cu un sigiliu electronic PAdES și păstrarea dovezilor semnării, în condițiile
                Regulamentului (UE) nr. 910/2014 (eIDAS) și ale Legii nr. 214/2024.
              </p>
              <p>
                DeAcord <strong>nu</strong> furnizează semnături electronice calificate și nu poate fi folosit pentru acte
                care cer formă autentică. Alegerea tipului de semnătură potrivit pentru un document anume aparține
                Clientului. Informațiile de pe site despre valoarea juridică a semnăturilor sunt generale și nu reprezintă
                consultanță juridică.
              </p>
            </>
          ),
        },
        {
          id: "cont",
          title: "Contul",
          body: (
            <ul>
              <li>Pentru a crea un cont trebuie să ai cel puțin 18 ani și să furnizezi date corecte.</li>
              <li>
                Ești responsabil pentru păstrarea confidențialității datelor de autentificare și pentru acțiunile făcute
                din contul tău. Îți recomandăm să activezi autentificarea în doi pași.
              </li>
              <li>
                Clientul răspunde pentru Utilizatorii pe care îi adaugă în contul său și pentru cheile API pe care le
                creează.
              </li>
            </ul>
          ),
        },
        {
          id: "obligatii",
          title: "Obligațiile Clientului",
          body: (
            <>
              <p>Clientul se obligă:</p>
              <ul>
                <li>să trimită la semnat doar documente al căror conținut este legal și pe care are dreptul să le trimită;</li>
                <li>
                  să aibă un temei legal pentru prelucrarea datelor semnatarilor (nume, email, telefon) și să îi informeze
                  conform GDPR;
                </li>
                <li>să folosească datele de contact corecte ale semnatarilor și să nu trimită mesaje nesolicitate;</li>
                <li>să nu încerce să ocolească limitele planului, să nu perturbe serviciul și să nu îl folosească pentru fraudă.</li>
              </ul>
            </>
          ),
        },
        {
          id: "preturi",
          title: "Planuri, prețuri și plată",
          body: (
            <>
              <p>
                Prețurile și limitele fiecărui plan sunt cele afișate pe <Link href="/preturi">pagina de prețuri</Link> la
                data comenzii. Prețurile sunt în lei, fără TVA, per Utilizator, cu plată lunară sau anuală. Trimiterile
                prin API peste cele incluse în plan se taxează cu {String(API_OVERAGE_RON).replace(".", ",")} lei per
                trimitere.
              </p>
              <p>
                Planul Personal este gratuit, în limitele afișate. Perioada de probă de {TRIAL_DAYS} zile nu necesită card
                și nu se transformă automat într-un abonament plătit.
              </p>
              <p>
                Putem modifica prețurile cu o notificare de cel puțin 30 de zile înainte. Modificarea se aplică de la
                următoarea perioadă de facturare. [DE COMPLETAT: modalitățile de plată și de facturare.]
              </p>
            </>
          ),
        },
        {
          id: "disponibilitate",
          title: "Disponibilitate și asistență",
          body: (
            <p>
              Depunem eforturi rezonabile ca serviciul să fie disponibil permanent, dar pot exista întreruperi pentru
              mentenanță sau din motive independente de noi. Un nivel garantat de disponibilitate (SLA) se poate conveni
              doar printr-un contract separat (Enterprise). Asistența se oferă prin email la{" "}
              <a href={`mailto:${company.supportEmail}`}>{company.supportEmail}</a>.
            </p>
          ),
        },
        {
          id: "date",
          title: "Date personale",
          body: (
            <p>
              Pentru documentele și datele semnatarilor, Clientul este operator, iar DeAcord persoană împuternicită, în
              condițiile <Link href="/dpa">Acordului de prelucrare a datelor</Link>, care face parte din acești termeni.
              Pentru datele contului, DeAcord este operator, conform{" "}
              <Link href="/confidentialitate">Politicii de confidențialitate</Link>.
            </p>
          ),
        },
        {
          id: "proprietate",
          title: "Proprietate intelectuală",
          body: (
            <p>
              Documentele încărcate rămân ale Clientului. Serviciul, codul, marca și conținutul site-ului DeAcord rămân
              ale furnizorului. Clientul primește un drept neexclusiv, netransmisibil, de a folosi serviciul pe durata
              contractului.
            </p>
          ),
        },
        {
          id: "raspundere",
          title: "Limitarea răspunderii",
          body: (
            <>
              <p>
                În limitele permise de lege, DeAcord nu răspunde pentru prejudicii indirecte (de exemplu, profit nerealizat)
                și nici pentru consecințele alegerii unui tip de semnătură nepotrivit pentru un anumit act. Răspunderea
                totală a DeAcord față de un Client este limitată la sumele plătite de acesta în ultimele 12 luni.
              </p>
              <p>Aceste limitări nu se aplică în caz de dol sau culpă gravă și nici drepturilor consumatorilor prevăzute de lege.</p>
            </>
          ),
        },
        {
          id: "incetare",
          title: "Suspendare și încetare",
          body: (
            <p>
              Poți închide contul oricând. Putem suspenda sau închide un cont care încalcă acești termeni, cu notificare
              prealabilă, cu excepția situațiilor urgente (fraudă, risc de securitate). Înainte de ștergerea datelor îți
              oferim posibilitatea să descarci documentele semnate. [DE COMPLETAT: termenul după care datele se șterg.]
            </p>
          ),
        },
        {
          id: "modificari",
          title: "Modificarea termenilor",
          body: (
            <p>
              Putem actualiza acești termeni. Pentru modificări importante te anunțăm pe email cu cel puțin 30 de zile
              înainte. Dacă nu ești de acord, poți închide contul înainte de intrarea lor în vigoare.
            </p>
          ),
        },
        {
          id: "lege",
          title: "Legea aplicabilă și litigii",
          body: (
            <p>
              Acești termeni sunt guvernați de legea română. Încercăm mai întâi să rezolvăm amiabil orice neînțelegere. În
              lipsa unei înțelegeri, competența aparține {company.jurisdiction}. Consumatorii se pot adresa și Autorității
              Naționale pentru Protecția Consumatorilor (ANPC).
            </p>
          ),
        },
      ]}
    />
  );
}
