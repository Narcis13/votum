/**
 * Semnătura tastată: numele scris în câteva stiluri „de mână”, randat în PNG
 * ca rezultatul sigilat să fie identic cu previzualizarea.
 *
 * Fără fonturi de la terți: folosim fonturile de sistem (iOS/macOS, Android,
 * Windows) și detectăm ce există efectiv pe dispozitiv; stilurile fără niciun
 * font disponibil sunt ascunse. Un stil serif cursiv există mereu.
 */
import { INK } from "./ink";
import { trimToPng, type PngResult } from "./image-tools";

export type TypedStyle = { id: string; label: string; family: string; weight: number; italic: boolean; scale: number };

const CANDIDATES: Array<{ id: string; label: string; fonts: string[]; weight?: number; italic?: boolean; scale?: number }> = [
  {
    id: "caligrafic",
    label: "Caligrafic",
    fonts: ["Snell Roundhand", "Savoye LET", "Segoe Script", "Lucida Handwriting", "Dancing Script", "Apple Chancery"],
    scale: 1.05,
  },
  {
    id: "de-mana",
    label: "De mână",
    fonts: ["Bradley Hand", "Segoe Print", "Ink Free", "Noteworthy", "Comic Neue", "Coming Soon", "Chalkboard SE"],
    scale: 0.95,
  },
  {
    id: "elegant",
    label: "Elegant",
    fonts: ["Zapfino", "Edwardian Script ITC", "Brush Script MT", "Gabriola", "Apple Chancery"],
    scale: 0.8,
  },
];

const ALWAYS: TypedStyle = {
  id: "clasic",
  label: "Clasic",
  family: 'Georgia, "Times New Roman", "Noto Serif", serif',
  weight: 400,
  italic: true,
  scale: 1,
};

const SAMPLE = "Semnătură Ăâîșț Wmg 12";

function measure(ctx: CanvasRenderingContext2D, font: string) {
  ctx.font = font;
  const m = ctx.measureText(SAMPLE);
  return `${m.width.toFixed(2)}:${(m.actualBoundingBoxAscent ?? 0).toFixed(1)}`;
}

/** Un font local există dacă schimbă măsurătoarea față de ambele fallback-uri generice. */
function hasFont(ctx: CanvasRenderingContext2D, family: string) {
  return ["monospace", "serif"].every((fallback) => {
    const base = measure(ctx, `40px ${fallback}`);
    return measure(ctx, `40px "${family}", ${fallback}`) !== base;
  });
}

let cached: TypedStyle[] | null = null;

/** Stilurile disponibile pe acest dispozitiv (3–4). */
export function availableStyles(): TypedStyle[] {
  if (cached) return cached;
  if (typeof document === "undefined") return [ALWAYS];
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return [ALWAYS];
  const used = new Set<string>();
  const out: TypedStyle[] = [];
  for (const c of CANDIDATES) {
    const found = c.fonts.find((f) => !used.has(f) && hasFont(ctx, f));
    if (!found) continue;
    used.add(found);
    out.push({
      id: c.id,
      label: c.label,
      family: `"${found}", cursive`,
      weight: c.weight ?? 400,
      italic: c.italic ?? false,
      scale: c.scale ?? 1,
    });
  }
  out.push(ALWAYS);
  // Dacă dispozitivul nu are fonturi de mână, oferim totuși o variantă cursivă generică.
  if (out.length < 3) {
    out.unshift({ id: "cursiv", label: "Cursiv", family: "cursive", weight: 400, italic: false, scale: 1 });
  }
  cached = out.slice(0, 4);
  return cached;
}

export function cssFont(style: TypedStyle, px: number) {
  return `${style.italic ? "italic " : ""}${style.weight} ${Math.round(px * style.scale)}px ${style.family}`;
}

/** Randează textul în PNG transparent, cu cerneala sigiliului. */
export function renderTyped(text: string, style: TypedStyle): PngResult | null {
  const value = text.trim();
  if (!value) return null;
  const px = 120;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.font = cssFont(style, px);
  const width = Math.ceil(ctx.measureText(value).width + px * 1.2);
  c.width = Math.min(4000, width);
  c.height = Math.round(px * 2.4);
  ctx.font = cssFont(style, px);
  ctx.fillStyle = INK;
  ctx.textBaseline = "middle";
  ctx.fillText(value, px * 0.5, c.height / 2, c.width - px);
  return trimToPng(c, { padding: 10, maxSide: 1200 });
}

/** Inițialele sugerate din nume: „Ana-Maria Ionescu” → „AMI”. Aceeași regulă ca în sigiliu. */
export function initialsOf(name: string) {
  return name
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((p) => p[0]!.toLocaleUpperCase("ro-RO"))
    .slice(0, 3)
    .join("");
}
