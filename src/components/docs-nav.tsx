"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Navigația documentației: coloană fixă pe desktop, rând de pastile pe mobil. */
export const DOCS_NAV: Array<{ href: string; label: string; children?: Array<{ href: string; label: string }> }> = [
  { href: "/docs", label: "Prezentare" },
  {
    href: "/docs/ghid-semnare",
    label: "Ghid de semnare",
    children: [
      { href: "/docs/ghid-semnare#niveluri", label: "Niveluri de semnătură" },
      { href: "/docs/ghid-semnare#trimitere", label: "Trimiterea" },
      { href: "/docs/ghid-semnare#semnare", label: "Semnarea" },
      { href: "/docs/ghid-semnare#sigilare", label: "Sigilarea" },
      { href: "/docs/ghid-semnare#dovezi", label: "Dovezile" },
      { href: "/docs/ghid-semnare#verificare", label: "Verificarea" },
    ],
  },
  {
    href: "/docs/api",
    label: "Referința API",
    children: [
      { href: "/docs/api#autentificare", label: "Autentificare" },
      { href: "/docs/api#conventii", label: "Convenții și erori" },
      { href: "/docs/api#plicuri", label: "Plicuri" },
      { href: "/docs/api#sabloane", label: "Șabloane" },
      { href: "/docs/api#masa", label: "Trimitere în masă" },
      { href: "/docs/api#webhooks", label: "Webhooks" },
      { href: "/docs/api#verificare", label: "Verificare" },
      { href: "/docs/api#agenti", label: "Flux pentru agenți" },
    ],
  },
  { href: "/verify", label: "Verifică un PDF" },
];

export function DocsNav() {
  const pathname = usePathname();
  return (
    <>
      <nav aria-label="Documentație" className="lg:hidden">
        <ul className="-mx-1 flex flex-wrap gap-2">
          {DOCS_NAV.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={pathname === item.href ? "page" : undefined}
                className={`chip !min-h-[34px] !px-3 !text-[13px] ${pathname === item.href ? "chip-active" : ""}`}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <nav aria-label="Documentație" className="sticky top-24 hidden max-h-[calc(100vh-120px)] overflow-y-auto pb-8 lg:block">
        <p className="eyebrow">Documentație</p>
        <ul className="mt-3 space-y-1 text-[14px]">
          {DOCS_NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-[32px] items-center font-medium transition-colors ${active ? "text-text" : "text-muted hover:text-text"}`}
                >
                  {item.label}
                </Link>
                {active && item.children ? (
                  <ul className="mb-2 ml-px mt-1 border-l border-line">
                    {item.children.map((c) => (
                      <li key={c.href}>
                        <a href={c.href} className="mk-footer-link !min-h-[28px] -ml-px border-l border-transparent pl-3 !text-[13px] hover:border-line-strong">
                          {c.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
