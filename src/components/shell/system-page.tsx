import type { ReactNode } from "react";
import { Logo } from "@/components/brand";

/** Pagină de sistem pe tot ecranul (404, eroare) în afara zonei autentificate. */
export function SystemPage({
  code,
  title,
  children,
  actions,
  footnote,
}: {
  code?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  footnote?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen w-full flex-1 flex-col px-5 py-5 sm:px-10 sm:py-7">
      <header>
        <Logo size="md" href="/" />
      </header>
      <main id="main" className="flex flex-1 items-center justify-center py-16">
        <SystemMessage code={code} title={title} actions={actions} footnote={footnote}>
          {children}
        </SystemMessage>
      </main>
    </div>
  );
}

/** Blocul central al unei pagini de sistem (folosit și în interiorul cadrului aplicației). */
export function SystemMessage({
  code,
  title,
  children,
  actions,
  footnote,
}: {
  code?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  footnote?: ReactNode;
}) {
  return (
    <div className="w-full max-w-[460px]">
      {code && <div className="eyebrow mb-3 num">{code}</div>}
      <h1 className="text-[26px] font-bold leading-tight tracking-[-0.02em] text-balance">{title}</h1>
      {children && <div className="mt-3 text-md leading-relaxed text-muted text-pretty">{children}</div>}
      {actions && <div className="mt-7 flex flex-wrap items-center gap-2">{actions}</div>}
      {footnote && <div className="mt-8 border-t border-line pt-4 text-xs text-faint">{footnote}</div>}
    </div>
  );
}
