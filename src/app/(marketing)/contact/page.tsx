import { company, isPlaceholder } from "@/lib/company";
import { ContactForm } from "@/components/marketing/contact-form";
import { pageMetadata } from "@/components/marketing/seo";
import { ArrowLink, PageHero } from "@/components/marketing/ui";

export const metadata = pageMetadata({
  path: "/contact",
  title: "Contact",
  description: "Scrie echipei DeAcord: întrebări despre produs, oferte Enterprise, suport, date personale.",
});

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const sp = await searchParams;
  const raw = typeof sp.subiect === "string" ? sp.subiect : "general";
  const subject = ["general", "vanzari", "enterprise", "suport", "parteneriat", "juridic"].includes(raw) ? raw : "general";

  const details: Array<[string, string, string | null]> = [
    ["Email", company.email, `mailto:${company.email}`],
    ["Suport", company.supportEmail, `mailto:${company.supportEmail}`],
    ["Date personale", company.privacyEmail, `mailto:${company.privacyEmail}`],
    ["Telefon", company.phone, isPlaceholder(company.phone) ? null : `tel:${company.phone.replace(/\s/g, "")}`],
  ];

  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="Scrie-ne. Îți răspundem pe email."
        lead="Întrebări despre DeAcord, o ofertă pentru volum mare, o problemă în cont sau o cerere privind datele personale."
      />
      <section className="border-t border-line">
        <div className="mk-container grid gap-14 pb-24 pt-14 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:gap-20">
          <ContactForm defaultSubject={subject} fallbackEmail={company.email} />
          <aside className="space-y-8">
            <dl className="divide-y divide-line border-y border-line text-[15px]">
              {details.map(([k, v, href]) => (
                <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3.5">
                  <dt className="text-muted">{k}</dt>
                  <dd>
                    {href ? (
                      <a href={href} className="mk-link">
                        {v}
                      </a>
                    ) : (
                      <span className="text-faint">{v}</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="text-[14px] leading-relaxed text-muted">
              <p className="font-semibold text-text">{company.legalName}</p>
              <p>CUI {company.cui}</p>
              <p>{company.regCom}</p>
              <p>{company.address}</p>
              <p>
                {company.city}, {company.country}
              </p>
            </div>
            <div className="space-y-2">
              <p>
                <ArrowLink href="/intrebari-frecvente">Întrebări frecvente</ArrowLink>
              </p>
              <p>
                <ArrowLink href="/docs">Documentație</ArrowLink>
              </p>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
