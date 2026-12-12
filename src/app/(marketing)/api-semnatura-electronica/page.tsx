import Link from "next/link";
import {
  AGENT_ENDPOINTS,
  SNIPPET_CREATE_FROM_TEMPLATE,
  SNIPPET_CREATE_RESPONSE,
  SNIPPET_EMBEDDED,
  SNIPPET_QUICKSTART,
  SNIPPET_WEBHOOK_PAYLOAD,
  SNIPPET_WEBHOOK_VERIFY,
  WEBHOOK_EVENT_LIST,
} from "@/components/marketing/api-snippets";
import { CodeBlock } from "@/components/marketing/code";
import { API_OVERAGE_RON, fmt, PLANS, TRIAL_DAYS } from "@/components/marketing/pricing-data";
import { pageMetadata } from "@/components/marketing/seo";
import { ArrowLink, Eyebrow, PageHero } from "@/components/marketing/ui";

export const metadata = pageMetadata({
  path: "/api-semnatura-electronica",
  title: "API de semnătură electronică",
  description:
    "API REST pentru semnătură electronică: creezi plicuri din PDF sau șabloane, semnare încorporată, webhooks semnate HMAC, chei de test, OpenAPI și suport pentru agenți AI.",
});

function Block({
  id,
  index,
  eyebrow,
  title,
  children,
  code,
}: {
  id: string;
  index: string;
  eyebrow: string;
  title: string;
  children: React.ReactNode;
  code: React.ReactNode;
}) {
  return (
    <section id={id} className="mk-section mk-anchor" aria-labelledby={`${id}-t`}>
      <div className="mk-container grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
        <div>
          <Eyebrow index={index}>{eyebrow}</Eyebrow>
          <h2 id={`${id}-t`} className="mk-h2 mt-5 !text-[clamp(28px,3.2vw,40px)]">
            {title}
          </h2>
          <div className="mk-body mt-5 space-y-4 text-[16px]">{children}</div>
        </div>
        <div className="grid min-w-0 content-start gap-4">{code}</div>
      </div>
    </section>
  );
}

export default function ApiLandingPage() {
  const pro = PLANS.pro;
  const ent = PLANS.enterprise;
  return (
    <>
      <PageHero
        eyebrow="API pentru dezvoltatori"
        title="Semnături electronice trimise din codul tău."
        lead="Un API REST simplu: trimiți un PDF sau alegi un șablon, primești linkurile de semnare și afli rezultatul printr-un webhook semnat. Interfața DeAcord folosește exact același API."
      >
        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/docs/api" className="btn btn-primary mk-btn">
            Referința API
          </Link>
          <a href="/api/v1/openapi.json" className="btn mk-btn">
            Specificația OpenAPI
          </a>
        </div>
        <dl className="mt-12 grid max-w-[880px] grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-4">
          {[
            ["REST + JSON", "erori clare, în română"],
            ["Chei de test", "plicuri nefacturate"],
            ["Webhooks", "semnate HMAC-SHA256"],
            [`${fmt(pro.limits.apiSendsIncluded)} incluse`, `în ${pro.name}, apoi ${fmt(API_OVERAGE_RON)} lei`],
          ].map(([k, v]) => (
            <div key={k} className="bg-bg p-4">
              <dt className="font-semibold">{k}</dt>
              <dd className="mt-0.5 text-[13px] text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </PageHero>

      <Block
        id="start"
        index="01"
        eyebrow="Primii pași"
        title="Primul plic, în trei minute."
        code={
          <>
            <CodeBlock title="Terminal" meta="bash" lang="bash" code={SNIPPET_QUICKSTART} />
            <CodeBlock title="201 Created" meta="json" lang="json" code={SNIPPET_CREATE_RESPONSE} />
          </>
        }
      >
        <ol className="space-y-3">
          {[
            ["Creezi o cheie de test", "în aplicație, din setările API. Cheile de test încep cu deacord_test_: plicurile nu se facturează, iar PDF-ul final poartă filigranul TEST."],
            ["Trimiți un PDF", "cu semnatarii și canalul fiecăruia. Primești înapoi plicul și linkul de semnare pentru fiecare."],
            ["Aștepți webhook-ul", "envelope.completed, apoi descarci PDF-ul sigilat."],
          ].map(([t, d], i) => (
            <li key={t} className="grid grid-cols-[28px_minmax(0,1fr)] gap-3">
              <span className="num grid h-7 w-7 place-items-center rounded-full border border-line-strong text-[13px] font-semibold text-text">
                {i + 1}
              </span>
              <span>
                <span className="font-semibold text-text">{t}</span> {d}
              </span>
            </li>
          ))}
        </ol>
      </Block>

      <Block
        id="sabloane"
        index="02"
        eyebrow="Din șabloane"
        title="Câmpurile sunt deja puse. Tu trimiți doar numele."
        code={<CodeBlock title="POST /api/v1/envelopes" meta="bash" lang="bash" code={SNIPPET_CREATE_FROM_TEMPLATE} />}
      >
        <p>
          Pregătești documentul o singură dată în aplicație, ca șablon cu roluri (Client, Beneficiar, Martor). Din API
          trimiți doar cine ocupă fiecare rol, iar DeAcord pune câmpurile la locul lor.
        </p>
        <p>Același șablon poate fi trimis în masă, dintr-o listă, câte un plic pentru fiecare persoană.</p>
      </Block>

      <Block
        id="incorporat"
        index="03"
        eyebrow="Semnare încorporată"
        title="Semnatarul nu pleacă din aplicația ta."
        code={<CodeBlock title="embedded.js" meta="js" lang="js" code={SNIPPET_EMBEDDED} />}
      >
        <p>
          Cu canalul „link”, DeAcord nu trimite niciun mesaj: primești linkul de semnare și îl deschizi direct în pagina ta, apoi semnatarul revine la adresa aleasă de tine. Potrivit pentru
          onboarding de clienți, contracte generate automat sau portaluri proprii.
        </p>
      </Block>

      <Block
        id="webhooks"
        index="04"
        eyebrow="Webhooks"
        title="Afli imediat ce se schimbă. Și poți verifica cine ți-a scris."
        code={
          <>
            <CodeBlock title="Cerere primită de serverul tău" meta="http" lang="json" code={SNIPPET_WEBHOOK_PAYLOAD} />
            <CodeBlock title="verify-webhook.js" meta="node" lang="js" code={SNIPPET_WEBHOOK_VERIFY} />
          </>
        }
      >
        <p>
          Fiecare cerere poartă antetul <code>X-DeAcord-Signature</code> cu un HMAC-SHA256 calculat cu secretul
          webhook-ului. Dacă serverul tău nu răspunde cu 2xx, reîncercăm după 1, 5, 30, 120 și 720 de minute. Folosește câmpul id pentru idempotență.
        </p>
        <ul className="divide-y divide-line border-y border-line text-[14px]">
          {WEBHOOK_EVENT_LIST.map(([e, d]) => (
            <li key={e} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
              <code className="!bg-transparent !p-0 text-text">{e}</code>
              <span className="text-muted">{d}</span>
            </li>
          ))}
        </ul>
      </Block>

      <section className="mk-section" aria-labelledby="agenti-t">
        <div className="mk-container grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <div>
            <Eyebrow index="05">Test și agenți AI</Eyebrow>
            <h2 id="agenti-t" className="mk-h2 mt-5 !text-[clamp(28px,3.2vw,40px)]">
              Gândit și pentru agenți, nu doar pentru oameni.
            </h2>
            <p className="mk-body mt-5 text-[16px]">
              Un agent AI poate descoperi singur ce face API-ul, poate crea un plic și poate aștepta rezultatul. Cheile de
              test îți permit să încerci tot fluxul fără să consumi din plan.
            </p>
          </div>
          <div className="mk-hairgrid min-w-0">
            {AGENT_ENDPOINTS.map(([path, d]) => (
              <a key={path} href={path} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 p-5 transition-colors hover:bg-elev">
                <code className="!bg-transparent !p-0 text-[14px] text-accent">{path}</code>
                <span className="text-[14px] text-muted">{d}</span>
              </a>
            ))}
            <div className="p-5 text-[14px] text-muted">
              Erori JSON de forma <code>{`{ "error": "…", "code": "…" }`}</code>, cu mesaje în română; depășirea unei
              limite de plan întoarce <code>402</code> cu <code>code: &quot;plan_limit&quot;</code>.
            </div>
          </div>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h2 className="mk-h2">API-ul e inclus în {pro.name}.</h2>
            <p className="mk-lead mt-5">
              {fmt(pro.limits.apiSendsIncluded)} trimiteri pe lună incluse în {pro.name} și{" "}
              {fmt(ent.limits.apiSendsIncluded)} în {ent.name}, apoi {fmt(API_OVERAGE_RON)} lei per trimitere, fără TVA.{" "}
              {TRIAL_DAYS} zile de probă, fără card.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/signup?plan=pro" className="btn btn-primary mk-btn">
              Încearcă {pro.name} gratuit
            </Link>
            <ArrowLink href="/docs/api">Citește referința</ArrowLink>
          </div>
        </div>
      </section>
    </>
  );
}
