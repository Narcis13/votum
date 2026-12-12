"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Badge, Button, ConfirmDialog, Field, FileDrop, Message, cx, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatBytes, plural } from "@/lib/client/format";
import { titleFromFileName } from "../labels";
import type { EnvelopeDetail, PlanInfo, SystemInfo } from "../types";
import { uploadWithProgress } from "../upload";
import type { DraftDoc } from "./draft";

export type UploadItem = {
  id: string;
  file: File;
  progress: number;
  status: "queued" | "uploading" | "processing" | "error";
  error?: string;
};

const BASE_EXT = [".pdf", ".jpg", ".jpeg", ".png"];
const OFFICE_EXT = [".docx", ".doc", ".xlsx", ".xls", ".odt", ".ods", ".rtf"];

export function acceptFor(system: SystemInfo) {
  return [...BASE_EXT, ...(system.officeConversion ? OFFICE_EXT : [])].join(",");
}

/**
 * Coada de încărcare: un fișier pe rând; primul creează ciorna
 * (`POST /envelopes`), următoarele se adaugă (`POST /envelopes/:id/documents`).
 */
export function useUploads<T = EnvelopeDetail>(opts: {
  getEnvelopeId: () => string | null;
  getTitle: () => string;
  onUploaded: (detail: T, file: File) => void;
  /** Șabloane: altă rută de creare / adăugare și alt format al formularului. */
  createUrl?: string;
  addUrl?: (id: string) => string;
  createFields?: (form: FormData, title: string) => void;
}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const running = useRef(false);
  const queue = useRef<UploadItem[]>([]);
  const optsRef = useRef(opts);
  useLayoutEffect(() => {
    optsRef.current = opts;
  });

  const patch = (id: string, p: Partial<UploadItem>) =>
    setItems((list) => list.map((it) => (it.id === id ? { ...it, ...p } : it)));

  const pump = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    while (queue.current.length) {
      const it = queue.current.shift()!;
      patch(it.id, { status: "uploading", progress: 0, error: undefined });
      const form = new FormData();
      form.append("files", it.file, it.file.name);
      const envId = optsRef.current.getEnvelopeId();
      let url: string;
      const o = optsRef.current;
      if (envId) url = o.addUrl ? o.addUrl(envId) : `/api/v1/envelopes/${envId}/documents`;
      else {
        url = o.createUrl ?? "/api/v1/envelopes";
        const title = o.getTitle().trim() || titleFromFileName(it.file.name) || "Document";
        if (o.createFields) o.createFields(form, title);
        else form.append("data", JSON.stringify({ title, signers: [] }));
      }
      try {
        const detail = await uploadWithProgress<T>(url, form, (r) =>
          patch(it.id, r >= 1 ? { progress: 1, status: "processing" } : { progress: r }),
        );
        setItems((list) => list.filter((x) => x.id !== it.id));
        optsRef.current.onUploaded(detail, it.file);
      } catch (e) {
        patch(it.id, { status: "error", error: errorMessage(e, "Încărcarea nu a reușit.") });
      }
    }
    running.current = false;
  }, []);

  const add = useCallback(
    (files: File[]) => {
      const fresh = files.map((file) => ({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        progress: 0,
        status: "queued" as const,
      }));
      setItems((list) => [...list, ...fresh]);
      queue.current.push(...fresh);
      void pump();
    },
    [pump],
  );

  const retry = useCallback(
    (id: string) => {
      const it = items.find((x) => x.id === id);
      if (!it) return;
      patch(id, { status: "queued", error: undefined, progress: 0 });
      queue.current.push(it);
      void pump();
    },
    [items, pump],
  );

  const dismiss = useCallback((id: string) => setItems((list) => list.filter((x) => x.id !== id)), []);

  return { items, add, retry, dismiss, busy: items.some((i) => i.status !== "error") };
}

export function DocumentsStep({
  docs,
  uploads,
  title,
  onTitle,
  titleError,
  plan,
  system,
  envelopeId,
  fieldsOnDoc,
  onDocsChange,
  onRemoved,
  kind = "envelope",
}: {
  docs: DraftDoc[];
  uploads: ReturnType<typeof useUploads>;
  title: string;
  onTitle: (v: string) => void;
  titleError?: string | null;
  plan: PlanInfo;
  system: SystemInfo;
  envelopeId: string | null;
  fieldsOnDoc: (docId: string) => number;
  onDocsChange: (docs: DraftDoc[]) => void;
  onRemoved: (detail: { documents: Array<{ id: string; fileName: string; pageCount: number; sizeBytes: number; url: string }> }) => void;
  kind?: "envelope" | "template";
}) {
  const toast = useToast();
  const [removing, setRemoving] = useState<DraftDoc | null>(null);
  const max = plan.limits.documentsPerEnvelope;
  const pending = uploads.items.filter((i) => i.status !== "error").length;
  const room = Math.max(0, max - docs.length - pending);
  const totalPages = docs.reduce((s, d) => s + d.pageCount, 0);
  const base = kind === "template" ? "/api/v1/templates" : "/api/v1/envelopes";

  async function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (!envelopeId || j < 0 || j >= docs.length) return;
    const next = [...docs];
    [next[i], next[j]] = [next[j], next[i]];
    const prev = docs;
    onDocsChange(next);
    if (kind === "template") return; // șabloanele nu au reordonare în API
    try {
      await api(`${base}/${envelopeId}`, { method: "PATCH", json: { documentOrder: next.map((d) => d.id) } });
    } catch (e) {
      onDocsChange(prev);
      toast.error("Ordinea nu s-a salvat", errorMessage(e));
    }
  }

  async function remove(d: DraftDoc) {
    if (!envelopeId) return;
    const detail = await api<{ documents: DraftDoc[] }>(`${base}/${envelopeId}/documents/${d.id}`, { method: "DELETE" });
    onRemoved(detail as Parameters<typeof onRemoved>[0]);
    toast.success(`„${d.fileName}” a fost eliminat`);
  }

  const officeHint =
    system.officeConversion === true
      ? "PDF, Word, Excel, JPG sau PNG"
      : "PDF, JPG sau PNG";

  return (
    <div className="flex flex-col gap-6">
      <Field
        label={kind === "template" ? "Numele șablonului" : "Titlul documentului"}
        value={title}
        maxLength={200}
        onChange={(e) => onTitle(e.target.value)}
        placeholder={docs.length ? "" : "Se completează din primul fișier"}
        hint={kind === "template" ? "Îl vezi în lista de șabloane." : "Semnatarii văd acest titlu în invitație și pe pagina de semnare."}
        error={titleError}
      />

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="eyebrow">Fișiere</h2>
          <span className="num text-xs text-muted">
            {docs.length} / {max} · până la {plan.limits.maxFileMb} MB per fișier
          </span>
        </div>

        {docs.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-elev">
            {docs.map((d, i) => {
              const fc = fieldsOnDoc(d.id);
              return (
                <li key={d.id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
                  <span className="num w-5 flex-none text-center text-sm text-faint">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate text-base font-semibold hover:text-accent"
                      title={d.fileName}
                    >
                      {d.fileName}
                    </a>
                    <span className="num block text-xs text-muted">
                      {plural(d.pageCount, "pagină", "pagini")} · {formatBytes(d.sizeBytes)}
                      {fc ? ` · ${plural(fc, "câmp", "câmpuri")}` : ""}
                    </span>
                  </span>
                  {docs.length > 1 && kind === "envelope" && (
                    <span className="flex flex-none items-center">
                      <button
                        type="button"
                        aria-label={`Mută „${d.fileName}” mai sus`}
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                        className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={`Mută „${d.fileName}” mai jos`}
                        disabled={i === docs.length - 1}
                        onClick={() => move(i, 1)}
                        className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        ↓
                      </button>
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Elimină „${d.fileName}”`}
                    disabled={kind === "template" && docs.length === 1}
                    title={kind === "template" && docs.length === 1 ? "Șablonul păstrează cel puțin un document" : undefined}
                    onClick={() => (fc ? setRemoving(d) : remove(d).catch((e) => toast.error("Nu am putut elimina documentul", errorMessage(e))))}
                    className="grid h-7 w-7 flex-none cursor-pointer place-items-center rounded-md text-[11px] text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-danger disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {uploads.items.length > 0 && (
          <ul className="flex flex-col gap-2" aria-live="polite">
            {uploads.items.map((u) => (
              <li
                key={u.id}
                className={cx(
                  "rounded-lg border px-3 py-2.5 sm:px-4",
                  u.status === "error" ? "border-danger/40 bg-danger-fill" : "border-line bg-elev",
                )}
              >
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate text-base">{u.file.name}</span>
                  <span className={cx("num flex-none text-xs", u.status === "error" ? "text-danger" : "text-muted")}>
                    {u.status === "queued"
                      ? "În așteptare"
                      : u.status === "uploading"
                        ? `${Math.round(u.progress * 100)}%`
                        : u.status === "processing"
                          ? "Se procesează…"
                          : "Eroare"}
                  </span>
                  {u.status === "error" && (
                    <span className="flex flex-none gap-1">
                      <Button size="sm" onClick={() => uploads.retry(u.id)}>
                        Reîncearcă
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => uploads.dismiss(u.id)}>
                        Renunță
                      </Button>
                    </span>
                  )}
                </div>
                {u.status !== "error" ? (
                  <div className="quota mt-2" aria-hidden>
                    <span style={{ width: `${Math.max(4, u.progress * 100)}%` }} />
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-danger">{u.error}</p>
                )}
              </li>
            ))}
          </ul>
        )}

        {room > 0 ? (
          <FileDrop
            files={[]}
            onFilesChange={(files) => files.length && uploads.add(files)}
            accept={acceptFor(system)}
            multiple={max > 1}
            maxSizeMb={plan.limits.maxFileMb}
            maxFiles={room}
            hideList
            label={docs.length ? "Adaugă încă un fișier" : max > 1 ? "Trage fișierele aici sau alege de pe dispozitiv" : "Trage fișierul aici sau alege de pe dispozitiv"}
            hint={`${officeHint} · până la ${plan.limits.maxFileMb} MB${max > 1 ? ` · încă ${plural(room, "fișier", "fișiere")}` : ""}`}
          />
        ) : (
          <Message
            tone="info"
            title={`Ai atins limita de ${plural(max, "document", "documente")} per plic`}
            action={
              plan.id !== "pro" && plan.id !== "enterprise" ? (
                <Button size="sm" href="/app/settings/billing">
                  Vezi planurile
                </Button>
              ) : undefined
            }
          >
            Planul {plan.name} permite {plural(max, "document", "documente")}. Elimină unul ca să adaugi altul.
          </Message>
        )}
        {system.officeConversion !== true && (
          <p className="text-xs text-muted">
            Ai un document Word sau Excel? Salvează-l ca PDF (Fișier → Salvare ca → PDF) — conversia automată nu e disponibilă pe acest server.
          </p>
        )}
        {docs.length > 0 && (
          <p className="num text-xs text-muted">
            Total: {plural(docs.length, "document", "documente")} · {plural(totalPages, "pagină", "pagini")}
            {docs.length > 1 ? " · semnatarii le văd în această ordine" : ""}
          </p>
        )}
        {plan.limits.documentsPerEnvelope === 1 && (
          <p className="flex items-center gap-2 text-xs text-muted">
            <Badge tone="accent">Business</Badge> Mai multe documente într-un plic, din planul Business.
          </p>
        )}
      </div>

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (removing) await remove(removing);
        }}
        title="Elimini documentul?"
        description={
          removing
            ? `„${removing.fileName}” are ${plural(fieldsOnDoc(removing.id), "câmp plasat", "câmpuri plasate")}. Câmpurile se șterg odată cu documentul.`
            : undefined
        }
        confirmLabel="Elimină documentul"
      />
    </div>
  );
}
