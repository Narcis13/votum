"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button, Message, Select, Tooltip, cx, initials } from "@/components/ui";
import { plural } from "@/lib/client/format";
import { FIELD_META, FIELD_ORDER, hueFor } from "@/components/envelopes/labels";
import type { PageSize } from "@/components/pdf/pdfjs";
import { PdfPage } from "@/components/pdf/pdf-page";
import { useElementWidth, usePdf } from "@/components/pdf/use-pdf";
import { FieldChip } from "./field-chip";
import {
  clamp,
  clampRect,
  fieldId,
  makeField,
  minSize,
  resizeRect,
  roundField,
  snapMove,
  type Guide,
  type Handle,
} from "./geometry";
import { Inspector } from "./inspector";
import { Palette, PartyList, PartySwatch, type PartyView } from "./sidebar";
import type { EditorDocument, EditorField, EditorParty, FieldType } from "./types";
import { useHistory } from "./use-history";

export type FieldEditorProps = {
  documents: EditorDocument[];
  parties: EditorParty[];
  fields: EditorField[];
  onChange: (fields: EditorField[]) => void;
  /** Titlul listei de părți („Semnatari” / „Roluri”). */
  partiesTitle?: string;
  /** Mesaj când nu există nicio parte (ex. link înapoi la pasul de semnatari). */
  emptyParties?: ReactNode;
  className?: string;
};

type Zoom = "fit" | 75 | 100 | 125 | 150 | 200;
const ZOOMS: Zoom[] = ["fit", 75, 100, 125, 150, 200];
const PT_TO_PX = 96 / 72;
const PAGE_GAP = 16;

type Layout = "wide" | "medium" | "compact";

type Preview = Record<string, { page: number; x: number; y: number; width: number; height: number }>;

type Session =
  | {
      kind: "move";
      pointerId: number;
      ids: string[];
      primary: string;
      startX: number;
      startY: number;
      /** poziția apucării în interiorul câmpului principal, 0–1 */
      grabFx: number;
      grabFy: number;
      origin: Record<string, EditorField>;
      moved: boolean;
    }
  | {
      kind: "resize";
      pointerId: number;
      id: string;
      handle: Handle;
      startX: number;
      startY: number;
      origin: EditorField;
      moved: boolean;
    }
  | { kind: "palette"; pointerId: number; type: FieldType; startX: number; startY: number; moved: boolean };

const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const HANDLE_POS: Record<Handle, string> = {
  nw: "left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize",
  n: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize",
  ne: "right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize",
  e: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
  se: "right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize",
  s: "left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-ns-resize",
  sw: "left-0 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize",
  w: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
};

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return Boolean(el?.closest("input, textarea, select, [contenteditable='true']"));
}

function pageUnder(x: number, y: number): { el: HTMLElement; page: number; doc: string } | null {
  const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-editor-page]");
  if (!hit) return null;
  return { el: hit, page: Number(hit.dataset.page), doc: hit.dataset.doc ?? "" };
}

/** Etichete scurte unice pentru părți: inițiale, cu cifră dacă se repetă. */
function partyViews(parties: EditorParty[], fields: EditorField[]): PartyView[] {
  const tags = parties.map((p) => initials(p.label));
  const seen = new Map<string, number>();
  for (const t of tags) seen.set(t, (seen.get(t) ?? 0) + 1);
  const used = new Map<string, number>();
  return parties.map((p, i) => {
    let tag = tags[i];
    if ((seen.get(tag) ?? 0) > 1) {
      const n = (used.get(tag) ?? 0) + 1;
      used.set(tag, n);
      tag = `${tag}${n}`;
    }
    const own = fields.filter((f) => f.partyId === p.id);
    return {
      ...p,
      hue: hueFor(i),
      tag,
      count: own.length,
      signatures: own.filter((f) => f.type === "signature").length,
    };
  });
}

/* ================================================================ pagină */

type PageViewProps = {
  doc: PDFDocumentProxy;
  documentId: string;
  pageNumber: number;
  size: PageSize;
  width: number;
  scrollRoot: RefObject<HTMLDivElement | null>;
  fields: EditorField[];
  preview: Preview | null;
  guides: Guide[] | null;
  selected: Set<string>;
  parties: Map<string, PartyView>;
  armed: FieldType | null;
  hoverGhost: { x: number; y: number } | null;
  ghostSize: { w: number; h: number } | null;
  onFieldPointerDown: (f: EditorField, e: ReactPointerEvent<HTMLDivElement>) => void;
  onHandlePointerDown: (f: EditorField, h: Handle, e: ReactPointerEvent<HTMLSpanElement>) => void;
  onFieldFocus: (f: EditorField, el: HTMLElement) => void;
  onPagePlace: (page: number, xPct: number, yPct: number) => void;
  onPageBackground: () => void;
  onArmedHover: (page: number, pos: { x: number; y: number } | null) => void;
  registerPage: (page: number, el: HTMLDivElement | null) => void;
  coarse: boolean;
};

const PageView = memo(function PageView(p: PageViewProps) {
  const height = Math.round(p.width * (p.size.height / p.size.width));
  const showHandlesFor = p.selected.size === 1 ? [...p.selected][0] : null;
  return (
    <PdfPage
      doc={p.doc}
      pageNumber={p.pageNumber}
      width={p.width}
      ratio={p.size.height / p.size.width}
      scrollRoot={p.scrollRoot}
      dataAttrs={{ "data-editor-page": "", "data-page": p.pageNumber, "data-doc": p.documentId }}
      pageRef={(el) => p.registerPage(p.pageNumber, el)}
    >
      <div
        className={cx("absolute inset-0", p.armed ? "cursor-crosshair" : "")}
        onClick={(e) => {
          if (e.target !== e.currentTarget) return;
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * 100;
          const y = ((e.clientY - r.top) / r.height) * 100;
          if (p.armed) p.onPagePlace(p.pageNumber, x, y);
          else p.onPageBackground();
        }}
        onPointerMove={(e) => {
          if (!p.armed || e.pointerType === "touch") return;
          const r = e.currentTarget.getBoundingClientRect();
          p.onArmedHover(p.pageNumber, { x: e.clientX - r.left, y: e.clientY - r.top });
        }}
        onPointerLeave={() => p.armed && p.onArmedHover(p.pageNumber, null)}
      >
        {p.fields.map((f) => {
          const pv = p.preview?.[f.id];
          if (pv && pv.page !== p.pageNumber) return null;
          const g = pv ?? f;
          const party = p.parties.get(f.partyId);
          const sel = p.selected.has(f.id);
          const pxW = (g.width / 100) * p.width;
          const pxH = (g.height / 100) * height;
          return (
            <div
              key={f.id}
              role="button"
              tabIndex={0}
              aria-pressed={sel}
              aria-label={`${FIELD_META[f.type].label}${f.label ? ` „${f.label}”` : ""} pentru ${party?.label ?? "—"}, pagina ${f.page}`}
              data-field-id={f.id}
              onPointerDown={(e) => p.onFieldPointerDown(f, e)}
              onFocus={(e) => p.onFieldFocus(f, e.currentTarget)}
              className={cx(
                "absolute touch-none outline-none focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent",
                pv ? "z-20 cursor-grabbing" : sel ? "z-10 cursor-grab" : "cursor-grab",
              )}
              style={{ left: `${g.x}%`, top: `${g.y}%`, width: `${g.width}%`, height: `${g.height}%` }}
            >
              <FieldChip
                type={f.type}
                hue={party?.hue ?? "accent"}
                tag={party?.tag ?? "?"}
                label={f.label}
                required={f.required}
                pxWidth={pxW}
                pxHeight={pxH}
                selected={sel}
              />
              {showHandlesFor === f.id &&
                HANDLES.filter((h) => !(FIELD_META[f.type].square && h.length === 1)).map((h) => (
                  <span
                    key={h}
                    data-handle={h}
                    onPointerDown={(e) => p.onHandlePointerDown(f, h, e)}
                    className={cx("absolute z-30 grid touch-none place-items-center", p.coarse ? "h-7 w-7" : "h-4 w-4", HANDLE_POS[h])}
                  >
                    <span className="block h-2 w-2 rounded-[2px] border border-paper-ink/60 bg-paper" />
                  </span>
                ))}
            </div>
          );
        })}
        {p.guides?.map((g, i) => (
          <span
            key={i}
            aria-hidden
            className="pointer-events-none absolute z-30 bg-accent"
            style={
              g.axis === "x"
                ? { left: `${g.at}%`, top: 0, bottom: 0, width: 1, transform: "translateX(-0.5px)" }
                : { top: `${g.at}%`, left: 0, right: 0, height: 1, transform: "translateY(-0.5px)" }
            }
          />
        ))}
        {p.armed && p.hoverGhost && p.ghostSize && (
          <span
            aria-hidden
            className="pointer-events-none absolute z-30 rounded-[3px] border border-dashed border-accent bg-accent-fill"
            style={{
              left: p.hoverGhost.x - p.ghostSize.w / 2,
              top: p.hoverGhost.y - p.ghostSize.h / 2,
              width: p.ghostSize.w,
              height: p.ghostSize.h,
            }}
          />
        )}
      </div>
    </PdfPage>
  );
});

/* ================================================================ editor */

/**
 * Editorul de câmpuri: pagini PDF randate cu pdf.js, paletă cu 8 tipuri de
 * câmpuri (tragere sau click-apoi-click), mutare / redimensionare cu lipire pe
 * margini, tastatură, undo/redo, inspector. Reutilizat pentru plicuri și șabloane.
 */
export function FieldEditor({
  documents,
  parties,
  fields,
  onChange,
  partiesTitle = "Semnatari",
  emptyParties,
  className,
}: FieldEditorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const rootWidth = useElementWidth(rootRef);
  const canvasWidth = useElementWidth(scrollRef);
  const layout: Layout = rootWidth >= 1060 ? "wide" : rootWidth >= 700 ? "medium" : "compact";

  const [docId, setDocId] = useState(documents[0]?.id ?? "");
  const doc = documents.find((d) => d.id === docId) ?? documents[0] ?? null;
  const pdf = usePdf(doc?.url ?? null);
  const pageSizes = pdf.status === "ready" ? pdf.pdf.pages : null;

  const [zoom, setZoom] = useState<Zoom>("fit");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [activeParty, setActiveParty] = useState<string | null>(parties[0]?.id ?? null);
  const [armed, setArmed] = useState<FieldType | null>(null);
  const [preview, setPreviewState] = useState<Preview | null>(null);
  const previewRef = useRef<Preview | null>(null);
  const setPreview = useCallback((pv: Preview | null) => {
    previewRef.current = pv;
    setPreviewState(pv);
  }, []);
  const [guides, setGuides] = useState<{ page: number; list: Guide[] } | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; type: FieldType; over: boolean } | null>(null);
  const [hover, setHover] = useState<{ page: number; x: number; y: number } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const coarse = useSyncExternalStore(
    () => () => {},
    () => window.matchMedia("(pointer: coarse)").matches,
    () => false,
  );
  const session = useRef<Session | null>(null);
  const clipboard = useRef<EditorField[]>([]);
  const pageEls = useRef(new Map<number, HTMLDivElement>());

  const partyIds = useMemo(() => new Set(parties.map((p) => p.id)), [parties]);
  const docIds = useMemo(() => new Set(documents.map((d) => d.id)), [documents]);
  const sanitize = useCallback(
    (list: EditorField[]) => list.filter((f) => partyIds.has(f.partyId) && docIds.has(f.documentId)),
    [partyIds, docIds],
  );
  const history = useHistory(fields, onChange);
  const commit = history.commit;


  // documentul / partea activă dispar (ex. semnatar eliminat) → primul disponibil
  const effectiveParty = activeParty && partyIds.has(activeParty) ? activeParty : (parties[0]?.id ?? null);
  const docKnown = doc?.id ?? "";

  const views = useMemo(() => partyViews(parties, fields), [parties, fields]);
  const viewMap = useMemo(() => new Map(views.map((v) => [v.id, v])), [views]);

  /* ----- scara (px per punct PDF) ----- */
  // „Lățime” se potrivește pe lățimea cea mai frecventă (ex. A4 portret); paginile
  // mai late (tabele landscape) se micșorează individual ca să nu derulăm orizontal
  const baseW = useMemo(() => {
    if (!pageSizes?.length) return 595;
    const freq = new Map<number, number>();
    for (const p of pageSizes) freq.set(Math.round(p.width), (freq.get(Math.round(p.width)) ?? 0) + 1);
    return [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  }, [pageSizes]);
  const pad = layout === "compact" ? 12 : 32;
  const avail = canvasWidth - pad * 2 - 8;
  const fitScale = canvasWidth > 0 ? Math.max(0.2, avail / baseW) : 1;
  const scale = zoom === "fit" ? fitScale : (zoom / 100) * PT_TO_PX;
  const scaleFor = useCallback(
    (w: number) => (zoom === "fit" && canvasWidth > 0 ? Math.max(0.2, Math.min(fitScale, avail / w)) : scale),
    [zoom, canvasWidth, fitScale, avail, scale],
  );
  const zoomPct = Math.round((scale / PT_TO_PX) * 100);

  // păstrează poziția relativă la schimbarea zoomului
  const scrollRatio = useRef<number | null>(null);
  const changeZoom = (z: Zoom) => {
    const el = scrollRef.current;
    if (el && el.scrollHeight > 0) scrollRatio.current = el.scrollTop / el.scrollHeight;
    setZoom(z);
  };
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && scrollRatio.current != null) {
      el.scrollTop = scrollRatio.current * el.scrollHeight;
      scrollRatio.current = null;
    }
  }, [scale]);

  const stepZoom = (dir: 1 | -1) => {
    const steps = [75, 100, 125, 150, 200] as const;
    const cur = zoomPct;
    const next =
      dir > 0 ? steps.find((s) => s > cur + 1) ?? 200 : [...steps].reverse().find((s) => s < cur - 1) ?? 75;
    changeZoom(next);
  };

  /* ----- câmpurile documentului curent, pe pagini ----- */
  const byPage = useMemo(() => {
    const m = new Map<number, EditorField[]>();
    for (const f of fields) {
      if (f.documentId !== docKnown) continue;
      const list = m.get(f.page) ?? [];
      list.push(f);
      m.set(f.page, list);
    }
    return m;
  }, [fields, docKnown]);
  const EMPTY = useMemo<EditorField[]>(() => [], []);

  const selectedFields = useMemo(() => fields.filter((f) => selected.has(f.id)), [fields, selected]);

  /* ----- pagina curentă (după derulare) ----- */
  const registerPage = useCallback((page: number, el: HTMLDivElement | null) => {
    if (el) pageEls.current.set(page, el);
    else pageEls.current.delete(page);
  }, []);
  const onScroll = () => {
    const root = scrollRef.current;
    if (!root) return;
    const line = root.getBoundingClientRect().top + root.clientHeight * 0.35;
    let best = 1;
    for (const [n, el] of pageEls.current) {
      if (el.getBoundingClientRect().top <= line && n > best) best = n;
    }
    if (best !== currentPage) setCurrentPage(best);
  };
  const scrollToPage = (n: number) => {
    const el = pageEls.current.get(n);
    const root = scrollRef.current;
    if (!el || !root) return;
    const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - PAGE_GAP;
    root.scrollTo({ top, behavior: "auto" });
    setCurrentPage(n);
  };

  const switchDoc = (id: string) => {
    setDocId(id);
    setSelected(new Set());
    setCurrentPage(1);
    pageEls.current.clear();
    scrollRef.current?.scrollTo({ top: 0 });
  };

  /* ----- acțiuni ----- */
  const update = useCallback(
    (ids: Set<string>, patch: Partial<EditorField> | ((f: EditorField) => EditorField)) => {
      const next = history.latest().map((f) => (ids.has(f.id) ? roundField(typeof patch === "function" ? patch(f) : { ...f, ...patch }) : f));
      commit(next);
    },
    [commit, history],
  );

  const removeSelected = useCallback(() => {
    if (!selected.size) return;
    commit(history.latest().filter((f) => !selected.has(f.id)));
    setSelected(new Set());
  }, [commit, history, selected]);

  const sizeOf = useCallback(
    (f: { page: number }) => pageSizes?.[f.page - 1] ?? { width: 595, height: 842 },
    [pageSizes],
  );

  const duplicateSelected = useCallback(() => {
    if (!selected.size) return;
    const copies = history
      .latest()
      .filter((f) => selected.has(f.id))
      .map((f) => {
        const dy = (12 / sizeOf(f).height) * 100;
        const y = f.y + f.height + dy <= 100 ? f.y + dy : Math.max(0, f.y - dy);
        return roundField({ ...f, id: fieldId(), y });
      });
    commit([...history.latest(), ...copies]);
    setSelected(new Set(copies.map((c) => c.id)));
  }, [commit, history, selected, sizeOf]);

  const paste = useCallback(() => {
    if (!clipboard.current.length || !doc) return;
    const maxPage = doc.pageCount;
    const copies = clipboard.current.map((f) => {
      const samePlace = f.documentId === doc.id && f.page === currentPage;
      const target = Math.min(currentPage, maxPage);
      const off = samePlace ? 2 : 0;
      return roundField(
        clampRect({ ...f, id: fieldId(), documentId: doc.id, page: target, x: f.x + off, y: f.y + off }),
      );
    });
    clipboard.current = copies;
    commit([...history.latest(), ...copies]);
    setSelected(new Set(copies.map((c) => c.id)));
  }, [commit, currentPage, doc, history]);

  const allPages = useCallback(() => {
    const f = selectedFields[0];
    if (!f || !doc) return;
    const all = history.latest();
    const add: EditorField[] = [];
    for (let p = 1; p <= doc.pageCount; p++) {
      if (p === f.page) continue;
      const exists = all.some(
        (o) =>
          o.documentId === f.documentId &&
          o.page === p &&
          o.partyId === f.partyId &&
          o.type === f.type &&
          Math.abs(o.x - f.x) < 1 &&
          Math.abs(o.y - f.y) < 1,
      );
      if (!exists) add.push(roundField(clampRect({ ...f, id: fieldId(), page: p })));
    }
    if (add.length) commit([...all, ...add]);
  }, [commit, doc, history, selectedFields]);

  const placeAt = useCallback(
    (type: FieldType, page: number, cx: number, cy: number) => {
      if (!doc || !effectiveParty) return;
      const f = makeField(type, { id: fieldId(), documentId: doc.id, partyId: effectiveParty, page, cx, cy }, sizeOf({ page }));
      commit([...history.latest(), f]);
      setSelected(new Set([f.id]));
      rootRef.current?.focus({ preventScroll: true });
    },
    [commit, doc, effectiveParty, history, sizeOf],
  );

  /* ----- interacțiuni cu indicatorul ----- */
  const thresholds = useCallback(
    (page: number) => {
      const s = sizeOf({ page });
      const k = scaleFor(s.width);
      const w = s.width * k;
      const h = s.height * k;
      return { tx: (5 / w) * 100, ty: (5 / h) * 100, w, h };
    },
    [scaleFor, sizeOf],
  );

  const onFieldPointerDown = useCallback(
    (f: EditorField, e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest("[data-handle]")) return;
      e.stopPropagation();
      setArmed(null);
      let ids: Set<string>;
      if (e.shiftKey || e.metaKey || e.ctrlKey) {
        ids = new Set(selected);
        if (ids.has(f.id)) ids.delete(f.id);
        else ids.add(f.id);
        setSelected(ids);
        if (!ids.has(f.id)) return;
      } else if (selected.has(f.id)) {
        ids = selected;
      } else {
        ids = new Set([f.id]);
        setSelected(ids);
      }
      const r = e.currentTarget.getBoundingClientRect();
      const origin: Record<string, EditorField> = {};
      for (const x of history.latest()) if (ids.has(x.id)) origin[x.id] = x;
      session.current = {
        kind: "move",
        pointerId: e.pointerId,
        ids: [...ids],
        primary: f.id,
        startX: e.clientX,
        startY: e.clientY,
        grabFx: r.width ? (e.clientX - r.left) / r.width : 0.5,
        grabFy: r.height ? (e.clientY - r.top) / r.height : 0.5,
        origin,
        moved: false,
      };
      rootRef.current?.focus({ preventScroll: true });
    },
    [history, selected],
  );

  const onHandlePointerDown = useCallback(
    (f: EditorField, h: Handle, e: ReactPointerEvent<HTMLSpanElement>) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      session.current = {
        kind: "resize",
        pointerId: e.pointerId,
        id: f.id,
        handle: h,
        startX: e.clientX,
        startY: e.clientY,
        origin: f,
        moved: false,
      };
    },
    [],
  );

  const onPaletteDown = (type: FieldType, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    session.current = { kind: "palette", pointerId: e.pointerId, type, startX: e.clientX, startY: e.clientY, moved: false };
  };

  // mutările globale ale indicatorului, cât timp există o sesiune
  useEffect(() => {
    function onMove(e: PointerEvent) {
      const s = session.current;
      if (!s || e.pointerId !== s.pointerId) return;
      const dxPx = e.clientX - s.startX;
      const dyPx = e.clientY - s.startY;
      if (!s.moved && Math.hypot(dxPx, dyPx) < 4) return;
      s.moved = true;

      if (s.kind === "palette") {
        const over = pageUnder(e.clientX, e.clientY);
        setGhost({ x: e.clientX, y: e.clientY, type: s.type, over: Boolean(over) });
        return;
      }

      if (s.kind === "resize") {
        const o = s.origin;
        const t = thresholds(o.page);
        const size = sizeOf(o);
        const others = (byPage.get(o.page) ?? []).filter((x) => x.id !== o.id);
        const { rect, guides: g } = resizeRect(
          o,
          s.handle,
          (dxPx / t.w) * 100,
          (dyPx / t.h) * 100,
          minSize(o.type, size),
          others,
          t.tx,
          t.ty,
          FIELD_META[o.type].square ? { ratio: size.width / size.height } : undefined,
        );
        setPreview({ [o.id]: { page: o.page, ...rect } });
        setGuides(g.length ? { page: o.page, list: g } : null);
        return;
      }

      // mutare
      const primary = s.origin[s.primary];
      if (!primary) return;
      if (s.ids.length === 1) {
        const target = pageUnder(e.clientX, e.clientY);
        const page = target && target.doc === primary.documentId ? target.page : primary.page;
        const fromSize = sizeOf(primary);
        const toSize = sizeOf({ page });
        // lățimea / înălțimea în puncte rămân aceleași pe o pagină de altă mărime
        const width = Math.min(100, (primary.width * fromSize.width) / toSize.width);
        const height = Math.min(100, (primary.height * fromSize.height) / toSize.height);
        const t = thresholds(page);
        let x: number;
        let y: number;
        if (page !== primary.page && target) {
          const r = target.el.getBoundingClientRect();
          x = ((e.clientX - r.left) / r.width) * 100 - width * s.grabFx;
          y = ((e.clientY - r.top) / r.height) * 100 - height * s.grabFy;
        } else {
          x = primary.x + (dxPx / t.w) * 100;
          y = primary.y + (dyPx / t.h) * 100;
        }
        const others = (byPage.get(page) ?? []).filter((f) => f.id !== primary.id);
        const snapped = snapMove({ x, y, width, height }, others, t.tx, t.ty);
        setPreview({ [primary.id]: { page, ...snapped.rect } });
        setGuides(snapped.guides.length ? { page, list: snapped.guides } : null);
        return;
      }
      // selecție multiplă: aceeași deplasare, limitată ca toate să rămână în pagină
      const t = thresholds(primary.page);
      let dx = (dxPx / t.w) * 100;
      let dy = (dyPx / t.h) * 100;
      const others = (byPage.get(primary.page) ?? []).filter((f) => !s.origin[f.id]);
      const snapped = snapMove({ ...primary, x: primary.x + dx, y: primary.y + dy }, others, t.tx, t.ty);
      dx = snapped.rect.x - primary.x;
      dy = snapped.rect.y - primary.y;
      for (const f of Object.values(s.origin)) {
        dx = clamp(dx, -f.x, 100 - f.width - f.x);
        dy = clamp(dy, -f.y, 100 - f.height - f.y);
      }
      const pv: Preview = {};
      for (const f of Object.values(s.origin)) pv[f.id] = { page: f.page, x: f.x + dx, y: f.y + dy, width: f.width, height: f.height };
      setPreview(pv);
      setGuides(snapped.guides.length ? { page: primary.page, list: snapped.guides } : null);
    }

    function onUp(e: PointerEvent) {
      const s = session.current;
      if (!s || e.pointerId !== s.pointerId) return;
      session.current = null;
      setGuides(null);

      if (s.kind === "palette") {
        setGhost(null);
        if (!s.moved) {
          setArmed((a) => (a === s.type ? null : s.type));
          return;
        }
        const over = pageUnder(e.clientX, e.clientY);
        if (over && over.doc === docKnown) {
          const r = over.el.getBoundingClientRect();
          placeAt(s.type, over.page, ((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
        }
        return;
      }

      const pv = previewRef.current;
      setPreview(null);
      if (s.moved && pv) {
        commit(
          history.latest().map((f) => {
            const p = pv[f.id];
            return p ? roundField({ ...f, ...p }) : f;
          }),
        );
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [byPage, commit, docKnown, history, placeAt, setPreview, sizeOf, thresholds]);

  /* ----- tastatură ----- */
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (isTyping(e.target)) return;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    if (mod && k === "z") {
      e.preventDefault();
      if (e.shiftKey) history.redo(sanitize);
      else history.undo(sanitize);
      return;
    }
    if (mod && k === "y") {
      e.preventDefault();
      history.redo(sanitize);
      return;
    }
    if (mod && k === "d") {
      e.preventDefault();
      duplicateSelected();
      return;
    }
    if (mod && k === "c" && selected.size) {
      e.preventDefault();
      clipboard.current = selectedFields;
      return;
    }
    if (mod && k === "v") {
      e.preventDefault();
      paste();
      return;
    }
    if (mod && k === "a") {
      e.preventDefault();
      setSelected(new Set((byPage.get(currentPage) ?? []).map((f) => f.id)));
      return;
    }
    if (e.key === "Escape") {
      if (armed) setArmed(null);
      else if (selected.size) setSelected(new Set());
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selected.size) {
      e.preventDefault();
      removeSelected();
      return;
    }
    if (e.key.startsWith("Arrow") && selected.size) {
      e.preventDefault();
      const stepPt = e.shiftKey ? 10 : 1;
      update(selected, (f) => {
        const s = sizeOf(f);
        const dx = e.key === "ArrowLeft" ? -stepPt : e.key === "ArrowRight" ? stepPt : 0;
        const dy = e.key === "ArrowUp" ? -stepPt : e.key === "ArrowDown" ? stepPt : 0;
        return clampRect({ ...f, x: f.x + (dx / s.width) * 100, y: f.y + (dy / s.height) * 100 });
      });
    }
  };

  const onFieldFocus = useCallback(
    (f: EditorField, el: HTMLElement) => {
      if (session.current || !el.matches(":focus-visible")) return;
      setSelected((cur) => (cur.has(f.id) ? cur : new Set([f.id])));
    },
    [],
  );
  const onPageBackground = useCallback(() => setSelected(new Set()), []);
  const onPagePlace = useCallback(
    (page: number, x: number, y: number) => {
      if (!armed) return;
      placeAt(armed, page, x, y);
      setArmed(null);
      setHover(null);
    },
    [armed, placeAt],
  );
  const onArmedHover = useCallback((page: number, pos: { x: number; y: number } | null) => {
    setHover(pos ? { page, ...pos } : null);
  }, []);

  /* ----- randare ----- */
  const armedSize = armed && pageSizes ? { w: FIELD_META[armed].w * scale, h: FIELD_META[armed].h * scale } : null;
  const pageCount = doc?.pageCount ?? 0;
  const noParties = parties.length === 0;
  const fieldsOnDoc = (id: string) => fields.filter((f) => f.documentId === id).length;

  const inspector = selectedFields.length > 0 && (
    <Inspector
      key={selectedFields.map((f) => f.id).join(",")}
      fields={selectedFields}
      parties={views}
      pageSize={selectedFields[0] ? sizeOf(selectedFields[0]) : null}
      pageCount={doc?.pageCount ?? 1}
      onUpdate={(patch) => {
        if (patch.partyId) setActiveParty(patch.partyId);
        update(selected, (f) => clampRect({ ...f, ...patch }));
      }}
      onDelete={removeSelected}
      onDuplicate={duplicateSelected}
      onAllPages={allPages}
      onClose={layout === "wide" ? undefined : () => setSelected(new Set())}
      compact={layout !== "wide"}
    />
  );

  const toolbar = (
    <div className="flex h-11 flex-none items-center gap-2 border-b border-line bg-elev px-2 sm:px-3">
      {documents.length > 1 ? (
        <Select
          size="sm"
          aria-label="Documentul afișat"
          value={doc?.id ?? ""}
          onChange={(e) => switchDoc(e.target.value)}
          className="w-[clamp(120px,28vw,260px)] min-w-0"
          options={documents.map((d, i) => ({
            value: d.id,
            label: `${i + 1}. ${d.name}${fieldsOnDoc(d.id) ? ` · ${fieldsOnDoc(d.id)}` : ""}`,
          }))}
        />
      ) : (
        <span className="min-w-0 truncate text-sm text-muted" title={doc?.name}>
          {doc?.name}
        </span>
      )}
      <span className="num hidden flex-none text-sm text-muted sm:inline">
        Pagina {Math.min(currentPage, pageCount || 1)} / {pageCount || "—"}
      </span>
      <span className="flex-1" />
      <div className="flex flex-none items-center gap-1">
        <Tooltip content="Anulează (⌘Z)">
          <button
            type="button"
            aria-label="Anulează ultima modificare"
            disabled={!history.canUndo}
            onClick={() => history.undo(sanitize)}
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-base text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
          >
            ↶
          </button>
        </Tooltip>
        <Tooltip content="Refă (⇧⌘Z)">
          <button
            type="button"
            aria-label="Refă modificarea"
            disabled={!history.canRedo}
            onClick={() => history.redo(sanitize)}
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-base text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
          >
            ↷
          </button>
        </Tooltip>
        <span aria-hidden className="mx-1 h-4 w-px bg-line" />
        <button
          type="button"
          aria-label="Micșorează"
          onClick={() => stepZoom(-1)}
          className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-md text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text"
        >
          −
        </button>
        <Select
          size="sm"
          aria-label="Zoom"
          value={String(zoom)}
          onChange={(e) => changeZoom(e.target.value === "fit" ? "fit" : (Number(e.target.value) as Zoom))}
          className="w-[104px]"
        >
          {ZOOMS.map((z) => (
            <option key={String(z)} value={String(z)}>
              {z === "fit" ? `Lățime · ${Math.round((fitScale / PT_TO_PX) * 100)}%` : `${z}%`}
            </option>
          ))}
        </Select>
        <button
          type="button"
          aria-label="Mărește"
          onClick={() => stepZoom(1)}
          className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-md text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text"
        >
          +
        </button>
      </div>
    </div>
  );

  const compactStrip = layout === "compact" && (
    <div className="flex flex-none flex-col gap-2 border-b border-line bg-elev px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="flex-none text-xs text-muted">Pentru</span>
        <Select
          size="sm"
          aria-label={partiesTitle}
          value={effectiveParty ?? ""}
          onChange={(e) => setActiveParty(e.target.value)}
          className="min-w-0 flex-1"
          options={views.map((v) => ({ value: v.id, label: `${v.label} · ${v.count ? plural(v.count, "câmp", "câmpuri") : "niciun câmp"}` }))}
        />
      </div>
      <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none]" role="toolbar" aria-label="Tipuri de câmpuri">
        {FIELD_ORDER.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={armed === t}
            disabled={noParties}
            onClick={() => setArmed((a) => (a === t ? null : t))}
            className={cx("chip h-7 flex-none px-3 text-sm", armed === t && "chip-active")}
          >
            {FIELD_META[t].label}
          </button>
        ))}
      </div>
      {armed && <p className="text-xs text-accent">Atinge pagina unde vrei câmpul „{FIELD_META[armed].label}”.</p>}
    </div>
  );

  const canvas = (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      {toolbar}
      {compactStrip}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className={cx("relative min-h-0 flex-1 overflow-auto bg-bg", armed && "cursor-crosshair")}
        onClick={(e) => {
          if (e.target === e.currentTarget && !armed) setSelected(new Set());
        }}
      >
        {!doc ? (
          <div className="p-8">
            <Message tone="info">Adaugă mai întâi un document.</Message>
          </div>
        ) : pdf.status === "error" ? (
          <div className="mx-auto max-w-md p-8">
            <Message
              tone="error"
              title="Documentul nu s-a putut afișa"
              action={
                <Button size="sm" onClick={pdf.retry}>
                  Reîncearcă
                </Button>
              }
            >
              {pdf.error}
            </Message>
          </div>
        ) : pdf.status === "loading" || canvasWidth === 0 ? (
          <div className="flex flex-col items-center gap-4" style={{ padding: pad }} aria-busy="true" aria-label="Se încarcă documentul">
            {Array.from({ length: Math.min(2, pageCount || 1) }, (_, i) => (
              <div key={i} className="paper w-full max-w-[640px] opacity-10" style={{ aspectRatio: "1 / 1.414" }} />
            ))}
          </div>
        ) : (
          <div
            className="flex w-max min-w-full flex-col items-center"
            style={{ padding: pad, gap: PAGE_GAP }}
            onClick={(e) => {
              if (e.target === e.currentTarget && !armed) setSelected(new Set());
            }}
          >
            {pdf.pdf.pages.map((size, i) => {
              const n = i + 1;
              return (
                <PageView
                  key={`${doc.id}-${n}`}
                  doc={pdf.pdf.doc}
                  documentId={doc.id}
                  pageNumber={n}
                  size={size}
                  width={Math.round(size.width * scaleFor(size.width))}
                  scrollRoot={scrollRef}
                  fields={byPage.get(n) ?? EMPTY}
                  preview={preview}
                  guides={guides?.page === n ? guides.list : null}
                  selected={selected}
                  parties={viewMap}
                  armed={noParties ? null : armed}
                  hoverGhost={hover?.page === n ? hover : null}
                  ghostSize={armedSize}
                  onFieldPointerDown={onFieldPointerDown}
                  onHandlePointerDown={onHandlePointerDown}
                  onFieldFocus={onFieldFocus}
                  onPagePlace={onPagePlace}
                  onPageBackground={onPageBackground}
                  onArmedHover={onArmedHover}
                  registerPage={registerPage}
                  coarse={coarse}
                />
              );
            })}
          </div>
        )}
      </div>
      {layout !== "wide" && inspector && (
        <div className="absolute inset-x-2 bottom-2 z-30 max-h-[60%] overflow-y-auto rounded-lg border border-line-strong bg-elev p-3 shadow-[var(--shadow-modal)] sm:inset-x-3 sm:bottom-3 sm:p-4">
          {inspector}
        </div>
      )}
    </div>
  );

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className={cx("relative flex h-full min-h-0 w-full outline-none", className)}
      data-editor-root=""
    >
      {rootWidth === 0 ? null : (
        <>
          {layout !== "compact" && (
            <aside
              aria-label="Părți și câmpuri"
              className="flex w-[232px] flex-none flex-col gap-5 overflow-y-auto border-r border-line bg-elev p-3"
            >
              {noParties ? (
                emptyParties ?? <Message tone="warn">Adaugă cel puțin o parte.</Message>
              ) : (
                <PartyList parties={views} active={effectiveParty} onSelect={setActiveParty} title={partiesTitle} />
              )}
              <Palette
                armed={armed}
                disabled={noParties || !doc}
                onItemPointerDown={onPaletteDown}
                onArm={(t) => setArmed((a) => (a === t ? null : t))}
              />
              <p className="px-1 text-xs leading-relaxed text-muted">
                {armed
                  ? `Apasă pe pagină unde vrei câmpul „${FIELD_META[armed].label}”. Esc renunță.`
                  : "Trage un câmp pe pagină sau apasă-l, apoi apasă pe pagină."}
              </p>
            </aside>
          )}
          {canvas}
          {layout === "wide" && (
            <aside aria-label="Proprietăți și pagini" className="flex w-[264px] flex-none flex-col overflow-hidden border-l border-line bg-elev">
              <div className="flex-none border-b border-line p-4">
                {inspector || (
                  <div>
                    <div className="eyebrow">Nimic selectat</div>
                    <p className="mt-1 text-sm text-muted">Selectează un câmp ca să-i schimbi semnatarul, eticheta sau mărimea.</p>
                    <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-xs text-muted">
                      <dt><kbd className="kbd">←↑→↓</kbd></dt>
                      <dd>mută (⇧ ×10)</dd>
                      <dt><kbd className="kbd">⌫</kbd></dt>
                      <dd>șterge</dd>
                      <dt><kbd className="kbd">⌘D</kbd></dt>
                      <dd>duplică</dd>
                      <dt><kbd className="kbd">⌘C</kbd> <kbd className="kbd">⌘V</kbd></dt>
                      <dd>copiază, lipește</dd>
                      <dt><kbd className="kbd">⌘Z</kbd></dt>
                      <dd>anulează (⇧ refă)</dd>
                      <dt><kbd className="kbd">⇧</kbd> + clic</dt>
                      <dd>selecție multiplă</dd>
                    </dl>
                  </div>
                )}
              </div>
              {pdf.status === "ready" && doc && (
                <Thumbnails
                  doc={pdf.pdf.doc}
                  sizes={pdf.pdf.pages}
                  counts={byPage}
                  current={currentPage}
                  onPick={scrollToPage}
                />
              )}
            </aside>
          )}
          {ghost && ghost.type && (
            <div
              aria-hidden
              className="pointer-events-none fixed z-[90] rounded-[3px] border border-dashed border-accent bg-accent-fill px-1.5 text-xs font-semibold text-accent"
              style={{
                left: ghost.x - (FIELD_META[ghost.type].w * scale) / 2,
                top: ghost.y - (FIELD_META[ghost.type].h * scale) / 2,
                width: FIELD_META[ghost.type].w * scale,
                height: FIELD_META[ghost.type].h * scale,
                opacity: ghost.over ? 1 : 0.6,
              }}
            >
              {FIELD_META[ghost.type].w * scale > 60 ? FIELD_META[ghost.type].label : ""}
            </div>
          )}
        </>
      )}
      {selectedFields.length > 0 && (
        <span className="sr-only" aria-live="polite">
          {selectedFields.length === 1 ? `${FIELD_META[selectedFields[0].type].label} selectat` : `${selectedFields.length} câmpuri selectate`}
        </span>
      )}
      <PartyLegendSrOnly views={views} />
    </div>
  );
}

function PartyLegendSrOnly({ views }: { views: PartyView[] }) {
  return (
    <ul className="sr-only">
      {views.map((v) => (
        <li key={v.id}>
          {v.tag}: {v.label}
        </li>
      ))}
    </ul>
  );
}

/* ============================================================ miniaturi */

function Thumbnails({
  doc,
  sizes,
  counts,
  current,
  onPick,
}: {
  doc: PDFDocumentProxy;
  sizes: PageSize[];
  counts: Map<number, EditorField[]>;
  current: number;
  onPick: (n: number) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="eyebrow flex-none px-4 pb-2 pt-3">Pagini</div>
      <div ref={root} className="grid min-h-0 flex-1 grid-cols-2 content-start gap-3 overflow-y-auto px-4 pb-4">
        {sizes.map((s, i) => {
          const n = i + 1;
          const c = counts.get(n)?.length ?? 0;
          const on = n === current;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onPick(n)}
              aria-label={`Pagina ${n}${c ? `, ${c} câmpuri` : ""}`}
              aria-current={on ? "page" : undefined}
              className="group flex cursor-pointer flex-col items-center gap-1"
            >
              <span
                className={cx(
                  "relative block rounded-[3px] outline outline-1 outline-offset-2 transition-[outline-color] duration-[120ms]",
                  on ? "outline-accent" : "outline-transparent group-hover:outline-line-strong",
                )}
              >
                <PdfPage doc={doc} pageNumber={n} width={88} ratio={s.height / s.width} scrollRoot={root} />
                {c > 0 && (
                  <span className="num absolute right-1 top-1 rounded-[3px] bg-accent px-1 text-[9px] font-bold leading-[14px] text-on-accent">
                    {c}
                  </span>
                )}
              </span>
              <span className={cx("num text-xs", on ? "font-semibold text-text" : "text-muted")}>{n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export { PartySwatch };
