import Link from "next/link";
import { pageMetadata } from "@/components/marketing/seo";
import { Eyebrow } from "@/components/marketing/ui";

export const metadata = pageMetadata({
  path: "/docs",
  title: "Documentație",
  description:
    "Documentația DeAcord: ghidul procesului de semnare, dovezile și verificarea lor, referința API REST, webhooks și resurse pentru agenți AI.",
});

const CARDS = [
  {
    href: "/docs/ghid-semnare",
    eyebrow: "Ghid",
    title: "Procesul de semnare",
    body: "De la încărcarea documentului la PDF-ul sigilat: ce vede semnatarul, ce dovezi se strâng și cum le verifici.",
  },
  {
    href: "/docs/api",
    eyebrow: "Referință",
    title: "API REST",
    body: "Autentificare, plicuri, șabloane, trimitere în masă, webhooks și verificare. Exemple curl gata de rulat.",
  },
  {
    href: "/verify",
    eyebrow: "Instrument",
    title: "Verifică un PDF semnat",
    body: "Sigiliu, dovezi și jurnal de audit, verificate în browser. Fișierul nu pleacă de pe dispozitivul tău.",
  },
];

const RESOURCES: Array<[string, string]> = [
  ["/api/v1/openapi.json", "Specificația OpenAPI 3.1"],
  ["/.well-known/agent.json", "Descrierea serviciului pentru agenți AI"],
  ["/llms.txt", "Rezumat pentru modele de limbaj"],
  ["/api/v1/trust-anchors", "Certificatul rădăcină pentru verificare offline (PEM)"],
];

export default function DocsHubPage() {
  return (
    <>
      <Eyebrow>Documentație</Eyebrow>
      <h1 className="mk-h1 mt-5 max-w-[760px]">Tot ce trebuie să știi ca să trimiți, semnezi și verifici.</h1>
      <p className="mk-lead mt-6">
        Pentru cei care trimit documente, pentru cei care le verifică și pentru dezvoltatorii care integrează DeAcord.
      </p>

      <ul className="mk-hairgrid mt-12 md:grid-cols-3">
        {CARDS.map((c) => (
          <li key={c.href} className="flex">
            <Link href={c.href} className="group flex w-full flex-col p-6 transition-colors hover:bg-elev">
              <span className="eyebrow">{c.eyebrow}</span>
              <span className="mt-4 text-[20px] font-bold tracking-[-0.015em] text-text">{c.title}</span>
              <span className="mt-2 text-[15px] leading-relaxed text-muted">{c.body}</span>
              <span aria-hidden className="mt-6 text-accent transition-transform group-hover:translate-x-0.5">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <section className="mt-16" aria-labelledby="pasi">
        <h2 id="pasi" className="mk-h3">
          Primii pași
        </h2>
        <ol className="mt-5 grid gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-2">
          {[
            ["Creează un cont", "Gratuit, fără card. Primești și o perioadă de probă pentru planurile plătite."],
            ["Încarcă un document", "PDF, Word sau imagine. Adaugi semnatarii și plasezi câmpurile pe pagină."],
            ["Trimite", "Pe email, SMS sau WhatsApp. Vezi în timp real cine a deschis și cine a semnat."],
            ["Descarcă PDF-ul sigilat", "Cu certificatul de audit și dovezile atașate, verificabil oricând."],
          ].map(([t, d], i) => (
            <li key={t} className="grid grid-cols-[28px_minmax(0,1fr)] gap-3 bg-bg p-5">
              <span className="num grid h-7 w-7 place-items-center rounded-full border border-line-strong text-[13px] font-semibold">
                {i + 1}
              </span>
              <span>
                <span className="block font-semibold text-text">{t}</span>
                <span className="mt-1 block text-[14px] text-muted">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-16" aria-labelledby="resurse">
        <h2 id="resurse" className="mk-h3">
          Resurse pentru dezvoltatori
        </h2>
        <ul className="mt-5 divide-y divide-line border-y border-line">
          {RESOURCES.map(([href, label]) => (
            <li key={href}>
              <a href={href} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3.5 transition-colors hover:text-text">
                <code className="!bg-transparent !p-0 text-[14px] text-accent">{href}</code>
                <span className="text-[14px] text-muted">{label}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
