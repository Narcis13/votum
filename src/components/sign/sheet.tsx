"use client";

import { useId, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/components/ui/cx";
import { useMounted, useOverlay } from "@/components/ui/use-overlay";

export type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Zona de acțiuni lipită jos (butonul principal). */
  footer?: ReactNode;
  /** false în timpul unei trimiteri: fără Esc / click pe fundal. */
  dismissible?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Lățimea pe desktop (implicit 560). */
  width?: number;
  testId?: string;
};

/**
 * Foaie de jos pe telefon (ancorată jos, cu zona sigură iOS), dialog centrat pe
 * ecrane mari. Capcană de focus, Esc, blocarea derulării (din kitul UI).
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  dismissible = true,
  initialFocusRef,
  width = 560,
  testId,
}: SheetProps) {
  const mounted = useMounted();
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const downOnScrim = useRef(false);
  useOverlay({ open, onClose, panelRef, initialFocusRef, dismissible });
  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--scrim)] sm:items-center sm:p-6"
      onMouseDown={(e) => {
        downOnScrim.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (dismissible && downOnScrim.current && e.target === e.currentTarget) onClose();
        downOnScrim.current = false;
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        data-testid={testId}
        style={{ maxWidth: width }}
        className={cx(
          "flex max-h-[calc(100dvh-24px)] w-full flex-col border border-line bg-elev shadow-[var(--shadow-modal)] outline-none",
          "rounded-t-[12px] border-b-0 sm:max-h-[calc(100dvh-48px)] sm:rounded-lg sm:border-b",
        )}
      >
        <div className="flex flex-none items-start justify-between gap-3 px-5 pb-2 pt-4 [@media(max-height:520px)]:pt-2">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[18px] font-semibold leading-snug">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-[14px] leading-relaxed text-muted [@media(max-height:520px)]:sr-only">
                {description}
              </p>
            )}
          </div>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              data-overlay-close="true"
              aria-label="Închide"
              className="-mr-2 -mt-1 grid h-11 w-11 flex-none cursor-pointer place-items-center rounded-md text-[14px] text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text"
            >
              ✕
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 pt-2">{children}</div>
        {footer && (
          <div className="flex-none border-t border-line px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
