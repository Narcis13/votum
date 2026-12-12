"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import { ApiError, retryAfterOf, sendOtp, verifyOtp, type OtpSent } from "./sign-api";
import type { SignSession } from "./types";

const CHANNEL: Record<string, { via: string; noun: string }> = {
  sms: { via: "prin SMS", noun: "SMS" },
  whatsapp: { via: "pe WhatsApp", noun: "mesaj WhatsApp" },
  email: { via: "pe email", noun: "email" },
};

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function mmss(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

type Problem = { code: string; message: string } | null;

/** Pasul de confirmare a identității prin cod (semnătură avansată). */
export function OtpStep({
  token,
  otp,
  onVerified,
  hideTitle,
}: {
  token: string;
  otp: SignSession["signer"]["otp"];
  onVerified: () => void;
  /** Titlul e deja afișat de container. */
  hideTitle?: boolean;
}) {
  const [sent, setSent] = useState<OtpSent | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);
  const [problem, setProblem] = useState<Problem>(null);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const hintId = useId();
  const ch = CHANNEL[sent?.channel ?? otp.channel ?? "sms"] ?? CHANNEL.sms;
  const destination = sent?.destination ?? otp.destination;

  const resendAt = Math.max(sent ? new Date(sent.resendAfter).getTime() : 0, blockedUntil);
  const now = useNow(Boolean(sent) || blockedUntil > 0);
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const expired = sent ? new Date(sent.expiresAt).getTime() <= now : false;
  const dead = problem && ["otp_expired", "otp_too_many", "otp_none"].includes(problem.code);

  async function send() {
    setBusy("send");
    setProblem(null);
    try {
      const res = await sendOtp(token);
      setSent(res);
      setCode("");
      requestAnimationFrame(() => inputRef.current?.focus());
    } catch (e) {
      const ra = retryAfterOf(e);
      if (e instanceof ApiError && e.code === "otp_cooldown") {
        const m = /(\d+)/.exec(e.message);
        setBlockedUntil(Date.now() + (m ? Number(m[1]) : 45) * 1000);
        setProblem({ code: "cooldown", message: e.message });
      } else if (ra) {
        setBlockedUntil(Date.now() + ra * 1000);
        setProblem({ code: "rate", message: `Prea multe cereri. Mai încearcă peste ${ra} de secunde.` });
      } else {
        setProblem({ code: "send", message: e instanceof Error ? e.message : "Nu am putut trimite codul." });
      }
    } finally {
      setBusy(null);
    }
  }

  async function verify(value: string) {
    if (value.length !== 6 || busy) return;
    setBusy("verify");
    setProblem(null);
    try {
      await verifyOtp(token, value);
      onVerified();
    } catch (e) {
      setCode("");
      if (e instanceof ApiError) {
        const ra = retryAfterOf(e);
        if (ra) {
          setBlockedUntil(Date.now() + ra * 1000);
          setProblem({ code: "rate", message: `Prea multe încercări. Mai încearcă peste ${ra} de secunde.` });
        } else setProblem({ code: e.code ?? "error", message: e.message });
      } else setProblem({ code: "error", message: "Nu am putut verifica codul. Încearcă din nou." });
      requestAnimationFrame(() => inputRef.current?.focus());
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby={`${inputId}-title`} className="flex flex-col gap-4" data-testid="otp-step">
      <div>
        <h3 id={`${inputId}-title`} className={cx("text-[17px] font-semibold", hideTitle && "sr-only")}>
          Confirmă că ești tu
        </h3>
        <p className={cx("text-[15px] leading-relaxed text-muted", !hideTitle && "mt-1")}>
          Expeditorul a cerut confirmarea identității prin cod. {sent ? "Am trimis" : "Îți trimitem"} un cod de 6 cifre{" "}
          {ch.via}
          {destination ? (
            <>
              {" "}
              la <span className="num font-semibold whitespace-nowrap text-text">{destination}</span>
            </>
          ) : null}
          .
        </p>
      </div>

      {!sent ? (
        <button
          type="button"
          className="btn btn-primary btn-xl btn-block h-12"
          onClick={send}
          disabled={busy !== null || wait > 0}
          aria-busy={busy === "send" || undefined}
          data-testid="otp-send"
        >
          {busy === "send" && <span className="spinner" aria-hidden />}
          {wait > 0 ? `Trimite codul (în ${mmss(wait)})` : "Trimite codul"}
        </button>
      ) : (
        <div className="flex flex-col gap-3">
          <label htmlFor={inputId} className="text-[14px] font-semibold text-muted">
            Codul de 6 cifre primit {ch.via}
          </label>
          <div className="group relative mx-auto w-full max-w-[360px]">
            <div aria-hidden className="grid grid-cols-6 gap-1.5 sm:gap-2">
              {Array.from({ length: 6 }, (_, i) => {
                const focusIdx = Math.min(code.length, 5);
                return (
                  <div
                    key={i}
                    className={cx(
                      "num grid h-14 place-items-center rounded-md border bg-bg text-[24px] font-semibold transition-colors duration-[120ms]",
                      problem && !dead && problem.code !== "rate" && problem.code !== "cooldown"
                        ? "border-danger"
                        : i === focusIdx && !busy
                          ? "border-line-strong group-focus-within:border-accent"
                          : "border-line",
                    )}
                  >
                    {code[i] ?? ""}
                  </div>
                );
              })}
            </div>
            <input
              ref={inputRef}
              id={inputId}
              value={code}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(v);
                if (problem?.code === "otp_invalid") setProblem(null);
                if (v.length === 6) void verify(v);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") void verify(code);
              }}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              disabled={busy === "verify" || Boolean(dead) || expired}
              aria-describedby={hintId}
              aria-invalid={problem?.code === "otp_invalid" || undefined}
              data-testid="otp-input"
              className="absolute inset-0 h-full w-full cursor-text bg-transparent text-[16px] text-transparent caret-transparent outline-none selection:bg-transparent"
            />
          </div>

          <div id={hintId} aria-live="polite" className="min-h-[22px] text-center text-[14px]">
            {busy === "verify" ? (
              <span className="text-muted">Verificăm codul…</span>
            ) : problem ? (
              <span className={cx(problem.code === "cooldown" || problem.code === "rate" ? "text-warn" : "text-danger")} role="alert">
                {problem.message}
              </span>
            ) : expired ? (
              <span className="text-warn">Codul a expirat. Cere un cod nou.</span>
            ) : (
              <span className="text-muted">Codul e valabil 10 minute.</span>
            )}
          </div>

          {sent.devCode && (
            <p
              className="rounded-md border border-dashed border-warn/60 px-3 py-2 text-center text-[13px] text-warn"
              data-testid="otp-dev-code"
            >
              Doar în dezvoltare (niciun furnizor {ch.noun} configurat): codul este{" "}
              <span className="num mono font-semibold">{sent.devCode}</span>
            </p>
          )}

          {dead || expired ? (
            <button
              type="button"
              className="btn btn-primary btn-xl btn-block h-12"
              onClick={send}
              disabled={busy !== null || wait > 0}
              data-testid="otp-resend"
            >
              {wait > 0 ? `Trimite un cod nou (în ${mmss(wait)})` : "Trimite un cod nou"}
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-x-2 text-[14px] text-muted">
              <span>Nu ai primit codul?</span>
              <button
                type="button"
                className="btn btn-ghost h-11 px-2 text-[14px] text-accent disabled:text-muted"
                onClick={send}
                disabled={busy !== null || wait > 0}
                data-testid="otp-resend"
              >
                {wait > 0 ? <span className="num">Retrimite în {mmss(wait)}</span> : "Retrimite codul"}
              </button>
            </div>
          )}
        </div>
      )}

      {!sent && problem && (
        <p role="alert" className={cx("text-[14px]", problem.code === "cooldown" || problem.code === "rate" ? "text-warn" : "text-danger")}>
          {problem.message}
        </p>
      )}
    </section>
  );
}
