import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "../db";
import { appUrl } from "../paths";
import { notFound } from "./errors";
import type { EnvelopeRow, SignerRow } from "./types";

export function signUrl(token: string) {
  return `${appUrl()}/sign/${token}`;
}

/** Plicul organizației sau 404 (nu dezvăluim existența plicurilor altor organizații). */
export function getOrgEnvelope(orgId: string, envelopeId: string): EnvelopeRow {
  const env = getDb()
    .select()
    .from(schema.envelopes)
    .where(and(eq(schema.envelopes.id, envelopeId), eq(schema.envelopes.orgId, orgId)))
    .get();
  if (!env) throw notFound();
  return env;
}

export function getEnvelopeById(envelopeId: string) {
  return getDb().select().from(schema.envelopes).where(eq(schema.envelopes.id, envelopeId)).get() ?? null;
}

export function getDocuments(envelopeId: string) {
  return getDb()
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.envelopeId, envelopeId))
    .orderBy(asc(schema.documents.orderIndex))
    .all();
}

export function getSigners(envelopeId: string) {
  return getDb()
    .select()
    .from(schema.signers)
    .where(eq(schema.signers.envelopeId, envelopeId))
    .orderBy(asc(schema.signers.orderIndex))
    .all();
}

export function getFields(envelopeId: string) {
  return getDb().select().from(schema.fields).where(eq(schema.fields.envelopeId, envelopeId)).all();
}

export function getAttachments(envelopeId: string) {
  return getDb()
    .select()
    .from(schema.attachments)
    .where(eq(schema.attachments.envelopeId, envelopeId))
    .orderBy(asc(schema.attachments.createdAt))
    .all();
}

export function getMessages(envelopeId: string) {
  return getDb()
    .select()
    .from(schema.messages)
    .where(eq(schema.messages.envelopeId, envelopeId))
    .orderBy(desc(schema.messages.createdAt))
    .all();
}

export function getSender(env: Pick<EnvelopeRow, "userId" | "orgId">) {
  const db = getDb();
  const user = db.select().from(schema.users).where(eq(schema.users.id, env.userId)).get();
  const org = db.select().from(schema.organizations).where(eq(schema.organizations.id, env.orgId)).get();
  return {
    id: user?.id ?? env.userId,
    name: user?.name ?? "Expeditor",
    email: user?.email ?? "",
    organization: org?.name ?? "",
  };
}

/* ------------------------------------------------------- ordinea semnării */

export const isSigningRole = (s: Pick<SignerRow, "role">) => s.role !== "cc";

/**
 * Indexul de ordine al semnatarilor „la rând” într-un plic secvențial:
 * cel mai mic orderIndex dintre semnatarii (rol signer) care încă n-au semnat.
 * null = toți au semnat.
 */
export function currentOrderIndex(signers: SignerRow[]): number | null {
  const pending = signers.filter((s) => isSigningRole(s) && s.status !== "signed");
  if (!pending.length) return null;
  return Math.min(...pending.map((s) => s.orderIndex));
}

/** Semnatarii care pot semna acum (toți în paralel; grupul curent în secvențial). */
export function currentSigners(env: Pick<EnvelopeRow, "signingOrder">, signers: SignerRow[]): SignerRow[] {
  const pending = signers.filter((s) => isSigningRole(s) && s.status !== "signed" && s.status !== "declined");
  if (env.signingOrder !== "sequential") return pending;
  const idx = currentOrderIndex(signers);
  return idx === null ? [] : pending.filter((s) => s.orderIndex === idx);
}

export function isSignerTurn(env: Pick<EnvelopeRow, "signingOrder">, signers: SignerRow[], signer: SignerRow) {
  if (!isSigningRole(signer)) return false;
  if (env.signingOrder !== "sequential") return true;
  return currentOrderIndex(signers) === signer.orderIndex;
}

export function parseTags(raw: string | null | undefined): string[] {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}
