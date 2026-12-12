/**
 * Jurnal de audit înlănțuit (hash chain) per plic.
 *
 * hash_n = SHA-256(hash_{n-1} | JSON{event, detail, signerId, ip, at}); primul
 * eveniment pornește de la „genesis”. Aceeași formulă e reverificată offline
 * de src/lib/verify/verify-pdf.ts#verifyAuditChain din dovezile încorporate.
 */
import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb, getSqlite, schema } from "./db";
import { chainHash } from "./crypto";
import { id } from "./ids";

export { AUDIT_LABELS, auditLabel } from "./pdf/format";

export type AuditEventName =
  | "envelope.created"
  | "envelope.updated"
  | "envelope.sent"
  | "envelope.duplicated"
  | "envelope.voided"
  | "envelope.expired"
  | "envelope.declined"
  | "envelope.completed"
  | "envelope.downloaded"
  | "envelope.reminded"
  | "document.added"
  | "document.removed"
  | "fields.updated"
  | "signer.notified"
  | "signer.reminded"
  | "signer.viewed"
  | "signer.signed"
  | "signer.declined"
  | "signer.updated"
  | "signer.added"
  | "signer.removed"
  | "signer.link_resent"
  | "signer.attachment_uploaded"
  | "signer.downloaded"
  | "otp.sent"
  | "otp.verified"
  | "otp.failed";

export type AuditInput = {
  envelopeId: string;
  signerId?: string | null;
  event: AuditEventName;
  detail?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
};

/**
 * Adaugă un eveniment la lanț. Citirea ultimului hash și inserarea rulează
 * într-o tranzacție IMMEDIATE, deci lanțul nu se bifurcă nici cu mai multe
 * procese pe aceeași bază de date.
 */
export function appendAudit(params: AuditInput) {
  const db = getDb();
  const run = () => {
    const last = db
      .select({ hash: schema.auditEvents.hash })
      .from(schema.auditEvents)
      .where(eq(schema.auditEvents.envelopeId, params.envelopeId))
      // rowid e monoton la inserare; createdAt poate avea egalitate la ms.
      .orderBy(desc(sql`rowid`))
      .get();
    const createdAt = new Date();
    const payload = JSON.stringify({
      event: params.event,
      detail: params.detail ?? null,
      signerId: params.signerId ?? null,
      ip: params.ipAddress ?? null,
      at: createdAt.toISOString(),
    });
    const hash = chainHash(last?.hash ?? null, payload);
    db.insert(schema.auditEvents)
      .values({
        id: id("aud"),
        envelopeId: params.envelopeId,
        signerId: params.signerId ?? null,
        event: params.event,
        detail: params.detail ?? null,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ?? null,
        hash,
        prevHash: last?.hash ?? null,
        createdAt,
      })
      .run();
    return hash;
  };
  const sqlite = getSqlite();
  // În interiorul unei tranzacții existente rulăm direct (savepoint implicit).
  if (sqlite.inTransaction) return run();
  return sqlite.transaction(run).immediate();
}

export function getAuditTrail(envelopeId: string) {
  return getDb()
    .select()
    .from(schema.auditEvents)
    .where(eq(schema.auditEvents.envelopeId, envelopeId))
    .orderBy(asc(sql`rowid`))
    .all();
}

/** Reverifică lanțul din baza de date. */
export function verifyAuditTrail(envelopeId: string): { ok: boolean; count: number; brokenAt: number | null } {
  const events = getAuditTrail(envelopeId);
  let prev: string | null = null;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    const payload = JSON.stringify({
      event: e.event,
      detail: e.detail,
      signerId: e.signerId,
      ip: e.ipAddress,
      at: e.createdAt.toISOString(),
    });
    if (e.prevHash !== prev || e.hash !== chainHash(prev, payload)) {
      return { ok: false, count: events.length, brokenAt: i };
    }
    prev = e.hash;
  }
  return { ok: true, count: events.length, brokenAt: null };
}
