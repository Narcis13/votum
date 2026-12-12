"use client";

import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx";

/** Navigare cu săgeți într-un grup (roving tabindex). */
function onArrowKeys(e: KeyboardEvent<HTMLElement>, container: HTMLElement | null, select?: (el: HTMLElement) => void) {
  if (!container) return;
  const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
  if (!keys.includes(e.key)) return;
  const items = Array.from(container.querySelectorAll<HTMLElement>("[data-roving]:not([disabled])"));
  const at = items.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  const next =
    e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (at + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
  items[next].focus();
  select?.(items[next]);
}

/* -------------------------------------------------------- SegmentedControl */

export type SegmentOption = {
  value: string;
  label: ReactNode;
  /** Număr afișat discret după etichetă. */
  count?: number;
  /** Mod link: fiecare segment e un `<Link>` (filtre în URL). */
  href?: string;
  disabled?: boolean;
};

export type SegmentedControlProps = {
  options: SegmentOption[];
  value: string;
  onValueChange?: (value: string) => void;
  /** Etichetă accesibilă a grupului. */
  label: string;
  /** sm 24px · md 28px (implicit) */
  size?: "sm" | "md";
  /** Segmente egale pe toată lățimea. */
  block?: boolean;
  className?: string;
};

/** Pastile pentru filtre și comutări de vedere (Toate · În semnare · Semnate). */
export function SegmentedControl({
  options,
  value,
  onValueChange,
  label,
  size = "md",
  block,
  className,
}: SegmentedControlProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isNav = options.some((o) => o.href);
  const h = size === "sm" ? "h-6 px-2.5 text-xs" : "h-7 px-3 text-sm";

  const itemCls = (active: boolean, disabled?: boolean) =>
    cx(
      "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full transition-colors duration-[120ms]",
      h,
      block && "flex-1",
      active ? "bg-accent-fill font-semibold text-accent" : "text-muted hover:text-text",
      disabled ? "pointer-events-none opacity-40" : "cursor-pointer",
    );

  const countEl = (o: SegmentOption, active: boolean) =>
    o.count != null ? (
      <span className={cx("num text-[11px] font-normal", active ? "text-accent/80" : "text-faint")}>{o.count}</span>
    ) : null;

  const wrap = cx(
    "inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-line bg-bg p-0.5 [scrollbar-width:none]",
    block && "flex w-full",
    className,
  );

  if (isNav) {
    return (
      <nav aria-label={label} className={wrap}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Link
              key={o.value}
              href={o.href ?? "#"}
              scroll={false}
              aria-current={active ? "page" : undefined}
              className={itemCls(active, o.disabled)}
            >
              {o.label}
              {countEl(o, active)}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label={label}
      className={wrap}
      onKeyDown={(e) => onArrowKeys(e, ref.current, (el) => onValueChange?.(el.dataset.value!))}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            data-roving=""
            data-value={o.value}
            tabIndex={active ? 0 : -1}
            disabled={o.disabled}
            onClick={() => onValueChange?.(o.value)}
            className={itemCls(active, o.disabled)}
          >
            {o.label}
            {countEl(o, active)}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------- Tabs */

export type TabItem = {
  value: string;
  label: ReactNode;
  count?: number;
  /** Element mic după etichetă (ex. <Badge tone="accent">PRO</Badge>). */
  badge?: ReactNode;
  /** Mod link: tab-ul navighează (sub-pagini). */
  href?: string;
  /** Mod panou: conținutul afișat când tab-ul e activ. */
  content?: ReactNode;
  disabled?: boolean;
};

export type TabsProps = {
  items: TabItem[];
  /** Controlat. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Etichetă accesibilă. */
  label: string;
  className?: string;
  /** Clase pentru panou (mod panou). */
  panelClassName?: string;
};

/**
 * Tab-uri cu subliniere. Trei moduri:
 * - cu `href` → navigare (aria-current), pentru sub-pagini;
 * - cu `content` → tablist + panou (ARIA tabs, săgeți ← →);
 * - fără ambele → tablist controlat, panoul îl randezi tu.
 */
export function Tabs({ items, value, defaultValue, onValueChange, label, className, panelClassName }: TabsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const [inner, setInner] = useState(defaultValue ?? items[0]?.value);
  const current = value ?? inner;
  const isNav = items.some((t) => t.href);
  const active = items.find((t) => t.value === current);

  const select = (v: string) => {
    if (value === undefined) setInner(v);
    onValueChange?.(v);
  };

  const itemCls = (on: boolean, disabled?: boolean) =>
    cx(
      "relative inline-flex h-9 flex-none items-center gap-1.5 whitespace-nowrap px-0.5 text-base transition-colors duration-[120ms] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full",
      on ? "font-semibold text-text after:bg-accent" : "text-muted hover:text-text after:bg-transparent",
      disabled ? "pointer-events-none opacity-40" : "cursor-pointer",
    );
  const extra = (t: TabItem, on: boolean) => (
    <>
      {t.count != null && <span className={cx("num text-xs font-normal", on ? "text-muted" : "text-faint")}>{t.count}</span>}
      {t.badge}
    </>
  );
  const listCls = cx(
    "flex items-center gap-5 overflow-x-auto shadow-[inset_0_-1px_0_var(--border)] [scrollbar-width:none]",
    className,
  );

  if (isNav) {
    return (
      <nav aria-label={label} className={listCls}>
        {items.map((t) => {
          const on = t.value === current;
          return (
            <Link key={t.value} href={t.href ?? "#"} aria-current={on ? "page" : undefined} className={itemCls(on, t.disabled)}>
              {t.label}
              {extra(t, on)}
            </Link>
          );
        })}
      </nav>
    );
  }

  const hasPanels = items.some((t) => t.content !== undefined);

  return (
    <div>
      <div
        ref={ref}
        role="tablist"
        aria-label={label}
        className={listCls}
        onKeyDown={(e) => onArrowKeys(e, ref.current, (el) => select(el.dataset.value!))}
      >
        {items.map((t) => {
          const on = t.value === current;
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              id={`${baseId}-t-${t.value}`}
              aria-selected={on}
              aria-controls={hasPanels ? `${baseId}-p-${t.value}` : undefined}
              tabIndex={on ? 0 : -1}
              data-roving=""
              data-value={t.value}
              disabled={t.disabled}
              onClick={() => select(t.value)}
              className={itemCls(on, t.disabled)}
            >
              {t.label}
              {extra(t, on)}
            </button>
          );
        })}
      </div>
      {hasPanels && active && (
        <div
          role="tabpanel"
          id={`${baseId}-p-${active.value}`}
          aria-labelledby={`${baseId}-t-${active.value}`}
          tabIndex={0}
          className={cx("pt-4 outline-none focus-visible:outline-1", panelClassName)}
        >
          {active.content}
        </div>
      )}
    </div>
  );
}
