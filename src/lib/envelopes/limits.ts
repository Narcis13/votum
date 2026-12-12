/** Verificări de limită de plan (ctx.plan) și consum lunar. */
import { and, eq, gte, sql } from "drizzle-orm";
import type { AuthContext } from "../auth";
import { getDb, schema } from "../db";
import { API_OVERAGE_RON } from "../plans";
import { startOfMonthBucharest } from "../pdf/format";
import { PlanLimitError } from "./errors";

const planName = (ctx: AuthContext) => ctx.plan.name;

/** Plicuri trimise luna aceasta (fără cele de test). */
export function sentThisMonth(orgId: string, now = new Date()) {
  const since = startOfMonthBucharest(now);
  const row = getDb()
    .select({ n: sql<number>`count(*)` })
    .from(schema.envelopes)
    .where(
      and(
        eq(schema.envelopes.orgId, orgId),
        eq(schema.envelopes.testMode, false),
        gte(schema.envelopes.sentAt, since),
      ),
    )
    .get();
  return Number(row?.n ?? 0);
}

/** Trimiteri prin API luna aceasta (fără cele de test) — baza pentru facturarea depășirilor. */
export function apiSendsThisMonth(orgId: string, now = new Date()) {
  const since = startOfMonthBucharest(now);
  const row = getDb()
    .select({ n: sql<number>`count(*)` })
    .from(schema.envelopes)
    .where(
      and(
        eq(schema.envelopes.orgId, orgId),
        eq(schema.envelopes.testMode, false),
        eq(schema.envelopes.source, "api"),
        gte(schema.envelopes.sentAt, since),
      ),
    )
    .get();
  return Number(row?.n ?? 0);
}

export function usageSummary(ctx: AuthContext, now = new Date()) {
  const sent = sentThisMonth(ctx.org.id, now);
  const api = apiSendsThisMonth(ctx.org.id, now);
  const included = ctx.plan.limits.apiSendsIncluded;
  const overage = Math.max(0, api - included);
  const limit = ctx.plan.limits.envelopesPerMonth;
  return {
    periodStart: startOfMonthBucharest(now).toISOString(),
    envelopesSent: sent,
    envelopesLimit: limit,
    envelopesRemaining: limit === null ? null : Math.max(0, limit - sent),
    apiSends: api,
    apiSendsIncluded: included,
    apiOverage: overage,
    apiOverageRon: Math.round(overage * API_OVERAGE_RON * 100) / 100,
  };
}

export type SettingsForLimits = {
  signingOrder?: string;
  signatureLevel?: string;
  tags?: string[];
  signers?: Array<{ channel?: string | null; otpChannel?: string | null }>;
  documentsCount?: number;
  recipientsCount?: number;
};

/** Funcțiile din plan folosite de un plic (aplicat la creare, modificare și trimitere). */
export function assertPlanFeatures(ctx: AuthContext, s: SettingsForLimits) {
  const f = ctx.plan.features;
  const l = ctx.plan.limits;
  if (s.signingOrder === "sequential" && !f.signingOrder) {
    throw new PlanLimitError(`Ordinea de semnare nu este inclusă în planul ${planName(ctx)}.`, "signingOrder");
  }
  if (s.signatureLevel === "advanced" && !f.advancedSignature) {
    throw new PlanLimitError(
      `Semnătura avansată cu OTP nu este inclusă în planul ${planName(ctx)}.`,
      "advancedSignature",
    );
  }
  if (s.tags?.length && !f.tags) {
    throw new PlanLimitError(`Etichetele nu sunt incluse în planul ${planName(ctx)}.`, "tags");
  }
  if (
    !f.smsWhatsapp &&
    s.signers?.some(
      (x) => x.channel === "sms" || x.channel === "whatsapp" || x.otpChannel === "sms" || x.otpChannel === "whatsapp",
    )
  ) {
    throw new PlanLimitError(`Trimiterea prin SMS și WhatsApp nu este inclusă în planul ${planName(ctx)}.`, "smsWhatsapp");
  }
  if (s.documentsCount !== undefined && s.documentsCount > l.documentsPerEnvelope) {
    throw new PlanLimitError(
      `Planul ${planName(ctx)} permite cel mult ${l.documentsPerEnvelope} ${l.documentsPerEnvelope === 1 ? "document" : "documente"} într-un plic.`,
      "documentsPerEnvelope",
    );
  }
  if (s.recipientsCount !== undefined && s.recipientsCount > l.signersPerEnvelope) {
    throw new PlanLimitError(
      `Planul ${planName(ctx)} permite cel mult ${l.signersPerEnvelope} destinatari într-un plic.`,
      "signersPerEnvelope",
    );
  }
}

export function assertFileSize(ctx: AuthContext, bytes: number, fileName: string) {
  const max = ctx.plan.limits.maxFileMb;
  if (bytes > max * 1024 * 1024) {
    throw new PlanLimitError(
      `„${fileName}” depășește ${max} MB, limita pe fișier a planului ${planName(ctx)}.`,
      "maxFileMb",
    );
  }
}

/** La trimitere: limita lunară de plicuri și accesul la API. */
export function assertCanSend(ctx: AuthContext, env: { testMode: boolean; source: string }) {
  if (env.source === "api" && !ctx.plan.features.api) {
    throw new PlanLimitError(`Accesul prin API nu este inclus în planul ${planName(ctx)}.`, "api");
  }
  if (env.testMode) return;
  const limit = ctx.plan.limits.envelopesPerMonth;
  if (limit !== null && sentThisMonth(ctx.org.id) >= limit) {
    throw new PlanLimitError(
      `Ai trimis deja ${limit} plicuri luna aceasta, limita planului ${planName(ctx)}. Treci la un plan superior pentru plicuri nelimitate.`,
      "envelopesPerMonth",
    );
  }
}
