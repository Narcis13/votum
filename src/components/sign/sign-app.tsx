"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDate, plural } from "@/lib/client/format";
import { cx } from "@/components/ui/cx";
import { DocumentViewer, ZOOM_STEPS, type OverlayRenderer, type ViewerHandle } from "./document-viewer";
import { FieldBox, FIELD_NAME, type FieldVisual } from "./field-box";
import { FieldDock } from "./field-dock";
import { FinishSheet, type SubmitError } from "./finish-sheet";
import { DeclineSheet } from "./decline-sheet";
import { SignatureSheet } from "./signature-sheet";
import { SignHeader, senderLabel } from "./shell";
import { DoneView, QuietDecline, StatusView } from "./status-views";
import { ApiError, fetchSession, markViewed, retryAfterOf, submitSignature, type SignPayload } from "./sign-api";
import type { Adopted, FieldValue, SignField, SignResult, SignSession } from "./types";

/* ------------------------------------------------------------ utilitare */

/** „12.12.2026” în ora României — exact ce scrie sigiliul în câmpurile de dată. */
function todayRo() {
  return new Intl.DateTimeFormat("ro-RO", {
    timeZone: "Europe/Bucharest",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
}

const isSignatureType = (f: SignField) => f.type === "signature" || f.type === "initials";
/** Semnătura și inițialele sunt mereu necesare (serverul le aplică oricum). */
const mustFill = (f: SignField) => f.required || isSignatureType(f);

type Draft = {
  v: 1;
  values: Record<string, FieldValue>;
  signature: Adopted | null;
  initials: Adopted | null;
  consent: boolean;
  visited: string[];
};

const draftKey = (token: string) => `deacord:sign:${token}`;

function readDraft(token: string): Draft | null {
  try {
    const raw = sessionStorage.getItem(draftKey(token));
    const d = raw ? (JSON.parse(raw) as Draft) : null;
    return d && d.v === 1 ? d : null;
  } catch {
    return null;
  }
}

function writeDraft(token: string, d: Draft) {
  try {
    sessionStorage.setItem(draftKey(token), JSON.stringify(d));
  } catch {
    // Spațiu insuficient (ex. ștampilă mare): păstrăm măcar textul.
    try {
      sessionStorage.setItem(draftKey(token), JSON.stringify({ ...d, values: Object.fromEntries(Object.entries(d.values).filter(([, v]) => typeof v !== "string" || !v.startsWith("data:"))) }));
    } catch {
      /* fără persistență */
    }
  }
}

function clearDraft(token: string) {
  try {
    sessionStorage.removeItem(draftKey(token));
  } catch {
    /* nimic */
  }
}

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/** Ridică bara de jos deasupra tastaturii pe iOS (bara fixă rămâne altfel sub tastatură). */
function useKeyboardOffset() {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const o = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      // Ignorăm zoom-ul cu degetele (scale > 1): atunci nu e tastatura.
      setOffset(vv.scale > 1.01 || o < 60 ? 0 : o);
    };
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return offset;
}

/* -------------------------------------------------------------- aplicația */

export function SignApp({ token, initial }: { token: string; initial: SignSession }) {
  const [session, setSession] = useState(initial);
  const [result, setResult] = useState<SignResult | null>(null);
  const [declineOpen, setDeclineOpen] = useState(false);
  const viewedRef = useRef(false);

  useEffect(() => {
    if (viewedRef.current) return;
    if (initial.state === "ready" || initial.state === "waiting") {
      viewedRef.current = true;
      markViewed(token).catch(() => {});
    }
  }, [token, initial.state]);

  const refresh = useCallback(async () => {
    try {
      setSession(await fetchSession(token));
    } catch {
      /* păstrăm starea curentă */
    }
  }, [token]);

  const onSession = useCallback((s: SignSession) => setSession(s), []);

  const decline = (
    <DeclineSheet
      open={declineOpen}
      onClose={() => setDeclineOpen(false)}
      token={token}
      senderName={session.envelope.sender.name}
      onDeclined={async () => {
        setDeclineOpen(false);
        clearDraft(token);
        await refresh();
        window.scrollTo({ top: 0 });
      }}
    />
  );

  let content: React.ReactNode;
  if (result) {
    content = <DoneView session={session} result={result} token={token} onSession={onSession} />;
  } else if (session.state !== "ready") {
    content = <StatusView session={session} token={token} onSession={onSession} onDecline={() => setDeclineOpen(true)} />;
  } else {
    content = (
      <SigningView
        session={session}
        token={token}
        onDecline={() => setDeclineOpen(true)}
        onSigned={(r) => {
          clearDraft(token);
          setResult(r);
          window.scrollTo({ top: 0 });
          void refresh();
        }}
        onStale={refresh}
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col text-[15px]">
      <a href="#continut" className="skip-link">
        Sari la conținut
      </a>
      <SignHeader testMode={session.envelope.testMode} />
      {content}
      {decline}
    </div>
  );
}

/* ------------------------------------------------------------ semnarea */

function SigningView({
  session,
  token,
  onDecline,
  onSigned,
  onStale,
}: {
  session: SignSession;
  token: string;
  onDecline: () => void;
  onSigned: (r: SignResult) => void;
  onStale: () => Promise<void>;
}) {
  const { signer, envelope } = session;
  const dateText = useMemo(() => todayRo(), []);

  const docOrder = useMemo(() => new Map(session.documents.map((d, i) => [d.id, i])), [session.documents]);
  const ordered = useMemo(
    () =>
      [...session.fields].sort(
        (a, b) =>
          (docOrder.get(a.documentId) ?? 0) - (docOrder.get(b.documentId) ?? 0) ||
          a.page - b.page ||
          a.y - b.y ||
          a.x - b.x,
      ),
    [session.fields, docOrder],
  );
  const actionable = useMemo(() => ordered.filter((f) => f.type !== "date"), [ordered]);
  const hasInitials = ordered.some((f) => f.type === "initials");

  /* -------- stare (persistată în sessionStorage) -------- */
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [signature, setSignature] = useState<Adopted | null>(null);
  const [initials, setInitials] = useState<Adopted | null>(null);
  const [consent, setConsent] = useState(false);
  const [visited, setVisited] = useState<Set<string>>(() => new Set());
  const [attachments, setAttachments] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(session.fields.filter((f) => f.type === "attachment").map((f) => [f.id, f.value])),
  );
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    // Restaurăm ciorna după hidratare (sessionStorage nu există pe server).
    const raf = requestAnimationFrame(() => {
      const d = readDraft(token);
      if (d) {
        const known = new Set(session.fields.map((f) => f.id));
        setValues(Object.fromEntries(Object.entries(d.values).filter(([k]) => known.has(k))));
        setSignature(d.signature);
        setInitials(d.initials);
        setConsent(d.consent);
        setVisited(new Set(d.visited.filter((k) => known.has(k))));
      }
      setRestored(true);
    });
    return () => cancelAnimationFrame(raf);
    // doar la montare
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!restored) return;
    const t = setTimeout(
      () => writeDraft(token, { v: 1, values, signature, initials, consent, visited: [...visited] }),
      250,
    );
    return () => clearTimeout(t);
  }, [restored, token, values, signature, initials, consent, visited]);

  /* -------- câmpuri -------- */
  const valueOf = useCallback(
    (f: SignField): FieldValue | undefined => {
      if (f.id in values) return values[f.id];
      if (f.type === "name") return signer.name;
      return undefined;
    },
    [values, signer.name],
  );

  const isFilled = useCallback(
    (f: SignField) => {
      const v = valueOf(f);
      switch (f.type) {
        case "signature":
          return !!signature;
        case "initials":
          return !!initials;
        case "date":
          return true;
        case "name":
        case "text":
          return typeof v === "string" && v.trim().length > 0;
        case "checkbox":
          return v === true;
        case "stamp":
          return typeof v === "string" && v.startsWith("data:");
        case "attachment":
          return !!attachments[f.id];
      }
    },
    [valueOf, signature, initials, attachments],
  );

  const visualOf = useCallback(
    (f: SignField): FieldVisual => {
      const v = valueOf(f);
      switch (f.type) {
        case "signature":
          return signature ? { kind: "image", src: signature.dataUrl, alt: "Semnătura ta" } : { kind: "empty" };
        case "initials":
          return initials ? { kind: "image", src: initials.dataUrl, alt: "Inițialele tale" } : { kind: "empty" };
        case "date":
          return { kind: "text", text: dateText };
        case "name":
        case "text":
          return typeof v === "string" && v.trim() ? { kind: "text", text: v.trim() } : { kind: "empty" };
        case "checkbox":
          return { kind: "check", checked: v === true };
        case "stamp":
          return typeof v === "string" && v ? { kind: "image", src: v, alt: "Ștampila" } : { kind: "empty" };
        case "attachment":
          return attachments[f.id] ? { kind: "text", text: `Anexă: ${attachments[f.id]}` } : { kind: "empty" };
      }
    },
    [valueOf, signature, initials, dateText, attachments],
  );

  const requiredList = actionable.filter(mustFill);
  const requiredDone = requiredList.filter(isFilled).length;
  const pending = actionable.filter((f) => !isFilled(f) && (mustFill(f) || !visited.has(f.id)));
  const missingRequired = requiredList.filter((f) => !isFilled(f));

  /* -------- navigare -------- */
  const viewerRef = useRef<ViewerHandle>(null);
  const [active, setActive] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"signature" | "initials" | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ docIndex: 0, page: 1 });
  const barRef = useRef<HTMLDivElement>(null);
  const [barH, setBarH] = useState(88);
  const kbOffset = useKeyboardOffset();
  const online = useOnline();

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBarH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeField = ordered.find((f) => f.id === active) ?? null;

  const focusField = useCallback(
    (f: SignField, opts: { openSheet?: boolean } = {}) => {
      setActive(f.id);
      setVisited((s) => (s.has(f.id) ? s : new Set(s).add(f.id)));
      const i = actionable.indexOf(f);
      setAnnounce(`${f.label || FIELD_NAME[f.type]}: câmpul ${i + 1} din ${actionable.length}`);
      viewerRef.current?.scrollToRect(f.documentId, f.page, f);
      if (opts.openSheet && isSignatureType(f) && !(f.type === "signature" ? signature : initials)) {
        setSheet(f.type as "signature" | "initials");
      }
    },
    [actionable, signature, initials],
  );

  const goNext = useCallback(() => {
    const startIdx = activeField ? actionable.indexOf(activeField) : -1;
    const n = actionable.length;
    for (let step = 1; step <= n; step++) {
      const f = actionable[(startIdx + step + n) % n];
      if (f.id === active) continue;
      if (!isFilled(f) && (mustFill(f) || !visited.has(f.id))) {
        focusField(f, { openSheet: true });
        return;
      }
    }
    if (activeField && !isFilled(activeField) && mustFill(activeField)) {
      focusField(activeField, { openSheet: true });
      return;
    }
    setActive(null);
    setFinishOpen(true);
  }, [actionable, activeField, active, isFilled, visited, focusField]);

  const onActivate = useCallback(
    (f: SignField) => {
      if (f.type === "checkbox") {
        setValues((v) => ({ ...v, [f.id]: !(v[f.id] === true) }));
        focusField(f);
        return;
      }
      focusField(f, { openSheet: true });
    },
    [focusField],
  );

  const renderOverlay = useCallback<OverlayRenderer>(
    ({ doc, page, dims, cssWidth }) =>
      ordered
        .filter((f) => f.documentId === doc.id && f.page === page)
        .map((f) => (
          <FieldBox
            key={f.id}
            field={f}
            dims={dims}
            cssWidth={cssWidth}
            visual={visualOf(f)}
            filled={isFilled(f)}
            active={f.id === active}
            onActivate={onActivate}
          />
        )),
    [ordered, visualOf, isFilled, active, onActivate],
  );

  /* -------- trimitere -------- */
  const [otpVerified, setOtpVerified] = useState(signer.otp.verified);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<SubmitError>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!submitError?.retryIn) return;
    const t = setTimeout(
      () => setSubmitError((e) => (e && e.retryIn ? { ...e, retryIn: e.retryIn - 1 } : e)),
      1000,
    );
    return () => clearTimeout(t);
  }, [submitError]);

  async function submit() {
    if (submittingRef.current || !signature) return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    const nameField = ordered.find((f) => f.type === "name");
    const nameValue = nameField ? String(valueOf(nameField) ?? "").trim() : "";
    const typedName = signature.method === "typed" && signature.text.trim().length >= 2 ? signature.text.trim() : nameValue.length >= 2 ? nameValue : signer.name;
    const fields: SignPayload["fields"] = {};
    for (const f of ordered) {
      const v = valueOf(f);
      if (f.type === "text" || f.type === "name") fields[f.id] = typeof v === "string" ? v.trim() : "";
      else if (f.type === "checkbox") fields[f.id] = v === true;
      else if (f.type === "stamp") fields[f.id] = typeof v === "string" && v ? v : null;
    }
    const payload: SignPayload = {
      signature: { type: signature.method, dataUrl: signature.dataUrl, typedName },
      initials: initials?.dataUrl ?? null,
      fields,
      consent: true,
    };
    try {
      const r = await submitSignature(token, payload);
      onSigned(r);
    } catch (e) {
      const ra = retryAfterOf(e);
      if (ra) setSubmitError({ message: `Prea multe încercări într-un timp scurt. Poți încerca din nou peste ${ra} de secunde.`, retryIn: ra, canRetry: true });
      else if (e instanceof ApiError && e.code === "otp_required") {
        setOtpVerified(false);
        setSubmitError(null);
      } else if (e instanceof ApiError && e.code?.startsWith("state_")) {
        setFinishOpen(false);
        await onStale();
      } else if (e instanceof ApiError && e.status === 0) {
        setSubmitError({ message: "Nu am putut trimite semnătura: conexiunea pare întreruptă. Tot ce ai completat e păstrat — încearcă din nou.", canRetry: true });
      } else if (e instanceof ApiError && e.code === "field_required") {
        setSubmitError({ message: e.message });
      } else {
        setSubmitError({ message: e instanceof Error ? e.message : "Semnarea nu a reușit. Încearcă din nou.", canRetry: true });
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  /* -------- bara principală -------- */
  const started = visited.size > 0;
  const allDone = missingRequired.length === 0 && pending.length === 0;
  let primaryLabel: string;
  if (allDone || actionable.length === 0) primaryLabel = "Semnează";
  else if (!started && !active) primaryLabel = "Începe";
  else primaryLabel = "Următorul";

  function onPrimary() {
    if (allDone || actionable.length === 0) {
      setActive(null);
      setFinishOpen(true);
      return;
    }
    goNext();
  }

  const fieldCount = actionable.filter((f) => !isSignatureType(f)).length;
  const sigCount = ordered.filter((f) => f.type === "signature").length;
  const todo = [
    fieldCount ? plural(fieldCount, "câmp de completat", "câmpuri de completat") : null,
    sigCount > 1 ? `semnătura în ${sigCount} locuri` : "1 semnătură",
    hasInitials ? "inițialele" : null,
  ].filter(Boolean);
  const totalPages = session.documents.reduce((n, d) => n + d.pageCount, 0);
  const multi = session.documents.length > 1;
  const currentDoc = session.documents[pos.docIndex] ?? session.documents[0];
  const zoomIdx = ZOOM_STEPS.indexOf(zoom);

  return (
    <>
      <main id="continut" className="mx-auto w-full max-w-[1200px] flex-1 lg:grid lg:grid-cols-[minmax(300px,360px)_1fr] lg:gap-8 lg:px-6">
        {/* ---------------- sosirea ---------------- */}
        <aside className="px-4 pt-5 sm:px-6 lg:px-0 lg:pt-8">
          <div className="lg:sticky lg:top-6 flex flex-col gap-4" data-testid="arrival">
            <div>
              <p className="eyebrow">Cerere de semnare</p>
              <p className="mt-2 text-[15px] text-muted">
                <span className="font-semibold text-text">{senderLabel(session)}</span> te roagă să semnezi:
              </p>
              <h1 className="mt-1 text-[22px] font-bold leading-tight tracking-[-0.02em] text-balance sm:text-[26px]">
                {envelope.title}
              </h1>
            </div>
            {envelope.message && (
              <figure className="rounded-lg bg-elev px-4 py-3">
                <blockquote className="whitespace-pre-wrap text-[15px] leading-relaxed text-pretty">„{envelope.message}”</blockquote>
                <figcaption className="mt-1.5 text-[13px] text-muted">— {envelope.sender.name}</figcaption>
              </figure>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]">
              <dt className="text-muted">Ai de făcut</dt>
              <dd data-testid="todo-summary">
                {todo.map((t, i) => (
                  <span key={i}>
                    {i > 0 && <span className="text-faint">{" · "}</span>}
                    <span className="whitespace-nowrap">{t}</span>
                  </span>
                ))}
              </dd>
              <dt className="text-muted">{multi ? "Documente" : "Document"}</dt>
              <dd>
                {multi ? `${session.documents.length} documente · ` : ""}
                {plural(totalPages, "pagină", "pagini")}
              </dd>
              {envelope.expiresAt && (
                <>
                  <dt className="text-muted">Termen</dt>
                  <dd>până pe {formatDate(envelope.expiresAt, { style: "long" })}</dd>
                </>
              )}
              {signer.otp.required && (
                <>
                  <dt className="text-muted">La final</dt>
                  <dd>
                    confirmi cu un cod primit {signer.otp.channel === "email" ? "pe email" : signer.otp.channel === "whatsapp" ? "pe WhatsApp" : "prin SMS"}
                  </dd>
                </>
              )}
            </dl>
            {envelope.testMode && (
              <p className="text-[13px] text-warn">Plic de test: documentul final va purta filigranul TEST.</p>
            )}
            <p className="text-[13px] text-faint">Link personal și securizat · DeAcord</p>
            <div className="hidden lg:block">
              <QuietDecline onDecline={onDecline} />
            </div>
          </div>
        </aside>

        {/* ---------------- documentele ---------------- */}
        <div className="min-w-0 pt-4 lg:pt-8" style={{ paddingBottom: barH + 24 }}>
          <div className="sticky top-0 z-20 mb-3 flex h-12 items-center gap-2 border-b border-line bg-bg/95 px-3 backdrop-blur sm:px-4 lg:mx-0 lg:rounded-b-md lg:px-2">
            {multi ? (
              <select
                className="select h-10 min-w-0 flex-1 text-[16px] sm:text-[14px]"
                aria-label="Alege documentul"
                value={currentDoc.id}
                onChange={(e) => viewerRef.current?.scrollToDoc(e.target.value)}
                data-testid="doc-switcher"
              >
                {session.documents.map((d, i) => (
                  <option key={d.id} value={d.id}>
                    Document {i + 1} din {session.documents.length} · {d.fileName}
                  </option>
                ))}
              </select>
            ) : (
              <span className="min-w-0 flex-1 truncate text-[14px] text-muted">{currentDoc.fileName}</span>
            )}
            <span className="num flex-none text-[14px] text-muted" aria-live="off" data-testid="page-indicator">
              <span className="max-[359px]:hidden">Pagina </span>
              {pos.page} / {currentDoc.pageCount}
            </span>
            <div className="flex flex-none items-center" role="group" aria-label="Mărire">
              <button
                type="button"
                className="btn btn-ghost h-10 w-10 p-0 text-[18px]"
                aria-label="Micșorează"
                disabled={zoomIdx <= 0}
                onClick={() => setZoom(ZOOM_STEPS[Math.max(0, zoomIdx - 1)])}
              >
                −
              </button>
              <button
                type="button"
                className="num btn btn-ghost h-10 min-w-12 px-1 text-[13px] max-[359px]:hidden"
                aria-label="Potrivește la lățime"
                onClick={() => setZoom(1)}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                className="btn btn-ghost h-10 w-10 p-0 text-[18px]"
                aria-label="Mărește"
                disabled={zoomIdx >= ZOOM_STEPS.length - 1}
                onClick={() => setZoom(ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, zoomIdx + 1)])}
              >
                +
              </button>
            </div>
          </div>

          <div className="px-2 sm:px-4 lg:px-0">
            <DocumentViewer
              ref={viewerRef}
              documents={session.documents}
              zoom={zoom}
              renderOverlay={renderOverlay}
              onPosition={setPos}
              topInset={56}
              bottomInset={barH}
            />
          </div>

          <div className="mx-auto flex max-w-[560px] flex-col items-center gap-3 px-4 pt-8 text-center lg:hidden">
            <QuietDecline onDecline={onDecline} />
          </div>
        </div>
      </main>

      {/* ---------------- bara de jos ---------------- */}
      <div
        ref={barRef}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-elev"
        style={{ transform: kbOffset ? `translateY(-${kbOffset}px)` : undefined }}
        data-testid="action-bar"
      >
        <div className="mx-auto w-full max-w-[1200px]">
          {!online && (
            <p className="border-b border-line bg-warn-fill px-4 py-2 text-[14px] text-warn" role="status">
              Ești offline. Ce ai completat rămâne salvat pe acest dispozitiv; continuă când revine conexiunea.
            </p>
          )}
          {activeField && (
            <FieldDock
              key={activeField.id}
              token={token}
              field={activeField}
              index={actionable.indexOf(activeField) + 1 || 1}
              total={actionable.length}
              value={valueOf(activeField)}
              dateText={dateText}
              signature={signature}
              initials={initials}
              attachmentName={attachments[activeField.id] ?? null}
              onChange={(v) => setValues((s) => ({ ...s, [activeField.id]: v }))}
              onAttachment={(name) => setAttachments((s) => ({ ...s, [activeField.id]: name }))}
              onOpenSheet={setSheet}
              onNext={onPrimary}
              onClose={() => setActive(null)}
            />
          )}
          <div className="flex items-center gap-3 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <div className="min-w-0 flex-1 sm:max-w-[420px] sm:mr-auto" data-testid="progress">
              {requiredList.length > 0 ? (
                <>
                  <p className="text-[14px] leading-tight">
                    <span className="num font-semibold">
                      {requiredDone} din {requiredList.length}
                    </span>{" "}
                    <span className="text-muted max-[359px]:hidden">{requiredDone === requiredList.length ? "gata" : "completate"}</span>
                  </p>
                  <div className="quota mt-1.5" aria-hidden>
                    <span style={{ width: `${(requiredDone / requiredList.length) * 100}%` }} />
                  </div>
                </>
              ) : (
                <p className="text-[14px] leading-snug text-muted">Citește documentul, apoi semnează.</p>
              )}
            </div>
            <button
              type="button"
              className={cx("btn btn-primary btn-xl h-12 min-w-[148px] flex-none px-6 text-[16px]", !online && "opacity-60")}
              onClick={onPrimary}
              data-testid="primary-action"
            >
              {primaryLabel}
              {primaryLabel !== "Semnează" && <span aria-hidden>→</span>}
            </button>
          </div>
        </div>
      </div>

      <div className="sr-only" aria-live="polite" role="status">
        {announce}
      </div>

      <SignatureSheet
        key={`${sheet}-${sheet === "signature" ? signature?.dataUrl.length : initials?.dataUrl.length}`}
        open={sheet !== null}
        mode={sheet ?? "signature"}
        signerName={signer.name}
        current={sheet === "initials" ? initials : signature}
        onClose={() => setSheet(null)}
        onAdopt={(a) => {
          if (sheet === "initials") setInitials(a);
          else setSignature(a);
          setSheet(null);
          setAnnounce(sheet === "initials" ? "Inițialele au fost aplicate." : "Semnătura a fost aplicată în toate locurile marcate.");
        }}
      />

      <FinishSheet
        open={finishOpen && sheet === null}
        onClose={() => setFinishOpen(false)}
        session={session}
        token={token}
        signature={signature}
        initials={initials}
        needsInitials={hasInitials}
        otpVerified={otpVerified}
        onOtpVerified={() => setOtpVerified(true)}
        consent={consent}
        onConsent={setConsent}
        onEditSignature={() => setSheet("signature")}
        onEditInitials={() => setSheet("initials")}
        onSubmit={submit}
        submitting={submitting}
        error={submitError}
      />
    </>
  );
}
