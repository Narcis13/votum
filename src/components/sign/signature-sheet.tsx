"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { cx } from "@/components/ui/cx";
import { Sheet } from "./sheet";
import { INK, InkPad, type InkSnapshot } from "./ink";
import { loadImageFile, prepareUploadedImage, type PngResult } from "./image-tools";
import { availableStyles, cssFont, initialsOf, renderTyped, type TypedStyle } from "./typed";
import type { Adopted } from "./types";

type Tab = "drawn" | "typed" | "uploaded";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "drawn", label: "Desenează" },
  { id: "typed", label: "Tastează" },
  { id: "uploaded", label: "Încarcă" },
];

export type SignatureSheetProps = {
  open: boolean;
  mode: "signature" | "initials";
  signerName: string;
  current: Adopted | null;
  onAdopt: (a: Adopted) => void;
  onClose: () => void;
};

/** Desenul rămâne între deschideri (per tip), cât timp pagina e deschisă. */
const inkMemory: Record<"signature" | "initials", InkSnapshot> = { signature: [], initials: [] };

export function SignatureSheet({ open, mode, signerName, current, onAdopt, onClose }: SignatureSheetProps) {
  const isInitials = mode === "initials";
  const [tab, setTab] = useState<Tab>(current?.method ?? "drawn");
  const [strokes, setStrokes] = useState(0);
  const [typedText, setTypedText] = useState(() =>
    current?.method === "typed" ? current.text : isInitials ? initialsOf(signerName) : signerName,
  );
  const [styleId, setStyleId] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ img: HTMLImageElement; name: string } | null>(null);
  const [removeBg, setRemoveBg] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const padRef = useRef<InkPad | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const ids = { panel: useId(), name: useId(), file: useId() };

  const styles = useMemo<TypedStyle[]>(() => (open ? availableStyles() : []), [open]);
  const style = styles.find((s) => s.id === styleId) ?? styles[0];

  const processed = useMemo<PngResult | null>(
    () => (upload ? prepareUploadedImage(upload.img, { removeBackground: removeBg }) : null),
    [upload, removeBg],
  );

  const minLen = isInitials ? 1 : 2;
  const canAdopt =
    tab === "drawn" ? strokes > 0 : tab === "typed" ? typedText.trim().length >= minLen && !!style : !!processed;

  function adopt() {
    setError(null);
    let png: PngResult | null = null;
    let text = isInitials ? initialsOf(signerName) : signerName;
    if (tab === "drawn") png = padRef.current?.toPng() ?? null;
    else if (tab === "typed" && style) {
      text = typedText.trim();
      png = renderTyped(text, style);
    } else png = processed;
    if (!png) {
      setError(
        tab === "drawn"
          ? "Desenează semnătura în chenarul alb."
          : tab === "uploaded"
            ? "Nu am găsit o semnătură în imagine. Încearcă o fotografie mai clară, pe fond alb."
            : "Scrie numele.",
      );
      return;
    }
    onAdopt({ method: tab, dataUrl: png.dataUrl, width: png.width, height: png.height, text });
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    if (!(e.key in keys) && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : (i + keys[e.key] + TABS.length) % TABS.length;
    setTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  }

  const noun = isInitials ? "inițialele" : "semnătura";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      testId="signature-sheet"
      title={isInitials ? "Inițialele tale" : "Semnătura ta"}
      description={
        isInitials
          ? "Le aplicăm în toate locurile marcate pentru inițiale."
          : "O creezi o singură dată; o aplicăm în toate locurile marcate pentru semnătură."
      }
      footer={
        <div className="flex flex-col gap-2">
          {error && (
            <p role="alert" className="text-[14px] text-danger">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={adopt}
            disabled={!canAdopt}
            className="btn btn-primary btn-xl btn-block h-12"
            data-testid="adopt-signature"
          >
            {isInitials ? "Folosește inițialele" : "Folosește semnătura"}
          </button>
        </div>
      }
    >
      <div role="tablist" aria-label={`Cum vrei să creezi ${noun}`} className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-bg p-1">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${ids.panel}-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`${ids.panel}-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => {
              setTab(t.id);
              setError(null);
            }}
            onKeyDown={(e) => onTabKey(e, i)}
            className={cx(
              "h-11 cursor-pointer rounded-md text-[15px] font-semibold transition-colors duration-[120ms]",
              tab === t.id ? "bg-accent-fill text-accent" : "text-muted hover:bg-hover hover:text-text",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`${ids.panel}-${tab}`}
        aria-labelledby={`${ids.panel}-tab-${tab}`}
        className="pt-4"
      >
        {tab === "drawn" && (
          <DrawPanel
            mode={mode}
            padRef={padRef}
            strokes={strokes}
            onStrokes={setStrokes}
          />
        )}

        {tab === "typed" && (
          <div className="flex flex-col gap-4">
            <div>
              <label htmlFor={ids.name} className="mb-1.5 block text-[14px] font-semibold text-muted">
                {isInitials ? "Inițialele" : "Numele complet"}
              </label>
              <input
                id={ids.name}
                className="input h-12 text-[16px]"
                value={typedText}
                maxLength={isInitials ? 6 : 120}
                autoComplete={isInitials ? "off" : "name"}
                autoCapitalize="words"
                spellCheck={false}
                onChange={(e) => setTypedText(e.target.value)}
                data-testid="typed-name"
              />
            </div>
            <fieldset className="min-w-0">
              <legend className="mb-1.5 text-[14px] font-semibold text-muted">Alege un stil</legend>
              <div className="flex flex-col gap-2">
                {styles.map((s) => {
                  const selected = s.id === style?.id;
                  return (
                    <label
                      key={s.id}
                      className={cx(
                        "flex min-h-[64px] cursor-pointer items-center gap-3 rounded-lg border p-2 pr-3 transition-colors duration-[120ms]",
                        selected ? "border-accent bg-accent-fill-soft" : "border-line hover:border-line-strong",
                      )}
                    >
                      <input
                        type="radio"
                        name={`${ids.name}-style`}
                        className="radio ml-1 h-5 w-5"
                        checked={selected}
                        onChange={() => setStyleId(s.id)}
                        aria-label={`Stilul ${s.label}`}
                      />
                      <span
                        className="paper flex h-[52px] min-w-0 flex-1 items-center overflow-hidden px-3"
                        style={{ font: cssFont(s, 26), color: INK }}
                        aria-hidden
                      >
                        <span className="truncate">{typedText.trim() || (isInitials ? "AB" : "Numele tău")}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
        )}

        {tab === "uploaded" && (
          <div className="flex flex-col gap-3">
            <p className="text-[14px] leading-relaxed text-muted">
              Semnează pe o foaie albă, fotografiază-o de aproape și alege poza. Păstrăm doar semnătura, fără fundal.
            </p>
            <label
              htmlFor={ids.file}
              className="paper relative flex min-h-[150px] cursor-pointer items-center justify-center overflow-hidden p-3 focus-within:outline focus-within:outline-2 focus-within:outline-accent"
            >
              {processed ? (
                // eslint-disable-next-line @next/next/no-img-element -- previzualizare locală (data URL)
                <img src={processed.dataUrl} alt={`Previzualizarea ${isInitials ? "inițialelor" : "semnăturii"} încărcate`} className="max-h-[130px] max-w-full object-contain" />
              ) : (
                <span className="text-center text-[15px] font-semibold text-paper-ink">
                  Alege o fotografie
                  <span className="mt-1 block text-[13px] font-normal opacity-60">JPG sau PNG</span>
                </span>
              )}
              <input
                id={ids.file}
                type="file"
                accept="image/png,image/jpeg"
                className="absolute inset-0 cursor-pointer opacity-0"
                data-testid="signature-upload"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  setError(null);
                  if (f.size > 15 * 1024 * 1024) {
                    setError("Imaginea e prea mare (peste 15 MB). Alege o fotografie mai mică.");
                    return;
                  }
                  try {
                    setUpload({ img: await loadImageFile(f), name: f.name });
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Nu am putut citi imaginea.");
                  }
                }}
              />
            </label>
            {upload && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]">
                  <input
                    type="checkbox"
                    className="checkbox h-5 w-5"
                    checked={removeBg}
                    onChange={(e) => setRemoveBg(e.target.checked)}
                  />
                  Elimină fundalul alb
                </label>
                <span className="max-w-[50%] truncate text-[13px] text-muted">{upload.name}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

function DrawPanel({
  mode,
  padRef,
  strokes,
  onStrokes,
}: {
  mode: "signature" | "initials";
  padRef: React.RefObject<InkPad | null>;
  strokes: number;
  onStrokes: (n: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isInitials = mode === "initials";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pad = new InkPad(canvas, (n) => {
      onStrokes(n);
      inkMemory[mode] = pad.snapshot();
    });
    padRef.current = pad;
    if (inkMemory[mode].length) pad.restore(inkMemory[mode]);
    return () => {
      inkMemory[mode] = pad.snapshot();
      pad.destroy();
      padRef.current = null;
    };
  }, [mode, padRef, onStrokes]);

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cx(
          "paper relative mx-auto w-full select-none overflow-hidden",
          isInitials ? "aspect-[3/2] max-h-[38dvh] max-w-[340px]" : "aspect-[2/1] max-h-[38dvh] sm:aspect-[5/2]",
        )}
      >
        {/* linia de bază și „×”, ca pe hârtie */}
        <div aria-hidden className="pointer-events-none absolute inset-x-[7%] bottom-[26%] border-b border-paper-ink/20" />
        <div aria-hidden className="pointer-events-none absolute bottom-[27%] left-[7%] text-[18px] leading-none text-paper-ink/40">
          ×
        </div>
        {strokes === 0 && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[14%] text-center text-[15px] text-paper-ink/45">
            {isInitials ? "Scrie inițialele aici" : "Semnează aici cu degetul"}
          </div>
        )}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
          role="img"
          aria-label={`Zonă de desen pentru ${isInitials ? "inițiale" : "semnătură"}. Dacă folosești tastatura, alege fila Tastează.`}
          data-testid="ink-canvas"
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] text-muted" aria-live="polite">
          {strokes === 0 ? "Deget, stylus sau mouse" : `${strokes} ${strokes === 1 ? "linie" : "linii"}`}
        </span>
        <div className="flex gap-1">
          <button
            type="button"
            className="btn btn-ghost h-11 px-3 text-[14px]"
            disabled={strokes === 0}
            onClick={() => padRef.current?.undo()}
          >
            Anulează linia
          </button>
          <button
            type="button"
            className="btn btn-ghost h-11 px-3 text-[14px]"
            disabled={strokes === 0}
            onClick={() => padRef.current?.clear()}
          >
            Șterge tot
          </button>
        </div>
      </div>
    </div>
  );
}
