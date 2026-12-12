import Link from "next/link";
import { Logo } from "@/components/brand";
import { company } from "@/lib/company";
import { FOOTER_NAV } from "./nav";

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-line">
      <div className="mk-container py-14 md:py-16">
        <div className="grid gap-10 md:grid-cols-[1.2fr_repeat(4,1fr)] md:gap-8">
          <div className="max-w-[300px]">
            <Logo />
            <p className="mt-4 text-[14px] leading-relaxed text-muted">
              Semnătură electronică simplă și avansată pentru firmele din România. Conform eIDAS și
              Legii 214/2024.
            </p>
            <p className="mt-4 text-[13px] text-faint">Date stocate în Uniunea Europeană.</p>
          </div>
          {FOOTER_NAV.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className="eyebrow">{col.title}</p>
              <ul className="mt-4 space-y-1">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className="mk-footer-link"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-line pt-6 text-[12px] leading-relaxed text-faint md:flex-row md:items-start md:justify-between">
          <p className="max-w-[720px]">
            © {year} {company.legalName} · CUI {company.cui} · {company.regCom} · {company.address}
          </p>
          <p className="shrink-0">
            <a className="mk-quiet-link" href={`mailto:${company.email}`}>
              {company.email}
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
