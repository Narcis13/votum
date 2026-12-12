"use client";

import { cx } from "@/components/ui/cx";
import { INK } from "./ink";
import type { PageDims } from "./document-viewer";
import type { SignField } from "./types";

export const FIELD_NAME: Record<SignField["type"], string> = {
  signature: "Semnătură",
  initials: "Inițiale",
  date: "Data",
  name: "Nume",
  text: "Text",
  checkbox: "Bifă",
  stamp: "Ștampilă",
  attachment: "Anexă",
};

/** Ce vede semnatarul pe hârtie = ce desenează sigiliul (src/lib/pdf/seal.ts). */
export type FieldVisual =
  | { kind: "empty" }
  | { kind: "text"; text: string; bold?: boolean }
  | { kind: "image"; src: string; alt: string }
  | { kind: "check"; checked: boolean };

let measureCtx: CanvasRenderingContext2D | null = null;

/** Aceeași logică ca `fitText` din seal.ts: micșorează până la 5pt, apoi „…”. */
function fitText(text: string, maxW: number, maxSize: number, bold: boolean) {
  if (typeof document === "undefined") return { text, size: maxSize };
  measureCtx ??= document.createElement("canvas").getContext("2d");
  const ctx = measureCtx;
  if (!ctx) return { text, size: maxSize };
  const width = (t: string, s: number) => {
    ctx.font = `${bold ? 700 : 400} ${s}px "Noto Sans", Inter, Arial, sans-serif`;
    return ctx.measureText(t).width;
  };
  let size = maxSize;
  while (size > 5 && width(text, size) > maxW) size -= 0.5;
  let out = text;
  if (width(out, size) > maxW) {
    while (out.length > 1 && width(out + "…", size) > maxW) out = out.slice(0, -1);
    out += "…";
  }
  return { text: out, size };
}

export function FieldBox({
  field,
  dims,
  cssWidth,
  visual,
  active,
  filled,
  onActivate,
}: {
  field: SignField;
  dims: PageDims;
  cssWidth: number;
  visual: FieldVisual;
  active: boolean;
  filled: boolean;
  onActivate: (field: SignField) => void;
}) {
  const k = cssWidth / dims.w; // px CSS per punct PDF
  const wPt = (field.width / 100) * dims.w;
  const hPt = (field.height / 100) * dims.h;
  const name = field.label || FIELD_NAME[field.type];
  const hPx = hPt * k;
  const wPx = (field.width / 100) * cssWidth;
  const labelText = field.type === "signature" ? "Semnează aici" : field.type === "initials" ? "Inițiale" : name;
  // Eticheta încape întreagă: limitată de înălțime și de lățime (≈0,56 em pe literă).
  const labelPx = Math.min(13, hPx * 0.5, (wPx - 8) / (labelText.length * 0.56));
  const showLabel = labelPx >= 7 && hPx >= 12;
  const showOptional = !field.required && hPx >= 30 && labelPx >= 9;

  let content: React.ReactNode = null;
  if (visual.kind === "text") {
    const isSig = !!visual.bold;
    const max = Math.min(isSig ? 22 : 11, hPt * (isSig ? 0.62 : 0.7));
    const fit = fitText(visual.text.replace(/\n/g, " ").trim(), wPt - 4, max, isSig);
    const baselineFromTop = (hPt + fit.size) / 2 - fit.size * 0.22;
    content = (
      <span
        aria-hidden
        className="pointer-events-none absolute whitespace-pre"
        style={{
          left: 2 * k,
          top: (baselineFromTop - fit.size * 0.8) * k,
          fontSize: fit.size * k,
          lineHeight: 1,
          fontWeight: isSig ? 700 : 400,
          fontFamily: '"Noto Sans", var(--font-inter), Arial, sans-serif',
          color: isSig ? INK : "#14171f",
        }}
      >
        {fit.text}
      </span>
    );
  } else if (visual.kind === "image") {
    content = (
      // eslint-disable-next-line @next/next/no-img-element -- imagine locală (data URL)
      <img src={visual.src} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
    );
  } else if (visual.kind === "check") {
    const sPt = Math.min(wPt, hPt) * 0.9;
    const s = sPt * k;
    const border = (Math.max(0.6, sPt / 18) * 100) / sPt;
    const tick = (Math.max(1, sPt / 9) * 100) / sPt;
    content = (
      <svg
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible"
        width={s}
        height={s}
        viewBox="0 0 100 100"
      >
        <rect x="0" y="0" width="100" height="100" fill="none" stroke="#333847" strokeWidth={border} />
        {visual.checked && <path d="M20 48 L42 72 L82 24" fill="none" stroke={INK} strokeWidth={tick} />}
      </svg>
    );
  }

  const state = filled ? "completat" : field.required ? "obligatoriu, necompletat" : "opțional, necompletat";
  const description =
    visual.kind === "check"
      ? `${name}: ${visual.checked ? "bifat" : "nebifat"}`
      : visual.kind === "text"
        ? `${name}: ${visual.text}`
        : `${name}, ${state}`;

  return (
    <button
      type="button"
      id={`field-${field.id}`}
      data-field={field.id}
      data-type={field.type}
      data-filled={filled ? "true" : "false"}
      aria-label={description}
      aria-pressed={field.type === "checkbox" ? (visual.kind === "check" && visual.checked) : undefined}
      onClick={() => onActivate(field)}
      className={cx(
        "absolute cursor-pointer rounded-[2px] p-0 text-left transition-[background-color,outline-color] duration-[120ms]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        filled
          ? "bg-accent/[0.06] outline-1 outline-dashed outline-accent/40 hover:bg-accent/[0.12]"
          : field.required
            ? "bg-accent/[0.16] outline-[1.5px] outline-solid outline-accent hover:bg-accent/[0.24]"
            : "bg-accent/[0.08] outline-1 outline-dashed outline-accent hover:bg-accent/[0.16]",
        active && "z-10 !outline-2 !outline-solid !outline-offset-2 outline-accent",
      )}
      style={{
        left: `${field.x}%`,
        top: `${field.y}%`,
        width: `${field.width}%`,
        height: `${field.height}%`,
      }}
    >
      {content}
      {!filled && showLabel && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 flex flex-col justify-center overflow-hidden px-[4px] font-semibold leading-[1.15] text-paper-ink"
          style={{ fontSize: labelPx }}
        >
          <span className="truncate">{labelText}</span>
          {showOptional && <span className="truncate font-normal opacity-60">opțional</span>}
        </span>
      )}
    </button>
  );
}
