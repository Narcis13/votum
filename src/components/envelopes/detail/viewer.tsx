"use client";

import { useMemo, useRef, useState } from "react";
import { Button, Message, Select, Skeleton, cx, initials } from "@/components/ui";
import { FieldChip } from "@/components/editor/field-chip";
import { PdfPage } from "@/components/pdf/pdf-page";
import { useElementWidth, usePdf } from "@/components/pdf/use-pdf";
import { FIELD_META, HUE_VAR, hueFor } from "../labels";
import type { EnvelopeDetail, FieldType } from "../types";

/**
 * Previzualizarea unui plic: originalele cu câmpurile peste (cine semnează unde,
 * ce e deja completat) sau, la cerere, PDF-ul final sigilat.
 */
export function EnvelopeViewer({ detail, sealedOpen }: { detail: EnvelopeDetail; sealedOpen: boolean }) {
  const docs = useMemo(() => [...detail.documents].sort((a, b) => a.orderIndex - b.orderIndex), [detail.documents]);
  const [docId, setDocId] = useState(docs[0]?.id ?? "");
  const doc = docs.find((d) => d.id === docId) ?? docs[0];
  const url = sealedOpen ? detail.links.download : (doc?.url ?? null);
  const pdf = usePdf(url);
  const scrollRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(scrollRef);

  const signing = useMemo(
    () => detail.signers.filter((s) => s.role === "signer").sort((a, b) => a.orderIndex - b.orderIndex),
    [detail.signers],
  );
  const partyOf = useMemo(() => {
    const m = new Map<string, { hue: ReturnType<typeof hueFor>; tag: string; name: string; signed: boolean }>();
    signing.forEach((s, i) => m.set(s.id, { hue: hueFor(i), tag: initials(s.name), name: s.name, signed: s.status === "signed" }));
    return m;
  }, [signing]);

  const fieldsByPage = useMemo(() => {
    const m = new Map<number, EnvelopeDetail["fields"]>();
    if (sealedOpen || !doc) return m;
    for (const f of detail.fields) {
      if (f.documentId !== doc.id) continue;
      const list = m.get(f.page) ?? [];
      list.push(f);
      m.set(f.page, list);
    }
    return m;
  }, [detail.fields, doc, sealedOpen]);

  const pad = width < 520 ? 12 : 24;
  const maxW = pdf.status === "ready" ? Math.max(...pdf.pdf.pages.map((p) => p.width)) : 612;
  const scale = width ? Math.min(1.6, (width - pad * 2) / maxW) : 1;

  return (
    <div className="card flex min-w-0 flex-col overflow-hidden">
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3 py-2">
        {sealedOpen ? (
          <span className="text-sm font-semibold">PDF final sigilat</span>
        ) : docs.length > 1 ? (
          <Select
            size="sm"
            aria-label="Document"
            value={doc?.id}
            onChange={(e) => setDocId(e.target.value)}
            className="min-w-0 max-w-[320px] flex-1"
            options={docs.map((d, i) => ({
              value: d.id,
              label: `${i + 1}. ${d.fileName} · ${d.pageCount} pag.`,
            }))}
          />
        ) : (
          <span className="min-w-0 truncate text-sm font-semibold" title={doc?.fileName}>
            {doc?.fileName}
          </span>
        )}
        {!sealedOpen && signing.length > 0 && detail.fields.length > 0 && (
          <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted" aria-label="Legendă">
            {signing.slice(0, 4).map((s, i) => (
              <span key={s.id} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="inline-grid h-4 min-w-4 place-items-center rounded-[3px] px-1 text-[9px] font-bold text-on-accent"
                  style={{ background: s.status === "signed" ? "var(--ok)" : HUE_VAR[hueFor(i)] }}
                >
                  {initials(s.name)}
                </span>
                <span className="max-w-[120px] truncate">{s.name.split(" ")[0]}</span>
              </span>
            ))}
          </span>
        )}
      </div>
      <div ref={scrollRef} className="relative h-[min(78vh,960px)] min-h-[420px] overflow-auto bg-bg">
        {pdf.status === "error" ? (
          <div className="mx-auto max-w-md p-6">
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
        ) : pdf.status === "loading" || !width ? (
          <div className="flex flex-col items-center gap-4" style={{ padding: pad }} aria-busy="true" aria-label="Se încarcă documentul">
            <Skeleton width="100%" height={Math.round((width || 600) * 1.3)} className="max-w-[720px] opacity-40" />
          </div>
        ) : (
          <div className="flex w-max min-w-full flex-col items-center gap-4" style={{ padding: pad }}>
            {pdf.pdf.pages.map((size, i) => {
              const n = i + 1;
              const w = Math.round(size.width * scale);
              const fields = fieldsByPage.get(n) ?? [];
              return (
                <PdfPage
                  key={`${url}-${n}`}
                  doc={pdf.pdf.doc}
                  pageNumber={n}
                  width={w}
                  ratio={size.height / size.width}
                  scrollRoot={scrollRef}
                >
                  {fields.map((f) => {
                    const p = partyOf.get(f.signerId);
                    const pxW = (f.width / 100) * w;
                    const pxH = (f.height / 100) * w * (size.height / size.width);
                    const done = f.value != null && f.value !== "" && f.value !== "false";
                    return (
                      <div
                        key={f.id}
                        className="absolute"
                        title={`${FIELD_META[f.type as FieldType].label}${f.label ? ` · ${f.label}` : ""} — ${p?.name ?? "semnatar"}${done || p?.signed ? " · completat" : ""}`}
                        style={{ left: `${f.x}%`, top: `${f.y}%`, width: `${f.width}%`, height: `${f.height}%` }}
                      >
                        <FieldChip
                          type={f.type as FieldType}
                          hue={p?.hue ?? "accent"}
                          tag={p?.tag ?? "?"}
                          label={f.label}
                          pxWidth={pxW}
                          pxHeight={pxH}
                          done={done || Boolean(p?.signed)}
                          value={f.type === "signature" || f.type === "initials" || f.type === "stamp" ? null : done && f.type !== "checkbox" ? f.value : null}
                          required={f.required}
                        />
                      </div>
                    );
                  })}
                </PdfPage>
              );
            })}
          </div>
        )}
      </div>
      {!sealedOpen && detail.fields.length === 0 && pdf.status === "ready" && (
        <p className={cx("border-t border-line px-3 py-2 text-xs text-muted")}>
          Niciun câmp pe pagini: semnăturile apar în certificatul de la finalul PDF-ului sigilat.
        </p>
      )}
    </div>
  );
}
