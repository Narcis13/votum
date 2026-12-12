"use client";

import { useId, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Button } from "./button";
import { cx } from "./cx";
import { Message } from "./message";
import { useMounted, useOverlay } from "./use-overlay";

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-overlay-close="true"
      aria-label="Închide"
      className="-mr-1.5 grid h-7 w-7 flex-none cursor-pointer place-items-center rounded-md text-[11px] text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text"
    >
      ✕
    </button>
  );
}

/** Închidere la click pe scrim doar dacă și apăsarea a început pe scrim (nu la selectare de text). */
function useScrimClose(onClose: () => void, enabled: boolean) {
  const downOnScrim = useRef(false);
  return {
    onMouseDown: (e: MouseEvent) => {
      downOnScrim.current = e.target === e.currentTarget;
    },
    onClick: (e: MouseEvent) => {
      if (enabled && downOnScrim.current && e.target === e.currentTarget) onClose();
      downOnScrim.current = false;
    },
  };
}

/* -------------------------------------------------------------------- Modal */

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Butoane în subsol, aliniate la dreapta (pe mobil: lățime completă, primarul sus). */
  footer?: ReactNode;
  /** sm 400px · md 480px (implicit) · lg 640px · xl 820px */
  size?: "sm" | "md" | "lg" | "xl";
  /** false = nu se închide la Esc / click pe scrim (ex. în timpul unei salvări). */
  dismissible?: boolean;
  /** Elementul care primește focus la deschidere (altfel: [data-autofocus] sau primul focusabil). */
  initialFocusRef?: RefObject<HTMLElement | null>;
  hideClose?: boolean;
  className?: string;
};

const MODAL_W = { sm: "max-w-[400px]", md: "max-w-[480px]", lg: "max-w-[640px]", xl: "max-w-[820px]" } as const;

/** Dialog modal: capcană de focus, Esc, click pe scrim, blocarea derulării. */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  dismissible = true,
  initialFocusRef,
  hideClose,
  className,
}: ModalProps) {
  const mounted = useMounted();
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  useOverlay({ open, onClose, panelRef, initialFocusRef, dismissible });
  const scrim = useScrimClose(onClose, dismissible);
  if (!mounted || !open) return null;

  return createPortal(
    <div className="scrim" {...scrim}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cx("modal flex flex-col outline-none", MODAL_W[size], className)}
      >
        <div className="flex items-start justify-between gap-4 px-5 pb-1 pt-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold leading-snug">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-base text-muted text-pretty">
                {description}
              </p>
            )}
          </div>
          {!hideClose && <CloseButton onClick={onClose} />}
        </div>
        {children != null && <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-3">{children}</div>}
        {children == null && <div className="h-3" />}
        {footer && (
          <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-3.5 max-sm:*:w-full sm:flex-row sm:items-center sm:justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------ ConfirmDialog */

export type ConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  /** Poate fi async: butonul arată loading; o eroare aruncată e afișată în dialog. */
  onConfirm: () => void | Promise<unknown>;
  title: ReactNode;
  description?: ReactNode;
  /** Conținut suplimentar (ex. un câmp „motiv”). */
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" (implicit) pentru acțiuni distructive; focusul pornește pe Anulează. */
  tone?: "danger" | "primary";
  /** Cere tastarea exactă a acestui text înainte de confirmare (ex. numele organizației). */
  confirmText?: string;
};

/** Confirmare pentru acțiuni ireversibile (anulare plic, ștergere cheie API…). */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  children,
  confirmLabel = "Confirmă",
  cancelLabel = "Anulează",
  tone = "danger",
  confirmText,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const cancelRef = useRef<HTMLButtonElement>(null);
  const typeRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  function close() {
    if (busy) return;
    setError(null);
    setTyped("");
    onClose();
  }

  async function confirm() {
    if (confirmText && typed.trim() !== confirmText) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      setBusy(false);
      setTyped("");
      onClose();
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Acțiunea nu a reușit. Încearcă din nou.");
    }
  }

  const blocked = Boolean(confirmText) && typed.trim() !== confirmText;

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      description={description}
      size="sm"
      dismissible={!busy}
      initialFocusRef={confirmText ? typeRef : tone === "danger" ? cancelRef : undefined}
      footer={
        <>
          <Button ref={cancelRef} onClick={close} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={confirm}
            loading={busy}
            disabled={blocked}
            data-autofocus={tone === "primary" && !confirmText ? "true" : undefined}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {(children || confirmText || error) && (
        <div className="flex flex-col gap-3">
          {children}
          {confirmText && (
            <div>
              <label htmlFor={inputId} className="label">
                Scrie <span className="font-semibold text-text">{confirmText}</span> pentru confirmare
              </label>
              <input
                id={inputId}
                ref={typeRef}
                className="input h-9 py-0"
                value={typed}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !blocked) confirm();
                }}
              />
            </div>
          )}
          {error && <Message tone="error">{error}</Message>}
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------- Drawer */

export type DrawerProps = {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Partea din care intră (implicit dreapta). */
  side?: "right" | "left";
  /** Lățime maximă în px (implicit 440). Pe mobil ocupă tot ecranul minus 40px. */
  width?: number;
  /** Etichetă accesibilă când nu există titlu vizibil. */
  ariaLabel?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
  bodyClassName?: string;
};

/** Panou lateral modal (detalii, filtre, navigarea pe mobil). */
export function Drawer({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  side = "right",
  width = 440,
  ariaLabel,
  initialFocusRef,
  className,
  bodyClassName,
}: DrawerProps) {
  const mounted = useMounted();
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useOverlay({ open, onClose, panelRef, initialFocusRef });
  const scrim = useScrimClose(onClose, true);
  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 bg-[var(--scrim)]" {...scrim}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : ariaLabel}
        tabIndex={-1}
        style={{ maxWidth: width }}
        className={cx(
          "absolute inset-y-0 flex w-[calc(100%-40px)] flex-col bg-elev shadow-[var(--shadow-modal)] outline-none",
          side === "right" ? "right-0 border-l border-line" : "left-0 border-r border-line",
          className,
        )}
      >
        {title ? (
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5">
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-semibold leading-snug">
                {title}
              </h2>
              {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
            </div>
            <CloseButton onClick={onClose} />
          </div>
        ) : null}
        <div className={cx("min-h-0 flex-1 overflow-y-auto", title ? "p-5" : "", bodyClassName)}>{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}
