"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { cx } from "./cx";

/* ---------------------------------------------------------------- Checkbox */

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> & {
  label?: ReactNode;
  description?: ReactNode;
  /** Stare mixtă (ex. „selectează tot” parțial). */
  indeterminate?: boolean;
  ref?: Ref<HTMLInputElement>;
};

/** Checkbox nativ stilizat, cu etichetă și descriere opționale. */
export function Checkbox({ label, description, indeterminate, className, id, ref, disabled, ...rest }: CheckboxProps) {
  const autoId = useId();
  const cid = id ?? autoId;
  const input = (
    <input
      ref={(el) => {
        if (el) el.indeterminate = Boolean(indeterminate);
        if (typeof ref === "function") ref(el);
        else if (ref) (ref as { current: HTMLInputElement | null }).current = el;
      }}
      id={cid}
      type="checkbox"
      disabled={disabled}
      aria-describedby={description ? `${cid}-d` : undefined}
      className={cx("checkbox", !label && className, label && "disabled:opacity-100")}
      {...rest}
    />
  );
  if (!label) return input;
  return (
    <div className={cx("flex items-start gap-2.5", disabled && "opacity-60", className)}>
      <span className="flex h-[19px] items-center">{input}</span>
      <label htmlFor={cid} className={cx("min-w-0 select-none", disabled ? "cursor-not-allowed" : "cursor-pointer")}>
        <span className="block leading-[19px]">{label}</span>
        {description && (
          <span id={`${cid}-d`} className="mt-0.5 block text-sm text-muted">
            {description}
          </span>
        )}
      </label>
    </div>
  );
}

/* ------------------------------------------------------------------ Switch */

export type SwitchProps = {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  /** Trimite „on” în formulare când e activ. */
  name?: string;
  id?: string;
  /** "start" = comutator apoi etichetă (implicit); "between" = rând de setări (etichetă stânga, comutator dreapta). */
  layout?: "start" | "between";
  className?: string;
};

/** Comutator on/off (role="switch"). Pentru setări cu efect imediat. */
export function Switch({
  checked,
  defaultChecked = false,
  onCheckedChange,
  label,
  description,
  disabled,
  name,
  id,
  layout = "start",
  className,
}: SwitchProps) {
  const autoId = useId();
  const sid = id ?? autoId;
  const [inner, setInner] = useState(defaultChecked);
  const on = checked ?? inner;

  const button = (
    <button
      id={sid}
      type="button"
      role="switch"
      aria-checked={on}
      aria-describedby={description ? `${sid}-d` : undefined}
      disabled={disabled}
      onClick={() => {
        const next = !on;
        if (checked === undefined) setInner(next);
        onCheckedChange?.(next);
      }}
      className={cx(
        "relative inline-flex h-4 w-7 flex-none cursor-pointer items-center rounded-full border transition-colors duration-[120ms] disabled:cursor-not-allowed",
        !label && "disabled:opacity-45",
        on ? "border-accent bg-accent" : "border-line-strong bg-hover hover:border-muted",
      )}
    >
      <span
        aria-hidden
        className={cx(
          "absolute h-2.5 w-2.5 rounded-full transition-[left,background-color] duration-[120ms]",
          on ? "left-[13px] bg-on-accent" : "left-[2px] bg-muted",
        )}
      />
      {name && <input type="hidden" name={name} value={on ? "on" : ""} />}
    </button>
  );

  if (!label) return <span className={className}>{button}</span>;
  return (
    <div
      className={cx(
        "flex items-start gap-2.5",
        layout === "between" && "flex-row-reverse justify-between gap-6",
        disabled && "opacity-60",
        className,
      )}
    >
      <span className="flex h-[19px] items-center">{button}</span>
      <label htmlFor={sid} className={cx("min-w-0 select-none", disabled ? "cursor-not-allowed" : "cursor-pointer")}>
        <span className="block leading-[19px]">{label}</span>
        {description && (
          <span id={`${sid}-d`} className="mt-0.5 block text-sm text-muted">
            {description}
          </span>
        )}
      </label>
    </div>
  );
}

/* -------------------------------------------------------------- RadioGroup */

export type RadioOption = {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  /** Element dreapta (ex. Badge „PRO”, preț). */
  aside?: ReactNode;
  disabled?: boolean;
};

export type RadioGroupProps = {
  name: string;
  options: RadioOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Legenda grupului. */
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** "list" (implicit) sau "cards" — opțiuni în chenare, selecția cu accent. */
  variant?: "list" | "cards";
  orientation?: "vertical" | "horizontal";
  disabled?: boolean;
  className?: string;
};

/** Grup de radio native (săgețile funcționează nativ). */
export function RadioGroup({
  name,
  options,
  value,
  defaultValue,
  onValueChange,
  label,
  hint,
  error,
  variant = "list",
  orientation = "vertical",
  disabled,
  className,
}: RadioGroupProps) {
  const baseId = useId();
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  const cards = variant === "cards";

  return (
    <fieldset
      className={cx("min-w-0", className)}
      disabled={disabled}
      aria-describedby={error || hint ? `${baseId}-h` : undefined}
      aria-invalid={error ? true : undefined}
    >
      {label && <legend className="mb-2 text-sm font-semibold text-muted">{label}</legend>}
      <div
        className={cx(
          "flex",
          orientation === "horizontal" ? "flex-col gap-2 sm:flex-row sm:flex-wrap" : "flex-col",
          cards ? "gap-2" : orientation === "vertical" ? "gap-2.5" : "sm:gap-x-5",
        )}
      >
        {options.map((o) => {
          const oid = `${baseId}-${o.value}`;
          const selected = current === o.value;
          return (
            <label
              key={o.value}
              htmlFor={oid}
              className={cx(
                "flex min-w-0 items-start gap-2.5",
                cards &&
                  "flex-1 rounded-lg border px-3 py-2.5 transition-colors duration-[120ms] has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                cards && (selected ? "border-accent bg-accent-fill-soft" : "border-line hover:border-line-strong"),
                o.disabled || disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
              )}
            >
              <span className="flex h-[19px] items-center">
                <input
                  id={oid}
                  type="radio"
                  name={name}
                  value={o.value}
                  className={cx("radio disabled:opacity-100", cards && "focus-visible:outline-none")}
                  disabled={o.disabled}
                  checked={value !== undefined ? selected : undefined}
                  defaultChecked={value === undefined ? defaultValue === o.value : undefined}
                  onChange={() => {
                    setInner(o.value);
                    onValueChange?.(o.value);
                  }}
                  aria-describedby={o.description ? `${oid}-d` : undefined}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cx("block leading-[19px]", cards && selected && "font-semibold")}>{o.label}</span>
                {o.description && (
                  <span id={`${oid}-d`} className="mt-0.5 block text-sm text-muted">
                    {o.description}
                  </span>
                )}
              </span>
              {o.aside && <span className="flex-none leading-[19px]">{o.aside}</span>}
            </label>
          );
        })}
      </div>
      {(error || hint) && (
        <p id={`${baseId}-h`} className={cx("mt-2 text-xs", error ? "text-danger" : "text-muted")}>
          {error || hint}
        </p>
      )}
    </fieldset>
  );
}
