import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export type CardProps = Omit<HTMLAttributes<HTMLElement>, "title" | "className"> & {
  /** Titlu în antetul cardului (14px, semibold). */
  title?: ReactNode;
  /** Text secundar sub titlu. */
  description?: ReactNode;
  /** Acțiuni aliniate la dreapta în antet. */
  actions?: ReactNode;
  /** Bară de jos, separată prin hairline (ex. butoane de salvare). */
  footer?: ReactNode;
  /** Padding pentru corp: "md" 16px (implicit), "sm" 12px, "none" (ex. tabele). */
  padding?: "none" | "sm" | "md";
  /** Element HTML (implicit `section`). */
  as?: "section" | "div" | "article";
  /** Hover subtil (pentru carduri-link). */
  interactive?: boolean;
  className?: string;
  bodyClassName?: string;
  children?: ReactNode;
};

const PAD = { none: "", sm: "p-3", md: "p-4" } as const;

/** Suprafață bg-elev cu hairline, cu antet și subsol opționale. */
export function Card({
  title,
  description,
  actions,
  footer,
  padding = "md",
  as: Tag = "section",
  interactive,
  className,
  bodyClassName,
  children,
  ...rest
}: CardProps) {
  const hasHeader = title || description || actions;
  return (
    <Tag className={cx("card min-w-0", interactive && "card-hover", className)} {...rest}>
      {hasHeader && (
        <header
          className={cx(
            "flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-3.5",
            children != null && padding === "none" ? "border-b border-line pb-3" : "pb-0",
          )}
        >
          <div className="min-w-0">
            {title && <h2 className="text-md font-semibold leading-snug">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-none flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {children != null && (
        <div className={cx(PAD[padding], hasHeader && padding !== "none" && "pt-3", bodyClassName)}>
          {children}
        </div>
      )}
      {footer && (
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
          {footer}
        </footer>
      )}
    </Tag>
  );
}

export type SectionProps = Omit<HTMLAttributes<HTMLElement>, "title" | "className"> & {
  /** Titlul secțiunii (eyebrow uppercase, 11px, muted) — stil „TODAY'S PLAN”. */
  title?: ReactNode;
  /** Variantă de titlu: "eyebrow" (implicit) sau "heading" (15px, semibold). */
  titleStyle?: "eyebrow" | "heading";
  description?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  className?: string;
  children?: ReactNode;
};

/** Grupare fără suprafață: titlu + acțiuni, apoi conținut. Pentru ritmul paginii. */
export function Section({
  title,
  titleStyle = "eyebrow",
  description,
  actions,
  footer,
  className,
  children,
  ...rest
}: SectionProps) {
  return (
    <section className={cx("flex min-w-0 flex-col gap-3", className)} {...rest}>
      {(title || description || actions) && (
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            {title &&
              (titleStyle === "eyebrow" ? (
                <h2 className="eyebrow">{title}</h2>
              ) : (
                <h2 className="text-lg font-semibold leading-snug">{title}</h2>
              ))}
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-none flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
      {footer && <div className="flex flex-wrap items-center gap-2">{footer}</div>}
    </section>
  );
}
