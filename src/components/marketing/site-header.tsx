"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { MAIN_NAV } from "./nav";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader({ logo }: { logo: ReactNode }) {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);

  // Închide meniul la navigare și la Escape.
  // (ajustare în timpul randării, nu într-un efect: vezi „You might not need an effect”)
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <header className="mk-header">
      <div className="mk-container flex h-[60px] items-center gap-6">
        <div className="flex shrink-0 items-center">{logo}</div>

        <nav aria-label="Principal" className="hidden flex-1 items-center gap-1 lg:flex">
          {MAIN_NAV.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="mk-nav-link"
              aria-current={isActive(pathname, l.href) ? "page" : undefined}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <span className="hidden sm:contents">
            <Link href="/login" className="btn btn-ghost mk-btn-sm">
              Autentificare
            </Link>
          </span>
          <Link href="/signup" className="btn btn-primary mk-btn-sm">
            Încearcă gratuit
          </Link>
          <span className="contents lg:hidden">
          <button
            type="button"
            className="btn btn-ghost mk-btn-sm -mr-2"
            aria-expanded={open}
            aria-controls="mk-mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Închide" : "Meniu"}
          </button>
          </span>
        </div>
      </div>

      {open ? (
        <div id="mk-mobile-menu" className="mk-menu-panel lg:hidden">
          <nav
            aria-label="Principal (mobil)"
            className="mk-container pb-8 pt-2"
            onClickCapture={(e) => {
              // Închide imediat la click pe un link (inclusiv pagina curentă).
              if ((e.target as HTMLElement).closest("a")) setOpen(false);
            }}
          >
            {MAIN_NAV.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="mk-menu-link"
                aria-current={isActive(pathname, l.href) ? "page" : undefined}
              >
                {l.label}
                <span aria-hidden className="font-normal text-faint">
                  →
                </span>
              </Link>
            ))}
            <Link href="/docs" className="mk-menu-link">
              Documentație
              <span aria-hidden className="text-faint">
                →
              </span>
            </Link>
            <Link href="/contact" className="mk-menu-link">
              Contact
              <span aria-hidden className="text-faint">
                →
              </span>
            </Link>
            <div className="mt-6 grid grid-cols-2 gap-2">
              <Link href="/login" className="btn mk-btn">
                Autentificare
              </Link>
              <Link href="/signup" className="btn btn-primary mk-btn">
                Încearcă gratuit
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
