import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { cx } from "./cx";

export type Crumb = { label: ReactNode; href?: string };

export type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  /** Butoane aliniate la dreapta (pe mobil coboară sub titlu). */
  actions?: ReactNode;
  /** Link „← Înapoi” deasupra titlului. Ignorat dacă există breadcrumb. */
  back?: { href: string; label: ReactNode };
  /** Fir de navigare deasupra titlului; ultimul element e pagina curentă. */
  breadcrumb?: Crumb[];
  /** Rând de metadate sub titlu (badge-uri, „creat acum 2 ore · 3 semnatari”). */
  meta?: ReactNode;
  className?: string;
};

/**
 * Antetul fiecărei pagini din /app. Primul element din pagină.
 * `<h1>` 22px bold; descrierea în muted; acțiunile se aliniază la baza titlului.
 */
export function PageHeader({ title, description, actions, back, breadcrumb, meta, className }: PageHeaderProps) {
  return (
    <header className={cx("mb-6 flex flex-col gap-3 sm:mb-7", className)}>
      {breadcrumb && breadcrumb.length > 0 ? (
        <nav aria-label="Fir de navigare" className="text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            {breadcrumb.map((c, i) => {
              const last = i === breadcrumb.length - 1;
              return (
                <Fragment key={i}>
                  <li className={cx("min-w-0 truncate", last && "text-text")} aria-current={last ? "page" : undefined}>
                    {c.href && !last ? (
                      <Link href={c.href} className="rounded-sm transition-colors duration-[120ms] hover:text-text">
                        {c.label}
                      </Link>
                    ) : (
                      c.label
                    )}
                  </li>
                  {!last && (
                    <li aria-hidden className="text-faint">
                      /
                    </li>
                  )}
                </Fragment>
              );
            })}
          </ol>
        </nav>
      ) : back ? (
        <Link
          href={back.href}
          className="-ml-1 inline-flex w-fit items-center gap-1.5 rounded px-1 text-sm text-muted transition-colors duration-[120ms] hover:text-text"
        >
          <span aria-hidden>←</span>
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight tracking-[-0.015em] text-pretty">{title}</h1>
          {description && <p className="mt-1.5 max-w-[68ch] text-base text-muted text-pretty">{description}</p>}
          {meta && (
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">{meta}</div>
          )}
        </div>
        {actions && <div className="flex flex-none flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
