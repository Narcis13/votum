import type { ReactNode } from "react";
import { company } from "@/lib/company";
import { DraftNote, Eyebrow } from "./ui";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** Cadrul paginilor legale: titlu, dată, notă de draft, cuprins, secțiuni numerotate. */
export function LegalPage({
  eyebrow,
  title,
  intro,
  sections,
}: {
  eyebrow: string;
  title: string;
  intro: ReactNode;
  sections: LegalSection[];
}) {
  return (
    <>
      <header className="mk-container pb-12 pt-14 md:pb-16 md:pt-24">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mk-h1 mt-5 max-w-[860px]">{title}</h1>
        <p className="mt-5 text-[14px] text-muted">Ultima actualizare: {company.legalUpdated}</p>
        <DraftNote />
      </header>
      <div className="border-t border-line">
        <div className="mk-container grid grid-cols-[minmax(0,1fr)] gap-12 pb-24 pt-12 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-16">
          <nav aria-label="Cuprins" className="lg:sticky lg:top-24 lg:self-start">
            <p className="eyebrow">Cuprins</p>
            <ol className="mt-3 space-y-0.5 text-[14px]">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="mk-footer-link !min-h-[30px] !items-baseline gap-2">
                    <span className="num text-faint">{i + 1}.</span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <article className="mk-prose">
            <div className="text-[16px] text-text">{intro}</div>
            {sections.map((s, i) => (
              <section key={s.id} aria-labelledby={s.id} className="space-y-3.5">
                <h2 id={s.id}>
                  {i + 1}. {s.title}
                </h2>
                {s.body}
              </section>
            ))}
          </article>
        </div>
      </div>
    </>
  );
}

/** Blocul de identificare al operatorului, din company.ts. */
export function CompanyBlock() {
  return (
    <ul>
      <li>
        <strong>{company.legalName}</strong>, cu sediul în {company.address}, {company.city}, {company.country}
      </li>
      <li>
        CUI {company.cui}, înregistrată la Registrul Comerțului sub nr. {company.regCom}
      </li>
      <li>
        Email: <a href={`mailto:${company.email}`}>{company.email}</a> · date personale:{" "}
        <a href={`mailto:${company.privacyEmail}`}>{company.privacyEmail}</a>
      </li>
    </ul>
  );
}
