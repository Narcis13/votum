import type { ReactNode } from "react";
import { cx } from "./cx";

export type MessageTone = "error" | "warn" | "ok" | "info";

export type MessageProps = {
  tone?: MessageTone;
  /** Rând îngroșat deasupra textului. */
  title?: ReactNode;
  /** Acțiune aliniată la dreapta (ex. un Button sm sau un link). */
  action?: ReactNode;
  /** Afișează „✕” pentru închidere. */
  onDismiss?: () => void;
  className?: string;
  children?: ReactNode;
};

const TONE: Record<MessageTone, string> = {
  error: "msg-error",
  warn: "msg-warn",
  ok: "msg-ok",
  info: "msg-info",
};

/**
 * Callout de status. Erorile sunt anunțate imediat (role="alert"),
 * restul politicos (role="status").
 */
export function Message({ tone = "info", title, action, onDismiss, className, children }: MessageProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx("msg flex items-start gap-3 leading-[1.5]", TONE[tone], className)}
    >
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className={cx(title && "mt-0.5", tone !== "info" && title && "opacity-90")}>{children}</div>}
      </div>
      {action && <div className="flex flex-none items-center gap-2 self-center">{action}</div>}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Închide mesajul"
          className="-mr-1 -mt-0.5 grid h-5 w-5 flex-none cursor-pointer place-items-center rounded text-[10px] opacity-70 transition-opacity duration-[120ms] hover:opacity-100"
        >
          ✕
        </button>
      )}
    </div>
  );
}
