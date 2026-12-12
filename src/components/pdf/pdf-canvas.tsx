"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { cx } from "@/components/ui";

/** Plafon de pixeli per pagină randată (memorie): ~10 MP. */
const MAX_PIXELS = 10_000_000;

export type PdfCanvasProps = {
  doc: PDFDocumentProxy;
  /** De la 1. */
  pageNumber: number;
  /** Lățimea CSS la care e afișată pagina. */
  cssWidth: number;
  /** false = nu randa (și eliberează memoria după o vreme). */
  active: boolean;
  className?: string;
};

/**
 * O pagină PDF pe un <canvas> clar pe ecrane HiDPI. La zoom, canvasul vechi e
 * întins temporar (CSS) până termină randarea nouă — fără clipire.
 */
export function PdfCanvas({ doc, pageNumber, cssWidth, active, className }: PdfCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const renderedFor = useRef<{ doc: PDFDocumentProxy; page: number; px: number } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (!active) {
      // eliberează memoria paginilor ieșite mult din ecran
      const t = setTimeout(() => {
        canvas.width = 0;
        canvas.height = 0;
        renderedFor.current = null;
        setReady(false);
      }, 1500);
      return () => clearTimeout(t);
    }
    if (cssWidth <= 0) return;
    const dpr = Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, 3);
    const targetPx = Math.round(cssWidth * dpr);
    const prev = renderedFor.current;
    if (prev && prev.doc === doc && prev.page === pageNumber && prev.px === targetPx) return;

    let cancelled = false;
    let task: RenderTask | null = null;
    // la re-randare (zoom), așteaptă puțin: utilizatorul poate încă schimba zoomul
    const delay = prev && prev.doc === doc && prev.page === pageNumber ? 140 : 0;
    const timer = setTimeout(async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        let scale = (cssWidth / base.width) * dpr;
        const pixels = base.width * base.height * scale * scale;
        if (pixels > MAX_PIXELS) scale *= Math.sqrt(MAX_PIXELS / pixels);
        const viewport = page.getViewport({ scale });
        const off = document.createElement("canvas");
        off.width = Math.max(1, Math.floor(viewport.width));
        off.height = Math.max(1, Math.floor(viewport.height));
        task = page.render({ canvas: off, viewport });
        await task.promise;
        if (cancelled || !ref.current) return;
        const c = ref.current;
        c.width = off.width;
        c.height = off.height;
        c.getContext("2d")?.drawImage(off, 0, 0);
        off.width = 0;
        off.height = 0;
        renderedFor.current = { doc, page: pageNumber, px: targetPx };
        setReady(true);
      } catch {
        // anulare (zoom rapid / demontare) sau pagină coruptă: rămâne hârtia albă
      }
    }, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      task?.cancel();
    };
  }, [doc, pageNumber, cssWidth, active]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cx("absolute inset-0 block h-full w-full transition-opacity duration-[120ms]", ready ? "opacity-100" : "opacity-0", className)}
    />
  );
}
