"use client";
/* eslint-disable react-hooks/refs -- ref-urile și Date.now sunt folosite doar în handler-e de evenimente, nu la randare (fals pozitiv la cloneElement). */

import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useMounted } from "./use-overlay";

export type TooltipProps = {
  /** Textul explicativ (scurt; o propoziție). */
  content: ReactNode;
  /** Un singur element focusabil (buton, link) — primește aria-describedby. */
  children: ReactElement;
  side?: "top" | "bottom";
  /** Întârziere la hover, ms (implicit 300). Focusul din tastatură îl arată imediat. */
  delay?: number;
};

/** Explicație scurtă la hover/focus. Nu pune informație esențială doar aici. */
export function Tooltip({ content, children, side = "top", delay = 300 }: TooltipProps) {
  const mounted = useMounted();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; flipped: boolean } | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const tip = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = useId();

  useLayoutEffect(() => {
    if (!open || !anchor.current || !tip.current) return;
    const r = anchor.current.getBoundingClientRect();
    const t = tip.current.getBoundingClientRect();
    let flipped = false;
    let top = side === "top" ? r.top - t.height - 6 : r.bottom + 6;
    if (side === "top" && top < 4) {
      top = r.bottom + 6;
      flipped = true;
    } else if (side === "bottom" && top + t.height > window.innerHeight - 4) {
      top = r.top - t.height - 6;
      flipped = true;
    }
    const left = Math.max(8, Math.min(r.left + r.width / 2 - t.width / 2, window.innerWidth - t.width - 8));
    setPos({ top, left, flipped });
  }, [open, side]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onScroll = () => setOpen(false);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!isValidElement(children)) return children;
  const child = children as ReactElement<Record<string, unknown>>;
  const p = child.props as {
    onMouseEnter?: (e: unknown) => void;
    onMouseLeave?: (e: unknown) => void;
    onFocus?: (e: unknown) => void;
    onBlur?: (e: unknown) => void;
  };

  const show = (immediate: boolean) => {
    clearTimeout(timer.current);
    if (immediate) setOpen(true);
    else timer.current = setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setOpen(false);
    setPos(null);
  };

  return (
    <>
      {cloneElement(child, {
        ref: (el: HTMLElement | null) => {
          anchor.current = el;
        },
        "aria-describedby": open ? id : undefined,
        onMouseEnter: (e: unknown) => {
          p.onMouseEnter?.(e);
          show(false);
        },
        onMouseLeave: (e: unknown) => {
          p.onMouseLeave?.(e);
          hide();
        },
        onFocus: (e: unknown) => {
          p.onFocus?.(e);
          const el = anchor.current;
          if (el?.matches(":focus-visible")) show(true);
        },
        onBlur: (e: unknown) => {
          p.onBlur?.(e);
          hide();
        },
      })}
      {mounted &&
        open &&
        createPortal(
          <div
            ref={tip}
            id={id}
            role="tooltip"
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
            className="pointer-events-none fixed z-[70] max-w-64 rounded-md border border-line-strong bg-hover px-2 py-1 text-xs leading-snug text-text"
          >
            {content}
          </div>,
          document.body,
        )}
    </>
  );
}
