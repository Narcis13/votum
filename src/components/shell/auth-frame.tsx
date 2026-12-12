import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand";

export type AuthFrameProps = {
  /** Coloana formularului (max 380px). */
  children: ReactNode;
  /** Panoul din dreapta (desktop ≥1024px). Vezi <AuthAside>. */
  aside?: ReactNode;
  /** Link discret în colțul dreapta-sus al coloanei (ex. „Ai deja cont? Intră”). */
  topRight?: ReactNode;
};

/** Ecran împărțit pentru autentificare: formular stânga, context pe bg-elev în dreapta. */
export function AuthFrame({ children, aside, topRight }: AuthFrameProps) {
  return (
    <div className="grid min-h-screen w-full flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
      <div className="flex min-w-0 flex-col px-5 py-5 sm:px-10 sm:py-7">
        <header className="flex items-center justify-between gap-4">
          <Logo size="md" href="/" />
          {topRight && <div className="text-sm text-muted">{topRight}</div>}
        </header>
        <main id="main" className="flex flex-1 items-start justify-center pb-10 pt-12 sm:items-center sm:pt-10">
          <div className="w-full max-w-[380px]">{children}</div>
        </main>
        <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-faint">
          <span>© {new Date().getFullYear()} DeAcord</span>
          <Link href="/termeni" className="transition-colors duration-[120ms] hover:text-muted">
            Termeni
          </Link>
          <Link href="/confidentialitate" className="transition-colors duration-[120ms] hover:text-muted">
            Confidențialitate
          </Link>
          <Link href="/docs/ghid-semnare" className="transition-colors duration-[120ms] hover:text-muted">
            Ajutor
          </Link>
        </footer>
      </div>
      {aside && (
        <aside className="hidden min-w-0 border-l border-line bg-elev lg:flex lg:items-center lg:justify-center">
          <div className="w-full max-w-[440px] px-12 py-16">{aside}</div>
        </aside>
      )}
    </div>
  );
}

export type AuthAsideProps = {
  eyebrow?: ReactNode;
  title: ReactNode;
  intro?: ReactNode;
  /** Pași numerotați („ce urmează”) sau puncte. */
  steps?: Array<{ title: ReactNode; body?: ReactNode }>;
  /** Afișare: listă numerotată (implicit) sau cu liniuță. */
  numbered?: boolean;
  note?: ReactNode;
};

/** Conținutul tipografic al panoului din dreapta. */
export function AuthAside({ eyebrow, title, intro, steps, numbered = true, note }: AuthAsideProps) {
  return (
    <div>
      {eyebrow && <div className="eyebrow mb-3">{eyebrow}</div>}
      <h2 className="headline text-[26px] text-balance">{title}</h2>
      {intro && <p className="mt-3 text-md leading-relaxed text-muted text-pretty">{intro}</p>}
      {steps && (
        <ol className="mt-8 flex flex-col gap-5">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3.5">
              {numbered ? (
                <span
                  aria-hidden
                  className="num mt-px grid h-5 w-5 flex-none place-items-center rounded-full border border-line-strong text-[11px] font-semibold text-muted"
                >
                  {i + 1}
                </span>
              ) : (
                <span aria-hidden className="mt-px w-5 flex-none text-center text-[13px] leading-[1.45] text-accent">
                  ✓
                </span>
              )}
              <div className="min-w-0">
                <div className="text-base font-semibold leading-[1.45]">{s.title}</div>
                {s.body && <div className="mt-0.5 text-sm leading-relaxed text-muted">{s.body}</div>}
              </div>
            </li>
          ))}
        </ol>
      )}
      {note && <p className="mt-8 border-t border-line pt-5 text-sm leading-relaxed text-muted">{note}</p>}
    </div>
  );
}

/** Titlul formularului (h1 + subtitlu). */
export function AuthHeading({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-7">
      <h1 className="text-[24px] font-bold leading-tight tracking-[-0.02em] text-balance">{title}</h1>
      {children && <p className="mt-2 text-md leading-relaxed text-muted text-pretty">{children}</p>}
    </div>
  );
}
