import Link from "next/link";
import { DocsHeader } from "@/components/docs-nav";

export default function DocsHubPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
      <DocsHeader active="/docs" />

      <h1 className="font-display text-5xl tracking-tight">Documentație</h1>
      <p className="mt-4 text-lg text-muted">
        Tot ce ai nevoie ca să înțelegi Votum: produsul, procesul de semnare,
        verificarea dovezilor și API-ul pentru agenți.
      </p>

      <div className="mt-10 grid gap-4">
        {[
          {
            href: "/docs/ghid-semnare",
            title: "Ghidul procesului de semnare",
            body: "Ce este SES, pașii expeditor → semnatar → sigilare, și cum verifici un document semnat (UI, hash, API).",
          },
          {
            href: "/docs/api",
            title: "API REST",
            body: "Autentificare Bearer, creare envelope, audit, download. OpenAPI și agent card incluse.",
          },
        ].map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="surface block rounded-3xl p-6 transition hover:-translate-y-0.5"
          >
            <h2 className="font-display text-2xl text-ink">{card.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{card.body}</p>
          </Link>
        ))}
      </div>

      <section className="surface mt-8 rounded-3xl p-6 text-sm leading-relaxed text-ink-soft">
        <h2 className="font-display text-xl text-ink">Fișiere în repo</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          <li>
            <code>docs/README.md</code> — index
          </li>
          <li>
            <code>docs/GHID-SEMNARE.md</code> — ghid detaliat
          </li>
          <li>
            <code>docs/ARHITECTURA.md</code> — stack și module
          </li>
          <li>
            <code>docs/API.md</code> — referință API
          </li>
        </ul>
        <p className="mt-4">
          Demo: <code>demo@votum.app</code> / <code>demo1234</code>
        </p>
      </section>
    </div>
  );
}
