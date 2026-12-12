"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type TabItem = { id: string; label: string; content: ReactNode };

/**
 * Tab-uri accesibile (WAI-ARIA tabs, activare automată cu săgeți). Conținutul
 * vine randat de pe server; clientul doar comută panoul vizibil.
 */
export function Tabs({
  items,
  label,
  className = "",
  listClassName = "",
}: {
  items: TabItem[];
  label: string;
  className?: string;
  listClassName?: string;
}) {
  const [active, setActive] = useState(0);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const n = items.length;
    let next = -1;
    if (e.key === "ArrowRight") next = (active + 1) % n;
    else if (e.key === "ArrowLeft") next = (active - 1 + n) % n;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    if (next < 0) return;
    e.preventDefault();
    setActive(next);
    refs.current[next]?.focus();
  }

  return (
    <div className={className}>
      <div className={`max-w-full overflow-x-auto ${listClassName}`}>
        <div role="tablist" aria-label={label} className="mk-seg" onKeyDown={onKey}>
          {items.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-t-${t.id}`}
              aria-selected={i === active}
              aria-controls={`${base}-p-${t.id}`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {items.map((t, i) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${base}-p-${t.id}`}
          aria-labelledby={`${base}-t-${t.id}`}
          hidden={i !== active}
          className="mt-4"
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}
