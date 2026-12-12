import { and, eq } from "drizzle-orm";
import { getDb, schema } from "../db";
import { appendAudit } from "../audit";
import { formatDateTimeRo } from "../pdf/format";
import { getEnvelopeById, getSender, getSigners, isSigningRole } from "./queries";
import { emitEnvelopeEvent } from "./serialize";
import { sendExpiredToSender } from "./notifications";
import { tx } from "./shared";

/**
 * Marchează un plic „sent” cu termen depășit ca „expired”. Idempotent:
 * întoarce true doar pentru apelul care a făcut tranziția.
 * Notificarea expeditorului + webhook-ul pleacă în fundal.
 */
export function expireEnvelope(envelopeId: string, now = new Date()): boolean {
  const changed = tx(() => {
    const env = getEnvelopeById(envelopeId);
    if (!env || env.status !== "sent" || !env.expiresAt || env.expiresAt.getTime() > now.getTime()) return false;
    const res = getDb()
      .update(schema.envelopes)
      .set({ status: "expired" })
      .where(and(eq(schema.envelopes.id, envelopeId), eq(schema.envelopes.status, "sent")))
      .run();
    if (!res.changes) return false;
    appendAudit({
      envelopeId,
      event: "envelope.expired",
      detail: `Termenul de semnare (${formatDateTimeRo(env.expiresAt)}) a trecut`,
    });
    return true;
  });
  if (changed) {
    const env = getEnvelopeById(envelopeId)!;
    emitEnvelopeEvent(env, "envelope.expired");
    const pending = getSigners(envelopeId)
      .filter((s) => isSigningRole(s) && s.status !== "signed")
      .map((s) => s.name);
    void sendExpiredToSender(env, getSender(env), pending).catch((e) =>
      console.error("[envelopes] notificarea de expirare a eșuat", e),
    );
  }
  return changed;
}
