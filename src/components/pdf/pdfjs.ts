"use client";

/**
 * Încărcătorul pdf.js pentru ecranele de plicuri / șabloane.
 * pdf.js se importă doar în browser, dinamic; workerul e servit din /public.
 */
import type { PDFDocumentProxy } from "pdfjs-dist";

type PdfJs = typeof import("pdfjs-dist");

let lib: Promise<PdfJs> | null = null;

export function loadPdfJs(): Promise<PdfJs> {
  if (!lib) {
    lib = import("pdfjs-dist").then((m) => {
      m.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return m;
    });
    lib.catch(() => {
      lib = null;
    });
  }
  return lib;
}

/** Mărimea vizuală a unei pagini (după /Rotate), în puncte PDF. */
export type PageSize = { width: number; height: number };

export type LoadedPdf = { doc: PDFDocumentProxy; pages: PageSize[] };

const MAX_CACHED = 8;
const cache = new Map<string, Promise<LoadedPdf>>();

/** Deschide (o singură dată per URL) un PDF și citește mărimile tuturor paginilor. */
export function openPdf(url: string): Promise<LoadedPdf> {
  const hit = cache.get(url);
  if (hit) {
    // LRU: mută la final
    cache.delete(url);
    cache.set(url, hit);
    return hit;
  }
  const p = (async () => {
    const pdfjs = await loadPdfJs();
    const task = pdfjs.getDocument({ url, withCredentials: true });
    const doc = await task.promise;
    const pages: PageSize[] = [];
    // Mărimile se citesc în loturi, ca să nu ținem workerul ocupat cu sute de cereri simultane.
    const n = doc.numPages;
    for (let start = 1; start <= n; start += 16) {
      const batch = await Promise.all(
        Array.from({ length: Math.min(16, n - start + 1) }, (_, i) =>
          doc.getPage(start + i).then((page) => {
            const vp = page.getViewport({ scale: 1 });
            return { width: vp.width, height: vp.height };
          }),
        ),
      );
      pages.push(...batch);
    }
    return { doc, pages };
  })();
  p.catch(() => cache.delete(url));
  cache.set(url, p);
  while (cache.size > MAX_CACHED) {
    const oldest = cache.keys().next().value as string;
    const old = cache.get(oldest);
    cache.delete(oldest);
    old?.then((l) => l.doc.loadingTask.destroy()).catch(() => {});
  }
  return p;
}

/** Scoate un URL din cache (ex. după ce documentul a fost înlocuit). */
export function forgetPdf(url: string) {
  const old = cache.get(url);
  cache.delete(url);
  old?.then((l) => l.doc.loadingTask.destroy()).catch(() => {});
}
