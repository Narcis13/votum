"use client";

import { useState } from "react";
import { Button, Field, Modal } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { plural } from "@/lib/client/format";

export type RemindResult = { signerId: string; name: string; channel: string; status: "sent" | "logged" | "failed" | "skipped" };

/** Un rezumat onest al reamintirilor: ce a plecat, ce a rămas în outbox, ce nu s-a putut. */
export function remindToast(results: RemindResult[]): { tone: "ok" | "info" | "warn" | "error"; title: string; description?: string } {
  if (!results.length) return { tone: "info", title: "Nu e nimeni de amintit", description: "Toți semnatarii la rând au semnat deja." };
  const sent = results.filter((r) => r.status === "sent");
  const logged = results.filter((r) => r.status === "logged");
  const failed = results.filter((r) => r.status === "failed");
  const skipped = results.filter((r) => r.status === "skipped");
  const names = (list: RemindResult[]) => list.map((r) => r.name).join(", ");
  if (failed.length && !sent.length && !logged.length) {
    return { tone: "error", title: "Reamintirea nu a plecat", description: `${names(failed)} — verifică datele de contact.` };
  }
  const parts: string[] = [];
  if (sent.length) parts.push(`Trimisă către ${names(sent)}.`);
  if (logged.length) parts.push(`${names(logged)}: canalul nu e configurat, mesajul e în Mesaje trimise.`);
  if (skipped.length) parts.push(`${names(skipped)} primește linkul doar de la tine.`);
  if (failed.length) parts.push(`Eșuat: ${names(failed)}.`);
  const count = sent.length + logged.length;
  return {
    tone: failed.length || (!count && skipped.length) ? "warn" : "ok",
    title: count ? plural(count, "reamintire", "reamintiri", { withCount: true }) + (count === 1 ? " trimisă" : " trimise") : "Nicio reamintire trimisă",
    description: parts.join(" "),
  };
}

export async function remindEnvelope(envelopeId: string, signerId?: string) {
  const res = await api<{ results: RemindResult[] }>(`/api/v1/envelopes/${envelopeId}/remind`, {
    method: "POST",
    json: signerId ? { signerId } : {},
  });
  return res.results;
}

/** Anulare cu motiv (obligatoriu, min. 3 caractere). Semnatarii sunt anunțați. */
export function VoidDialog({
  open,
  onClose,
  envelopeId,
  title,
  onVoided,
}: {
  open: boolean;
  onClose: () => void;
  envelopeId: string;
  title: string;
  onVoided: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tooShort = reason.trim().length < 3;

  async function submit() {
    if (tooShort) {
      setError("Scrie un motiv de cel puțin 3 caractere.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/api/v1/envelopes/${envelopeId}/void`, { method: "POST", json: { reason: reason.trim() } });
      setReason("");
      onVoided();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title="Anulezi documentul?"
      description={`„${title}” nu mai poate fi semnat. Semnăturile deja date rămân în istoric.`}
      size="sm"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Renunță
          </Button>
          <Button variant="danger" onClick={submit} loading={busy}>
            Anulează documentul
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field
          as="textarea"
          label="Motivul anulării"
          rows={3}
          maxLength={500}
          autoFocus
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError(null);
          }}
          placeholder="ex. Am trimis o versiune greșită a contractului"
          hint="Îl văd semnatarii care au deschis documentul și apare în istoric."
          error={error}
        />
      </form>
    </Modal>
  );
}
