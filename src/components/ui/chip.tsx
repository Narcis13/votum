import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export type ChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
  /** Stare selectată (accent). Setează aria-pressed când chip-ul e interactiv. */
  active?: boolean;
  /** Afișează un „✕” care apelează onRemove (chip-ul devine static). */
  onRemove?: () => void;
  removeLabel?: string;
  /** "static" = `<span>` neinteractiv. Implicit: buton dacă are onClick, altfel static. */
  as?: "button" | "static";
  className?: string;
  children?: ReactNode;
};

/** Pastilă conturată pentru filtre, etichete (tag-uri) și selecții. */
export function Chip({
  active,
  onRemove,
  removeLabel = "Elimină",
  as,
  className,
  children,
  onClick,
  type = "button",
  ...rest
}: ChipProps) {
  const interactive = as ? as === "button" : Boolean(onClick) && !onRemove;
  const cls = cx(
    "chip",
    active && "chip-active",
    !interactive && "cursor-default hover:text-muted hover:border-line",
    !interactive && active && "hover:text-accent hover:border-accent",
    onRemove && "pr-1",
    className,
  );
  if (interactive) {
    return (
      <button type={type} className={cls} aria-pressed={active ?? undefined} onClick={onClick} {...rest}>
        {children}
      </button>
    );
  }
  return (
    <span className={cls}>
      {children}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${removeLabel}${typeof children === "string" ? ` ${children}` : ""}`}
          className="-my-px ml-0.5 inline-grid h-4 w-4 cursor-pointer place-items-center rounded-full text-[9px] text-faint transition-colors duration-[120ms] hover:bg-hover hover:text-text"
        >
          ✕
        </button>
      )}
    </span>
  );
}
