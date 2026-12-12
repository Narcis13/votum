"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { openPdf, type LoadedPdf } from "./pdfjs";

export type PdfState =
  | { status: "loading"; pdf: null; error: null }
  | { status: "ready"; pdf: LoadedPdf; error: null }
  | { status: "error"; pdf: null; error: string };

/** Încarcă un PDF după URL; `retry()` reîncearcă după o eroare. */
export function usePdf(url: string | null): PdfState & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ url: string | null; attempt: number; value: PdfState }>({
    url: null,
    attempt: -1,
    value: { status: "loading", pdf: null, error: null },
  });

  useEffect(() => {
    if (!url) return;
    let alive = true;
    openPdf(url)
      .then((pdf) => alive && setState({ url, attempt, value: { status: "ready", pdf, error: null } }))
      .catch((e: unknown) => {
        if (!alive) return;
        const msg =
          e && typeof e === "object" && "name" in e && (e as { name: string }).name === "MissingPDFException"
            ? "Documentul nu a fost găsit."
            : "Nu am putut deschide documentul. Verifică conexiunea și încearcă din nou.";
        setState({ url, attempt, value: { status: "error", pdf: null, error: msg } });
      });
    return () => {
      alive = false;
    };
  }, [url, attempt]);

  const current: PdfState =
    state.url === url && state.attempt === attempt ? state.value : { status: "loading", pdf: null, error: null };
  return { ...current, retry: () => setAttempt((a) => a + 1) } as PdfState & { retry: () => void };
}

/** true cât timp elementul e în (sau aproape de) zona vizibilă a containerului. */
export function useInView(
  ref: RefObject<Element | null>,
  root: RefObject<Element | null> | null,
  rootMargin = "100% 0px",
): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) setInView(e.isIntersecting);
      },
      { root: root?.current ?? null, rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, root, rootMargin]);
  return inView;
}

/** Lățimea unui element, urmărită cu ResizeObserver. */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0);
  // elementul poate apărea / fi înlocuit după montare (ex. layout diferit după
  // prima măsurare), deci verificăm la fiecare randare și ne reabonăm doar la schimbare
  const obs = useRef<{ el: HTMLElement | null; ro: ResizeObserver | null }>({ el: null, ro: null });
  useEffect(() => {
    const el = ref.current;
    if (el === obs.current.el) return;
    const o = obs.current;
    o.ro?.disconnect();
    o.el = el;
    o.ro = null;
    if (!el) return;
    o.ro = new ResizeObserver(() => setW(el.clientWidth));
    o.ro.observe(el);
  });
  useEffect(() => {
    const o = obs.current;
    return () => {
      o.ro?.disconnect();
      o.el = null;
    };
  }, []);
  return w;
}
