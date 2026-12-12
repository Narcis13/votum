import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "./cx";

export type PaginationProps = {
  /** Pagina curentă, de la 1. */
  page: number;
  pageCount: number;
  /** Mod link (server): construiește URL-ul unei pagini. */
  hrefFor?: (page: number) => string;
  /** Mod client: callback la schimbare. */
  onPageChange?: (page: number) => void;
  /** Total elemente + mărime pagină → „21–40 din 134”. */
  total?: number;
  pageSize?: number;
  className?: string;
};

function pages(page: number, count: number): Array<number | "…"> {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const out: Array<number | "…"> = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(count - 1, page + 1);
  if (start > 2) out.push("…");
  for (let i = start; i <= end; i++) out.push(i);
  if (end < count - 1) out.push("…");
  out.push(count);
  return out;
}

const ITEM =
  "inline-flex h-7 min-w-7 items-center justify-center rounded-md px-2 text-sm transition-colors duration-[120ms]";

/** Paginare compactă. Pe mobil: doar Înapoi / „2 din 7” / Înainte. */
export function Pagination({ page, pageCount, hrefFor, onPageChange, total, pageSize, className }: PaginationProps) {
  if (pageCount <= 1 && total == null) return null;
  const range =
    total != null && pageSize
      ? `${total === 0 ? 0 : (page - 1) * pageSize + 1}–${Math.min(total, page * pageSize)} din ${total.toLocaleString("ro-RO")}`
      : null;

  const control = (target: number, label: ReactNode, opts: { current?: boolean; disabled?: boolean; aria?: string; className?: string } = {}) => {
    const cls = cx(
      ITEM,
      opts.current ? "bg-accent-fill font-semibold text-accent" : "text-muted hover:bg-hover hover:text-text",
      opts.disabled && "pointer-events-none opacity-40",
      opts.className,
    );
    if (opts.disabled) {
      return (
        <span className={cls} aria-disabled="true">
          {label}
        </span>
      );
    }
    if (hrefFor) {
      return (
        <Link href={hrefFor(target)} className={cls} aria-current={opts.current ? "page" : undefined} aria-label={opts.aria} scroll={false}>
          {label}
        </Link>
      );
    }
    return (
      <button
        type="button"
        className={cx(cls, "cursor-pointer")}
        aria-current={opts.current ? "page" : undefined}
        aria-label={opts.aria}
        onClick={() => onPageChange?.(target)}
      >
        {label}
      </button>
    );
  };

  return (
    <nav aria-label="Paginare" className={cx("flex flex-wrap items-center justify-between gap-x-4 gap-y-2", className)}>
      <span className="num text-xs text-muted">{range}</span>
      {pageCount > 1 && (
        <div className="flex items-center gap-1">
          {control(page - 1, <><span aria-hidden>←</span><span className="max-sm:sr-only">Înapoi</span></>, {
            disabled: page <= 1,
            aria: "Pagina anterioară",
            className: "gap-1",
          })}
          <span className="num px-2 text-sm text-muted sm:hidden">
            {page} din {pageCount}
          </span>
          {pages(page, pageCount).map((p, i) =>
            p === "…" ? (
              <span key={`e${i}`} className="hidden px-1 text-sm text-faint sm:inline" aria-hidden>
                …
              </span>
            ) : (
              <span key={p} className="hidden sm:inline-flex">
                {control(p, <span className="num">{p}</span>, { current: p === page, aria: `Pagina ${p}` })}
              </span>
            ),
          )}
          {control(page + 1, <><span className="max-sm:sr-only">Înainte</span><span aria-hidden>→</span></>, {
            disabled: page >= pageCount,
            aria: "Pagina următoare",
            className: "gap-1",
          })}
        </div>
      )}
    </nav>
  );
}
