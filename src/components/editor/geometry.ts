import { FIELD_META } from "@/components/envelopes/labels";
import type { PageSize } from "@/components/pdf/pdfjs";
import type { EditorField, FieldType, Rect } from "./types";

export type Guide = { axis: "x" | "y"; at: number };

const EPS = 0.0001;

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/** Ține dreptunghiul în pagină (mută, nu micșorează). */
export function clampRect<T extends Rect>(r: T): T {
  const width = clamp(r.width, 0.05, 100);
  const height = clamp(r.height, 0.05, 100);
  return { ...r, width, height, x: clamp(r.x, 0, 100 - width), y: clamp(r.y, 0, 100 - height) };
}

/** Mărime minimă (în procente) pentru un tip de câmp pe o pagină dată. */
export function minSize(type: FieldType, page: PageSize) {
  const m = FIELD_META[type];
  return { w: (m.minW / page.width) * 100, h: (m.minH / page.height) * 100 };
}

/** Câmp nou centrat în (cx, cy), procente; mărimea implicită e în puncte PDF. */
export function makeField(
  type: FieldType,
  init: { id: string; documentId: string; partyId: string; page: number; cx: number; cy: number },
  page: PageSize,
): EditorField {
  const m = FIELD_META[type];
  const width = (m.w / page.width) * 100;
  const height = (m.h / page.height) * 100;
  const r = clampRect({ x: init.cx - width / 2, y: init.cy - height / 2, width, height });
  return {
    id: init.id,
    documentId: init.documentId,
    partyId: init.partyId,
    type,
    page: init.page,
    x: round3(r.x),
    y: round3(r.y),
    width: round3(r.width),
    height: round3(r.height),
    required: type !== "checkbox",
    label: null,
  };
}

function nearest(edges: number[], candidates: number[], threshold: number) {
  let best: { delta: number; at: number } | null = null;
  for (const e of edges) {
    for (const c of candidates) {
      const d = c - e;
      if (Math.abs(d) <= threshold && (!best || Math.abs(d) < Math.abs(best.delta))) best = { delta: d, at: c };
    }
  }
  return best;
}

function linesX(r: Rect) {
  return [r.x, r.x + r.width / 2, r.x + r.width];
}
function linesY(r: Rect) {
  return [r.y, r.y + r.height / 2, r.y + r.height];
}

/** Ghidaje active: liniile candidate care coincid acum cu o margine a dreptunghiului. */
function guidesFor(r: Rect, others: Rect[]): Guide[] {
  const out: Guide[] = [];
  const cx = [50, ...others.flatMap(linesX)];
  const cy = others.flatMap(linesY);
  for (const e of linesX(r)) if (cx.some((c) => Math.abs(c - e) < EPS * 10)) out.push({ axis: "x", at: e });
  for (const e of linesY(r)) if (cy.some((c) => Math.abs(c - e) < EPS * 10)) out.push({ axis: "y", at: e });
  return out;
}

/**
 * Lipire „blândă” la mutare: marginile / centrul se aliniază cu ale celorlalte
 * câmpuri (și cu centrul paginii) când sunt la mai puțin de `tx` / `ty` procente.
 */
export function snapMove(r: Rect, others: Rect[], tx: number, ty: number): { rect: Rect; guides: Guide[] } {
  const sx = nearest(linesX(r), [50, ...others.flatMap(linesX)], tx);
  const sy = nearest(linesY(r), others.flatMap(linesY), ty);
  const rect = clampRect({ ...r, x: r.x + (sx?.delta ?? 0), y: r.y + (sy?.delta ?? 0) });
  return { rect, guides: sx || sy ? guidesFor(rect, others) : [] };
}

export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** Redimensionare dintr-un mâner, cu mărime minimă, limitele paginii și lipire pe marginile mutate. */
export function resizeRect(
  start: Rect,
  handle: Handle,
  dx: number,
  dy: number,
  min: { w: number; h: number },
  others: Rect[],
  tx: number,
  ty: number,
  square?: { ratio: number },
): { rect: Rect; guides: Guide[] } {
  let left = start.x;
  let top = start.y;
  let right = start.x + start.width;
  let bottom = start.y + start.height;
  if (handle.includes("w")) left = clamp(left + dx, 0, right - min.w);
  if (handle.includes("e")) right = clamp(right + dx, left + min.w, 100);
  if (handle.includes("n")) top = clamp(top + dy, 0, bottom - min.h);
  if (handle.includes("s")) bottom = clamp(bottom + dy, top + min.h, 100);

  const ox = [50, ...others.flatMap(linesX)];
  const oy = others.flatMap(linesY);
  if (handle.includes("w")) {
    const s = nearest([left], ox, tx);
    if (s && right - (left + s.delta) >= min.w) left += s.delta;
  }
  if (handle.includes("e")) {
    const s = nearest([right], ox, tx);
    if (s && right + s.delta - left >= min.w && right + s.delta <= 100) right += s.delta;
  }
  if (handle.includes("n")) {
    const s = nearest([top], oy, ty);
    if (s && bottom - (top + s.delta) >= min.h) top += s.delta;
  }
  if (handle.includes("s")) {
    const s = nearest([bottom], oy, ty);
    if (s && bottom + s.delta - top >= min.h && bottom + s.delta <= 100) bottom += s.delta;
  }

  let rect: Rect = { x: left, y: top, width: right - left, height: bottom - top };
  if (square) {
    // ratio = lățimea paginii / înălțimea paginii: un pătrat în puncte are h% = w% * ratio
    const size = Math.max(rect.width, rect.height / square.ratio);
    let w = size;
    let h = size * square.ratio;
    w = Math.min(w, handle.includes("w") ? right : 100 - left);
    h = Math.min(h, handle.includes("n") ? bottom : 100 - top);
    const s2 = Math.min(w, h / square.ratio);
    w = s2;
    h = s2 * square.ratio;
    rect = {
      x: handle.includes("w") ? right - w : left,
      y: handle.includes("n") ? bottom - h : top,
      width: w,
      height: h,
    };
  }
  return { rect, guides: guidesFor(rect, others) };
}

export function roundField<T extends Rect>(f: T): T {
  return { ...f, x: round3(f.x), y: round3(f.y), width: round3(f.width), height: round3(f.height) };
}

let seq = 0;
export function fieldId() {
  seq = (seq + 1) % 1e6;
  return `f_${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Procente → milimetri pentru o pagină. */
export function pctToMm(pct: number, sizePt: number) {
  return (pct / 100) * sizePt * (25.4 / 72);
}
export function mmToPct(mm: number, sizePt: number) {
  return ((mm * 72) / 25.4 / sizePt) * 100;
}
