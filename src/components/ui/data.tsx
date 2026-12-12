import type { ReactNode } from "react";
import { cx } from "./cx";

/* ------------------------------------------------------------------ KpiCard */

export type KpiCardProps = {
  label: ReactNode;
  value: ReactNode;
  /** Variație numerică; pozitivă = verde cu „+”, negativă = roșu. */
  delta?: number;
  /** Sufix după delta (ex. " față de luna trecută"). */
  deltaSuffix?: ReactNode;
  /** true = scăderea e bună (ex. timp de semnare) — inversează culorile. */
  invertDelta?: boolean;
  /** Rând secundar sub valoare (ex. „din 50 incluse”). */
  sub?: ReactNode;
  /** Element dreapta (ex. un Badge sau un link mic). */
  aside?: ReactNode;
  className?: string;
};

/** Metrică: etichetă mică, valoare mare cu cifre tabulare, variație și subtext. */
export function KpiCard({ label, value, delta, deltaSuffix, invertDelta, sub, aside, className }: KpiCardProps) {
  const good = delta == null ? true : invertDelta ? delta <= 0 : delta >= 0;
  return (
    <div className={cx("card flex min-w-0 flex-col gap-1 px-4 py-3.5", className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="eyebrow sm:truncate">{label}</div>
        {aside}
      </div>
      <div className="num text-kpi font-bold leading-[1.15] tracking-[-0.01em]">{value}</div>
      {(delta != null || sub) && (
        <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
          {delta != null && (
            <span className={cx("num font-semibold", good ? "text-ok" : "text-danger")}>
              {delta > 0 ? "+" : delta < 0 ? "−" : ""}
              {Math.abs(delta).toLocaleString("ro-RO")}
              {deltaSuffix}
            </span>
          )}
          {sub && <span className="num">{sub}</span>}
        </div>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- QuotaBar */

export type QuotaBarProps = {
  value: number;
  /** null = nelimitat (bara nu se mai afișează, doar eticheta). */
  max: number | null;
  /** Etichetă stânga (ex. „Plicuri luna aceasta”). */
  label?: ReactNode;
  /** Text dreapta; implicit „value / max”. */
  valueLabel?: ReactNode;
  /** Prag de la care bara devine warn (implicit 0.8). */
  warnAt?: number;
  className?: string;
};

/** Bară subțire de consum. Accent → warn la 80% → danger la 100%. */
export function QuotaBar({ value, max, label, valueLabel, warnAt = 0.8, className }: QuotaBarProps) {
  const ratio = max ? Math.min(1, Math.max(0, value / max)) : 0;
  const color = max == null ? "" : ratio >= 1 ? "bg-danger" : ratio >= warnAt ? "bg-warn" : "bg-accent";
  const text =
    valueLabel ??
    (max == null ? `${value.toLocaleString("ro-RO")} · nelimitat` : `${value.toLocaleString("ro-RO")} / ${max.toLocaleString("ro-RO")}`);
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      {(label || text) && (
        <div className="flex items-baseline justify-between gap-3 text-xs">
          <span className="truncate text-muted">{label}</span>
          <span className={cx("num flex-none", ratio >= 1 && max != null ? "font-semibold text-danger" : "text-muted")}>
            {text}
          </span>
        </div>
      )}
      {max != null && (
        <div
          className="quota"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuenow={Math.min(value, max)}
          aria-label={typeof label === "string" ? label : undefined}
        >
          <span className={color} style={{ width: `${ratio * 100}%` }} />
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------- DescriptionList */

export type DescriptionItem = { term: ReactNode; detail: ReactNode; key?: string };

export type DescriptionListProps = {
  items: DescriptionItem[];
  /** "rows" = termen stânga / valoare dreapta, cu hairline (implicit); "grid" = coloane compacte. */
  layout?: "rows" | "grid";
  /** Pentru layout="grid": numărul de coloane de la sm în sus. */
  columns?: 2 | 3 | 4;
  /** Pentru layout="rows": lățimea coloanei de termeni de la sm în sus. "sm" = 112px (carduri înguste), "md" = 176px. */
  termWidth?: "sm" | "md";
  className?: string;
};

/** Perechi termen–valoare (detalii plic, date de facturare, metadate). */
export function DescriptionList({ items, layout = "rows", columns = 2, termWidth = "md", className }: DescriptionListProps) {
  if (layout === "grid") {
    const cols = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" }[columns];
    return (
      <dl className={cx("grid grid-cols-1 gap-x-6 gap-y-3", cols, className)}>
        {items.map((it, i) => (
          <div key={it.key ?? i} className="min-w-0">
            <dt className="eyebrow">{it.term}</dt>
            <dd className="mt-0.5 break-words">{it.detail}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <dl className={cx("divide-y divide-line", className)}>
      {items.map((it, i) => (
        <div
          key={it.key ?? i}
          className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-6"
        >
          <dt className={cx("flex-none text-sm text-muted", termWidth === "sm" ? "sm:w-28" : "sm:w-44")}>{it.term}</dt>
          <dd className="min-w-0 flex-1 [overflow-wrap:anywhere]">{it.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ------------------------------------------------------------- mărunțișuri */

export type KbdProps = { children: ReactNode; className?: string };
/** Tastă: <Kbd>Esc</Kbd>, <Kbd>⌘</Kbd><Kbd>K</Kbd>. */
export function Kbd({ children, className }: KbdProps) {
  return <kbd className={cx("kbd", className)}>{children}</kbd>;
}

export type SkeletonProps = {
  /** Lățime CSS (ex. "60%", 120). Implicit 100%. */
  width?: number | string;
  /** Înălțime CSS. Implicit 12px (un rând de text). */
  height?: number | string;
  /** Mai multe rânduri de text; ultimul e mai scurt. */
  lines?: number;
  rounded?: "sm" | "md" | "full";
  className?: string;
};

/** Bloc placeholder cu puls lent (oprit la prefers-reduced-motion). */
export function Skeleton({ width, height = 12, lines, rounded = "sm", className }: SkeletonProps) {
  const r = { sm: "", md: "rounded-md", full: "rounded-full" }[rounded];
  if (lines && lines > 1) {
    return (
      <span className={cx("flex flex-col gap-2", className)} aria-hidden>
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className={cx("skeleton", r)} style={{ height, width: i === lines - 1 ? "62%" : width ?? "100%" }} />
        ))}
      </span>
    );
  }
  return <span aria-hidden className={cx("skeleton", r, className)} style={{ width: width ?? "100%", height }} />;
}

export type AvatarProps = {
  name: string;
  /** sm 20px · md 28px (implicit) · lg 36px */
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** Inițialele unui nume, pe bg-hover. Fără poze. */
export function initials(name: string) {
  const parts = name
    .replace(/[^\p{L}\p{N}\s@.-]/gu, "")
    .split(/[\s@.]+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({ name, size = "md", className }: AvatarProps) {
  const s = { sm: "h-5 w-5 text-[9px]", md: "h-7 w-7 text-[11px]", lg: "h-9 w-9 text-[13px]" }[size];
  return (
    <span
      aria-hidden
      title={name}
      className={cx(
        "inline-grid flex-none select-none place-items-center rounded-full border border-line bg-hover font-semibold tracking-[0.02em] text-muted",
        s,
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
