"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cx } from "./cx";

export type ToastTone = "info" | "ok" | "warn" | "error";

export type ToastOptions = {
  title: ReactNode;
  description?: ReactNode;
  tone?: ToastTone;
  /** Buton text în toast (ex. „Anulează”, „Vezi”). */
  action?: { label: string; onClick: () => void };
  /** ms până la închidere; 0 = rămâne până e închis. Implicit 4500 (erori: 7000). */
  duration?: number;
};

type ToastEntry = ToastOptions & { id: number };

export type ToastApi = {
  show: (opts: ToastOptions) => number;
  success: (title: ReactNode, description?: ReactNode) => number;
  error: (title: ReactNode, description?: ReactNode) => number;
  info: (title: ReactNode, description?: ReactNode) => number;
  warn: (title: ReactNode, description?: ReactNode) => number;
  dismiss: (id: number) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const DOT: Record<ToastTone, string> = {
  info: "bg-accent",
  ok: "bg-ok",
  warn: "bg-warn",
  error: "bg-danger",
};

function ToastItem({ t, onDismiss }: { t: ToastEntry; onDismiss: (id: number) => void }) {
  const duration = t.duration ?? (t.tone === "error" ? 7000 : 4500);
  const [paused, setPaused] = useState(false);
  const remaining = useRef(duration);
  const started = useRef(0);

  useEffect(() => {
    if (duration === 0 || paused) return;
    started.current = Date.now();
    const timer = setTimeout(() => onDismiss(t.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - started.current;
    };
  }, [paused, duration, onDismiss, t.id]);

  return (
    <div
      role={t.tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex w-full items-start gap-2.5 rounded-lg border border-line-strong bg-hover py-2.5 pl-3 pr-2 text-base"
    >
      <span aria-hidden className={cx("mt-[6px] h-1.5 w-1.5 flex-none rounded-full", DOT[t.tone ?? "info"])} />
      <div className="min-w-0 flex-1">
        <div className="font-semibold leading-snug">{t.title}</div>
        {t.description && <div className="mt-0.5 text-sm text-muted">{t.description}</div>}
      </div>
      {t.action && (
        <button
          type="button"
          className="flex-none cursor-pointer rounded px-1.5 py-0.5 text-sm font-semibold text-accent transition-colors duration-[120ms] hover:text-accent-hover"
          onClick={() => {
            t.action?.onClick();
            onDismiss(t.id);
          }}
        >
          {t.action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Închide notificarea"
        onClick={() => onDismiss(t.id)}
        className="grid h-5 w-5 flex-none cursor-pointer place-items-center rounded text-[10px] text-faint transition-colors duration-[120ms] hover:text-text"
      >
        ✕
      </button>
    </div>
  );
}

/** Montat o singură dată, în layout-ul rădăcină. Toast-urile apar jos-dreapta (jos pe mobil). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const api = useMemo<ToastApi>(() => {
    const show = (opts: ToastOptions) => {
      const id = ++seq.current;
      setToasts((list) => [...list.slice(-3), { ...opts, id }]);
      return id;
    };
    return {
      show,
      success: (title, description) => show({ title, description, tone: "ok" }),
      error: (title, description) => show({ title, description, tone: "error" }),
      info: (title, description) => show({ title, description, tone: "info" }),
      warn: (title, description) => show({ title, description, tone: "warn" }),
      dismiss,
    };
  }, [dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notificări"
        role="region"
        className="pointer-events-none fixed inset-x-3 bottom-3 z-[80] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[360px]"
      >
        {toasts.map((t) => (
          <ToastItem key={t.id} t={t} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** `const toast = useToast(); toast.success("Plic trimis");` */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast() trebuie folosit sub <ToastProvider> (montat în layout-ul rădăcină).");
  return ctx;
}
