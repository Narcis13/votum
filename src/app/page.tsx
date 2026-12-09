import Link from "next/link";
import { Logo } from "@/components/brand";

export default function Home() {
  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 paper-grid opacity-60" />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 md:px-8">
        <Logo />
        <nav className="hidden items-center gap-7 text-sm text-ink-soft md:flex">
          <a href="#cum" className="hover:text-ink">
            Cum funcționează
          </a>
          <Link href="/docs/ghid-semnare" className="hover:text-ink">
            Ghid semnare
          </Link>
          <Link href="/docs" className="hover:text-ink">
            Docs
          </Link>
          <Link href="/docs/api" className="hover:text-ink">
            API
          </Link>
          <Link href="/login" className="hover:text-ink">
            Intră în cont
          </Link>
        </nav>
        <Link
          href="/signup"
          className="btn-primary focus-ring px-4 py-2.5 text-sm"
        >
          Începe gratuit
        </Link>
      </header>

      <main className="relative z-10">
        <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-10 md:grid-cols-[1.1fr_0.9fr] md:px-8 md:pt-16">
          <div>
            <p className="rise inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1 text-xs font-medium text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-ok" />
              SES · eIDAS · Legea 214/2024 · Agent-ready
            </p>
            <h1 className="rise rise-delay-1 font-display mt-6 max-w-xl text-5xl leading-[1.05] tracking-tight text-ink md:text-6xl">
              Semnează.{" "}
              <em className="not-italic text-accent">Gata.</em>
            </h1>
            <p className="rise rise-delay-2 mt-5 max-w-lg text-lg leading-relaxed text-muted">
              Votum este semnătura electronică simplă fără fricțiune — pentru
              oameni și pentru agenți AI. Încarci, trimiți un link, semnezi
              din browser. Documentul iese cu jurnal de audit și sigiliu
              criptografic.
            </p>
            <div className="rise rise-delay-3 mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/signup"
                className="btn-primary focus-ring px-6 py-3.5 text-base"
              >
                Semnează primul PDF
              </Link>
              <Link
                href="/docs/api"
                className="btn-ghost focus-ring px-6 py-3.5 text-base"
              >
                Deschide API-ul
              </Link>
            </div>
            <p className="mt-5 text-sm text-muted">
              Demo: <code className="rounded bg-white/80 px-1.5 py-0.5 text-ink">demo@votum.app</code>{" "}
              / <code className="rounded bg-white/80 px-1.5 py-0.5 text-ink">demo1234</code>
            </p>
          </div>

          <div className="rise rise-delay-2 relative">
            <div className="surface relative overflow-hidden rounded-[28px] p-5 shadow-[0_30px_80px_rgba(11,18,32,0.12)]">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.14em] text-muted">
                    Cerere live
                  </p>
                  <p className="font-display text-xl text-ink">
                    Contract prestări
                  </p>
                </div>
                <span className="stamp">Sealed</span>
              </div>
              <div className="rounded-2xl bg-[#f7f8fb] p-4">
                <div className="mb-3 h-2 w-2/3 rounded bg-mist" />
                <div className="mb-2 h-2 w-full rounded bg-mist/80" />
                <div className="mb-2 h-2 w-5/6 rounded bg-mist/70" />
                <div className="mb-6 h-2 w-4/5 rounded bg-mist/60" />
                <div className="flex items-end justify-between gap-4">
                  <div className="w-40 rounded-xl border border-dashed border-accent/40 bg-white p-3">
                    <p className="font-display text-lg italic text-ink">
                      M. Popescu
                    </p>
                    <p className="mt-1 text-[11px] text-muted">
                      SES · 08.12.2026 12:41
                    </p>
                  </div>
                  <div className="text-right text-xs text-muted">
                    <p>hash</p>
                    <p className="font-mono text-[11px] text-ink-soft">
                      a3f9…c21e
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                {[
                  ["< 30s", "timp mediu"],
                  ["0", "conturi pentru semnatari"],
                  ["API", "pentru agenți"],
                ].map(([k, v]) => (
                  <div
                    key={v}
                    className="rounded-xl border border-line/70 bg-white/70 px-2 py-3"
                  >
                    <p className="font-display text-lg text-ink">{k}</p>
                    <p className="text-muted">{v}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="cum" className="mx-auto max-w-6xl px-5 py-16 md:px-8">
          <h2 className="font-display text-3xl tracking-tight md:text-4xl">
            Trei mișcări. Zero hârtie.
          </h2>
          <p className="mt-3 max-w-2xl text-muted">
            Fluxul e gândit ca o conversație scurtă — la fel de ușor de
            orchestrat din UI sau dintr-un agent.
          </p>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              {
                n: "01",
                t: "Încarci PDF-ul",
                d: "Plasezi câmpurile de semnătură. Adaugi semnatarii. Gata de trimis.",
              },
              {
                n: "02",
                t: "Ei semnează din link",
                d: "Fără cont, fără instalare. Desen pe ecran sau nume tastat + consimțământ explicit.",
              },
              {
                n: "03",
                t: "Primești PDF-ul sigilat",
                d: "Jurnal de audit înlănțuit, hash SHA-256, certificat de semnare atașat.",
              },
            ].map((step) => (
              <article
                key={step.n}
                className="surface rounded-3xl p-6 transition duration-300 hover:-translate-y-0.5"
              >
                <p className="font-mono text-xs text-accent">{step.n}</p>
                <h3 className="mt-3 font-display text-2xl">{step.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {step.d}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section id="lege" className="mx-auto max-w-6xl px-5 py-16 md:px-8">
          <div className="surface overflow-hidden rounded-[32px]">
            <div className="grid md:grid-cols-2">
              <div className="ink-sheen p-8 text-white md:p-10">
                <p className="text-xs uppercase tracking-[0.16em] text-white/60">
                  Cadru legal
                </p>
                <h2 className="font-display mt-3 text-3xl leading-tight">
                  Semnătură electronică simplă, cu dovezi solide.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-white/75">
                  Conform Regulamentului (UE) 910/2014 (eIDAS) și Legii nr.
                  214/2024, semnătura electronică simplă produce efecte juridice
                  și poate fi folosită ca mijloc de probă. Valoarea echivalentă
                  semnăturii olografe depinde de context (valoare mică,
                  recunoaștere, acord între profesioniști).
                </p>
              </div>
              <div className="space-y-5 bg-white p-8 md:p-10">
                {[
                  [
                    "eIDAS art. 3 pct. 10 / art. 25",
                    "Definiție SES + interdicția de a refuza efectul doar pentru că e electronică.",
                  ],
                  [
                    "Legea 214/2024 art. 2, 3, 4",
                    "SES definită intern; efecte; când are forța semnăturii olografe.",
                  ],
                  [
                    "Dovezi Votum",
                    "Consimțământ, IP, user-agent, timestamp, hash document, lanț de audit.",
                  ],
                ].map(([t, d]) => (
                  <div key={t}>
                    <h3 className="text-sm font-semibold text-ink">{t}</h3>
                    <p className="mt-1 text-sm text-muted">{d}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16 md:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <h2 className="font-display text-3xl md:text-4xl">
                Construit pentru era agenților.
              </h2>
              <p className="mt-3 max-w-xl text-muted">
                Cheie API, OpenAPI, agent card, răspunsuri structurate, webhook-uri.
                Un agent poate crea cererea, returna `signUrl` și aștepta
                `envelope.completed`.
              </p>
            </div>
            <Link
              href="/docs/api"
              className="btn-ghost focus-ring px-5 py-3 text-sm"
            >
              Citește contractul API
            </Link>
          </div>
          <pre className="surface mt-8 overflow-x-auto rounded-3xl p-5 text-sm leading-relaxed text-ink-soft">
{`curl -X POST http://localhost:3000/api/v1/envelopes \\
  -H "Authorization: Bearer votum_live_demo_key_for_agents_000000000001" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "NDA Acme",
    "fileBase64": "<pdf>",
    "fileName": "nda.pdf",
    "signers": [{ "name": "Ana", "email": "ana@acme.ro" }],
    "send": true
  }'`}
          </pre>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-24 pt-8 md:px-8">
          <div className="relative overflow-hidden rounded-[32px] ink-sheen px-8 py-12 text-white md:px-12">
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-accent/30 blur-3xl" />
            <h2 className="font-display relative text-4xl">
              Primul document, acum.
            </h2>
            <p className="relative mt-3 max-w-lg text-white/70">
              Cont demo gata. Semnatarii nu au nevoie de cont. API-ul e
              disponibil din prima secundă.
            </p>
            <div className="relative mt-8 flex flex-wrap gap-3">
              <Link
                href="/login"
                className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-ink transition hover:bg-mist"
              >
                Intră în demo
              </Link>
              <Link
                href="/signup"
                className="rounded-full border border-white/25 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Creează cont
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-line/70 bg-white/40">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-muted md:flex-row md:items-center md:justify-between md:px-8">
          <Logo />
          <p>Votum · semnătură electronică simplă pentru România și UE</p>
        </div>
      </footer>
    </div>
  );
}
