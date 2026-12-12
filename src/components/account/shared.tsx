"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, Button, Caret, Message, Skeleton, cx } from "@/components/ui";
import { ApiError } from "@/lib/client/api";

/* ------------------------------------------------------------ erori / gol */

/** Eroare de încărcare cu buton „Reîncearcă”. Explică 403 ca lipsă de drepturi. */
export function LoadError({
  error,
  onRetry,
  what = "datele",
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  what?: string;
  className?: string;
}) {
  const status = error instanceof ApiError ? error.status : 0;
  const message = error instanceof Error ? error.message : "Ceva nu a mers.";
  if (status === 403) {
    return (
      <Message tone="info" title="Nu ai acces aici" className={className}>
        {message}
      </Message>
    );
  }
  return (
    <Message
      tone="error"
      title={`Nu am putut încărca ${what}`}
      className={className}
      action={
        onRetry ? (
          <Button size="sm" onClick={onRetry}>
            Reîncearcă
          </Button>
        ) : undefined
      }
    >
      {message}
    </Message>
  );
}

/** Rânduri schelet pentru o listă / un tabel în interiorul unui card. */
export function RowsSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cx("flex flex-col", className)} aria-busy="true" aria-label="Se încarcă">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
          <Skeleton width={28} height={28} rounded="full" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton width={`${48 - ((i * 11) % 20)}%`} height={12} />
            <Skeleton width={`${30 - ((i * 7) % 12)}%`} height={10} />
          </div>
          <Skeleton width={56} height={16} rounded="full" className="max-sm:hidden" />
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------- upgrade (plan) */

export type UpgradeStateProps = {
  title: ReactNode;
  description: ReactNode;
  /** Ce primești — 3–5 rânduri scurte. */
  points: ReactNode[];
  /** Planul minim care include funcția. */
  plan?: string;
  canManage: boolean;
  /** Text suplimentar sub acțiuni. */
  footnote?: ReactNode;
  className?: string;
};

/** În locul controalelor moarte: ce aduce funcția și cum o deblochezi. */
export function UpgradeState({
  title,
  description,
  points,
  plan = "Pro",
  canManage,
  footnote,
  className,
}: UpgradeStateProps) {
  return (
    <section className={cx("card px-5 py-5 sm:px-6 sm:py-6", className)} aria-label={typeof title === "string" ? title : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="accent">Disponibil în {plan}</Badge>
      </div>
      <h2 className="mt-3 text-lg font-semibold leading-snug text-balance">{title}</h2>
      <p className="mt-1 max-w-[62ch] text-base text-muted text-pretty">{description}</p>
      <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {points.map((p, i) => (
          <li key={i} className="flex items-baseline gap-2.5 text-base">
            <span aria-hidden className="w-3 flex-none text-center text-accent">
              ✓
            </span>
            <span className="min-w-0 text-pretty">{p}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {canManage ? (
          <>
            <Button variant="primary" href="/app/settings/billing">
              Vezi planurile
            </Button>
            <span className="text-sm text-muted">Schimbarea se aplică imediat; poți reveni oricând.</span>
          </>
        ) : (
          <span className="text-sm text-muted">
            Planul îl schimbă proprietarul sau un administrator al organizației, din{" "}
            <Link href="/app/settings/billing" className="link">
              Abonament
            </Link>
            .
          </span>
        )}
      </div>
      {footnote && <div className="mt-4 text-sm text-faint">{footnote}</div>}
    </section>
  );
}

/* -------------------------------------------------------- layout setări */

/** Rând de setări: titlu + descriere în stânga (≥lg), conținut în dreapta. */
export function SettingsRow({
  title,
  description,
  aside,
  children,
  id,
}: {
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="grid scroll-mt-6 gap-x-10 gap-y-3 border-t border-line pt-6 first:border-t-0 first:pt-0 lg:grid-cols-[232px_minmax(0,1fr)]">
      <div className="min-w-0">
        <h2 className="text-md font-semibold leading-snug">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted text-pretty">{description}</p>}
        {aside && <div className="mt-2">{aside}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/* ---------------------------------------------------------- mărunțișuri */

/** Trigger compact pentru meniul de acțiuni al unui rând. */
export function RowMenuButton({ label, ...props }: { label: string } & Record<string, unknown>) {
  return (
    <button
      type="button"
      aria-label={label}
      className="inline-flex h-[26px] cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-2 text-xs font-semibold text-muted transition-colors duration-[120ms] hover:border-line hover:bg-hover hover:text-text aria-expanded:border-line aria-expanded:bg-hover aria-expanded:text-text"
      {...props}
    >
      Acțiuni
      <Caret className="text-faint" />
    </button>
  );
}

/** Text „—” pentru valori lipsă. */
export function Dash() {
  return <span className="text-faint">—</span>;
}

/** Descarcă un text ca fișier (CSV, TXT). */
export function downloadText(filename: string, text: string, type = "text/plain;charset=utf-8") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
