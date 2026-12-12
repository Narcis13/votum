/**
 * Motorul de desen pentru semnătură: evenimente pointer (deget, stylus, mouse),
 * grosime variabilă după viteză (fără presiune — se comportă la fel pe orice
 * dispozitiv), curbe pătratice între mijloacele segmentelor, DPR corect,
 * redesenare la redimensionare / rotire, anulare ultima trăsătură, export PNG
 * decupat cu fundal transparent.
 *
 * Coordonatele sunt stocate normalizate la lățimea suprafeței (x/w, y/w), așa
 * că semnătura supraviețuiește rotirii telefonului fără deformare.
 */
import { trimToPng, type PngResult } from "./image-tools";

/** Aceeași cerneală ca în sigiliu (rgb(0.06, 0.14, 0.38) în seal.ts). */
export const INK = "#0f2461";

type Pt = { x: number; y: number; t: number; w: number };
type Stroke = Pt[];

const MIN_W = 0.0035; // fracții din lățimea suprafeței
const MAX_W = 0.0105;
const VELOCITY_FILTER = 0.65;

export class InkPad {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private strokes: Stroke[] = [];
  private current: Stroke | null = null;
  private lastVelocity = 0;
  private cssW = 1;
  private cssH = 1;
  private dpr = 1;
  private ro: ResizeObserver | null = null;
  private pointerId: number | null = null;
  private onChange: (count: number) => void;
  private cleanup: Array<() => void> = [];

  constructor(canvas: HTMLCanvasElement, onChange: (count: number) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.onChange = onChange;
    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.bind();
  }

  destroy() {
    this.ro?.disconnect();
    this.cleanup.forEach((f) => f());
    this.cleanup = [];
  }

  get count() {
    return this.strokes.length;
  }

  /** Trăsăturile, pentru restaurare după demontare (ex. schimbarea tabului). */
  snapshot(): Stroke[] {
    return this.strokes.map((s) => s.slice());
  }

  restore(strokes: Stroke[]) {
    this.strokes = strokes.map((s) => s.slice());
    this.redraw();
    this.onChange(this.strokes.length);
  }

  undo() {
    this.strokes.pop();
    this.redraw();
    this.onChange(this.strokes.length);
  }

  clear() {
    this.strokes = [];
    this.current = null;
    this.redraw();
    this.onChange(0);
  }

  /** PNG transparent decupat la conținut. null dacă suprafața e goală. */
  toPng(): PngResult | null {
    if (!this.strokes.length) return null;
    const scale = Math.max(2, Math.min(4, 1400 / this.cssW));
    const c = document.createElement("canvas");
    c.width = Math.round(this.cssW * scale);
    c.height = Math.round(this.cssH * scale);
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.scale(scale, scale);
    for (const s of this.strokes) this.drawStroke(ctx, s);
    return trimToPng(c, { padding: Math.round(4 * scale), maxSide: 1200 });
  }

  /* ----------------------------------------------------------- intern */

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.cssW = rect.width;
    this.cssH = rect.height;
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
    this.redraw();
  }

  private redraw() {
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const s of this.strokes) this.drawStroke(ctx, s);
    if (this.current) this.drawStroke(ctx, this.current);
  }

  /** Desenează o trăsătură completă în coordonate CSS ale suprafeței. */
  private drawStroke(ctx: CanvasRenderingContext2D, s: Stroke) {
    const W = this.cssW;
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (s.length === 1) {
      const p = s[0];
      ctx.beginPath();
      ctx.arc(p.x * W, p.y * W, (p.w * W) / 1.6, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    for (let i = 1; i < s.length; i++) this.drawSegment(ctx, s, i, W);
  }

  /** Segmentul i: curbă de la mijlocul (i-2,i-1) la mijlocul (i-1,i), control în i-1. */
  private drawSegment(ctx: CanvasRenderingContext2D, s: Stroke, i: number, W: number) {
    const p0 = s[Math.max(0, i - 2)];
    const p1 = s[i - 1];
    const p2 = s[i];
    const m0 = i === 1 ? p1 : { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    const m1 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    ctx.beginPath();
    ctx.lineWidth = ((p1.w + p2.w) / 2) * W;
    ctx.moveTo(m0.x * W, m0.y * W);
    ctx.quadraticCurveTo(p1.x * W, p1.y * W, m1.x * W, m1.y * W);
    if (i === s.length - 1) ctx.lineTo(p2.x * W, p2.y * W);
    ctx.stroke();
  }

  private point(e: PointerEvent): Pt {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: ((e.clientY - rect.top) / rect.width),
      t: e.timeStamp || performance.now(),
      w: (MIN_W + MAX_W) / 2,
    };
  }

  private addPoint(p: Pt) {
    const s = this.current;
    if (!s) return;
    const last = s[s.length - 1];
    if (last) {
      const dist = Math.hypot((p.x - last.x) * this.cssW, (p.y - last.y) * this.cssW);
      if (dist < 1.2) return; // zgomot
      const dt = Math.max(1, p.t - last.t);
      const v = VELOCITY_FILTER * (dist / dt) + (1 - VELOCITY_FILTER) * this.lastVelocity;
      this.lastVelocity = v;
      const target = Math.max(MIN_W, MAX_W / (1 + v * 0.9));
      // Netezim și grosimea, ca trecerile să nu fie bruște.
      p.w = last.w * 0.55 + target * 0.45;
    }
    s.push(p);
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.strokeStyle = INK;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (s.length >= 2) this.drawSegment(ctx, s, s.length - 1, this.cssW);
  }

  private bind() {
    const c = this.canvas;
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (this.pointerId !== null) return; // un singur deget desenează
      e.preventDefault();
      this.pointerId = e.pointerId;
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        /* unele browsere refuză captura pentru pointeri sintetici */
      }
      this.lastVelocity = 0;
      this.current = [];
      this.addPoint(this.point(e));
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== this.pointerId || !this.current) return;
      e.preventDefault();
      const events = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
      for (const ev of events.length ? events : [e]) this.addPoint(this.point(ev));
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== this.pointerId) return;
      this.pointerId = null;
      const s = this.current;
      this.current = null;
      if (s && s.length) {
        this.strokes.push(s);
        this.redraw();
        this.onChange(this.strokes.length);
      }
    };
    // iOS Safari mai vechi: oprim derularea paginii chiar dacă touch-action e ignorat.
    const touch = (e: TouchEvent) => {
      if (e.touches.length === 1) e.preventDefault();
    };
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("lostpointercapture", up);
    c.addEventListener("touchstart", touch, { passive: false });
    c.addEventListener("touchmove", touch, { passive: false });
    this.cleanup.push(() => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
      c.removeEventListener("lostpointercapture", up);
      c.removeEventListener("touchstart", touch);
      c.removeEventListener("touchmove", touch);
    });
  }
}

export type InkSnapshot = ReturnType<InkPad["snapshot"]>;
