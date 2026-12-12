/*
 * DRAFT — POLITICA DE COOKIE-URI. Necesită revizuire juridică înainte de publicare.
 * Datele firmei vin din src/lib/company.ts. Lista cookie-urilor trebuie ținută
 * în acord cu codul (src/lib/auth.ts: SESSION_COOKIE, SESSION_DAYS).
 */
import Link from "next/link";
import { company } from "@/lib/company";
import { LegalPage } from "@/components/marketing/legal-page";
import { pageMetadata } from "@/components/marketing/seo";

export const metadata = pageMetadata({
  path: "/cookies",
  title: "Politica de cookie-uri",
  description: "DeAcord folosește un singur cookie strict necesar, pentru sesiunea de autentificare. Fără cookie-uri de analiză sau publicitate.",
});

export default function CookiesPage() {
  return (
    <LegalPage
      eyebrow="Cookie-uri"
      title="Folosim un singur cookie. Strict necesar."
      intro={
        <p>
          Site-ul și aplicația DeAcord nu folosesc cookie-uri de analiză, de publicitate sau de la terți. Singurul cookie
          este cel care te ține autentificat după ce intri în cont. De aceea nu îți afișăm un banner de consimțământ.
        </p>
      }
      sections={[
        {
          id: "ce-sunt",
          title: "Ce sunt cookie-urile",
          body: (
            <p>
              Cookie-urile sunt fișiere mici pe care un site le salvează în browserul tău, ca să își amintească ceva între
              două pagini, de exemplu că ești autentificat.
            </p>
          ),
        },
        {
          id: "ce-folosim",
          title: "Ce cookie folosim",
          body: (
            <>
              <div className="overflow-x-auto">
                <table>
                  <thead>
                    <tr>
                      <th>Nume</th>
                      <th>Scop</th>
                      <th>Durată</th>
                      <th>Tip</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>deacord_session</code>
                      </td>
                      <td>Păstrează sesiunea după autentificare, ca să nu introduci parola la fiecare pagină.</td>
                      <td>până la 14 zile sau până te deconectezi</td>
                      <td>strict necesar, primă parte</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p>
                Cookie-ul e setat doar după ce intri în cont. E marcat <code>HttpOnly</code> (nu poate fi citit de scripturi),{" "}
                <code>SameSite=Lax</code> și, în producție, <code>Secure</code> (circulă doar prin HTTPS).
              </p>
              <p>
                Semnatarii care deschid un document primit la semnat nu primesc acest cookie: accesul lor se face prin
                linkul personal. Pagina de <Link href="/verify">verificare a documentelor</Link> nu setează niciun cookie
                și nu încarcă fișierul pe server.
              </p>
            </>
          ),
        },
        {
          id: "consimtamant",
          title: "De ce nu îți cerem consimțământul",
          body: (
            <p>
              Legea nr. 506/2004 (art. 4 alin. (5)) și Directiva 2002/58/CE scutesc de consimțământ cookie-urile strict
              necesare pentru furnizarea unui serviciu cerut explicit de utilizator, cum este autentificarea în cont. Nu
              folosim alte cookie-uri, deci nu avem pentru ce să cerem acordul.
            </p>
          ),
        },
        {
          id: "control",
          title: "Cum controlezi cookie-urile",
          body: (
            <p>
              Poți șterge sau bloca cookie-urile din setările browserului. Dacă blochezi cookie-ul de sesiune, nu vei
              putea rămâne autentificat în aplicație; site-ul public și semnarea documentelor funcționează în continuare.
            </p>
          ),
        },
        {
          id: "modificari",
          title: "Modificări",
          body: (
            <p>
              Dacă vom adăuga vreodată cookie-uri care nu sunt strict necesare (de exemplu, pentru statistici), îți vom
              cere mai întâi acordul și vom actualiza această pagină. Întrebări:{" "}
              <a href={`mailto:${company.privacyEmail}`}>{company.privacyEmail}</a>.
            </p>
          ),
        },
      ]}
    />
  );
}
