import type { ReactNode } from "react";
import { Logo } from "@/components/brand";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** Cadrul comun al site-ului public: skip link, antet, conținut, subsol. */
export function MarketingChrome({ children }: { children: ReactNode }) {
  return (
    <div className="mk flex min-h-full flex-1 flex-col">
      <a href="#continut" className="mk-skip">
        Sari la conținut
      </a>
      <SiteHeader logo={<Logo />} />
      <main id="continut" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
