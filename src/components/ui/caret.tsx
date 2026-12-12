import { cx } from "./cx";

export type CaretProps = { direction?: "down" | "up" | "right"; className?: string };

/** Chevron funcțional (select, meniuri, dezvăluire). 8×5px, moștenește culoarea. */
export function Caret({ direction = "down", className }: CaretProps) {
  const rot = direction === "up" ? "rotate-180" : direction === "right" ? "-rotate-90" : "";
  return (
    <svg aria-hidden width="8" height="5" viewBox="0 0 8 5" fill="none" className={cx("flex-none", rot, className)}>
      <path d="M1 1l3 3 3-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
