import Link from "next/link";
import type { ReactNode } from "react";

export function Eyebrow({ index, children }: { index?: string; children: ReactNode }) {
  return (
    <p className="mk-eyebrow">
      {index ? <span className="idx">{index}</span> : null}
      {index ? <span aria-hidden className="h-px w-5 bg-line-strong" /> : null}
      <span>{children}</span>
    </p>
  );
}

export function SectionHeader({
  index,
  eyebrow,
  title,
  lead,
  aside,
  id,
}: {
  index?: string;
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  aside?: ReactNode;
  id?: string;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
      <div className="max-w-[760px]">
        <Eyebrow index={index}>{eyebrow}</Eyebrow>
        <h2 id={id} className="mk-h2 mt-5">
          {title}
        </h2>
        {lead ? <p className="mk-lead mt-5">{lead}</p> : null}
      </div>
      {aside ? <div className="lg:pb-2">{aside}</div> : null}
    </div>
  );
}

export function ArrowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mk-arrow-link">
      {children}
      <span aria-hidden className="arr">
        →
      </span>
    </Link>
  );
}

export function PageHero({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="mk-container pb-14 pt-14 md:pb-20 md:pt-24">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1 className="mk-h1 mt-5 max-w-[920px]">{title}</h1>
      {lead ? <p className="mk-lead mt-6">{lead}</p> : null}
      {children}
    </section>
  );
}

/** Badge de plan („Pro”) pentru funcționalități. */
export function PlanTag({ plan }: { plan: string }) {
  return <span className="badge badge-accent">{plan}</span>;
}

/** Script JSON-LD, cu `<` scăpat (vezi ghidul Next pentru JSON-LD). */
export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

/** Notă vizibilă pentru textele legale încă nerevizuite. */
export function DraftNote() {
  return (
    <p className="msg msg-warn mt-6 inline-block text-[13px]">
      Draft în curs de revizuire juridică. Textul final poate diferi.
    </p>
  );
}
