import type { ReactNode } from "react";
import { cx } from "./cx";

export type EmptyStateProps = {
  title: ReactNode;
  description?: ReactNode;
  /** Unul sau două butoane. */
  action?: ReactNode;
  /** Rând mic sub acțiuni (ex. un link spre ghid). */
  footnote?: ReactNode;
  /** "card" = în propria suprafață punctată (implicit); "plain" = fără chenar (în interiorul unui Card). */
  variant?: "card" | "plain";
  /** Aliniere: centrat (implicit) sau la stânga. */
  align?: "center" | "start";
  className?: string;
};

/** Stare goală tipografică — fără ilustrații. Spune ce lipsește și ce faci mai departe. */
export function EmptyState({
  title,
  description,
  action,
  footnote,
  variant = "card",
  align = "center",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cx(
        "flex flex-col gap-1.5 px-6 py-12 sm:py-14",
        align === "center" ? "items-center text-center" : "items-start text-left",
        variant === "card" && "rounded-lg border border-dashed border-line-strong",
        className,
      )}
    >
      <h2 className="text-lg font-semibold leading-snug text-balance">{title}</h2>
      {description && <p className="max-w-[46ch] text-base text-muted text-pretty">{description}</p>}
      {action && <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
      {footnote && <div className="mt-3 text-sm text-faint">{footnote}</div>}
    </div>
  );
}
