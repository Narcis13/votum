import Link from "next/link";
import { minPlanName } from "@/components/marketing/features";
import { CodeBlock } from "@/components/marketing/code";
import { AuditTrail } from "@/components/marketing/mockups/proof";
import { pageMetadata } from "@/components/marketing/seo";
import { Eyebrow } from "@/components/marketing/ui";

export const metadata = pageMetadata({
  path: "/docs/ghid-semnare",
  title: "Ghid de semnare și verificare",
  description:
    "Cum funcționează semnarea în DeAcord, pas cu pas: trimiterea, semnarea cu sau fără OTP, sigilarea PAdES, dovezile atașate și verificarea documentului semnat.",
});

const EVIDENCE: Array<[string, string, string]> = [
  ["Hash-ul originalului", "certificatul de audit și dovezile din PDF", "arată ce versiune a fost trimisă la semnat"],
  ["Jurnalul de audit înlănțuit", "în aplicație, în PDF și prin API", "cronologia: trimis, deschis, OTP, semnat, sigilat"],
  ["IP și dispozitiv", "jurnalul de audit, pentru fiecare acțiune", "contextul tehnic al fiecărei semnări"],
  ["Consimțământul", "dovezile din PDF, cu textul exact acceptat", "intenția de a semna electronic"],
  ["Confirmarea OTP", "jurnalul de audit (semnătura avansată)", "controlul asupra telefonului sau emailului"],
  ["Certificatul de audit", "ultima pagină a PDF-ului sigilat", "rezumatul dovezilor, ușor de citit"],
  ["Sigiliul PAdES", "în PDF, vizibil în Adobe Acrobat Reader", "orice modificare ulterioară se detectează"],
];

export default function SigningGuidePage() {
  const adv = minPlanName("advancedSignature");
  return (
    <>
      <Eyebrow>Ghid</Eyebrow>
      <h1 className="mk-h1 mt-5 max-w-[760px]">Procesul de semnare și verificare</h1>
      <p className="mk-lead mt-6">
        Ce se întâmplă de la încărcarea documentului până la PDF-ul sigilat, ce dovezi rămân și cum le verifici, cu sau
        fără DeAcord.
      </p>

      <article className="mk-prose mt-12 !max-w-[760px]">
        <h2 id="niveluri" className="mk-anchor">
          1. Niveluri de semnătură
        </h2>
        <p>Când creezi un plic, alegi nivelul de semnătură pentru toți semnatarii:</p>
        <ul>
          <li>
            <strong>Simplă</strong>: semnatarul deschide linkul personal, citește documentul, își exprimă
            consimțământul și semnează. Disponibilă în toate planurile.
          </li>
          <li>
            <strong>Avansată</strong> ({adv}): înainte de semnare, semnatarul confirmă un cod unic primit prin SMS,
            WhatsApp sau email. Codul leagă semnătura de un mijloc aflat sub controlul lui.
          </li>
        </ul>
        <p>
          DeAcord nu oferă semnătură calificată (QES). Pentru ce înseamnă fiecare nivel juridic, citește{" "}
          <Link href="/securitate">Valoare juridică și securitate</Link>.
        </p>

        <h2 id="trimitere" className="mk-anchor">
          2. Trimiterea
        </h2>
        <ol>
          <li>Încarci unul sau mai multe documente (PDF, Word, Excel, imagini). Totul se convertește în PDF.</li>
          <li>Adaugi semnatarii: nume și email sau telefon, plus canalul pe care primesc linkul (email, SMS, WhatsApp).</li>
          <li>Plasezi câmpurile pe pagină: semnătură, inițiale, dată, nume, text, bifă, ștampilă, atașament.</li>
          <li>Alegi ordinea (toți odată sau pe rând), nivelul de semnătură, termenul și memento-urile.</li>
          <li>Trimiți. Fiecare semnatar primește un link personal, care nu poate fi ghicit.</li>
        </ol>
        <p>
          La trimitere se calculează amprenta SHA-256 a fiecărui document și pornește jurnalul de audit. Poți trimite și
          din <Link href="/docs/api">API</Link> sau dintr-un șablon.
        </p>

        <h2 id="semnare" className="mk-anchor">
          3. Semnarea
        </h2>
        <ol>
          <li>Semnatarul deschide linkul pe telefon sau pe calculator. Nu are nevoie de cont sau de aplicație.</li>
          <li>Citește documentul. Prima deschidere se înregistrează în jurnal, cu ora, IP-ul și dispozitivul.</li>
          <li>Pentru semnătura avansată, introduce codul OTP primit.</li>
          <li>Completează câmpurile și semnează: desenează, scrie numele sau încarcă o imagine a semnăturii.</li>
          <li>Confirmă consimțământul pentru semnarea electronică. Fără el, semnarea nu se poate face.</li>
        </ol>
        <p>
          Semnatarul poate și să refuze, cu un motiv. Expeditorul e anunțat imediat, iar refuzul intră în jurnal.
        </p>

        <h2 id="sigilare" className="mk-anchor">
          4. Sigilarea
        </h2>
        <p>Când semnează ultimul semnatar, DeAcord finalizează automat documentul:</p>
        <ol>
          <li>aplică semnăturile și valorile câmpurilor pe pagini;</li>
          <li>adaugă certificatul de audit, cu semnatarii, hash-urile și cronologia;</li>
          <li>
            atașează în PDF fișierul <code>deacord-evidence.json</code>, cu dovezile complete și jurnalul înlănțuit;
          </li>
          <li>aplică un sigiliu electronic PAdES care acoperă tot fișierul;</li>
          <li>trimite PDF-ul final tuturor participanților.</li>
        </ol>

        <h2 id="dovezi" className="mk-anchor">
          5. Dovezile
        </h2>
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Dovadă</th>
                <th>Unde o găsești</th>
                <th>La ce folosește</th>
              </tr>
            </thead>
            <tbody>
              {EVIDENCE.map(([a, b, c]) => (
                <tr key={a}>
                  <td>
                    <strong>{a}</strong>
                  </td>
                  <td>{b}</td>
                  <td>{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Fiecare eveniment din jurnal are un hash calculat din conținutul lui și din hash-ul evenimentului anterior.
          Dacă cineva ar modifica un rând din mijloc, toate hash-urile următoare nu s-ar mai potrivi.
        </p>
        <div className="not-prose my-6">
          <AuditTrail />
        </div>
        <CodeBlock title="Regula lanțului" meta="text" lang="bash" code={`hash(n) = SHA-256( hash(n-1) | eveniment(n) )`} />

        <h2 id="verificare" className="mk-anchor">
          6. Verificarea
        </h2>
        <p>Un PDF semnat cu DeAcord se poate verifica în trei feluri, toate fără cont DeAcord:</p>
        <ul>
          <li>
            <strong>Pe <Link href="/verify">pagina de verificare</Link></strong>: tragi PDF-ul în pagină și primești
            raportul complet (sigiliu, semnatari, hash-uri, lanțul de audit). Verificarea rulează în browser; fișierul nu
            se încarcă pe server.
          </li>
          <li>
            <strong>În Adobe Acrobat Reader</strong>: panoul Semnături arată dacă documentul a fost modificat după
            sigilare. Dacă Reader nu recunoaște emitentul certificatului, afișează un avertisment despre identitate, chiar
            dacă documentul e intact.
          </li>
          <li>
            <strong>Din linia de comandă</strong>, pentru auditori și integrări: cu unelte standard precum{" "}
            <code>pdfsig</code> (Poppler) sau cu validatorul DSS al Comisiei Europene. Formatul nu e proprietar.
          </li>
        </ul>
        <CodeBlock
          title="Terminal"
          meta="bash"
          lang="bash"
          code={`# certificatul rădăcină pentru verificare offline
curl -s https://deacord.eu/api/v1/trust-anchors -o deacord-root.pem

# sigiliul, cu un instrument independent
pdfsig contract-semnat.pdf

# dovezile atașate
pdfdetach -saveall contract-semnat.pdf   # extrage deacord-evidence.json`}
        />

        <h3>Ce poți concluziona</h3>
        <ul>
          <li>documentul identificat prin hash a fost trimis la semnat de expeditor, la o anumită dată;</li>
          <li>persoana care a folosit linkul personal (și, la nivel avansat, codul OTP) a semnat și și-a dat consimțământul;</li>
          <li>PDF-ul final nu a fost modificat după sigilare.</li>
        </ul>
        <h3>Ce nu poți concluziona doar din aceste dovezi</h3>
        <ul>
          <li>că identitatea semnatarului a fost verificată cu un act de identitate sau un certificat calificat;</li>
          <li>că documentul are, în orice situație, aceeași forță ca semnătura de mână.</li>
        </ul>
        <p className="text-[14px] text-faint">Informații generale, nu consultanță juridică.</p>
      </article>
    </>
  );
}
