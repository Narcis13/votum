import type { ReactNode } from "react";
import { cx } from "./cx";

export type Step = { label: ReactNode; description?: ReactNode };

export type StepperProps = {
  steps: Step[];
  /** Indexul pasului curent (de la 0). Pașii anteriori sunt „finalizați”. */
  current: number;
  /** Dacă e dat, pașii finalizați devin butoane (înapoi în wizard). */
  onStepClick?: (index: number) => void;
  className?: string;
};

/** Pașii unui wizard, orizontal, cu numere (nu iconițe). Pe mobil: „Pasul 2 din 4 · Nume”. */
export function Stepper({ steps, current, onStepClick, className }: StepperProps) {
  const cur = steps[current];
  return (
    <nav aria-label="Pași" className={className}>
      {/* Mobil */}
      <div className="sm:hidden">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-semibold">{cur?.label}</span>
          <span className="num flex-none text-xs text-muted">
            Pasul {current + 1} din {steps.length}
          </span>
        </div>
        <div className="mt-2 flex gap-1" aria-hidden>
          {steps.map((_, i) => (
            <span key={i} className={cx("h-1 flex-1 rounded-full", i <= current ? "bg-accent" : "bg-hover")} />
          ))}
        </div>
      </div>
      {/* Desktop */}
      <ol className="hidden items-center gap-3 sm:flex">
        {steps.map((s, i) => {
          const done = i < current;
          const active = i === current;
          const clickable = done && onStepClick;
          const content = (
            <>
              <span
                className={cx(
                  "num grid h-5 w-5 flex-none place-items-center rounded-full border text-[11px] font-semibold",
                  active && "border-accent bg-accent text-on-accent",
                  done && "border-accent/50 bg-accent-fill text-accent",
                  !active && !done && "border-line-strong text-faint",
                )}
              >
                {i + 1}
              </span>
              <span className="min-w-0 text-left">
                <span className={cx("block truncate text-sm leading-tight", active ? "font-semibold text-text" : done ? "text-text" : "text-muted")}>
                  {s.label}
                </span>
                {s.description && <span className="block truncate text-xs text-muted">{s.description}</span>}
              </span>
            </>
          );
          return (
            <li key={i} className="flex min-w-0 flex-1 items-center gap-3 last:flex-none" aria-current={active ? "step" : undefined}>
              {clickable ? (
                <button
                  type="button"
                  onClick={() => onStepClick(i)}
                  className="-m-1 flex min-w-0 cursor-pointer items-center gap-2 rounded-md p-1 transition-colors duration-[120ms] hover:bg-hover"
                >
                  {content}
                </button>
              ) : (
                <span className="flex min-w-0 items-center gap-2">{content}</span>
              )}
              {i < steps.length - 1 && (
                <span aria-hidden className={cx("h-px min-w-4 flex-1", done ? "bg-accent/60" : "bg-line")} />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
