import Link from "next/link";
import {
  SNIPPET_CREATE_FROM_PDF,
  SNIPPET_CREATE_RESPONSE,
  SNIPPET_WEBHOOK_PAYLOAD,
  SNIPPET_WEBHOOK_VERIFY,
} from "@/components/marketing/api-snippets";
import { CostCalculator } from "@/components/marketing/calculator";
import { CodeBlock } from "@/components/marketing/code";
import { FaqList } from "@/components/marketing/faq";
import { HOME_FAQ } from "@/components/marketing/faq-data";
import { FEATURE_GRID, minPlanName, planLabel } from "@/components/marketing/features";
import { DashboardMock } from "@/components/marketing/mockups/dashboard";
import { HeroStage } from "@/components/marketing/mockups/hero-stage";
import { EmailMessage, SmsMessage, WhatsappMessage } from "@/components/marketing/mockups/messages";
import { OtpBoxes, Phone, PhoneReviewScreen, PhoneSignScreen } from "@/components/marketing/mockups/phone";
import { AuditTrail, VerifyReport } from "@/components/marketing/mockups/proof";
import { Signature } from "@/components/marketing/mockups/signature";
import { DoneMock, SendMock, UploadMock } from "@/components/marketing/mockups/steps";
import { PlanCards } from "@/components/marketing/plan-cards";
import { API_OVERAGE_RON, fmt, PLANS, TRIAL_DAYS } from "@/components/marketing/pricing-data";
import { organizationJsonLd, pageMetadata, softwareJsonLd } from "@/components/marketing/seo";
import { Tabs } from "@/components/marketing/tabs";
import { ArrowLink, Eyebrow, JsonLd, SectionHeader } from "@/components/marketing/ui";

export const metadata = pageMetadata({
  path: "/",
  title: "DeAcord — Semnătură electronică pentru firmele din România",
  absoluteTitle: true,
  description:
    "Trimiți documente la semnat pe email, SMS sau WhatsApp și le primești semnate și sigilate PAdES, cu jurnal de audit verificabil offline. Semnătură simplă și avansată cu OTP, conform eIDAS și Legii 214/2024.",
});

const STEPS = [
  {
    n: "1",
    title: "Încarci documentul",
    body: "PDF, imagine, Word sau Excel. Tragi câmpurile unde trebuie: semnătură, dată, nume, bifă, ștampilă. Fiecare semnatar vede doar câmpurile lui.",
    mock: <UploadMock />,
  },
  {
    n: "2",
    title: "Trimiți pe canalul potrivit",
    body: "Email, SMS sau WhatsApp, separat pentru fiecare semnatar. Alegi ordinea, pui pe cineva în copie, setezi termen și mementouri.",
    mock: <SendMock />,
  },
  {
    n: "3",
    title: "Primești semnat și sigilat",
    body: "Când semnează ultimul, documentul e sigilat PAdES și trimis tuturor, cu certificatul de audit pe ultima pagină.",
    mock: <DoneMock />,
  },
];

export default function HomePage() {
  const pro = PLANS.pro;
  return (
    <>
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={softwareJsonLd()} />

      {/* ------------------------------------------------------------ HERO */}
      <section className="mk-container pb-16 pt-12 md:pb-24 md:pt-20" aria-labelledby="hero-title">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-end lg:gap-14">
          <div>
            <Eyebrow>{"Semnătură electronică · eIDAS · Legea\u00a0214/2024"}</Eyebrow>
            <h1 id="hero-title" className="mk-display mt-6">
              <span className="text-muted">De acord.</span>
              <br />
              Semnat.
            </h1>
          </div>
          <div className="lg:pb-2">
            <p className="mk-lead !text-[clamp(18px,1.5vw,21px)]">
              Trimiți contractul pe email, SMS sau WhatsApp. Celălalt îl semnează de pe telefon, fără cont și fără
              aplicație. Tu primești PDF-ul sigilat, cu toate dovezile în el.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="btn btn-primary mk-btn">
                Încearcă gratuit {TRIAL_DAYS} zile
              </Link>
              <Link href="#cum-functioneaza" className="btn mk-btn">
                Vezi cum funcționează
              </Link>
            </div>
            <p className="mt-5 text-[13px] text-muted">
              Fără card <span className="px-1 text-faint">·</span> semnatarii nu au nevoie de cont{" "}
              <span className="px-1 text-faint">·</span> conform eIDAS și Legii 214/2024
            </p>
          </div>
        </div>
        <div className="mt-12 md:mt-16">
          <HeroStage />
        </div>
      </section>

      {/* ------------------------------------------------- CUM FUNCȚIONEAZĂ */}
      <section id="cum-functioneaza" className="mk-section mk-anchor" aria-labelledby="cum-title">
        <div className="mk-container">
          <SectionHeader
            id="cum-title"
            index="01"
            eyebrow="Cum funcționează"
            title="De la PDF la document sigilat, în trei pași."
            lead="Fără imprimantă, fără scaner, fără curier. Și fără să suni ca să întrebi dacă a ajuns emailul."
          />
          <ol className="mk-hairgrid mt-12 md:mt-16 lg:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="flex flex-col p-5 sm:p-7">
                <p className="num grid h-8 w-8 place-items-center rounded-full border border-line-strong text-[14px] font-semibold">
                  <span className="sr-only">Pasul </span>
                  {s.n}
                </p>
                <h3 className="mk-h3 mt-5">{s.title}</h3>
                <p className="mk-body mt-2 text-[15px]">{s.body}</p>
                <div className="mt-7 flex-1">{s.mock}</div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------ CANALE */}
      <section className="mk-section" aria-labelledby="canale-title">
        <div className="mk-container grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
          <div>
            <SectionHeader
              id="canale-title"
              index="02"
              eyebrow="Canale și semnatari"
              title="Ajunge acolo unde omul chiar citește."
              lead="Un link personal pe email, SMS sau WhatsApp. Semnatarul îl deschide pe telefon, citește documentul și semnează. Fără cont, fără aplicație, fără parolă."
            />
            <Tabs
              label="Exemple de mesaje"
              className="mt-10"
              items={[
                { id: "whatsapp", label: "WhatsApp", content: <WhatsappMessage /> },
                { id: "sms", label: "SMS", content: <SmsMessage /> },
                { id: "email", label: "Email", content: <EmailMessage /> },
              ]}
            />
            <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-[14px]">
              {[
                ["3 moduri de a semna", "desen, text sau imagine a semnăturii"],
                ["Orice ecran", "telefon, tabletă sau calculator"],
                ["Doar câmpurile lui", "fiecare semnatar vede ce are de completat"],
                ["Refuz cu motiv", "afli imediat de ce și poți corecta"],
              ].map(([k, v]) => (
                <div key={k} className="bg-bg p-4">
                  <dt className="font-semibold">{k}</dt>
                  <dd className="mt-0.5 text-[13px] text-muted">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex items-start justify-center gap-5 lg:pt-16" aria-hidden>
            <Phone className="hidden w-[236px] sm:block lg:mt-14">
              <PhoneReviewScreen />
            </Phone>
            <Phone className="w-[260px] sm:w-[236px]">
              <PhoneSignScreen />
            </Phone>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------- NIVELURI SEMNĂTURĂ */}
      <section className="mk-section" aria-labelledby="niveluri-title">
        <div className="mk-container">
          <SectionHeader
            id="niveluri-title"
            index="03"
            eyebrow="Două niveluri de semnătură"
            title="Alegi cât de sigur trebuie să fie, document cu document."
            lead="Pentru o ofertă ajunge semnătura simplă. Pentru un contract cu miză mai mare, ceri și un cod de confirmare pe telefonul semnatarului."
          />
          <div className="mk-hairgrid mt-12 md:mt-16 lg:grid-cols-2">
            <article className="flex flex-col p-6 sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <h3 className="mk-h3">Semnătură electronică simplă</h3>
                <span className="badge">Toate planurile</span>
              </div>
              <p className="mk-body mt-3">
                Semnatarul deschide linkul personal, confirmă că e de acord și semnează. Rămân în dovezi momentul,
                IP-ul, dispozitivul și acordul exprimat.
              </p>
              <div className="mk-ui mt-7 rounded-lg border border-line bg-bg p-4" aria-hidden>
                <div className="flex gap-1.5">
                  {["Desenează", "Scrie", "Încarcă"].map((t, i) => (
                    <span key={t} className={`chip !cursor-default ${i === 1 ? "chip-active" : ""}`}>
                      {t}
                    </span>
                  ))}
                </div>
                <div className="mk-paper mt-3 flex h-[84px] items-end px-4 pb-3">
                  <span className="w-full border-b border-dashed border-[#c9ced8] pb-1 text-[30px] italic leading-none tracking-[-0.01em] text-paper-ink [font-family:Georgia,'Times_New_Roman',serif]">
                    Mihai Popescu
                  </span>
                </div>
              </div>
              <p className="eyebrow mt-7">Potrivită pentru</p>
              <ul className="mk-checks mt-3 text-[15px] text-muted">
                <li>oferte, comenzi și confirmări</li>
                <li>contracte comerciale curente, acte adiționale</li>
                <li>consimțăminte GDPR, documente interne, procese-verbale</li>
              </ul>
            </article>
            <article className="flex flex-col p-6 sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <h3 className="mk-h3">Semnătură avansată cu OTP</h3>
                <span className="badge badge-accent">{minPlanName("advancedSignature")}</span>
              </div>
              <p className="mk-body mt-3">
                Înainte să semneze, semnatarul confirmă un cod unic primit prin SMS, WhatsApp sau email. Codul verificat
                e legat de semnătură în dovezi și în certificatul de audit.
              </p>
              <div className="mk-ui mt-7 rounded-lg border border-line bg-bg p-4" aria-hidden>
                <p className="t-xs text-muted">
                  Cod trimis prin SMS la <span className="num text-text">+40 7•• ••• 482</span>
                </p>
                <OtpBoxes className="mt-3 max-w-[340px]" />
                <p className="num t-xs mt-3 text-faint">
                  Retrimite în <span className="text-text">0:42</span> · expiră în 10 minute
                </p>
              </div>
              <p className="eyebrow mt-7">Potrivită pentru</p>
              <ul className="mk-checks mt-3 text-[15px] text-muted">
                <li>contracte cu valoare mare sau pe termen lung</li>
                <li>documente semnate de persoane pe care nu le-ai întâlnit</li>
                <li>situații în care vrei o dovadă mai solidă a identității</li>
              </ul>
            </article>
          </div>
          <p className="mt-6 max-w-[72ch] text-[14px] text-muted">
            Niciuna nu este semnătură calificată (QES). Pentru actele care cer formă notarială sau semnătură calificată,
            DeAcord nu e instrumentul potrivit. <ArrowLink href="/securitate">Cum alegi</ArrowLink>
          </p>
        </div>
      </section>

      {/* ---------------------------------------------------------- DOVADA */}
      <section className="mk-section" aria-labelledby="dovada-title">
        <div className="mk-container">
          <SectionHeader
            id="dovada-title"
            index="04"
            eyebrow="Dovadă și verificare"
            title="Dovada stă în PDF, nu doar în contul tău."
            lead="Fiecare document finalizat e sigilat PAdES și poartă certificatul de audit și jurnalul complet al semnării. Oricine îl poate verifica, chiar fără internet: în Adobe Acrobat Reader sau pe pagina noastră de verificare."
            aside={<ArrowLink href="/verify">Verifică un PDF acum</ArrowLink>}
          />
          <div className="mt-12 grid gap-6 md:mt-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <AuditTrail />
            <VerifyReport />
          </div>
          <dl className="mt-10 grid gap-8 sm:grid-cols-3">
            {[
              ["SHA-256", "Amprenta fiecărui document, la trimitere și după sigilare. Un singur bit schimbat dă alt hash."],
              ["Jurnal înlănțuit", "Fiecare eveniment include hash-ul celui dinainte. Un rând modificat rupe lanțul."],
              ["Fără încărcare", "Pagina de verificare rulează în browser. Fișierul nu pleacă de pe dispozitivul tău."],
            ].map(([k, v]) => (
              <div key={k} className="border-t border-line pt-4">
                <dt className="font-semibold">{k}</dt>
                <dd className="mt-1 text-[14px] text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------------------------------------------------------- ECHIPE */}
      <section className="mk-section" aria-labelledby="echipe-title">
        <div className="mk-container">
          <SectionHeader
            id="echipe-title"
            index="05"
            eyebrow="Pentru echipe"
            title={"Toată firma, pe\u00a0aceleași documente."}
            lead="Vezi dintr-o privire ce e semnat, ce așteaptă și pe cine. Restul îl face aplicația: mementouri, ordine, expirare."
            aside={<ArrowLink href="/functionalitati">Toate funcționalitățile</ArrowLink>}
          />
          <div className="mt-12 md:mt-16">
            <DashboardMock />
          </div>
          <ul className="mk-hairgrid mt-6 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURE_GRID.map((f) => {
              const tag = planLabel(f.plan);
              return (
                <li key={f.title}>
                  <Link href={f.href} className="block h-full p-5 transition-colors hover:bg-elev">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="mk-h4">{f.title}</h3>
                      {tag ? <span className="badge badge-accent shrink-0">{tag}</span> : null}
                    </div>
                    <p className="mt-2 text-[14px] leading-relaxed text-muted">{f.body}</p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------- API */}
      <section className="mk-section" aria-labelledby="api-title">
        <div className="mk-container grid gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
          <div>
            <SectionHeader
              id="api-title"
              index="06"
              eyebrow="API și webhooks"
              title="Semnături trimise direct din aplicația ta."
              lead="Creezi plicuri din PDF-uri sau din șabloane, deschizi semnarea în pagina ta și afli rezultatul printr-un webhook semnat. Același API îl folosește și interfața noastră."
            />
            <ul className="mk-checks mt-8 text-[15px] text-muted">
              <li>chei de test, cu plicuri nefacturate</li>
              <li>specificație OpenAPI și ghid pentru agenți AI</li>
              <li>webhooks semnate HMAC-SHA256, cu reîncercări</li>
              <li>
                {fmt(pro.limits.apiSendsIncluded)} trimiteri incluse în {pro.name}, apoi {fmt(API_OVERAGE_RON)} lei per
                trimitere
              </li>
            </ul>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3">
              <ArrowLink href="/api-semnatura-electronica">Ghidul pentru dezvoltatori</ArrowLink>
              <ArrowLink href="/docs/api">Referința API</ArrowLink>
            </div>
          </div>
          <Tabs
            label="Exemple de cod"
            className="min-w-0"
            items={[
              { id: "cerere", label: "Cerere", content: <CodeBlock title="POST /api/v1/envelopes" meta="bash" lang="bash" code={SNIPPET_CREATE_FROM_PDF} /> },
              { id: "raspuns", label: "Răspuns", content: <CodeBlock title="201 Created" meta="json" lang="json" code={SNIPPET_CREATE_RESPONSE} /> },
              { id: "webhook", label: "Webhook", content: <CodeBlock title="envelope.completed" meta="http" lang="json" code={SNIPPET_WEBHOOK_PAYLOAD} /> },
              { id: "verificare", label: "Verificare", content: <CodeBlock title="verify-webhook.js" meta="node" lang="js" code={SNIPPET_WEBHOOK_VERIFY} /> },
            ]}
          />
        </div>
      </section>

      {/* ------------------------------------------------------ CALCULATOR */}
      <section className="mk-section" aria-labelledby="calc-title">
        <div className="mk-container">
          <SectionHeader
            id="calc-title"
            index="07"
            eyebrow="Calculator"
            title="Cât te costă, de fapt, semnatul pe hârtie."
            lead="Pune volumul tău. Ipotezele sunt la vedere și le poți schimba. Prețul DeAcord vine din lista de prețuri curentă."
          />
          <div className="mt-12 md:mt-16">
            <CostCalculator />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- PREȚURI */}
      <section className="mk-section" aria-labelledby="preturi-title">
        <div className="mk-container">
          <SectionHeader
            id="preturi-title"
            index="08"
            eyebrow="Prețuri"
            title="Plătești pentru cine trimite. Semnatarii nu plătesc."
            lead={`Prețuri per utilizator pe lună, la plata anuală, fără TVA. ${TRIAL_DAYS} zile de ${pro.name} gratuit, fără card.`}
            aside={<ArrowLink href="/preturi">Compară toate planurile</ArrowLink>}
          />
          <div className="mt-12 md:mt-16">
            <PlanCards billing="yearly" compact />
          </div>
        </div>
      </section>

      {/* --------------------------------------------------- CÂND E POTRIVIT */}
      <section className="mk-section" aria-labelledby="potrivit-title">
        <div className="mk-container">
          <SectionHeader
            id="potrivit-title"
            index="09"
            eyebrow="Valoare juridică"
            title="Spus pe față: când e potrivit și când nu."
            lead="Semnătura electronică produce efecte juridice și poate fi folosită ca probă (eIDAS, art. 25; Legea 214/2024). Nu înlocuiește însă orice formă cerută de lege."
          />
          <div className="mk-hairgrid mt-12 md:mt-16 md:grid-cols-2">
            <div className="p-6 sm:p-8">
              <h3 className="mk-h3">Potrivit pentru</h3>
              <ul className="mk-checks mt-5 text-[15px] text-muted">
                <li>contracte comerciale, de prestări servicii și acte adiționale</li>
                <li>oferte, comenzi, confirmări de livrare</li>
                <li>acorduri de confidențialitate (NDA)</li>
                <li>consimțăminte și informări GDPR</li>
                <li>documente interne de HR: regulamente, fișe de post, informări</li>
                <li>procese-verbale de predare-primire</li>
              </ul>
            </div>
            <div className="p-6 sm:p-8">
              <h3 className="mk-h3">Nu e potrivit pentru</h3>
              <ul className="mk-checks no mt-5 text-[15px] text-muted">
                <li>acte care cer formă autentică, la notar: vânzarea unei locuințe sau a unui teren, ipoteci, donații</li>
                <li>documente pentru care legea sau instituția cere semnătură electronică calificată</li>
                <li>depuneri la autorități care acceptă doar semnătură calificată</li>
              </ul>
              <p className="mt-6 text-[14px] text-muted">
                Nu ești sigur? Întreabă destinatarul ce semnătură acceptă. Pentru cazuri concrete, cere sfatul unui jurist.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------------- FAQ */}
      <section className="mk-section" aria-labelledby="faq-title">
        <div className="mk-container grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <Eyebrow index="10">Întrebări frecvente</Eyebrow>
            <h2 id="faq-title" className="mk-h2 mt-5">
              Întrebări pe care ni le pune toată lumea.
            </h2>
            <p className="mt-6">
              <ArrowLink href="/intrebari-frecvente">Toate întrebările</ArrowLink>
            </p>
          </div>
          <FaqList items={HOME_FAQ} />
        </div>
      </section>

      {/* ------------------------------------------------------- CTA FINAL */}
      <section className="mk-section" aria-labelledby="cta-title">
        <div className="mk-container grid items-end gap-10 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h2 id="cta-title" className="mk-display !text-[clamp(40px,6vw,80px)]">
              Trimite primul document azi.
            </h2>
            <p className="mk-lead mt-6">
              {TRIAL_DAYS} zile de {pro.name}, fără card. Semnatarii tăi nu au nevoie de nimic în afară de un telefon.
            </p>
          </div>
          <div className="flex flex-col gap-4">
            <div className="hidden h-[64px] w-[220px] self-end text-text lg:block" aria-hidden>
              <Signature who="ana" strokeWidth={1.6} className="h-full w-full" />
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/signup" className="btn btn-primary mk-btn">
                Încearcă gratuit {TRIAL_DAYS} zile
              </Link>
              <Link href="/contact" className="btn mk-btn">
                Vorbește cu noi
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
