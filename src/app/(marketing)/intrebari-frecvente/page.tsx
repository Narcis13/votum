import { FaqList } from "@/components/marketing/faq";
import { FAQ_GROUPS, faqJsonLd } from "@/components/marketing/faq-data";
import { pageMetadata } from "@/components/marketing/seo";
import { ArrowLink, JsonLd, PageHero } from "@/components/marketing/ui";

export const metadata = pageMetadata({
  path: "/intrebari-frecvente",
  title: "Întrebări frecvente",
  description:
    "Răspunsuri despre valoarea juridică a semnăturii electronice, semnarea fără cont, semnătura avansată cu OTP, prețuri, date și securitate în DeAcord.",
});

export default function FaqPage() {
  return (
    <>
      <JsonLd data={faqJsonLd(FAQ_GROUPS.flatMap((g) => g.items))} />
      <PageHero
        eyebrow="Întrebări frecvente"
        title="Răspunsuri scurte la întrebări bune."
        lead="Despre valoarea juridică, semnare, prețuri și date. Dacă nu găsești ce cauți, scrie-ne."
      >
        <nav aria-label="Categorii" className="mt-10 flex flex-wrap gap-2">
          {FAQ_GROUPS.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="chip !min-h-[34px] !px-3 !text-[13px]">
              {g.title}
            </a>
          ))}
        </nav>
      </PageHero>
      {FAQ_GROUPS.map((g) => (
        <section key={g.id} id={g.id} className="mk-section mk-section-tight mk-anchor" aria-labelledby={`${g.id}-t`}>
          <div className="mk-container grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <h2 id={`${g.id}-t`} className="mk-h2 !text-[clamp(26px,3vw,36px)]">
              {g.title}
            </h2>
            <FaqList items={g.items} />
          </div>
        </section>
      ))}
      <section className="mk-section mk-section-tight">
        <div className="mk-container flex flex-wrap items-center justify-between gap-6">
          <p className="mk-h3">Altă întrebare?</p>
          <ArrowLink href="/contact">Scrie-ne</ArrowLink>
        </div>
      </section>
    </>
  );
}
