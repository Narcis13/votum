"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatDate, formatDateTime } from "@/lib/client/format";
import { cx } from "@/components/ui/cx";
import { DocumentViewer } from "./document-viewer";
import { AboutLine, SignerList, StateCard, senderLabel } from "./shell";
import { fetchSession } from "./sign-api";
import type { SignResult, SignSession } from "./types";

function Heading({ eyebrow, title, tone }: { eyebrow: string; title: ReactNode; tone?: "ok" | "warn" | "danger" | "muted" }) {
  return (
    <div>
      <p
        className={cx(
          "eyebrow",
          tone === "ok" && "!text-ok",
          tone === "warn" && "!text-warn",
          tone === "danger" && "!text-danger",
        )}
      >
        {eyebrow}
      </p>
      <h1 className="mt-2 text-[26px] font-bold leading-tight tracking-[-0.02em] text-balance" tabIndex={-1} data-autofocus-heading>
        {title}
      </h1>
    </div>
  );
}

function P({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <p className={cx("text-[16px] leading-relaxed text-pretty", muted && "text-muted")}>{children}</p>;
}

function DocTitle({ session }: { session: SignSession }) {
  return (
    <div className="rounded-lg border border-line bg-elev px-4 py-3">
      <p className="text-[13px] text-muted">{senderLabel(session)}</p>
      <p className="mt-0.5 text-[16px] font-semibold leading-snug text-pretty">{session.envelope.title}</p>
    </div>
  );
}

function ContactSender({ session, children }: { session: SignSession; children?: ReactNode }) {
  const s = session.envelope.sender;
  return (
    <p className="text-[15px] leading-relaxed text-muted">
      {children ?? "Ai o întrebare?"} Scrie-i expeditorului, {s.name}:{" "}
      <a className="link break-all" href={`mailto:${s.email}`}>
        {s.email}
      </a>
    </p>
  );
}

export function DownloadActions({ href, primary = true }: { href: string; primary?: boolean }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <a
        href={href}
        download
        className={cx("btn btn-xl h-12 sm:flex-1", primary && "btn-primary")}
        data-testid="download-sealed"
      >
        Descarcă documentul semnat
      </a>
      <a href="/verify" target="_blank" rel="noopener" className="btn btn-xl btn-ghost h-12 sm:flex-none">
        Verifică autenticitatea →
      </a>
    </div>
  );
}

function ReadDocuments({ session, label = "Citește documentul" }: { session: SignSession; label?: string }) {
  const [open, setOpen] = useState(false);
  const [zoom] = useState(1);
  if (!open) {
    return (
      <button type="button" className="btn h-12 px-5 text-[15px]" onClick={() => setOpen(true)} data-testid="read-documents">
        {label}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="eyebrow">Documentul</span>
        <button type="button" className="btn btn-ghost h-11 px-3 text-[14px]" onClick={() => setOpen(false)}>
          Ascunde
        </button>
      </div>
      <DocumentViewer documents={session.documents} zoom={zoom} topInset={8} bottomInset={8} />
    </div>
  );
}

/** Reîmprospătează sesiunea periodic (ex. „așteaptă-ți rândul”). */
function usePoll(token: string, enabled: boolean, onSession: (s: SignSession) => void, everyMs = 20_000) {
  const cb = useRef(onSession);
  useEffect(() => {
    cb.current = onSession;
  });
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const s = await fetchSession(token);
        if (!stopped) cb.current(s);
      } catch {
        /* reîncercăm la următorul interval */
      }
    };
    const t = setInterval(tick, everyMs);
    const onVis = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stopped = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [token, enabled, everyMs]);
}

export function StatusView({
  session,
  token,
  onSession,
  onDecline,
}: {
  session: SignSession;
  token: string;
  onSession: (s: SignSession) => void;
  onDecline: () => void;
}) {
  const { state, envelope, signer } = session;
  usePoll(token, state === "waiting" || state === "signed" || state === "cc", onSession, state === "waiting" ? 15_000 : 30_000);

  let body: ReactNode;
  switch (state) {
    case "waiting": {
      const before = [...session.signers]
        .filter((s) => !s.isYou && s.status !== "signed" && s.orderIndex < (session.signers.find((x) => x.isYou)?.orderIndex ?? 0))
        .map((s) => s.name);
      body = (
        <>
          <Heading eyebrow="Încă nu e rândul tău" title="Documentul se semnează pe rând" />
          <DocTitle session={session} />
          <P>
            {before.length ? (
              <>
                Înaintea ta {before.length === 1 ? "trebuie să semneze" : "trebuie să semneze"}{" "}
                <strong className="font-semibold">{before.join(", ")}</strong>.{" "}
              </>
            ) : null}
            Îți trimitem un mesaj când îți vine rândul. Poți închide pagina liniștit; linkul rămâne valabil.
          </P>
          <SignerList session={session} />
          <p className="text-[13px] text-faint" aria-live="polite">
            Pagina se actualizează singură.
          </p>
          <ReadDocuments session={session} label="Citește documentul între timp" />
          <QuietDecline onDecline={onDecline} />
        </>
      );
      break;
    }
    case "signed":
      body = (
        <>
          <Heading eyebrow="Gata" tone="ok" title="Ai semnat deja acest document" />
          <DocTitle session={session} />
          {signer.signedAt && <P muted>Ai semnat pe {formatDateTime(signer.signedAt)}.</P>}
          <P>Așteptăm semnăturile celorlalți. Când semnează toată lumea, primești documentul final, sigilat electronic. Îl poți descărca și de pe acest link.</P>
          <SignerList session={session} />
        </>
      );
      break;
    case "completed":
      body = (
        <>
          <Heading eyebrow="Finalizat" tone="ok" title="Documentul este semnat de toate părțile" />
          <DocTitle session={session} />
          {envelope.completedAt && <P muted>Finalizat pe {formatDateTime(envelope.completedAt)}.</P>}
          <P>Documentul final poartă un sigiliu electronic: orice modificare ulterioară devine vizibilă. Păstrează-l la tine.</P>
          {session.downloadUrl && <DownloadActions href={session.downloadUrl} />}
          <SignerList session={session} />
        </>
      );
      break;
    case "cc":
      body = (
        <>
          <Heading eyebrow="Doar pentru informare" title="Primești o copie a acestui document" />
          <DocTitle session={session} />
          <P>
            Nu ai nimic de semnat. {senderLabel(session)} te-a adăugat ca să primești documentul final după ce semnează toate
            părțile.
          </P>
          {session.downloadUrl ? <DownloadActions href={session.downloadUrl} /> : <SignerList session={session} />}
          {!session.downloadUrl && <ReadDocuments session={session} />}
        </>
      );
      break;
    case "declined": {
      const you = signer.status === "declined";
      body = (
        <>
          <Heading
            eyebrow="Semnare oprită"
            tone="danger"
            title={you ? "Ai refuzat să semnezi" : "Semnarea a fost refuzată"}
          />
          <DocTitle session={session} />
          {you ? (
            <>
              {signer.declineReason && (
                <div className="rounded-lg border border-line bg-elev px-4 py-3 text-[15px]">
                  <p className="text-[13px] text-muted">Motivul tău</p>
                  <p className="mt-1 whitespace-pre-wrap">{signer.declineReason}</p>
                </div>
              )}
              <P>Expeditorul a fost anunțat. Documentul nu mai poate fi semnat de nimeni; dacă e nevoie, expeditorul îți poate trimite o versiune nouă.</P>
            </>
          ) : (
            <P>Unul dintre semnatari a refuzat, așa că documentul nu mai poate fi semnat. Nu trebuie să faci nimic.</P>
          )}
          <ContactSender session={session}>Te-ai răzgândit sau e o greșeală?</ContactSender>
        </>
      );
      break;
    }
    case "voided":
      body = (
        <>
          <Heading eyebrow="Anulat" tone="muted" title="Expeditorul a anulat această cerere" />
          <DocTitle session={session} />
          {envelope.voidReason && (
            <div className="rounded-lg border border-line bg-elev px-4 py-3 text-[15px]">
              <p className="text-[13px] text-muted">Motivul anulării</p>
              <p className="mt-1 whitespace-pre-wrap">{envelope.voidReason}</p>
            </div>
          )}
          <P>Documentul nu mai poate fi semnat și nu trebuie să faci nimic.</P>
          <ContactSender session={session} />
        </>
      );
      break;
    case "expired":
      body = (
        <>
          <Heading eyebrow="Termen depășit" tone="warn" title="Termenul de semnare a expirat" />
          <DocTitle session={session} />
          <P>
            {envelope.expiresAt ? `Documentul putea fi semnat până pe ${formatDate(envelope.expiresAt, { style: "long" })}. ` : ""}
            Dacă vrei totuși să semnezi, roagă expeditorul să ți-l trimită din nou.
          </P>
          <ContactSender session={session}>Vrei să semnezi?</ContactSender>
        </>
      );
      break;
    default:
      body = null;
  }

  return (
    <StateCard testId={`state-${state}`}>
      {body}
      <div className="divider mt-2" />
      <AboutLine />
    </StateCard>
  );
}

function QuietDecline({ onDecline }: { onDecline: () => void }) {
  return (
    <p className="text-[14px] text-muted">
      Nu ești de acord cu documentul?{" "}
      <button type="button" className="link min-h-11 cursor-pointer underline-offset-2 hover:underline" onClick={onDecline} data-testid="open-decline">
        Refuz să semnez
      </button>
    </p>
  );
}

export { QuietDecline };

function safeRedirect(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

const REDIRECT_SECONDS = 6;

/** Confirmarea de după semnare. */
export function DoneView({
  session,
  result,
  token,
  onSession,
}: {
  session: SignSession;
  result: SignResult;
  token: string;
  onSession: (s: SignSession) => void;
}) {
  const completed = result.completed || session.state === "completed";
  const downloadUrl = result.downloadUrl ?? session.downloadUrl;
  const redirect = safeRedirect(result.redirectUrl ?? session.envelope.redirectUrl);
  const [left, setLeft] = useState(REDIRECT_SECONDS);
  const [cancelled, setCancelled] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  usePoll(token, !completed, onSession, 30_000);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!redirect || cancelled) return;
    if (left <= 0) {
      try {
        if (window.top && window.top !== window) window.top.location.href = redirect;
        else window.location.assign(redirect);
      } catch {
        window.location.assign(redirect);
      }
      return;
    }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left, redirect, cancelled]);

  const channel = session.signer.channel;
  const via = channel === "sms" ? "prin SMS" : channel === "whatsapp" ? "pe WhatsApp" : channel === "email" ? "pe email" : null;

  return (
    <StateCard testId="state-done">
      <div>
        <p className="eyebrow !text-ok">✓ Semnat</p>
        <h1 ref={headingRef} tabIndex={-1} className="mt-2 text-[26px] font-bold leading-tight tracking-[-0.02em] outline-none">
          Mulțumim, ai semnat documentul
        </h1>
      </div>
      <DocTitle session={session} />

      {redirect && !cancelled && (
        <div className="msg msg-info flex flex-col gap-2 text-[15px]" role="status" data-testid="redirect-notice">
          <p>
            Te redirecționăm în <span className="num font-semibold">{Math.max(0, left)}</span> s către{" "}
            <span className="break-all font-semibold">{new URL(redirect).host}</span>…
          </p>
          <div className="flex flex-wrap gap-2">
            <a href={redirect} target="_top" rel="noopener" className="btn btn-primary h-11 px-4 text-[14px]" data-testid="redirect-now">
              Continuă acum
            </a>
            <button type="button" className="btn btn-ghost h-11 px-4 text-[14px]" onClick={() => setCancelled(true)}>
              Rămân aici
            </button>
          </div>
        </div>
      )}

      {completed ? (
        <>
          <P>Toate părțile au semnat. Documentul final are un sigiliu electronic care face vizibilă orice modificare ulterioară.</P>
          {downloadUrl && <DownloadActions href={downloadUrl} />}
        </>
      ) : (
        <P>
          Ce urmează: când semnează toată lumea, {via ? `îți trimitem documentul final ${via}` : "documentul final va fi gata"}.
          Îl poți descărca oricând și de pe acest link.
        </P>
      )}

      <div className="flex flex-col gap-2">
        <p className="eyebrow">Cine a semnat</p>
        <SignerList session={session} />
      </div>
      <div className="divider mt-2" />
      <AboutLine />
    </StateCard>
  );
}
