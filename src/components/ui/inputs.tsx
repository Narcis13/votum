"use client";

import { useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent, type Ref } from "react";
import { formatBytes } from "@/lib/client/format";
import { Chip } from "./chip";
import { cx } from "./cx";
import { Kbd } from "./data";

/* -------------------------------------------------------------- SearchInput */

export type SearchInputProps = {
  value?: string;
  defaultValue?: string;
  /** Apelat după `delay` ms de liniște (și imediat la Enter / golire). */
  onSearch?: (query: string) => void;
  /** Apelat la fiecare tastă (control imediat). */
  onValueChange?: (value: string) => void;
  delay?: number;
  placeholder?: string;
  /** sm 32px · md 36px (implicit) */
  size?: "sm" | "md";
  /** Tasta care focalizează câmpul de oriunde din pagină (ex. "/"). Afișată ca indiciu. */
  shortcut?: string;
  /** Etichetă accesibilă (implicit „Caută”). */
  label?: string;
  name?: string;
  autoFocus?: boolean;
  className?: string;
  ref?: Ref<HTMLInputElement>;
};

/** Câmp de căutare cu „✕” pentru golire, Esc golește, apel debounced. */
export function SearchInput({
  value,
  defaultValue = "",
  onSearch,
  onValueChange,
  delay = 250,
  placeholder = "Caută…",
  size = "md",
  shortcut,
  label = "Caută",
  name,
  autoFocus,
  className,
  ref,
}: SearchInputProps) {
  const [inner, setInner] = useState(defaultValue);
  const q = value ?? inner;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onSearchRef = useRef(onSearch);
  useEffect(() => {
    onSearchRef.current = onSearch;
  });

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!shortcut) return;
    function onKey(e: globalThis.KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable='true']")) return;
      if (e.key === shortcut && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [shortcut]);

  function change(v: string, immediate = false) {
    if (value === undefined) setInner(v);
    onValueChange?.(v);
    clearTimeout(timer.current);
    if (immediate) onSearchRef.current?.(v.trim());
    else timer.current = setTimeout(() => onSearchRef.current?.(v.trim()), delay);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape" && q) {
      e.preventDefault();
      e.stopPropagation();
      change("", true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(timer.current);
      onSearchRef.current?.(q.trim());
    }
  }

  return (
    <div className={cx("relative min-w-0", className)}>
      <input
        ref={(el) => {
          inputRef.current = el;
          if (typeof ref === "function") ref(el);
          else if (ref) (ref as { current: HTMLInputElement | null }).current = el;
        }}
        type="search"
        role="searchbox"
        aria-label={label}
        name={name}
        autoFocus={autoFocus}
        autoComplete="off"
        spellCheck={false}
        value={q}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
        onKeyDown={onKeyDown}
        className={cx("input py-0 pr-9", size === "sm" ? "h-8 px-2.5" : "h-9")}
      />
      {q ? (
        <button
          type="button"
          aria-label="Golește căutarea"
          onClick={() => {
            change("", true);
            inputRef.current?.focus();
          }}
          className="absolute right-1.5 top-1/2 grid h-6 w-6 -translate-y-1/2 cursor-pointer place-items-center rounded text-[10px] text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text"
        >
          ✕
        </button>
      ) : shortcut ? (
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 max-sm:hidden" aria-hidden>
          <Kbd>{shortcut}</Kbd>
        </span>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------------------------- TagInput */

export type TagInputProps = {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  /** Sugestii afișate sub câmp (cele deja alese sunt ascunse). */
  suggestions?: string[];
  maxTags?: number;
  /** Lungime maximă per etichetă (implicit 40). */
  maxLength?: number;
  /** Întoarce un mesaj de eroare sau null. Rulează după normalizare. */
  validate?: (tag: string) => string | null;
  /** Implicit: trim + spații multiple → unul. */
  normalize?: (raw: string) => string;
  /** Câmp ascuns pentru formulare: o valoare per etichetă, cu acest name. */
  name?: string;
  id?: string;
  /** Etichetă accesibilă când nu e într-un Field. */
  label?: string;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
};

/** Etichete ca chip-uri: Enter sau virgulă adaugă, Backspace pe gol șterge ultima. */
export function TagInput({
  value,
  onChange,
  placeholder = "Adaugă și apasă Enter",
  suggestions,
  maxTags,
  maxLength = 40,
  validate,
  normalize = (s) => s.trim().replace(/\s+/g, " "),
  name,
  id,
  label,
  invalid,
  disabled,
  className,
}: TagInputProps) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const autoId = useId();
  const iid = id ?? autoId;
  const full = maxTags != null && value.length >= maxTags;

  function add(raw: string[]) {
    let next = [...value];
    let err: string | null = null;
    for (const r of raw) {
      const tag = normalize(r).slice(0, maxLength);
      if (!tag) continue;
      if (next.some((t) => t.toLowerCase() === tag.toLowerCase())) continue;
      if (maxTags != null && next.length >= maxTags) {
        err = `Poți adăuga cel mult ${maxTags} etichete.`;
        break;
      }
      const v = validate?.(tag);
      if (v) {
        err = v;
        continue;
      }
      next = [...next, tag];
    }
    setError(err);
    if (next.length !== value.length) onChange(next);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if ((e.key === "Enter" || e.key === ",") && draft.trim()) {
      e.preventDefault();
      add([draft]);
      setDraft("");
    } else if (e.key === "Enter") {
      e.preventDefault();
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
      setError(null);
    }
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData("text");
    if (/[,\n;]/.test(text)) {
      e.preventDefault();
      add(text.split(/[,\n;]/));
    }
  }

  const free = suggestions?.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase())) ?? [];

  return (
    <div className={cx("min-w-0", className)}>
      <div
        onClick={() => inputRef.current?.focus()}
        className={cx(
          "input flex min-h-9 cursor-text flex-wrap items-center gap-1.5 px-2 py-[5px] focus-within:border-accent",
          (invalid || error) && "border-danger/70",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        {value.map((t) => (
          <Chip
            key={t}
            className="max-w-full"
            onRemove={() => {
              onChange(value.filter((x) => x !== t));
              setError(null);
              inputRef.current?.focus();
            }}
          >
            <span className="truncate">{t}</span>
          </Chip>
        ))}
        <input
          ref={inputRef}
          id={iid}
          aria-label={label}
          aria-invalid={invalid || Boolean(error) || undefined}
          aria-describedby={error ? `${iid}-e` : undefined}
          disabled={disabled || full}
          value={draft}
          maxLength={maxLength}
          placeholder={full ? "" : value.length ? "" : placeholder}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={() => {
            if (draft.trim()) {
              add([draft]);
              setDraft("");
            }
          }}
          className="h-6 min-w-[6rem] flex-1 bg-transparent px-1 text-base outline-none placeholder:text-faint"
        />
      </div>
      {name && value.map((t) => <input key={t} type="hidden" name={name} value={t} />)}
      {error && (
        <p id={`${iid}-e`} className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      )}
      {free.length > 0 && !full && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-faint">Sugestii:</span>
          {free.slice(0, 8).map((s) => (
            <Chip key={s} onClick={() => add([s])}>
              + {s}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- FileDrop */

export type FileDropProps = {
  /** Fișierele selectate (controlat). */
  files: File[];
  onFilesChange: (files: File[]) => void;
  /** Ca atributul HTML: ".pdf,application/pdf" sau "image/*". */
  accept?: string;
  multiple?: boolean;
  /** Mărime maximă per fișier, în MB. */
  maxSizeMb?: number;
  maxFiles?: number;
  /** Text principal din zonă. */
  label?: string;
  /** Rând mic (ex. „PDF · până la 15 MB per fișier”). */
  hint?: string;
  /** Eroare externă (ex. de la server). */
  error?: string;
  disabled?: boolean;
  /** Ascunde lista de fișiere (dacă o randezi tu). */
  hideList?: boolean;
  id?: string;
  className?: string;
};

function matchesAccept(file: File, accept?: string) {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  const type = (file.type || "").toLowerCase();
  return accept
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .some((a) => (a.startsWith(".") ? name.endsWith(a) : a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : type === a));
}

function acceptLabel(accept?: string) {
  if (!accept) return "";
  const exts = accept
    .split(",")
    .map((a) => a.trim())
    .filter((a) => a.startsWith("."))
    .map((a) => a.slice(1).toUpperCase());
  return exts.length ? exts.join(", ") : accept;
}

/** Zonă drag & drop + click (tastatură: Tab + Enter/Space). Validează tipul și mărimea. */
export function FileDrop({
  files,
  onFilesChange,
  accept,
  multiple = false,
  maxSizeMb,
  maxFiles,
  label,
  hint,
  error,
  disabled,
  hideList,
  id,
  className,
}: FileDropProps) {
  const [over, setOver] = useState(false);
  const [rejections, setRejections] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const autoId = useId();
  const iid = id ?? autoId;

  function take(list: FileList | File[]) {
    const incoming = Array.from(list);
    const errs: string[] = [];
    const ok: File[] = [];
    for (const f of incoming) {
      if (!matchesAccept(f, accept)) {
        errs.push(`${f.name}: tip de fișier neacceptat (doar ${acceptLabel(accept)}).`);
      } else if (maxSizeMb != null && f.size > maxSizeMb * 1024 * 1024) {
        errs.push(`${f.name}: depășește ${maxSizeMb} MB (${formatBytes(f.size)}).`);
      } else if (f.size === 0) {
        errs.push(`${f.name}: fișierul este gol.`);
      } else {
        ok.push(f);
      }
    }
    let next = multiple ? [...files] : [];
    for (const f of ok) {
      if (next.some((x) => x.name === f.name && x.size === f.size)) continue;
      next.push(f);
    }
    if (!multiple) next = next.slice(-1);
    if (maxFiles != null && next.length > maxFiles) {
      errs.push(`Poți atașa cel mult ${maxFiles} fișiere.`);
      next = next.slice(0, maxFiles);
    }
    setRejections(errs);
    onFilesChange(next);
  }

  const errs = [...rejections, ...(error ? [error] : [])];
  const defaultLabel = multiple ? "Trage fișierele aici sau alege de pe dispozitiv" : "Trage fișierul aici sau alege de pe dispozitiv";

  return (
    <div className={cx("min-w-0", className)}>
      <label
        htmlFor={iid}
        onDragEnter={(e) => {
          e.preventDefault();
          if (disabled) return;
          depth.current++;
          setOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) e.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={() => {
          if (--depth.current <= 0) {
            depth.current = 0;
            setOver(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          depth.current = 0;
          setOver(false);
          if (!disabled && e.dataTransfer.files.length) take(e.dataTransfer.files);
        }}
        className={cx(
          "flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-5 py-8 text-center transition-colors duration-[120ms] has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
          over ? "border-accent bg-accent-fill-soft" : errs.length ? "border-danger/60" : "border-line-strong hover:border-muted hover:bg-elev",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        )}
      >
        <input
          ref={inputRef}
          id={iid}
          type="file"
          className="sr-only"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          aria-describedby={errs.length ? `${iid}-e` : undefined}
          onChange={(e) => {
            if (e.target.files?.length) take(e.target.files);
            e.target.value = "";
          }}
        />
        <span className={cx("text-base font-semibold", over ? "text-accent" : "text-text")}>
          {over ? "Eliberează pentru a adăuga" : label ?? defaultLabel}
        </span>
        <span className="text-sm text-muted">
          {hint ??
            [acceptLabel(accept), maxSizeMb ? `până la ${maxSizeMb} MB` : null].filter(Boolean).join(" · ")}
        </span>
      </label>

      {errs.length > 0 && (
        <ul id={`${iid}-e`} role="alert" className="mt-2 flex flex-col gap-0.5 text-xs text-danger">
          {errs.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      )}

      {!hideList && files.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-elev">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}-${i}`} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-base">{f.name}</span>
              <span className="num flex-none text-xs text-muted">{formatBytes(f.size)}</span>
              <button
                type="button"
                aria-label={`Elimină ${f.name}`}
                onClick={() => {
                  onFilesChange(files.filter((_, j) => j !== i));
                  setRejections([]);
                }}
                className="grid h-6 w-6 flex-none cursor-pointer place-items-center rounded text-[10px] text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
