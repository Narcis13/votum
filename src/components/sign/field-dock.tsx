"use client";

import { useEffect, useId, useRef, useState } from "react";
import { formatBytes } from "@/lib/client/format";
import { FIELD_NAME } from "./field-box";
import { loadImageFile, prepareUploadedImage } from "./image-tools";
import { retryAfterOf, uploadAttachment } from "./sign-api";
import type { Adopted, FieldValue, SignField } from "./types";

const MAX_ATTACHMENT = 10 * 1024 * 1024;
const ATTACH_TYPES = ["application/pdf", "image/jpeg", "image/png"];

/** Editorul câmpului activ, lipit deasupra barei de jos (mare, ușor de atins). */
export function FieldDock({
  token,
  field,
  index,
  total,
  value,
  dateText,
  signature,
  initials,
  attachmentName,
  onChange,
  onAttachment,
  onOpenSheet,
  onNext,
  onClose,
}: {
  token: string;
  field: SignField;
  index: number;
  total: number;
  value: FieldValue | undefined;
  dateText: string;
  signature: Adopted | null;
  initials: Adopted | null;
  attachmentName: string | null;
  onChange: (v: FieldValue) => void;
  onAttachment: (fileName: string) => void;
  onOpenSheet: (mode: "signature" | "initials") => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<{ name: string; size: number; progress: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removeBg, setRemoveBg] = useState(true);
  const [stampImg, setStampImg] = useState<HTMLImageElement | null>(null);
  const label = field.label || FIELD_NAME[field.type];

  useEffect(() => {
    // Câmpurile text primesc focus (tastatura apare) — fără derularea paginii.
    if ((field.type === "text" || field.type === "name") && inputRef.current) {
      inputRef.current.focus({ preventScroll: true });
    }
  }, [field.id, field.type]);

  async function pickAttachment(file: File) {
    setError(null);
    if (file.size > MAX_ATTACHMENT) {
      setError(`Fișierul are ${formatBytes(file.size)}. Limita este 10 MB.`);
      return;
    }
    if (file.type && !ATTACH_TYPES.includes(file.type)) {
      setError("Sunt acceptate doar fișiere PDF, JPG sau PNG.");
      return;
    }
    setUpload({ name: file.name, size: file.size, progress: 0 });
    try {
      const res = await uploadAttachment(token, field.id, file, (p) =>
        setUpload((u) => (u ? { ...u, progress: p } : u)),
      );
      onAttachment(res.fileName);
      setUpload(null);
    } catch (e) {
      setUpload(null);
      const ra = retryAfterOf(e);
      setError(ra ? `Prea multe încărcări. Mai încearcă peste ${ra} de secunde.` : e instanceof Error ? e.message : "Încărcarea nu a reușit.");
    }
  }

  function applyStamp(img: HTMLImageElement, bg: boolean) {
    const png = prepareUploadedImage(img, { removeBackground: bg, maxSide: 800 });
    if (!png) {
      setError("Nu am găsit ștampila în imagine. Încearcă o fotografie mai clară, pe fond alb.");
      return;
    }
    setError(null);
    onChange(png.dataUrl);
  }

  let editor: React.ReactNode = null;
  switch (field.type) {
    case "text":
    case "name":
      editor = (
        <input
          ref={inputRef}
          id={id}
          className="input h-12 text-[16px]"
          value={typeof value === "string" ? value : ""}
          maxLength={field.type === "name" ? 200 : 2000}
          autoComplete={field.type === "name" ? "name" : "off"}
          autoCapitalize={field.type === "name" ? "words" : "sentences"}
          enterKeyHint="next"
          placeholder={field.type === "name" ? "Numele complet" : "Scrie aici"}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onNext();
            }
          }}
          aria-required={field.required}
          data-testid="dock-input"
        />
      );
      break;
    case "date":
      editor = (
        <p className="text-[15px] leading-relaxed">
          Se completează automat cu data semnării: <span className="num font-semibold">{dateText}</span>
        </p>
      );
      break;
    case "checkbox":
      editor = (
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-line px-3 text-[16px]">
          <input
            id={id}
            type="checkbox"
            className="checkbox h-6 w-6"
            checked={value === true}
            onChange={(e) => onChange(e.target.checked)}
            data-testid="dock-checkbox"
          />
          <span>{field.label || "Bifează"}</span>
        </label>
      );
      break;
    case "signature":
    case "initials": {
      const adopted = field.type === "signature" ? signature : initials;
      editor = (
        <div className="flex items-center gap-3">
          {adopted && (
            <div className="paper flex h-12 min-w-0 flex-1 items-center justify-center px-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- imagine locală */}
              <img src={adopted.dataUrl} alt="" className="max-h-10 max-w-full object-contain" />
            </div>
          )}
          <button type="button" className="btn h-12 flex-none px-4 text-[15px]" onClick={() => onOpenSheet(field.type as "signature" | "initials")}>
            {adopted ? "Schimbă" : field.type === "signature" ? "Semnează" : "Adaugă inițialele"}
          </button>
        </div>
      );
      break;
    }
    case "stamp":
      editor = (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            {typeof value === "string" && value && (
              <div className="paper flex h-14 w-24 flex-none items-center justify-center p-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- imagine locală */}
                <img src={value} alt="Ștampila aleasă" className="max-h-full max-w-full object-contain" />
              </div>
            )}
            <label className="btn relative h-12 flex-1 cursor-pointer px-4 text-[15px] focus-within:outline focus-within:outline-1 focus-within:outline-accent">
              {value ? "Alege altă imagine" : "Alege imaginea ștampilei"}
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="absolute inset-0 cursor-pointer opacity-0"
                data-testid="stamp-upload"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    const img = await loadImageFile(f);
                    setStampImg(img);
                    applyStamp(img, removeBg);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Nu am putut citi imaginea.");
                  }
                }}
              />
            </label>
            {typeof value === "string" && value && !field.required && (
              <button type="button" className="btn btn-ghost h-12 px-3 text-[14px]" onClick={() => onChange(null)}>
                Șterge
              </button>
            )}
          </div>
          {stampImg && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]">
              <input
                type="checkbox"
                className="checkbox h-5 w-5"
                checked={removeBg}
                onChange={(e) => {
                  setRemoveBg(e.target.checked);
                  if (stampImg) applyStamp(stampImg, e.target.checked);
                }}
              />
              Elimină fundalul alb
            </label>
          )}
        </div>
      );
      break;
    case "attachment":
      editor = (
        <div className="flex flex-col gap-2">
          {upload ? (
            <div className="flex flex-col gap-1.5" aria-live="polite">
              <div className="flex justify-between gap-2 text-[14px]">
                <span className="min-w-0 truncate">{upload.name}</span>
                <span className="num flex-none text-muted">{Math.round(upload.progress * 100)}%</span>
              </div>
              <div className="quota h-1.5" role="progressbar" aria-valuenow={Math.round(upload.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progresul încărcării">
                <span style={{ width: `${Math.round(upload.progress * 100)}%` }} />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              {attachmentName && (
                <span className="min-w-0 flex-1 truncate text-[15px]" data-testid="attachment-name">
                  <span className="text-ok">✓</span> {attachmentName}
                </span>
              )}
              <label className="btn relative h-12 flex-1 cursor-pointer px-4 text-[15px] focus-within:outline focus-within:outline-1 focus-within:outline-accent">
                {attachmentName ? "Înlocuiește" : "Alege fișierul"}
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                  className="absolute inset-0 cursor-pointer opacity-0"
                  data-testid="attachment-upload"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void pickAttachment(f);
                  }}
                />
              </label>
            </div>
          )}
          {!attachmentName && !upload && <p className="text-[13px] text-muted">PDF, JPG sau PNG, cel mult 10 MB.</p>}
        </div>
      );
      break;
  }

  return (
    <div className="border-b border-line px-4 pb-3 pt-2.5" data-testid="field-dock" data-field-type={field.type}>
      <div className="mb-2 flex items-center gap-2">
        <label htmlFor={id} className="min-w-0 flex-1 truncate text-[15px] font-semibold">
          {label}
          <span className="ml-2 text-[13px] font-normal text-muted">
            {field.required || field.type === "signature" || field.type === "initials" ? "obligatoriu" : "opțional"} ·{" "}
            <span className="num">
              {index} din {total}
            </span>
          </span>
        </label>
        <button
          type="button"
          onClick={onClose}
          aria-label="Închide câmpul"
          className="-mr-2 grid h-11 w-11 flex-none cursor-pointer place-items-center rounded-md text-[14px] text-muted hover:bg-hover hover:text-text"
        >
          ✕
        </button>
      </div>
      {editor}
      {error && (
        <p role="alert" className="mt-2 text-[14px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
