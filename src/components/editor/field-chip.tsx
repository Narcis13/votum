import type { CSSProperties, ReactNode } from "react";
import { cx } from "@/components/ui";
import { FIELD_META, HUE_VAR, type Hue } from "@/components/envelopes/labels";
import type { FieldType } from "./types";

export type FieldChipProps = {
  type: FieldType;
  hue: Hue;
  /** Inițialele părții (ex. „IP”). */
  tag: string;
  /** Eticheta proprie a câmpului (text, bifă). */
  label?: string | null;
  /** Lățimea și înălțimea în pixeli (pentru conținut adaptiv). */
  pxWidth: number;
  pxHeight: number;
  selected?: boolean;
  /** Completat (vederea de detaliu). */
  done?: boolean;
  /** Valoare afișată în loc de etichetă (ex. textul completat). */
  value?: ReactNode;
  required?: boolean;
  className?: string;
  style?: CSSProperties;
};

/**
 * Câmpul așa cum apare pe hârtie: umplere tentată în nuanța părții, chenar de
 * 1px, tipul câmpului și inițialele părții. Folosit și în editor, și în detaliu.
 */
export function FieldChip({
  type,
  hue,
  tag,
  label,
  pxWidth,
  pxHeight,
  selected,
  done,
  value,
  required,
  className,
  style,
}: FieldChipProps) {
  const color = HUE_VAR[hue];
  const meta = FIELD_META[type];
  const tiny = pxWidth < 34 || pxHeight < 14;
  const narrow = pxWidth < 78;
  const text = value ?? (type === "checkbox" ? null : label || meta.label);
  const fontSize = Math.max(9, Math.min(12, pxHeight * 0.5));
  return (
    <div
      className={cx("absolute inset-0 flex items-center gap-1 overflow-hidden rounded-[3px] text-paper-ink", className)}
      style={{
        // aproape opac: eticheta rămâne lizibilă peste textul paginii
        background: done
          ? "color-mix(in srgb, color-mix(in srgb, var(--ok) 14%, var(--paper)) 92%, transparent)"
          : `color-mix(in srgb, color-mix(in srgb, ${color} 18%, var(--paper)) 92%, transparent)`,
        border: `${selected ? 2 : 1}px solid color-mix(in srgb, ${done ? "var(--ok)" : color} ${selected ? 100 : 75}%, transparent)`,
        padding: tiny ? 0 : `0 ${Math.min(6, pxWidth * 0.06)}px`,
        fontSize,
        lineHeight: 1.15,
        ...style,
      }}
    >
      {type === "checkbox" ? (
        <span className="m-auto font-bold" style={{ fontSize: Math.max(8, pxHeight * 0.7), color: "var(--paper-ink)" }}>
          {done ? "✓" : ""}
        </span>
      ) : (
        <>
          {!tiny && text != null && (
            <span className={cx("min-w-0 flex-1 truncate", type === "signature" && !value ? "font-semibold" : "font-medium")}>
              {done && !value ? "✓ " : ""}
              {text}
              {required === false && !done && !narrow ? <span className="font-normal opacity-60"> · opțional</span> : null}
            </span>
          )}
          {!tiny && !narrow && (
            <span
              className="num flex-none rounded-[3px] px-1 font-bold tracking-[0.02em]"
              style={{ background: done ? "var(--ok)" : color, color: "var(--on-accent)", fontSize: Math.max(8, fontSize - 2), lineHeight: 1.5 }}
            >
              {tag}
            </span>
          )}
        </>
      )}
    </div>
  );
}
