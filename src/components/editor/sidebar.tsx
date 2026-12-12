"use client";

import type { PointerEvent as ReactPointerEvent } from "react";
import { cx } from "@/components/ui";
import { FIELD_META, FIELD_ORDER, HUE_VAR, type Hue } from "@/components/envelopes/labels";
import type { EditorParty, FieldType } from "./types";

export type PartyView = EditorParty & { hue: Hue; tag: string; count: number; signatures: number };

export function PartySwatch({ hue, tag, size = "md" }: { hue: Hue; tag: string; size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden
      className={cx(
        "num inline-grid flex-none place-items-center rounded-[4px] font-bold tracking-[0.02em]",
        size === "sm" ? "h-4 min-w-4 px-0.5 text-[9px]" : "h-6 min-w-6 px-1 text-[10px]",
      )}
      style={{
        background: `color-mix(in srgb, ${HUE_VAR[hue]} 20%, transparent)`,
        color: HUE_VAR[hue],
        boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${HUE_VAR[hue]} 45%, transparent)`,
      }}
    >
      {tag}
    </span>
  );
}

/** Lista părților: alegi pentru cine plasezi câmpurile; arată câte câmpuri are fiecare. */
export function PartyList({
  parties,
  active,
  onSelect,
  title,
}: {
  parties: PartyView[];
  active: string | null;
  onSelect: (id: string) => void;
  title: string;
}) {
  return (
    <div>
      <div className="eyebrow mb-2 px-1">{title}</div>
      <div role="radiogroup" aria-label={title} className="flex flex-col gap-1">
        {parties.map((p) => {
          const on = p.id === active;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onSelect(p.id)}
              className={cx(
                "flex w-full cursor-pointer items-center gap-2.5 rounded-md border px-2 py-1.5 text-left transition-colors duration-[120ms]",
                on ? "border-line-strong bg-hover" : "border-transparent hover:bg-hover",
              )}
            >
              <PartySwatch hue={p.hue} tag={p.tag} />
              <span className="min-w-0 flex-1">
                <span className={cx("block truncate text-base leading-tight", on ? "font-semibold text-text" : "text-text")}>
                  {p.label}
                </span>
                <span className={cx("block truncate text-xs leading-tight", p.signatures === 0 ? "text-warn" : "text-muted")}>
                  {p.count === 0
                    ? "niciun câmp"
                    : `${p.count} ${p.count === 1 ? "câmp" : "câmpuri"}${p.signatures === 0 ? " · fără semnătură" : ""}`}
                </span>
              </span>
              {on && (
                <span aria-hidden className="flex-none text-xs text-accent">
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Paleta celor 8 tipuri: tragi pe pagină sau apeși apoi apeși pe pagină. */
export function Palette({
  armed,
  onItemPointerDown,
  onArm,
  disabled,
}: {
  armed: FieldType | null;
  onItemPointerDown: (type: FieldType, e: ReactPointerEvent<HTMLButtonElement>) => void;
  onArm: (type: FieldType) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <div className="eyebrow mb-2 px-1">Câmpuri</div>
      <div className="flex flex-col gap-1">
        {FIELD_ORDER.map((t) => {
          const m = FIELD_META[t];
          const on = armed === t;
          return (
            <button
              key={t}
              type="button"
              disabled={disabled}
              data-palette={t}
              aria-pressed={on}
              onPointerDown={(e) => onItemPointerDown(t, e)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onArm(t);
                }
              }}
              className={cx(
                "group flex w-full cursor-grab touch-none select-none flex-col rounded-md border px-2.5 py-1.5 text-left transition-colors duration-[120ms] active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-45",
                on ? "border-accent bg-accent-fill-soft" : "border-line bg-bg hover:border-line-strong hover:bg-hover",
              )}
            >
              <span className={cx("text-base font-semibold leading-tight", on ? "text-accent" : "text-text")}>{m.label}</span>
              <span className="text-xs leading-snug text-muted">{m.hint}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
