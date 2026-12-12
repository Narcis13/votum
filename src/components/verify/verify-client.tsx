"use client";

import { useRef, useState } from "react";
import type { Check, VerificationReport } from "@/lib/verify/verify-pdf";

type Tone = "ok" | "warn" | "danger" | "muted";

const VERDICT: Record<VerificationReport["verdict"], { title: string; tone: Tone; glyph: string }> = {
  valid: { title: "Document valid", tone: "ok", glyph: "✓" },
  valid_untrusted: { title: "Intact, emitent necunoscut", tone: "warn", glyph: "!" },
  invalid: { title: "Document invalid", tone: "danger", glyph: "✕" },
  unsigned: { title: "Documentul nu e sigilat", tone: "muted", glyph: "–" },
};

const TONE_BOX: Record<Tone, string> = {
  ok: "border-[color-mix(in_srgb,var(--ok)_45%,transparent)] bg-ok-fill",
  warn: "border-[color-mix(in_srgb,var(--warn)_45%,transparent)] bg-warn-fill",
  danger: "border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-danger-fill",
  muted: "border-line bg-elev",
};
const TONE_TEXT: Record<Tone, string> = { ok: "text-ok", warn: "text-warn", danger: "text-danger", muted: "text-muted" };

const EVENT_LABEL: Record<string, string> = {
  "envelope.created": "Plic creat",
  "envelope.updated": "Plic modificat",
  "envelope.sent": "Trimis la semnat",
  "envelope.completed": "Finalizat și sigilat",
  "envelope.declined": "Refuzat",
  "envelope.voided": "Anulat",
  "envelope.expired": "Expirat",
  "envelope.downloaded": "PDF descărcat",
  "document.added": "Document adăugat",
  "document.removed": "Document eliminat",
  "fields.updated": "Câmpuri actualizate",
  "signer.added": "Semnatar adăugat",
  "signer.updated": "Semnatar modificat",
  "signer.removed": "Semnatar eliminat",
  "signer.notified": "Invitație trimisă",
  "signer.reminded": "Memento trimis",
  "signer.link_resent": "Link retrimis",
  "signer.viewed": "Document deschis",
  "signer.signed": "Semnat",
  "signer.declined": "Refuzat de semnatar",
  "signer.downloaded": "PDF descărcat de semnatar",
  "signer.attachment_uploaded": "Atașament încărcat",
  "otp.sent": "Cod OTP trimis",
  "otp.verified": "Cod OTP confirmat",
  "otp.failed": "Cod OTP greșit",
};

const METHOD_LABEL: Record<string, string> = { drawn: "desenată", typed: "scrisă", uploaded: "imagine încărcată" };

const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("ro-RO", { dateStyle: "medium", timeStyle: "medium" }) : "—";
const short = (h: string | null | undefined, n = 12) => (h ? `${h.slice(0, n)}…` : "—");

function CheckRow({ check }: { check: Check }) {
  return (
    <li className="grid grid-cols-[22px_minmax(0,1fr)] gap-3 py-3">
      <span
        aria-hidden
        className={`mt-px grid h-[22px] w-[22px] place-items-center rounded-full text-[12px] font-bold ${
          check.ok ? "bg-ok-fill text-ok" : "bg-danger-fill text-danger"
        }`}
      >
        {check.ok ? "✓" : "✕"}
      </span>
      <div className="min-w-0">
        <p className="text-[14px] text-text">
          <span className="sr-only">{check.ok ? "Trecut: " : "Eșuat: "}</span>
          {check.label}
        </p>
        {check.detail ? <p className="mono mt-0.5 text-[12px] text-muted [overflow-wrap:anywhere]">{check.detail}</p> : null}
      </div>
    </li>
  );
}

function Panel({ title, meta, children }: { title: string; meta?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg border border-line bg-bg">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line bg-elev px-5 py-3">
        <h2 className="text-[15px] font-semibold text-text">{title}</h2>
        {meta ? <div className="text-[13px] text-muted">{meta}</div> : null}
      </header>
      <div className="px-5 py-2">{children}</div>
    </section>
  );
}

function Facts({ rows }: { rows: Array<[string, React.ReactNode]> }) {
  return (
    <dl className="divide-y divide-line text-[14px]">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-1 py-2.5 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 text-text [overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function VerifyClient({ trustAnchorsPem }: { trustAnchorsPem: string[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [original, setOriginal] = useState<File | null>(null);
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  async function run(target: File | null, orig: File | null) {
    if (!target) return;
    if (!/\.pdf$/i.test(target.name) && target.type !== "application/pdf") {
      setError("Alege un fișier PDF.");
      setReport(null);
      return;
    }
    setBusy(true);
    setError(null);
    setReport(null);
    setShowAll(false);
    try {
      // Import leneș: forge + pdf-lib se încarcă doar când e nevoie.
      const { verifyPdf } = await import("@/lib/verify/verify-pdf");
      const result = await verifyPdf(new Uint8Array(await target.arrayBuffer()), {
        trustAnchorsPem,
        originalPdf: orig ? new Uint8Array(await orig.arrayBuffer()) : undefined,
      });
      setReport(result);
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fișierul nu a putut fi citit.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setFile(null);
    setOriginal(null);
    setReport(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
    inputRef.current?.focus();
  }

  const verdict = report ? VERDICT[report.verdict] : null;
  const ev = report?.evidence?.data;
  const audit = ev?.audit ?? [];
  const visibleAudit = showAll ? audit : audit.slice(-8);

  return (
    <div className="space-y-6">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0] ?? null;
          setFile(f);
          run(f, original);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-14 text-center transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent md:py-20 ${
          dragging ? "border-accent bg-accent-fill-soft" : "border-line-strong bg-elev hover:border-muted"
        }`}
        data-testid="verify-drop"
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          data-testid="verify-input"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            run(f, original);
          }}
        />
        <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full border border-line-strong text-[20px] text-muted">
          ↓
        </span>
        <span className="mt-5 text-[20px] font-bold tracking-[-0.015em] text-text [overflow-wrap:anywhere]">
          {busy ? "Se verifică…" : file ? file.name : "Trage aici PDF-ul semnat"}
        </span>
        <span className="mt-2 text-[14px] text-muted">
          {file && !busy ? "Alege alt fișier" : "sau apasă ca să alegi fișierul"}
        </span>
        <span className="mt-6 inline-flex items-center gap-2 text-[13px] text-faint">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ok" />
          Fișierul nu pleacă de pe dispozitivul tău
        </span>
      </label>

      <details className="mk-faq rounded-lg border border-line px-5">
        <summary className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 text-[14px] font-medium text-text">
          Opțional: compară cu PDF-ul original
          <span aria-hidden className="mk-faq-sign text-muted">
            +
          </span>
        </summary>
        <div className="pb-4 text-[14px] text-muted">
          <p>Confirmă că fișierul tău original e exact cel trimis la semnat, prin compararea amprentei SHA-256.</p>
          <input
            type="file"
            accept="application/pdf,.pdf"
            aria-label="PDF-ul original"
            className="mt-3 block w-full text-[13px] text-muted file:mr-3 file:rounded file:border file:border-line-strong file:bg-elev file:px-3 file:py-1.5 file:text-[13px] file:text-text"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setOriginal(f);
              run(file, f);
            }}
          />
        </div>
      </details>

      {error ? (
        <p role="alert" className="msg msg-error !text-[14px]">
          {error}
        </p>
      ) : null}

      {report && verdict ? (
        <div ref={resultRef} tabIndex={-1} aria-live="polite" className="space-y-4 outline-none" data-testid="verify-report">
          <div className={`rounded-lg border p-5 md:p-6 ${TONE_BOX[verdict.tone]}`}>
            <div className="flex items-start gap-4">
              <span
                aria-hidden
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-current text-[18px] font-bold ${TONE_TEXT[verdict.tone]}`}
              >
                {verdict.glyph}
              </span>
              <div className="min-w-0">
                <p className={`text-[24px] font-extrabold tracking-[-0.02em] ${TONE_TEXT[verdict.tone]}`} data-testid="verify-verdict">
                  {verdict.title}
                </p>
                <p className="mt-1 text-[15px] text-text">{report.summary}</p>
                <p className="mono mt-3 text-[12px] text-muted [overflow-wrap:anywhere]">SHA-256 fișier: {report.fileSha256}</p>
              </div>
            </div>
          </div>

          {ev ? (
            <Panel title="Document" meta={ev.testMode ? <span className="badge badge-warn">Test</span> : null}>
              <Facts
                rows={[
                  ["Titlu", ev.title],
                  ["ID plic", <span key="id" className="mono text-[13px]">{ev.envelopeId}</span>],
                  ["Trimis de", `${ev.sender.name} · ${ev.sender.organization}`],
                  ["Nivel", ev.signatureLevel === "advanced" ? "Semnătură avansată, cu OTP" : "Semnătură simplă"],
                  ["Sigilat la", fmtDate(ev.sealedAt)],
                  ...ev.documents.map(
                    (d) =>
                      [
                        `Document ${d.index + 1}`,
                        <span key={d.id}>
                          {d.fileName} · {d.pages} {d.pages === 1 ? "pagină" : "pagini"}
                          <span className="mono mt-0.5 block text-[12px] text-muted">SHA-256 {d.sha256}</span>
                        </span>,
                      ] as [string, React.ReactNode],
                  ),
                ]}
              />
            </Panel>
          ) : null}

          {ev ? (
            <Panel title="Semnatari" meta={`${ev.signers.filter((s) => s.role !== "cc" && s.signedAt).length} din ${ev.signers.filter((s) => s.role !== "cc").length} au semnat`}>
              <ul className="divide-y divide-line">
                {ev.signers.map((s) => (
                  <li key={s.id} className="py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-text">{s.name}</p>
                      {s.role === "cc" ? <span className="badge">În copie</span> : null}
                      {s.signedAt ? <span className="badge badge-ok">Semnat</span> : null}
                      {s.declinedAt ? <span className="badge badge-danger">Refuzat</span> : null}
                      {s.otp ? <span className="badge badge-accent">OTP {s.otp.channel}</span> : null}
                    </div>
                    <p className="mt-1 text-[13px] text-muted [overflow-wrap:anywhere]">
                      {[s.email, s.phone].filter(Boolean).join(" · ")}
                    </p>
                    {s.signedAt ? (
                      <p className="mt-1 text-[13px] text-muted">
                        {fmtDate(s.signedAt)}
                        {s.method ? ` · semnătură ${METHOD_LABEL[s.method] ?? s.method}` : ""}
                        {s.ip ? ` · IP ${s.ip}` : ""}
                      </p>
                    ) : null}
                    {s.declineReason ? <p className="mt-1 text-[13px] text-muted">Motiv: {s.declineReason}</p> : null}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {report.signatures.map((sig, i) => (
            <Panel key={i} title="Sigiliu electronic" meta={sig.subFilter ?? undefined}>
              <Facts
                rows={[
                  ["Sigilat de", sig.signerSubject],
                  ["Emitent", sig.issuerSubject],
                  ["Ora sigilării", `${fmtDate(sig.signingTime)}${sig.timestamp ? "" : " (declarată de server)"}`],
                  ...(sig.timestamp
                    ? ([["Marcaj de timp", `${fmtDate(sig.timestamp.genTime)}${sig.timestamp.tsa ? ` · ${sig.timestamp.tsa}` : ""}`]] as Array<
                        [string, React.ReactNode]
                      >)
                    : []),
                ]}
              />
              <ul className="divide-y divide-line border-t border-line">
                {Object.values(sig.checks).map((c) => (
                  <CheckRow key={c.label} check={c} />
                ))}
                {sig.timestamp ? <CheckRow check={sig.timestamp.check} /> : null}
              </ul>
            </Panel>
          ))}

          {report.evidence ? (
            <Panel title="Jurnal de audit" meta={`${audit.length} evenimente`}>
              <ul className="divide-y divide-line">
                {Object.values(report.evidence.checks).map((c) => (c ? <CheckRow key={c.label} check={c} /> : null))}
              </ul>
              <ol className="border-t border-line py-2">
                {visibleAudit.map((a) => (
                  <li key={a.hash} className="grid gap-x-4 gap-y-0.5 py-2 text-[13px] sm:grid-cols-[150px_minmax(0,1fr)_auto]">
                    <span className="num text-muted">{fmtDate(a.at)}</span>
                    <span className="min-w-0">
                      <span className="text-text">{EVENT_LABEL[a.event] ?? a.event}</span>
                      {a.ip ? <span className="text-faint"> · IP {a.ip}</span> : null}
                    </span>
                    <span className="mono text-[12px] text-faint">
                      {short(a.hash, 8)} ← {a.prevHash ? short(a.prevHash, 4) : "genesis"}
                    </span>
                  </li>
                ))}
              </ol>
              {audit.length > 8 ? (
                <button type="button" className="mk-link mb-3 text-[14px]" onClick={() => setShowAll((v) => !v)}>
                  {showAll ? "Arată doar ultimele 8" : `Arată toate cele ${audit.length} evenimente`}
                </button>
              ) : null}
            </Panel>
          ) : null}

          <button type="button" className="btn mk-btn" onClick={reset}>
            Verifică alt fișier
          </button>
        </div>
      ) : null}
    </div>
  );
}
