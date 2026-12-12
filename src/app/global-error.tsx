"use client";

import { useEffect } from "react";
import "./globals.css";

/** Înlocuiește layout-ul rădăcină când acesta cade; definește propriile <html>/<body>. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";

  return (
    <html lang="ro">
      <body className="flex min-h-screen items-center justify-center px-5">
        <title>Eroare · DeAcord</title>
        <main className="w-full max-w-[460px] py-16">
          <div className="mb-8 text-[18px] font-extrabold tracking-[-0.03em]">deacord</div>
          <div className="eyebrow mb-3">Eroare</div>
          <h1 className="text-[26px] font-bold leading-tight tracking-[-0.02em]">Aplicația nu a putut porni</h1>
          <p className="mt-3 text-md leading-relaxed text-muted">
            A apărut o eroare neașteptată. Reîncarcă pagina; dacă problema persistă, revino în câteva minute.
          </p>
          <div className="mt-7 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-lg h-10" onClick={() => retry()}>
              Încearcă din nou
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- reîncărcare completă intenționată după o eroare globală */}
            <a href="/" className="btn btn-ghost btn-lg h-10">
              Pagina principală
            </a>
          </div>
          {digest && (
            <p className="mt-8 border-t border-line pt-4 text-xs text-faint">
              Cod eroare: <span className="mono text-muted">{digest}</span>
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
