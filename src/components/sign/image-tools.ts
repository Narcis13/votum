/**
 * Prelucrarea imaginilor în browser: decupare la conținut, fundal alb → transparent,
 * redimensionare, export PNG. Totul local — nimic nu pleacă înainte de semnare.
 */

export type PngResult = { dataUrl: string; width: number; height: number };

/** Limita serverului e 2 MB per imagine; păstrăm o marjă. */
const MAX_PNG_BYTES = 1_800_000;

function dataUrlBytes(dataUrl: string) {
  const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Math.floor((b64.length * 3) / 4);
}

/** Dreptunghiul care conține pixeli vizibili (alpha > prag). null dacă e gol. */
export function alphaBounds(ctx: CanvasRenderingContext2D, w: number, h: number, threshold = 8) {
  const { data } = ctx.getImageData(0, 0, w, h);
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[row + x * 4 + 3] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * Decupează canvasul la conținut (+ margine) și îl exportă PNG, redimensionat
 * ca latura mare să nu depășească `maxSide`.
 */
export function trimToPng(source: HTMLCanvasElement, opts: { padding?: number; maxSide?: number } = {}): PngResult | null {
  const { padding = 6, maxSide = 1200 } = opts;
  const ctx = source.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const b = alphaBounds(ctx, source.width, source.height);
  if (!b) return null;
  const x = Math.max(0, b.x - padding);
  const y = Math.max(0, b.y - padding);
  const w = Math.min(source.width - x, b.w + padding * 2);
  const h = Math.min(source.height - y, b.h + padding * 2);
  let scale = Math.min(1, maxSide / Math.max(w, h));
  for (let attempt = 0; attempt < 5; attempt++) {
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(w * scale));
    out.height = Math.max(1, Math.round(h * scale));
    const octx = out.getContext("2d")!;
    octx.imageSmoothingQuality = "high";
    octx.drawImage(source, x, y, w, h, 0, 0, out.width, out.height);
    const dataUrl = out.toDataURL("image/png");
    if (dataUrlBytes(dataUrl) <= MAX_PNG_BYTES) return { dataUrl, width: out.width, height: out.height };
    scale *= 0.7;
  }
  return null;
}

/** Încarcă un fișier imagine (JPG/PNG/HEIC unde browserul îl decodează) într-un element. */
export function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Nu am putut citi imaginea. Încearcă o fotografie JPG sau PNG."));
    };
    img.src = url;
  });
}

/**
 * Pregătește o imagine încărcată (semnătură scanată, ștampilă):
 *  - o reduce la cel mult `workSide` px pentru prelucrare;
 *  - opțional transformă fundalul deschis în transparent (prag adaptiv);
 *  - decupează la conținut și exportă PNG.
 */
export function prepareUploadedImage(
  img: HTMLImageElement,
  opts: { removeBackground: boolean; workSide?: number; maxSide?: number },
): PngResult | null {
  const { removeBackground, workSide = 1600, maxSide = 1000 } = opts;
  const s = Math.min(1, workSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * s));
  const h = Math.max(1, Math.round(img.naturalHeight * s));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  if (removeBackground) {
    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;
    // Fundalul (hârtia) se estimează local, pe o grilă: fotografiile au umbre și
    // lumină inegală. Per celulă: percentila 90 a luminozității = hârtia.
    const cols = Math.max(1, Math.min(24, Math.round(w / 60)));
    const rows = Math.max(1, Math.min(24, Math.round(h / 60)));
    const cw = w / cols;
    const rh = h / rows;
    const paper = new Float32Array(cols * rows);
    const hist = new Uint32Array(256);
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        hist.fill(0);
        let n = 0;
        const x0 = Math.floor(q * cw);
        const x1 = Math.floor((q + 1) * cw);
        const y0 = Math.floor(r * rh);
        const y1 = Math.floor((r + 1) * rh);
        for (let y = y0; y < y1; y += 2) {
          for (let x = x0; x < x1; x += 2) {
            const i = (y * w + x) * 4;
            if (d[i + 3] < 16) continue;
            hist[((d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000) | 0]++;
            n++;
          }
        }
        let acc = 0;
        let v = 255;
        for (let k = 0; k < 256; k++) {
          acc += hist[k];
          if (acc >= n * 0.9) {
            v = k;
            break;
          }
        }
        paper[r * cols + q] = n ? v : 255;
      }
    }
    const paperAt = (x: number, y: number) => {
      // interpolare biliniară între centrele celulelor
      const fx = Math.min(cols - 1, Math.max(0, x / cw - 0.5));
      const fy = Math.min(rows - 1, Math.max(0, y / rh - 0.5));
      const qx = Math.floor(fx);
      const qy = Math.floor(fy);
      const qx1 = Math.min(cols - 1, qx + 1);
      const qy1 = Math.min(rows - 1, qy + 1);
      const tx = fx - qx;
      const ty = fy - qy;
      const top = paper[qy * cols + qx] * (1 - tx) + paper[qy * cols + qx1] * tx;
      const bot = paper[qy1 * cols + qx] * (1 - tx) + paper[qy1 * cols + qx1] * tx;
      return top * (1 - ty) + bot * ty;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const l = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
        const bg = paperAt(x, y);
        const hi = Math.max(90, bg - 22); // de aici în sus: hârtie
        const lo = Math.max(40, hi - 70); // de aici în jos: cerneală plină
        if (l >= hi) d[i + 3] = 0;
        else if (l > lo) d[i + 3] = Math.round(d[i + 3] * ((hi - l) / (hi - lo)));
      }
    }
    ctx.putImageData(id, 0, 0);
  }
  return trimToPng(c, { padding: 4, maxSide });
}
