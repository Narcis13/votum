"use client";

import { useId } from "react";
import { cx } from "@/components/ui/cx";
import { Sheet } from "./sheet";
import { OtpStep } from "./otp-step";
import type { Adopted, SignSession } from "./types";

export type SubmitError = { message: string; retryIn?: number; canRetry?: boolean } | null;

function SignaturePreview({
  label,
  adopted,
  onChange,
  testId,
}: {
  label: string;
  adopted: Adopted;
  onChange: () => void;
  testId?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="paper flex h-16 min-w-0 flex-1 items-center justify-center px-3" data-testid={testId}>
        {/* eslint-disable-next-line @next/next/no-img-element -- imagine locală (data URL) */}
        <img src={adopted.dataUrl} alt={label} className="max-h-12 max-w-full object-contain" />
      </div>
      <button type="button" className="btn btn-ghost h-11 flex-none px-3 text-[14px]" onClick={onChange}>
        Schimbă
      </button>
    </div>
  );
}

/** Pasul final: (cod) → semnătura → acordul → „Semnează documentul”. */
export function FinishSheet({
  open,
  onClose,
  session,
  token,
  signature,
  initials,
  needsInitials,
  otpVerified,
  onOtpVerified,
  consent,
  onConsent,
  onEditSignature,
  onEditInitials,
  onSubmit,
  submitting,
  error,
}: {
  open: boolean;
  onClose: () => void;
  session: SignSession;
  token: string;
  signature: Adopted | null;
  initials: Adopted | null;
  needsInitials: boolean;
  otpVerified: boolean;
  onOtpVerified: () => void;
  consent: boolean;
  onConsent: (v: boolean) => void;
  onEditSignature: () => void;
  onEditInitials: () => void;
  onSubmit: () => void;
  submitting: boolean;
  error: SubmitError;
}) {
  const consentId = useId();
  const needOtp = session.signer.otp.required && !otpVerified;
  const ready = !needOtp && !!signature && (!needsInitials || !!initials) && consent;
  const blockedByWait = (error?.retryIn ?? 0) > 0;
  const docs = session.documents.length;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissible={!submitting}
      testId="finish-sheet"
      title={needOtp ? "Confirmă că ești tu" : "Semnează documentul"}
      description={
        needOtp
          ? undefined
          : `Verifică semnătura și confirmă. Semnătura se aplică ${docs > 1 ? `celor ${docs} documente` : "documentului"} exact cum ai văzut.`
      }
      footer={
        needOtp ? undefined : (
          <div className="flex flex-col gap-2">
            {error && (
              <div role="alert" className="msg msg-error text-[14px]" data-testid="submit-error">
                {error.message}
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary btn-xl btn-block h-12"
              disabled={!ready || submitting || blockedByWait}
              aria-busy={submitting || undefined}
              onClick={onSubmit}
              data-testid="submit-sign"
            >
              {submitting && <span className="spinner" aria-hidden />}
              {submitting
                ? "Se semnează…"
                : blockedByWait
                  ? `Mai încearcă în ${error!.retryIn} s`
                  : error?.canRetry
                    ? "Încearcă din nou"
                    : "Semnează documentul"}
            </button>
            {!ready && !submitting && (
              <p className="text-center text-[13px] text-muted" aria-live="polite">
                {!signature
                  ? "Adaugă semnătura ca să continui."
                  : needsInitials && !initials
                    ? "Adaugă inițialele ca să continui."
                    : "Bifează acordul ca să continui."}
              </p>
            )}
          </div>
        )
      }
    >
      {needOtp ? (
        <OtpStep token={token} otp={session.signer.otp} onVerified={onOtpVerified} hideTitle />
      ) : (
        <div className="flex flex-col gap-5">
          {session.signer.otp.required && (
            <p className="text-[15px] text-ok" data-testid="otp-verified">
              ✓ Identitate confirmată prin cod
            </p>
          )}

          <div className="flex flex-col gap-2">
            <p className="text-[14px] font-semibold text-muted">Semnătura ta</p>
            {signature ? (
              <SignaturePreview label="Semnătura ta" adopted={signature} onChange={onEditSignature} testId="final-signature" />
            ) : (
              <button
                type="button"
                className="btn btn-xl btn-block h-14 border-dashed border-accent text-accent"
                onClick={onEditSignature}
                data-testid="add-signature"
              >
                Adaugă semnătura
              </button>
            )}
            {needsInitials &&
              (initials ? (
                <SignaturePreview label="Inițialele tale" adopted={initials} onChange={onEditInitials} />
              ) : (
                <button type="button" className="btn btn-xl btn-block h-12" onClick={onEditInitials}>
                  Adaugă inițialele
                </button>
              ))}
          </div>

          <label
            htmlFor={consentId}
            className={cx(
              "flex cursor-pointer gap-3 rounded-lg border p-3.5 transition-colors duration-[120ms]",
              consent ? "border-accent bg-accent-fill-soft" : "border-line hover:border-line-strong",
            )}
          >
            <input
              id={consentId}
              type="checkbox"
              className="checkbox mt-0.5 h-6 w-6 flex-none"
              checked={consent}
              onChange={(e) => onConsent(e.target.checked)}
              data-testid="consent"
            />
            <span className="text-[15px] leading-relaxed">{session.consentText}</span>
          </label>

          <p className="text-[13px] leading-relaxed text-muted">
            Pe scurt: semnătura electronică are efecte juridice și poate fi folosită ca dovadă. Păstrăm ora semnării și datele
            tehnice ale dispozitivului într-un jurnal de audit. După ce semnează toate părțile, documentul primește un sigiliu
            electronic care face vizibilă orice modificare ulterioară.
          </p>
        </div>
      )}
    </Sheet>
  );
}
