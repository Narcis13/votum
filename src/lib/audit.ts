import { desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "./db";
import { chainHash } from "./crypto";
import { id } from "./ids";

export function appendAudit(params: {
  envelopeId: string;
  signerId?: string | null;
  event: string;
  detail?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const db = getDb();
  const last = db
    .select()
    .from(schema.auditEvents)
    .where(eq(schema.auditEvents.envelopeId, params.envelopeId))
    // rowid e monoton la inserare; createdAt poate avea egalitate la ms
    // (ex. envelope.created + envelope.sent) și ar bifurca lanțul.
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
}
