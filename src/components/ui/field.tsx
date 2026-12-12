"use client";

import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Caret } from "./caret";
import { cx } from "./cx";

export type ControlSize = "sm" | "md" | "lg";

/** Înălțimi: sm 32px · md 36px (implicit) · lg 44px. Aliniază sm cu Button md (32px). */
const INPUT_SIZE: Record<ControlSize, string> = {
  sm: "h-8 py-0 px-2.5",
  md: "h-9 py-0",
  lg: "h-11 py-0 px-3 text-md",
};

/* ------------------------------------------------------------- primitive */

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  size?: ControlSize;
  invalid?: boolean;
  ref?: Ref<HTMLInputElement>;
};

export function Input({ size = "md", invalid, className, ...rest }: InputProps) {
  return (
    <input
      className={cx("input", INPUT_SIZE[size], className)}
      aria-invalid={invalid || rest["aria-invalid"] || undefined}
      {...rest}
    />
  );
}

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  invalid?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
};

export function Textarea({ invalid, className, rows = 4, ...rest }: TextareaProps) {
  return (
    <textarea
      rows={rows}
      className={cx("textarea", className)}
      aria-invalid={invalid || rest["aria-invalid"] || undefined}
      {...rest}
    />
  );
}

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> & {
  size?: ControlSize;
  invalid?: boolean;
  options?: SelectOption[];
  /** Opțiune goală inițială (valoare ""), dezactivată. */
  placeholder?: string;
  ref?: Ref<HTMLSelectElement>;
};

export function Select({ size = "md", invalid, options, placeholder, className, children, ...rest }: SelectProps) {
  return (
    <span className={cx("relative block", className)}>
      <select
        className={cx("select", INPUT_SIZE[size], size === "lg" ? "pr-8" : "")}
        aria-invalid={invalid || rest["aria-invalid"] || undefined}
        {...rest}
      >
        {placeholder !== undefined && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options?.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
        {children}
      </select>
      <Caret className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
    </span>
  );
}

/* ----------------------------------------------------------------- Field */

type FieldBase = {
  label?: ReactNode;
  /** Element aliniat la dreapta etichetei (ex. link „Ai uitat parola?”). */
  labelAside?: ReactNode;
  hint?: ReactNode;
  /** Mesaj de eroare; setează aria-invalid și înlocuiește hint-ul. */
  error?: ReactNode;
  /** Afișează „opțional” lângă etichetă. */
  optional?: boolean;
  /** Contor „n / maxLength” (necesită maxLength). */
  counter?: boolean;
  /** Clase pentru wrapper. */
  className?: string;
  /** Clase pentru controlul propriu-zis. */
  controlClassName?: string;
};

export type FieldInputProps = FieldBase & { as?: "input" } & Omit<InputProps, "className"> & {
    /** Pentru type="password": buton text „Arată / Ascunde”. */
    revealable?: boolean;
  };
export type FieldTextareaProps = FieldBase & { as: "textarea" } & Omit<TextareaProps, "className">;
export type FieldSelectProps = FieldBase & { as: "select" } & Omit<SelectProps, "className">;
export type FieldProps = FieldInputProps | FieldTextareaProps | FieldSelectProps;

/**
 * Etichetă + control + hint/eroare, legate accesibil (htmlFor, aria-describedby).
 * `as`: "input" (implicit) · "textarea" · "select".
 */
export function Field(props: FieldProps) {
  const { label, labelAside, hint, error, optional, counter, className, controlClassName, ...control } = props;
  const autoId = useId();
  const id = control.id ?? autoId;
  const hintId = `${id}-hint`;
  const maxLength = "maxLength" in control ? control.maxLength : undefined;

  const controlled = "value" in control && control.value !== undefined;
  const [innerLen, setInnerLen] = useState(() =>
    "defaultValue" in control && control.defaultValue != null ? String(control.defaultValue).length : 0,
  );
  const length = controlled ? String((control as { value?: unknown }).value ?? "").length : innerLen;
  const [revealed, setRevealed] = useState(false);

  const describedBy = cx(error || hint ? hintId : undefined, control["aria-describedby"]) || undefined;
  const invalid = Boolean(error) || undefined;

  let node: ReactNode;
  if (control.as === "textarea") {
    const { as: _as, onChange, ...rest } = control;
    void _as;
    node = (
      <Textarea
        {...rest}
        id={id}
        invalid={invalid}
        aria-describedby={describedBy}
        className={controlClassName}
        onChange={(e) => {
          setInnerLen(e.target.value.length);
          onChange?.(e);
        }}
      />
    );
  } else if (control.as === "select") {
    const { as: _as, ...rest } = control;
    void _as;
    node = <Select {...rest} id={id} invalid={invalid} aria-describedby={describedBy} className={controlClassName} />;
  } else {
    const { as: _as, revealable, onChange, type, size = "md", ...rest } = control as FieldInputProps;
    void _as;
    const canReveal = revealable && type === "password";
    node = (
      <span className="relative block">
        <Input
          {...rest}
          size={size}
          id={id}
          type={canReveal && revealed ? "text" : type}
          invalid={invalid}
          aria-describedby={describedBy}
          className={cx(canReveal && "pr-16", controlClassName)}
          onChange={(e) => {
            setInnerLen(e.target.value.length);
            onChange?.(e);
          }}
        />
        {canReveal && (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-pressed={revealed}
            aria-controls={id}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded px-2 py-0.5 text-xs font-semibold text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text"
          >
            {revealed ? "Ascunde" : "Arată"}
          </button>
        )}
      </span>
    );
  }

  const over = maxLength != null && length > maxLength;
  const near = maxLength != null && length >= maxLength * 0.9;

  return (
    <div className={cx("relative flex min-w-0 flex-col", className)}>
      {(label || labelAside || (counter && maxLength)) && (
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          {label ? (
            <label htmlFor={id} className="text-sm font-semibold text-muted">
              {label}
              {optional && <span className="ml-1.5 font-normal text-faint">opțional</span>}
            </label>
          ) : (
            <span />
          )}
          {counter && maxLength && !labelAside ? (
            <span
              className={cx("num text-xs", over ? "font-semibold text-danger" : near ? "text-warn" : "text-faint")}
              aria-live="polite"
            >
              {length} / {maxLength}
            </span>
          ) : null}
        </div>
      )}
      {node}
      {/* După control în DOM, ca Tab să meargă întâi în câmp; vizual stă în rândul etichetei. */}
      {labelAside && <span className="absolute right-0 top-px text-xs leading-[17px]">{labelAside}</span>}
      {(error || hint) && (
        <p id={hintId} className={cx("mt-1.5 text-xs leading-snug", error ? "text-danger" : "text-muted")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}
