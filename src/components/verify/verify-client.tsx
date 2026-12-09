"use client";

import { useState } from "react";
import type { Check, VerificationReport } from "@/lib/verify/verify-pdf";

const VERDICT_STYLE: Record<VerificationReport["verdict"], { title: string; tone: string }> = {
  valid: { title: "Valid", tone: "border-ok/40 bg-ok/5 text-ok" },
  valid_untrusted: { title: "Intact, emitent necunoscut", tone: "border-amber-500/40 bg-amber-50 text-amber-800" },
  invalid: { title: "Invalid", tone: "border-seal/40 bg-seal/5 text-seal" },
  unsigned: { title: "Nesemnat", tone: "border-line bg-white/70 text-muted" },
};

function CheckRow({ check }: { check: Check }) {
  return (
    <li className="flex gap-3 py-2">
      <span
        aria-hidden
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
          check.ok ? "bg-ok" : "bg-seal"
        }`}
      >
        {check.ok ? "✓" : "✕"}
      </span>
      <div className="min-w-0">
        <p className="text-sm text-ink">
          <span className="sr-only">{check.ok ? "Trecut: " : "Eșuat: "}</span>
          {check.label}
        </p>
        {check.detail ? (
          <p className="break-all font-mono text-xs text-muted">{check.detail}</p>
        ) : null}
      </div>
    </li>
  );
}

export function VerifyClient({
  trustAnchorsPem,
  devMode,
}: {
  trustAnchorsPem: string[];
  devMode: boolean;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [original, setOriginal] = useState<File | null>(null);
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  async function run(target: File | null, orig: File | null) {
    if (!target) return;
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      // Import leneș: forge + pdf-lib se încarcă doar când e nevoie.
      const { verifyPdf } = await import("@/lib/verify/verify-pdf");
      const result = await verifyPdf(new Uint8Array(await target.arrayBuffer()), {
        trustAnchorsPem,
        originalPdf: orig ? new Uint8Array(await orig.arrayBuffer()) : undefined,
      });
      setReport(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fișierul nu a putut fi citit");
    } finally {
      setBusy(false);
    }
  }

  const style = report ? VERDICT_STYLE[report.verdict] : null;

  return (
    <div className="mt-8 space-y-5">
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
        className={`surface focus-ring flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition ${
          dragging ? "border-accent bg-accent/5" : "border-line"
        }`}
      >
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            run(f, original);
          }}
        />
        <span className="font-display text-2xl text-ink">
          {file ? file.name : "Alege sau trage PDF-ul sigilat"}
        </span>
        <span className="mt-2 text-sm text-muted">
          {busy ? "Se verifică…" : "PDF descărcat din Votum (cel cu certificatul pe ultima pagină)"}
        </span>
      </label>

      <details className="surface rounded-2xl px-5 py-3 text-sm text-ink-soft">
        <summary className="cursor-pointer">Opțional: compară și cu PDF-ul original</summary>
        <p className="mt-2 text-muted">
          Confirmă că fișierul tău original e exact cel trimis la semnat (hash SHA-256).
        </p>
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="mt-3 block text-sm"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setOriginal(f);
            run(file, f);
          }}
        />
      </details>

      {error ? (
        <p role="alert" className="rounded-2xl border border-seal/40 bg-seal/5 px-5 py-4 text-sm text-seal">
          {error}
        </p>
      ) : null}

      {report && style ? (
        <section aria-live="polite" className="space-y-4">
          <div className={`rounded-3xl border px-6 py-5 ${style.tone}`}>
            <p className="font-display text-3xl">{style.title}</p>
            <p className="mt-1 text-sm">{report.summary}</p>
            <p className="mt-3 break-all font-mono text-xs opacity-80">
              SHA-256 fișier: {report.fileSha256}
            </p>
          </div>

          {report.signatures.map((sig, i) => (
            <div key={i} className="surface rounded-3xl p-6">
              <h2 className="font-display text-xl text-ink">Sigiliu electronic</h2>
              <dl className="mt-2 grid gap-1 text-sm text-ink-soft">
                <div><dt className="inline text-muted">Semnat de: </dt><dd className="inline">{sig.signerSubject}</dd></div>
                <div><dt className="inline text-muted">Emitent: </dt><dd className="inline">{sig.issuerSubject}</dd></div>
                <div><dt className="inline text-muted">Format: </dt><dd className="inline">{sig.subFilter ?? "—"}</dd></div>
                <div>
                  <dt className="inline text-muted">Ora sigilării (declarată): </dt>
                  <dd className="inline">{sig.signingTime ? new Date(sig.signingTime).toLocaleString("ro-RO") : "—"}</dd>
                </div>
              </dl>
              <ul className="mt-3 divide-y divide-line">
                {Object.values(sig.checks).map((c) => (
                  <CheckRow key={c.label} check={c} />
                ))}
              </ul>
            </div>
          ))}

          {report.evidence ? (
            <div className="surface rounded-3xl p-6">
              <h2 className="font-display text-xl text-ink">Dovezi încorporate</h2>
              <p className="mt-1 text-sm text-muted">
                {report.evidence.data.title} · {report.evidence.data.envelopeId}
              </p>
              <ul className="mt-3 divide-y divide-line">
                {Object.values(report.evidence.checks).map((c) =>
                  c ? <CheckRow key={c.label} check={c} /> : null,
                )}
              </ul>
              <h3 className="mt-5 text-sm font-semibold text-ink">Semnatari</h3>
              <ul className="mt-2 space-y-2 text-sm text-ink-soft">
                {report.evidence.data.signers.map((s) => (
                  <li key={s.id} className="rounded-2xl border border-line bg-white/70 px-4 py-3">
                    <p className="text-ink">{s.name} &lt;{s.email}&gt;</p>
                    <p className="text-xs text-muted">
                      {s.signedAt ? new Date(s.signedAt).toLocaleString("ro-RO") : "nesemnat"}
                      {s.method ? ` · ${s.method === "drawn" ? "desen" : "text"}` : ""}
                      {s.ip ? ` · IP ${s.ip}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      <aside className="text-sm leading-relaxed text-muted">
        <p>
          Alternative fără internet: deschide PDF-ul în <strong>Adobe Acrobat Reader</strong>{" "}
          (panoul Semnături), sau rulează local{" "}
          <code>node scripts/votum-verify.ts document.pdf --trust votum-root.pem</code>.
          Ancora de încredere:{" "}
          <a className="text-accent underline" href="/api/v1/trust-anchors">
            votum-root.pem
          </a>
          .
        </p>
        {devMode ? (
          <p className="mt-2">
            Mediu de dezvoltare: sigiliul folosește un CA local, nerecunoscut de Adobe.
            În producție se folosește un certificat de sigiliu emis de un prestator calificat.
          </p>
        ) : null}
      </aside>
    </div>
  );
}
