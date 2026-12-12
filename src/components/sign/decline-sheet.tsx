"use client";

import { useId, useState } from "react";
import { Sheet } from "./sheet";
import { decline, retryAfterOf } from "./sign-api";

/** Refuzul: motiv obligatoriu, apoi confirmare explicită. */
export function DeclineSheet({
  open,
  onClose,
  token,
  senderName,
  onDeclined,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
  senderName: string;
  onDeclined: () => void;
}) {
  const [reason, setReason] = useState("");
  const [step, setStep] = useState<"reason" | "confirm">("reason");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const valid = reason.trim().length >= 3;

  function close() {
    if (busy) return;
    setStep("reason");
    setError(null);
    onClose();
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await decline(token, reason.trim());
      onDeclined();
    } catch (e) {
      const ra = retryAfterOf(e);
      setError(ra ? `Prea multe încercări. Mai încearcă peste ${ra} de secunde.` : e instanceof Error ? e.message : "Nu a mers. Încearcă din nou.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      dismissible={!busy}
      testId="decline-sheet"
      title={step === "reason" ? "Refuzi să semnezi?" : "Confirmi refuzul?"}
      description={
        step === "reason"
          ? `Spune-i pe scurt lui ${senderName} de ce. Mesajul îi ajunge imediat.`
          : "Documentul nu va mai putea fi semnat de nimeni. Nu poți anula refuzul din această pagină."
      }
      footer={
        <div className="flex flex-col gap-2">
          {error && (
            <p role="alert" className="text-[14px] text-danger">
              {error}
            </p>
          )}
          {step === "reason" ? (
            <>
              <button
                type="button"
                className="btn btn-xl btn-block h-12"
                disabled={!valid}
                onClick={() => setStep("confirm")}
                data-testid="decline-continue"
              >
                Continuă
              </button>
              <button type="button" className="btn btn-ghost btn-block h-11 text-[15px]" onClick={close}>
                Înapoi la document
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-danger btn-xl btn-block h-12"
                onClick={submit}
                disabled={busy}
                aria-busy={busy || undefined}
                data-testid="decline-confirm"
              >
                {busy && <span className="spinner" aria-hidden />}
                Da, refuz să semnez
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-block h-11 text-[15px]"
                onClick={() => setStep("reason")}
                disabled={busy}
              >
                Înapoi
              </button>
            </>
          )}
        </div>
      }
    >
      {step === "reason" ? (
        <div>
          <label htmlFor={id} className="mb-1.5 block text-[14px] font-semibold text-muted">
            Motivul refuzului
          </label>
          <textarea
            id={id}
            className="textarea min-h-[120px] text-[16px]"
            value={reason}
            maxLength={1000}
            onChange={(e) => setReason(e.target.value)}
            placeholder="De exemplu: suma din contract nu este cea stabilită."
            data-testid="decline-reason"
            data-autofocus
          />
          <p className="hint text-[13px]">Minimum 3 caractere.</p>
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-bg px-4 py-3 text-[15px]">
          <p className="text-[13px] text-muted">Motivul tău</p>
          <p className="mt-1 whitespace-pre-wrap break-words">{reason.trim()}</p>
        </div>
      )}
    </Sheet>
  );
}
