/**
 * Încărcătorul pdf.js pentru pagina de semnare (doar în browser, import dinamic).
 *
 * Build-ul „modern” al pdf.js folosește API-uri foarte noi (Map#getOrInsertComputed,
 * Uint8Array.fromBase64, Math.sumPrecise) pe care multe telefoane încă nu le au.
 * Detectăm suportul: browserele noi primesc build-ul modern + workerul din
 * `/pdf.worker.min.mjs`; restul primesc build-ul `legacy` (cu polyfill-uri) și
 * workerul lui, inclus în bundle de Turbopack. Dacă workerul nu pornește deloc,
 * pdf.js rulează pe firul principal (mai lent, dar funcționează).
 */
import type * as PdfjsModule from "pdfjs-dist";

export type Pdfjs = typeof PdfjsModule;
export type PdfDocument = PdfjsModule.PDFDocumentProxy;
export type PdfPage = PdfjsModule.PDFPageProxy;

let loading: Promise<Pdfjs> | null = null;

function supportsModernBuild(): boolean {
  const g = globalThis as unknown as {
    Map: { prototype: Record<string, unknown> };
    Uint8Array: Record<string, unknown>;
    Math: Record<string, unknown>;
    Promise: Record<string, unknown>;
  };
  return (
    typeof g.Map.prototype.getOrInsertComputed === "function" &&
    typeof g.Uint8Array.fromBase64 === "function" &&
    typeof g.Math.sumPrecise === "function" &&
    typeof g.Promise.withResolvers === "function"
  );
}

async function loadModern(): Promise<Pdfjs> {
  const pdfjs = (await import("pdfjs-dist")) as Pdfjs;
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs;
}

async function loadLegacy(): Promise<Pdfjs> {
  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as Pdfjs;
  try {
    const worker = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), {
      type: "module",
    });
    pdfjs.GlobalWorkerOptions.workerPort = worker;
  } catch {
    // Fără worker: pdf.js folosește handlerul de pe firul principal dacă e încărcat.
    // @ts-expect-error -- modulul workerului nu are declarații de tip
    await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs");
  }
  return pdfjs;
}

/** Încarcă pdf.js o singură dată. */
export function loadPdfjs(): Promise<Pdfjs> {
  if (typeof window === "undefined") return Promise.reject(new Error("pdf.js rulează doar în browser"));
  if (!loading) {
    loading = (supportsModernBuild() ? loadModern() : loadLegacy()).catch((e) => {
      loading = null;
      throw e;
    });
  }
  return loading;
}

export type OpenedPdf = { pdf: PdfDocument; destroy: () => void };

/** Deschide un PDF de la un URL din aceeași origine. `destroy()` eliberează workerul și memoria. */
export async function openPdf(url: string): Promise<OpenedPdf> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({
    url,
    withCredentials: true,
    // Dacă serverul acceptă Range, paginile se încarcă pe bucăți.
    disableAutoFetch: true,
    rangeChunkSize: 256 * 1024,
  });
  const pdf = await task.promise;
  return { pdf, destroy: () => void task.destroy() };
}
