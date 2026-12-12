import { cx } from "./cx";

export type SpinnerProps = {
  /** sm = 12px, md = 14px, lg = 18px. Implicit: mărimea fontului părintelui (1em). */
  size?: "sm" | "md" | "lg";
  /** Text pentru cititoare de ecran. */
  label?: string;
  className?: string;
};

const SIZES = { sm: "text-[12px]", md: "text-[14px]", lg: "text-[18px]" } as const;

/** Inel discret care se rotește; moștenește culoarea textului. */
export function Spinner({ size, label = "Se încarcă", className }: SpinnerProps) {
  return (
    <span role="status" className={cx("inline-flex items-center", size && SIZES[size], className)}>
      <span className="spinner" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}
