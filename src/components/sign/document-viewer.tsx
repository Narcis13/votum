"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { openPdf, type PdfDocument } from "@/lib/client/pdfjs";
import { cx } from "@/components/ui/cx";
import type { SignDocument } from "./types";

/** Dimensiunile vizuale ale unei pagini, în puncte PDF (rotația aplicată, ca în sigiliu). */
export type PageDims = { w: number; h: number };

const A4: PageDims = { w: 595.28, h: 841.89 };
/** iOS Safari refuză canvasurile peste ~16,7 MP; rămânem mult sub. */
const MAX_CANVAS_PIXELS = 10_000_000;
export const ZOOM_STEPS = [1, 1.25, 1.5, 2, 3];

type DocState = { pdf: PdfDocument | null; dims: PageDims[] | null; first: PageDims | null; error: string | null };

export type ViewerHandle = {
  /** Derulează ca un dreptunghi (procente din pagină) să fie vizibil, deasupra barei de jos. */
  scrollToRect: (docId: string, page: number, rect: { x: number; y: number; width: number; height: number }) => void;
  scrollToDoc: (docId: string) => void;
};

export type OverlayRenderer = (args: { doc: SignDocument; page: number; dims: PageDims; cssWidth: number }) => ReactNode;

export type DocumentViewerProps = {
  documents: SignDocument[];
  zoom: number;
  renderOverlay?: OverlayRenderer;
  onPosition?: (pos: { docIndex: number; page: number }) => void;
  /** Spațiul ocupat jos de bara de acțiuni (px), pentru derularea la câmpuri. */
  bottomInset?: number;
  /** Spațiul ocupat sus de bara lipită (px). */
  topInset?: number;
  ref?: Ref<ViewerHandle>;
};

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export function DocumentViewer({
  documents,
  zoom,
  renderOverlay,
  onPosition,
  bottomInset = 96,
  topInset = 56,
  ref,
}: DocumentViewerProps) {
  const [docs, setDocs] = useState<Record<string, DocState>>({});
  const [reload, setReload] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [baseWidth, setBaseWidth] = useState(0);
  const [quality, setQuality] = useState(1);

  /* Lățimea coloanei (pentru randare la rezoluția reală). */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setBaseWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* Zoom-ul nativ (ciupit cu două degete): redesenăm paginile vizibile mai clar. */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const q = Math.min(3, Math.max(1, Math.round(vv.scale * 2) / 2));
        setQuality(q);
      }, 300);
    };
    vv.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      vv.removeEventListener("resize", onResize);
    };
  }, []);

  /* Deschidem documentele pe rând; dimensiunile paginilor vin progresiv. */
  useEffect(() => {
    let cancelled = false;
    const opened: Array<() => void> = [];
    (async () => {
      for (const doc of documents) {
        if (cancelled) return;
        try {
          const handle = await openPdf(doc.url);
          if (cancelled) {
            handle.destroy();
            return;
          }
          opened.push(handle.destroy);
          const { pdf } = handle;
          const p1 = await pdf.getPage(1);
          const v1 = p1.getViewport({ scale: 1 });
          const first = { w: v1.width, h: v1.height };
          setDocs((d) => ({ ...d, [doc.id]: { pdf, dims: null, first, error: null } }));
          const dims: PageDims[] = [first];
          for (let i = 2; i <= pdf.numPages; i++) {
            if (cancelled) return;
            const v = (await pdf.getPage(i)).getViewport({ scale: 1 });
            dims.push({ w: v.width, h: v.height });
          }
          if (!cancelled) setDocs((d) => ({ ...d, [doc.id]: { pdf, dims, first, error: null } }));
        } catch (e) {
          if (cancelled) return;
          console.warn("[sign] PDF indisponibil", e);
          setDocs((d) => ({
            ...d,
            [doc.id]: { pdf: null, dims: null, first: null, error: "Nu am putut afișa documentul." },
          }));
        }
      }
    })();
    return () => {
      cancelled = true;
      opened.forEach((destroy) => destroy());
    };
  }, [documents, reload]);

  /* Poziția curentă (document + pagină) după derulare. */
  useEffect(() => {
    if (!onPosition) return;
    let raf = 0;
    let last = "";
    const update = () => {
      raf = 0;
      const pages = wrapRef.current?.querySelectorAll<HTMLElement>("[data-pageno]");
      if (!pages?.length) return;
      const probe = topInset + (window.innerHeight - topInset - bottomInset) * 0.35;
      let best: HTMLElement | null = null;
      for (const el of pages) {
        const r = el.getBoundingClientRect();
        if (r.top <= probe) best = el;
        else break;
      }
      best ??= pages[0];
      const docIndex = Number(best.dataset.docindex);
      const page = Number(best.dataset.pageno);
      const key = `${docIndex}:${page}`;
      if (key !== last) {
        last = key;
        onPosition({ docIndex, page });
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [onPosition, topInset, bottomInset, docs]);

  const scrollToRect = useCallback<ViewerHandle["scrollToRect"]>(
    (docId, page, rect) => {
      const el = wrapRef.current?.querySelector<HTMLElement>(`[data-doc="${docId}"][data-pageno="${page}"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const fieldTop = r.top + (rect.y / 100) * r.height;
      const fieldH = (rect.height / 100) * r.height;
      const visible = window.innerHeight - topInset - bottomInset;
      const target = window.scrollY + fieldTop - topInset - Math.max(16, (visible - fieldH) * 0.4);
      const behavior = prefersReducedMotion() ? "auto" : "smooth";
      window.scrollTo({ top: Math.max(0, target), behavior });
      const sc = scrollerRef.current;
      if (sc && sc.scrollWidth > sc.clientWidth) {
        const left = ((rect.x + rect.width / 2) / 100) * r.width - sc.clientWidth / 2;
        sc.scrollTo({ left: Math.max(0, left), behavior });
      }
    },
    [topInset, bottomInset],
  );

  const scrollToDoc = useCallback<ViewerHandle["scrollToDoc"]>(
    (docId) => {
      const el = wrapRef.current?.querySelector<HTMLElement>(`[data-docsection="${docId}"]`);
      if (!el) return;
      const top = window.scrollY + el.getBoundingClientRect().top - topInset - 8;
      window.scrollTo({ top, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    },
    [topInset],
  );

  useImperativeHandle(ref, () => ({ scrollToRect, scrollToDoc }), [scrollToRect, scrollToDoc]);

  const pageWidth = Math.max(1, Math.round(baseWidth * zoom));
  const multi = documents.length > 1;

  return (
    <div ref={wrapRef} className="w-full">
      <div ref={scrollerRef} className={cx(zoom > 1 && "overflow-x-auto overscroll-x-contain")}>
        <div style={{ width: zoom > 1 ? pageWidth : undefined }} className="flex flex-col gap-6">
          {documents.map((doc, docIndex) => {
            const st = docs[doc.id];
            const count = st?.pdf?.numPages ?? doc.pageCount;
            return (
              <section
                key={doc.id}
                data-docsection={doc.id}
                aria-label={multi ? `Documentul ${docIndex + 1} din ${documents.length}: ${doc.fileName}` : doc.fileName}
                className="flex flex-col gap-3"
              >
                {multi && (
                  <div className="flex items-baseline gap-2 px-1 pt-1 text-[13px] text-muted">
                    <span className="eyebrow">
                      Document {docIndex + 1} din {documents.length}
                    </span>
                    <span className="min-w-0 truncate">{doc.fileName}</span>
                  </div>
                )}
                {st?.error ? (
                  <div className="card card-pad flex flex-col items-start gap-3 text-[15px]" role="alert">
                    <p>
                      {st.error} Verifică conexiunea și încearcă din nou, sau deschide PDF-ul direct.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="btn h-11 px-4 text-[14px]" onClick={() => setReload((n) => n + 1)}>
                        Reîncearcă
                      </button>
                      <a className="btn btn-ghost h-11 px-4 text-[14px]" href={doc.url} target="_blank" rel="noopener">
                        Deschide PDF-ul
                      </a>
                    </div>
                  </div>
                ) : (
                  Array.from({ length: count }, (_, i) => {
                    const dims = st?.dims?.[i] ?? st?.first ?? A4;
                    return (
                      <PdfPageView
                        key={i}
                        doc={doc}
                        docIndex={docIndex}
                        pdf={st?.pdf ?? null}
                        page={i + 1}
                        pageCount={count}
                        dims={dims}
                        cssWidth={pageWidth}
                        quality={quality}
                        overlay={renderOverlay && baseWidth > 0 ? renderOverlay({ doc, page: i + 1, dims, cssWidth: pageWidth }) : null}
                      />
                    );
                  })
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function PdfPageView({
  doc,
  docIndex,
  pdf,
  page,
  pageCount,
  dims,
  cssWidth,
  quality,
  overlay,
}: {
  doc: SignDocument;
  docIndex: number;
  pdf: PdfDocument | null;
  page: number;
  pageCount: number;
  dims: PageDims;
  cssWidth: number;
  quality: number;
  overlay: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [rendered, setRendered] = useState(false);

  /* Randare leneșă: doar paginile apropiate de ecran au canvas. */
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "120% 0px 120% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    if (!near || !pdf || cssWidth < 10) {
      if (!near && holder.firstChild) {
        // Eliberăm memoria paginilor îndepărtate (documente lungi pe telefoane modeste).
        const old = holder.firstChild as HTMLCanvasElement;
        old.width = 0;
        old.height = 0;
        holder.replaceChildren();
        setRendered(false);
      }
      return;
    }
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    const timer = setTimeout(async () => {
      try {
        const p = await pdf.getPage(page);
        if (cancelled) return;
        const base = p.getViewport({ scale: 1 });
        const dpr = Math.min(3, window.devicePixelRatio || 1);
        let scale = (cssWidth * dpr * quality) / base.width;
        const maxScale = Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height));
        scale = Math.min(scale, maxScale);
        const vp = p.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        canvas.className = "absolute inset-0 h-full w-full";
        canvas.setAttribute("aria-hidden", "true");
        task = p.render({ canvas, viewport: vp });
        await task.promise;
        if (cancelled) return;
        const old = holder.firstChild as HTMLCanvasElement | null;
        holder.replaceChildren(canvas);
        if (old) {
          old.width = 0;
          old.height = 0;
        }
        setRendered(true);
      } catch (e) {
        if ((e as { name?: string })?.name !== "RenderingCancelledException" && !cancelled) {
          console.warn("[sign] randarea paginii a eșuat", e);
        }
      }
    }, 30);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      task?.cancel();
    };
  }, [near, pdf, page, cssWidth, quality]);

  return (
    <div
      ref={boxRef}
      data-doc={doc.id}
      data-docindex={docIndex}
      data-pageno={page}
      role="group"
      aria-label={`Pagina ${page} din ${pageCount}`}
      className="paper relative w-full overflow-hidden"
      style={{ aspectRatio: `${dims.w} / ${dims.h}` }}
    >
      {!rendered && <PaperSkeleton />}
      <div ref={holderRef} className="absolute inset-0" />
      {overlay}
    </div>
  );
}

/** Schelet în formă de pagină: rânduri de text estompate pe hârtie. */
function PaperSkeleton() {
  return (
    <div aria-hidden className="absolute inset-0 flex flex-col gap-[2.2%] px-[9%] pt-[11%]">
      <div className="h-[1.6%] w-1/2 rounded-sm bg-paper-ink/10" />
      <div className="mt-[3%] h-[1%] w-full rounded-sm bg-paper-ink/[0.07]" />
      <div className="h-[1%] w-[94%] rounded-sm bg-paper-ink/[0.07]" />
      <div className="h-[1%] w-[97%] rounded-sm bg-paper-ink/[0.07]" />
      <div className="h-[1%] w-[70%] rounded-sm bg-paper-ink/[0.07]" />
      <div className="mt-[3%] h-[1%] w-full rounded-sm bg-paper-ink/[0.07]" />
      <div className="h-[1%] w-[90%] rounded-sm bg-paper-ink/[0.07]" />
      <div className="h-[1%] w-[95%] rounded-sm bg-paper-ink/[0.07]" />
    </div>
  );
}
