import Link from "next/link";
import { CompareTable } from "@/components/marketing/compare-table";
import { FaqList } from "@/components/marketing/faq";
import type { Faq } from "@/components/marketing/faq-data";
import { API_OVERAGE_RON, fmt, maxYearlySavingsPct, PLANS, TRIAL_DAYS } from "@/components/marketing/pricing-data";
import { PricingSwitch } from "@/components/marketing/pricing-switch";
import { pageMetadata } from "@/components/marketing/seo";
import { ArrowLink, Eyebrow, PageHero } from "@/components/marketing/ui";

export const metadata = pageMetadata({
  path: "/preturi",
  title: "Prețuri",
  description: `Planuri DeAcord de la 0 lei: Personal, Business, Pro și Enterprise. Plătești per expeditor, semnatarii nu plătesc. ${TRIAL_DAYS} zile de Pro gratuit, fără card. Prețuri în lei, fără TVA.`,
});

const pro = PLANS.pro;
const ent = PLANS.enterprise;

const BILLING_FAQ: Faq[] = [
  {
    q: "Ce înseamnă „utilizator”?",
    a: [
      "O persoană din firma ta care are cont DeAcord și trimite documente la semnat. Semnatarii și persoanele puse în copie nu sunt utilizatori și nu plătesc.",
    ],
  },
  {
    q: "Prețurile includ TVA?",
    a: ["Nu. Toate prețurile de pe site sunt în lei, fără TVA."],
  },
  {
    q: "Cât economisesc la plata anuală?",
    a: [
      `Până la ${maxYearlySavingsPct()}% față de plata lunară. La plata anuală se facturează 12 luni odată; prețul afișat pe card e echivalentul lunar per utilizator.`,
    ],
  },
  {
    q: "Ce primesc în perioada de probă?",
    a: [
      `Toate funcționalitățile ${pro.name} timp de ${TRIAL_DAYS} zile, inclusiv semnătura avansată cu OTP, echipele și API-ul. Nu îți cerem cardul, deci nu ești taxat automat la final.`,
    ],
  },
  {
    q: "Cum se taxează API-ul?",
    a: [
      `${pro.name} include ${fmt(pro.limits.apiSendsIncluded)} trimiteri prin API pe lună, iar ${ent.name} ${fmt(ent.limits.apiSendsIncluded)}. Peste acestea, fiecare trimitere costă ${fmt(API_OVERAGE_RON)} lei.`,
    ],
  },
  {
    q: "Am nevoie de volum mare sau de integrare dedicată.",
    a: [
      `${ent.name} pornește de la limitele ${pro.name} și adaugă branding propriu și ${fmt(ent.limits.apiSendsIncluded)} trimiteri API incluse. Spune-ne volumul și îți facem o ofertă.`,
    ],
    link: { href: "/contact?subiect=enterprise", label: "Cere o ofertă" },
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHero
        eyebrow="Prețuri"
        title={"Plătești pentru cine trimite. Semnatarii nu plătesc."}
        lead={`Începi gratuit, treci la un plan plătit când ai nevoie. ${TRIAL_DAYS} zile de ${pro.name} fără card, ca să vezi tot ce poate.`}
      />

      <section className="mk-container pb-20" aria-label="Planuri">
        <PricingSwitch />
        <div className="mt-6 grid gap-4 text-[14px] text-muted md:grid-cols-3">
          <p className="border-t border-line pt-4">
            <span className="font-semibold text-text">Probă gratuită.</span> {TRIAL_DAYS} zile de {pro.name}, fără card.
            La final alegi planul care ți se potrivește.
          </p>
          <p className="border-t border-line pt-4">
            <span className="font-semibold text-text">API.</span> {fmt(pro.limits.apiSendsIncluded)} trimiteri pe lună
            incluse în {pro.name}, {fmt(ent.limits.apiSendsIncluded)} în {ent.name}, apoi{" "}
            <span className="num text-text">{fmt(API_OVERAGE_RON)} lei</span> per trimitere.
          </p>
          <p className="border-t border-line pt-4">
            <span className="font-semibold text-text">Semnatarii nu plătesc.</span> Nici cont, nici aplicație, nici
            abonament. Doar un link.
          </p>
        </div>
      </section>

      <section className="mk-section" aria-labelledby="comparatie">
        <div className="mk-container">
          <Eyebrow>Comparație completă</Eyebrow>
          <h2 id="comparatie" className="mk-h2 mt-5">
            Ce primești în fiecare plan.
          </h2>
          <div className="mt-10">
            <CompareTable />
          </div>
          <p className="mt-6 text-[13px] text-faint">
            Toate planurile includ semnătură electronică simplă, sigiliu PAdES, certificat de audit și verificare offline.
            Niciun plan nu oferă semnătură calificată (QES).{" "}
            <Link href="/securitate" className="mk-link">
              De ce
            </Link>
          </p>
        </div>
      </section>

      <section className="mk-section" aria-labelledby="faq-facturare">
        <div className="mk-container grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <div>
            <Eyebrow>Facturare</Eyebrow>
            <h2 id="faq-facturare" className="mk-h2 mt-5">
              Întrebări despre plată.
            </h2>
            <p className="mt-6">
              <ArrowLink href="/contact">Altă întrebare? Scrie-ne</ArrowLink>
            </p>
          </div>
          <FaqList items={BILLING_FAQ} />
        </div>
      </section>
    </>
  );
}
