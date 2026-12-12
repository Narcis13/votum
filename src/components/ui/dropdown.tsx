"use client";
/* eslint-disable react-hooks/refs, react-hooks/purity -- ref-urile și Date.now sunt folosite doar în handler-e de evenimente, nu la randare (fals pozitiv la cloneElement). */

import Link from "next/link";
import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { cx } from "./cx";
import { useMounted } from "./use-overlay";

export type DropdownItem =
  | {
      type?: "item";
      label: ReactNode;
      /** Text pentru navigarea cu litere (implicit: label dacă e string). */
      textValue?: string;
      /** Rând secundar sub etichetă. */
      description?: ReactNode;
      /** Text mic aliniat la dreapta (rol, scurtătură…). */
      meta?: ReactNode;
      onSelect?: () => void;
      href?: string;
      /** Deschide href ca `<a>` simplu (API, fișiere, linkuri externe). */
      external?: boolean;
      /** Element bifabil (ex. organizația activă): afișează „✓” și role="menuitemradio". */
      checked?: boolean;
      tone?: "default" | "danger";
      disabled?: boolean;
      key?: string;
    }
  | { type: "separator"; key?: string }
  | { type: "label"; label: ReactNode; key?: string };

export type DropdownTriggerProps = {
  ref: Ref<HTMLElement>;
  id: string;
  "aria-haspopup": "menu";
  "aria-expanded": boolean;
  "aria-controls": string | undefined;
  onClick: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
};

export type DropdownProps = {
  /**
   * Butonul care deschide meniul: un element (ex. `<Button>Acțiuni ▾</Button>`)
   * care primește automat ref + atributele ARIA, sau o funcție de props.
   */
  trigger: ReactElement | ((props: DropdownTriggerProps, open: boolean) => ReactNode);
  items: DropdownItem[];
  /** Aliniere față de trigger: "start" (implicit) sau "end". */
  align?: "start" | "end";
  /** Preferință verticală; se întoarce automat dacă nu încape. */
  side?: "bottom" | "top";
  /** Lățime minimă (px). "trigger" = cel puțin cât trigger-ul. */
  minWidth?: number | "trigger";
  /** Etichetă accesibilă pentru meniu. */
  label?: string;
  className?: string;
};

type Pos = { top: number; left: number; minWidth: number; maxHeight: number };

function isAction(it: DropdownItem): it is Extract<DropdownItem, { label: ReactNode; type?: "item" }> {
  return it.type === undefined || it.type === "item";
}

/**
 * Meniu derulant navigabil din tastatură (WAI-ARIA menu button):
 * ↓ ↑ Home End, litere, Enter/Space, Esc (focus înapoi pe trigger), Tab închide.
 */
export function Dropdown({
  trigger,
  items,
  align = "start",
  side = "bottom",
  minWidth = 200,
  label,
  className,
}: DropdownProps) {
  const mounted = useMounted();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  const focusOnOpen = useRef<"first" | "last" | null>(null);
  const typeahead = useRef({ text: "", at: 0 });
  const triggerId = useId();
  const menuId = useId();

  const actionable = items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => isAction(it) && !it.disabled)
    .map(({ i }) => i);

  const place = useCallback(() => {
    const t = triggerRef.current;
    const m = menuRef.current;
    if (!t) return;
    const r = t.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const mw = Math.max(m?.offsetWidth ?? 0, minWidth === "trigger" ? r.width : minWidth);
    const mh = m?.scrollHeight ?? 0;
    const below = vh - r.bottom - 8;
    const above = r.top - 8;
    const goUp = side === "top" ? above > Math.min(mh, 240) || above > below : mh > below && above > below;
    let left = align === "end" ? r.right - mw : r.left;
    left = Math.max(8, Math.min(left, vw - mw - 8));
    const maxHeight = Math.max(120, (goUp ? above : below) - 4);
    const top = goUp ? r.top - 4 - Math.min(mh, maxHeight) : r.bottom + 4;
    setPos({ top, left, minWidth: minWidth === "trigger" ? r.width : minWidth, maxHeight });
  }, [align, side, minWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    // a doua trecere, după ce meniul are dimensiuni reale
    const raf = requestAnimationFrame(place);
    return () => cancelAnimationFrame(raf);
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const which = focusOnOpen.current;
    focusOnOpen.current = null;
    const idx = which === "last" ? actionable[actionable.length - 1] : actionable[0];
    requestAnimationFrame(() => {
      if (which && idx != null) itemRefs.current[idx]?.focus({ preventScroll: true });
      else menuRef.current?.focus({ preventScroll: true });
    });
    function onDown(e: MouseEvent) {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onReflow() {
      place();
    }
    document.addEventListener("mousedown", onDown);
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
  }

  function openWith(which: "first" | "last" | null) {
    focusOnOpen.current = which;
    setOpen(true);
  }

  function onTriggerKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openWith("first");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      openWith("last");
    }
  }

  function move(delta: number | "first" | "last") {
    if (actionable.length === 0) return;
    const current = itemRefs.current.findIndex((el) => el === document.activeElement);
    const at = actionable.indexOf(current);
    let next: number;
    if (delta === "first") next = 0;
    else if (delta === "last") next = actionable.length - 1;
    else next = at < 0 ? (delta > 0 ? 0 : actionable.length - 1) : (at + delta + actionable.length) % actionable.length;
    itemRefs.current[actionable[next]]?.focus();
  }

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        move(1);
        return;
      case "ArrowUp":
        e.preventDefault();
        move(-1);
        return;
      case "Home":
        e.preventDefault();
        move("first");
        return;
      case "End":
        e.preventDefault();
        move("last");
        return;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        close();
        return;
      case "Tab":
        e.preventDefault();
        close();
        return;
    }
    if (e.key.length === 1 && /\S/.test(e.key) && !e.metaKey && !e.ctrlKey) {
      const now = Date.now();
      const ta = typeahead.current;
      ta.text = now - ta.at < 600 ? ta.text + e.key.toLowerCase() : e.key.toLowerCase();
      ta.at = now;
      const match = actionable.find((i) => {
        const it = items[i];
        if (!isAction(it)) return false;
        const text = it.textValue ?? (typeof it.label === "string" ? it.label : "");
        return text.toLowerCase().startsWith(ta.text);
      });
      if (match != null) itemRefs.current[match]?.focus();
    }
  }

  const triggerProps: DropdownTriggerProps = {
    ref: (el: HTMLElement | null) => {
      triggerRef.current = el;
    },
    id: triggerId,
    "aria-haspopup": "menu",
    "aria-expanded": open,
    "aria-controls": open ? menuId : undefined,
    onClick: () => (open ? close(false) : openWith(null)),
    onKeyDown: onTriggerKeyDown,
  };

  let triggerNode: ReactNode;
  if (typeof trigger === "function") {
    triggerNode = trigger(triggerProps, open);
  } else if (isValidElement(trigger)) {
    triggerNode = cloneElement(trigger as ReactElement<Record<string, unknown>>, triggerProps as unknown as Record<string, unknown>);
  }

  const hasChecks = items.some((it) => isAction(it) && it.checked !== undefined);

  const menu =
    open && mounted
      ? createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-labelledby={label ? undefined : triggerId}
            aria-label={label}
            tabIndex={-1}
            onKeyDown={onMenuKeyDown}
            style={{
              top: pos?.top ?? -9999,
              left: pos?.left ?? -9999,
              minWidth: pos?.minWidth,
              maxHeight: pos?.maxHeight,
            }}
            className={cx(
              "fixed z-[60] max-w-[min(360px,calc(100vw-16px))] overflow-y-auto rounded-lg border border-line-strong bg-elev p-1 shadow-[0_8px_24px_rgba(0,0,0,0.4)] outline-none",
              className,
            )}
          >
            {items.map((it, i) => {
              if (it.type === "separator") {
                return <div key={it.key ?? `s${i}`} role="separator" className="my-1 h-px bg-line" />;
              }
              if (it.type === "label") {
                return (
                  <div key={it.key ?? `l${i}`} role="presentation" className="eyebrow px-2 pb-1 pt-2 text-[10px]">
                    {it.label}
                  </div>
                );
              }
              const role = it.checked !== undefined ? "menuitemradio" : "menuitem";
              const cls = cx(
                "flex w-full cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left text-base outline-none transition-colors duration-[120ms]",
                it.tone === "danger" ? "text-danger focus:bg-danger-fill hover:bg-danger-fill" : "text-text hover:bg-hover focus:bg-hover",
                it.disabled && "pointer-events-none opacity-45",
              );
              const content = (
                <>
                  {hasChecks && (
                    <span aria-hidden className="w-3 flex-none pt-px text-[11px] text-accent">
                      {it.checked ? "✓" : ""}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{it.label}</span>
                    {it.description && <span className="block truncate text-xs text-muted">{it.description}</span>}
                  </span>
                  {it.meta && <span className="flex-none pt-px text-xs text-muted">{it.meta}</span>}
                </>
              );
              const common = {
                ref: (el: HTMLElement | null) => {
                  itemRefs.current[i] = el;
                },
                role,
                tabIndex: -1,
                "aria-checked": it.checked !== undefined ? it.checked : undefined,
                "aria-disabled": it.disabled || undefined,
                className: cls,
                onMouseEnter: (e: { currentTarget: HTMLElement }) => e.currentTarget.focus({ preventScroll: true }),
              };
              const key = it.key ?? `i${i}`;
              if (it.href && !it.disabled) {
                const onClick = () => {
                  it.onSelect?.();
                  setOpen(false);
                };
                return it.external || /^(https?:|mailto:)/.test(it.href) || it.href.startsWith("/api/") ? (
                  <a key={key} href={it.href} {...common} ref={common.ref as Ref<HTMLAnchorElement>} onClick={onClick}>
                    {content}
                  </a>
                ) : (
                  <Link key={key} href={it.href} {...common} ref={common.ref as Ref<HTMLAnchorElement>} onClick={onClick}>
                    {content}
                  </Link>
                );
              }
              return (
                <button
                  key={key}
                  type="button"
                  {...common}
                  ref={common.ref as Ref<HTMLButtonElement>}
                  disabled={it.disabled}
                  onClick={() => {
                    close();
                    it.onSelect?.();
                  }}
                >
                  {content}
                </button>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {triggerNode}
      {menu}
    </>
  );
}
