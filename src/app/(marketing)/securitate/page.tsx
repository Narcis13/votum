import Link from "next/link";
import { company } from "@/lib/company";
import { minPlanName } from "@/components/marketing/features";
import { AuditTrail, SealedFileCard } from "@/components/marketing/mockups/proof";
import { pageMetadata } from "@/components/marketing/seo";
import { PageHero } from "@/components/marketing/ui";

export const metadata = pageMetadata({
  path: "/securitate",
  title: "Valoare juridică și securitate",
  description:
    "Ce tip de semnătură oferă DeAcord, ce spun eIDAS și Legea 214/2024, cum funcționează dovezile (hash-uri, jurnal înlănțuit, sigiliu PAdES, verificare offline) și cum sunt protejate datele.",
});

const TOC = [
  ["tipuri", "Tipuri de semnătură"],
  ["lege", "Ce spune legea"],
  ["ce-oferim", "Ce oferă DeAcord și ce nu"],
  ["dovezi", "Cum funcționează dovezile"],
  ["limite", "Limite actuale"],
  ["date", "Datele tale"],
  ["gdpr", "GDPR: cine ce rol are"],
] as const;

export default function SecurityPage() {
  const adv = minPlanName("advancedSignature");
  return (
    <>
      <PageHero
        eyebrow="Valoare juridică și securitate"
        title="Ce semnează, de fapt, semnatarii tăi. Spus simplu."
        lead="Ce tip de semnătură primești, ce valoare are după eIDAS și Legea 214/2024, cum se construiește dovada și unde NU e potrivit DeAcord. Fără promisiuni pe care nu le putem ține."
      >
        <p className="mt-8 max-w-[68ch] border-l border-line-strong pl-4 text-[14px] text-muted">
          Informații generale, nu consultanță juridică. Pentru un caz concret, cere sfatul unui avocat.
        </p>
      </PageHero>

      <div className="border-t border-line">
      <div className="mk-container grid grid-cols-[minmax(0,1fr)] gap-12 pb-24 pt-14 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
        <nav aria-label="Pe această pagină" className="hidden lg:block">
          <ol className="sticky top-24 space-y-1 border-l border-line text-[14px]">
            {TOC.map(([id, label], i) => (
              <li key={id}>
                <a href={`#${id}`} className="mk-footer-link -ml-px border-l border-transparent pl-4 hover:border-line-strong">
                  <span className="num mr-2 text-faint">{String(i + 1).padStart(2, "0")}</span>
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="mk-prose !max-w-[760px]">
          <h2 id="tipuri" className="!mt-0">
            Trei tipuri de semnătură electronică
          </h2>
          <p>
            Regulamentul (UE) nr. 910/2014 (eIDAS) definește trei niveluri. Diferența dintre ele nu e cât de „frumoasă” e
            semnătura, ci cât de bine se poate dovedi cine a semnat și că documentul nu s-a schimbat.
          </p>
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Tip</th>
                  <th>Pe scurt</th>
                  <th>În DeAcord</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>Simplă</strong>
                    <br />
                    eIDAS art. 3 pct. 10
                  </td>
                  <td>Date electronice atașate documentului, folosite de semnatar ca să semneze.</td>
                  <td>
                    <span className="badge badge-ok">Da</span> toate planurile
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Avansată</strong>
                    <br />
                    eIDAS art. 26
                  </td>
                  <td>
                    Legată în mod unic de semnatar, permite identificarea lui, e creată cu mijloace aflate sub controlul lui
                    și face detectabilă orice modificare ulterioară.
                  </td>
                  <td>
                    <span className="badge badge-ok">Da</span> cu confirmare OTP, {adv}
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Calificată (QES)</strong>
                    <br />
                    eIDAS art. 3 pct. 12
                  </td>
                  <td>
                    Avansată, creată cu un dispozitiv calificat și bazată pe un certificat calificat emis de un prestator
                    de încredere, după verificarea identității.
                  </td>
                  <td>
                    <span className="badge badge-danger">Nu</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <h2 id="lege">Ce spune legea</h2>
          <p>
            <strong>eIDAS, art. 25 alin. (1):</strong> unei semnături electronice nu i se pot refuza efectul juridic și
            admisibilitatea ca probă în instanță doar pentru că e electronică sau pentru că nu îndeplinește cerințele
            semnăturii calificate.
          </p>
          <p>
            <strong>Legea nr. 214/2024</strong> privind utilizarea semnăturii electronice aplică eIDAS în România. Pe
            scurt:
          </p>
          <ul>
            <li>semnătura electronică calificată are același efect juridic ca semnătura olografă;</li>
            <li>
              semnătura avansată și cea simplă pot avea același efect ca semnătura olografă în situațiile prevăzute de
              lege (art. 4) sau convenite de părți, în condițiile legii;
            </li>
            <li>
              în orice caz, documentul semnat electronic produce efecte juridice și poate fi folosit ca mijloc de probă.
            </li>
          </ul>
          <p>
            Cât de convingătoare e o probă într-o dispută concretă decide instanța, în funcție de toate împrejurările. De
            aceea DeAcord nu promite că un document „câștigă în instanță”, ci îți dă dovezi complete, greu de contestat
            și verificabile independent.
          </p>
          <p className="text-[14px] text-faint">
            Legislația privind semnătura electronică se poate modifica. Verifică forma în vigoare a Legii 214/2024 pe
            portalul legislativ oficial înainte să te bazezi pe un articol anume.
          </p>

          <h2 id="ce-oferim">Ce oferă DeAcord și ce nu</h2>
          <div className="not-prose grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2">
            <div className="bg-bg p-5">
              <p className="font-semibold text-text">Oferim</p>
              <ul className="mk-checks mt-3 text-[15px]">
                <li>semnătură electronică simplă, în toate planurile</li>
                <li>semnătură avansată cu confirmare OTP prin SMS, WhatsApp sau email ({adv})</li>
                <li>sigiliu electronic PAdES pe documentul final</li>
                <li>certificat de audit și jurnal înlănțuit, atașate în PDF</li>
                <li>verificare offline, fără cont și fără internet</li>
              </ul>
            </div>
            <div className="bg-bg p-5">
              <p className="font-semibold text-text">Nu oferim</p>
              <ul className="mk-checks no mt-3 text-[15px]">
                <li>semnătură electronică calificată (QES)</li>
                <li>acte în formă autentică: pentru ele e nevoie de notar</li>
                <li>verificarea identității cu act de identitate (KYC)</li>
                <li>garanția că orice instituție acceptă orice document semnat simplu sau avansat</li>
              </ul>
            </div>
          </div>
          <p>
            Pentru acte care cer formă autentică (de exemplu, vânzarea unui imobil) sau pentru depuneri la autorități care
            acceptă doar semnătură calificată, folosește un notar, respectiv un prestator de semnături calificate.
          </p>

          <h2 id="dovezi">Cum funcționează dovezile</h2>
          <p>Fiecare document trece prin aceiași pași, iar fiecare pas lasă o urmă verificabilă:</p>
          <ol>
            <li>
              <strong>Amprenta originalului.</strong> La trimitere calculăm hash-ul SHA-256 al fiecărui document. Orice
              modificare, oricât de mică, produce alt hash.
            </li>
            <li>
              <strong>Jurnal înlănțuit.</strong> Fiecare eveniment (trimis, deschis, cod OTP confirmat, semnat, refuzat)
              se înregistrează cu ora, IP-ul și dispozitivul, iar hash-ul lui include hash-ul evenimentului anterior.
              Dacă un rând ar fi modificat, lanțul nu s-ar mai potrivi.
            </li>
            <li>
              <strong>Consimțământ explicit.</strong> Semnatarul confirmă că e de acord să semneze electronic; textul
              acceptat intră în dovezi.
            </li>
            <li>
              <strong>Sigiliu PAdES.</strong> Când semnează ultimul, documentele sunt unite, primesc certificatul de audit
              și dovezile complete atașate, apoi sunt sigilate electronic. Sigiliul acoperă tot fișierul.
            </li>
            <li>
              <strong>Verificare independentă.</strong> Oricine poate deschide PDF-ul în Adobe Acrobat Reader sau pe{" "}
              <Link href="/verify">pagina de verificare</Link>, care rulează în browser, fără să încarce fișierul.
            </li>
          </ol>
          <div className="not-prose my-8 grid gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:items-start">
            <AuditTrail limit={4} />
            <SealedFileCard />
          </div>
          <p>
            Sigiliul atestă că documentul a ieșit din DeAcord în această formă și nu a mai fost modificat. Identitatea
            semnatarilor se dovedește prin dovezile din jurnal (linkul personal, canalul de livrare, codul OTP, IP-ul,
            dispozitivul), nu prin sigiliu.
          </p>

          <h2 id="limite">Limite actuale, spuse direct</h2>
          <ul>
            <li>
              Ora sigilării este declarată de serverele DeAcord. Nu adăugăm încă un marcaj de timp emis de un prestator
              calificat.
            </li>
            <li>
              Dacă Adobe Acrobat Reader nu recunoaște emitentul certificatului de sigiliu, va afișa un avertisment despre
              identitatea semnatarului, chiar dacă documentul e intact. Integritatea o poți confirma oricând pe pagina de
              verificare.
            </li>
            <li>Codul OTP dovedește controlul asupra unui număr de telefon sau al unei adrese de email, nu identitatea civilă.</li>
          </ul>

          <h2 id="date">Datele tale</h2>
          <ul>
            <li>
              <strong>Găzduire în UE.</strong> Aplicația și documentele sunt găzduite în Uniunea Europeană ({company.hosting}).
            </li>
            <li>
              <strong>Criptare în tranzit.</strong> Toată comunicarea cu DeAcord se face prin HTTPS.
            </li>
            <li>
              <strong>Acces separat pe organizații.</strong> Documentele unei organizații sunt vizibile doar membrilor ei
              și semnatarilor, fiecare prin linkul lui personal.
            </li>
            <li>
              <strong>Cont protejat.</strong> Parolele sunt stocate doar ca hash. Poți activa autentificarea în doi pași
              (TOTP) și poți închide sesiunile active.
            </li>
            <li>
              <strong>Chei API și webhooks.</strong> Cheile API sunt stocate doar ca hash; webhook-urile sunt semnate
              HMAC-SHA256, ca să le poți verifica.
            </li>
            <li>
              <strong>Păstrare și ștergere.</strong> În mod implicit, documentele rămân în contul tău până ceri ștergerea lor. La cerere,
              ștergem contul și datele, cu excepția celor pe care legea ne obligă să le păstrăm. PDF-urile descărcate rămân
              verificabile și fără DeAcord.
            </li>
          </ul>

          <h2 id="gdpr">GDPR: cine ce rol are</h2>
          <p>
            Pentru documentele și datele semnatarilor pe care le trimiți prin DeAcord, <strong>firma ta este operatorul</strong>{" "}
            datelor, iar <strong>DeAcord este persoana împuternicită</strong>: le prelucrăm doar ca să livrăm serviciul,
            după instrucțiunile tale. Relația e descrisă în <Link href="/dpa">acordul de prelucrare a datelor (DPA)</Link>.
          </p>
          <p>
            Pentru datele contului tău (nume, email, facturare), DeAcord este operator. Detaliile sunt în{" "}
            <Link href="/confidentialitate">politica de confidențialitate</Link>.
          </p>
          <p>
            Întrebări despre securitate sau o vulnerabilitate de raportat: <a href={`mailto:${company.email}`}>{company.email}</a>.
          </p>
        </article>
      </div>
      </div>
    </>
  );
}
