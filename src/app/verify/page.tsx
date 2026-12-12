import Link from "next/link";
import { CodeBlock } from "@/components/marketing/code";
import { pageMetadata } from "@/components/marketing/seo";
import { Eyebrow } from "@/components/marketing/ui";
import { VerifyClient } from "@/components/verify/verify-client";
import { getSealIdentity } from "@/lib/pades/keystore";

export const metadata = pageMetadata({
  path: "/verify",
  title: "Verifică un document semnat",
  description:
    "Verifică gratuit un PDF semnat cu DeAcord: sigiliul PAdES, semnatarii, hash-urile și jurnalul de audit. Verificarea rulează în browser; fișierul nu se încarcă nicăieri.",
});

export const dynamic = "force-dynamic";

const CHECKS = [
  "documentul nu a fost modificat după sigilare",
  "sigiliul e valid și acoperă tot fișierul",
  "certificatul de sigiliu duce la ancora de încredere DeAcord",
  "jurnalul de audit e complet și nealterat",
  "opțional: originalul tău e cel trimis la semnat",
];

export default function VerifyPage() {
  const { trustAnchorsPem, mode } = getSealIdentity();
  return (
    <div className="mk-container pb-24 pt-14 md:pt-20">
      <Eyebrow>Verificare</Eyebrow>
      <h1 className="mk-h1 mt-5 max-w-[860px]">Verifică un document semnat.</h1>
      <p className="mk-lead mt-6">
        Trage aici un PDF semnat cu DeAcord. Verificarea rulează în browserul tău: fișierul nu se trimite nicăieri, iar
        după ce pagina s-a încărcat merge și fără internet. Fără cont.
      </p>

      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-16">
        <VerifyClient trustAnchorsPem={trustAnchorsPem} />

        <aside className="space-y-10 text-[14px]">
          <section>
            <h2 className="eyebrow">Ce verificăm</h2>
            <ul className="mk-checks mt-4 text-muted">
              {CHECKS.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="eyebrow">Fără această pagină</h2>
            <p className="mt-4 leading-relaxed text-muted">
              Deschide PDF-ul în <span className="text-text">Adobe Acrobat Reader</span> și uită-te în panoul Semnături.
              Pentru verificare automată, din linia de comandă:
            </p>
            <div className="mt-4">
              <CodeBlock
                title="Terminal"
                meta="bash"
                lang="bash"
                code={`# sigiliul, cu Poppler
pdfsig contract-semnat.pdf`}
              />
            </div>
            <p className="mt-4 leading-relaxed text-muted">
              Ancora de încredere:{" "}
              <a href="/api/v1/trust-anchors" className="mk-link">
                deacord-root.pem
              </a>
              . Detalii în <Link href="/docs/ghid-semnare#verificare" className="mk-link">ghidul de verificare</Link>.
            </p>
          </section>
          {mode === "dev" ? (
            <p className="msg msg-info !text-[13px]">
              Mediu de dezvoltare: sigiliul folosește o autoritate de certificare locală, pe care Adobe nu o recunoaște.
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
