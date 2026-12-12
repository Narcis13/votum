import { and, desc, eq, isNull, lt, or, type SQL } from "drizzle-orm";
import { apiHandler, requireAuth } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";

const CHANNELS = ["email", "sms", "whatsapp"];
const KINDS = [
  "invite",
  "reminder",
  "otp",
  "completed",
  "declined",
  "voided",
  "team_invite",
  "password_reset",
  "email_verify",
  "other",
];

/**
 * Outbox: mesajele trimise de organizație (email / SMS / WhatsApp), cele mai
 * noi primele. În dev include și mesajele de cont ale utilizatorului curent
 * (confirmare email, resetare parolă) — utile ca „inbox” local.
 * Paginare: `?limit=50&before=<createdAt ISO>`; filtre: channel, kind, envelopeId, recipient.
 */
export const GET = apiHandler(async (req) => {
  const ctx = await requireAuth(req);
  const sp = new URL(req.url).searchParams;
  const limit = Math.min(Math.max(Number(sp.get("limit")) || 50, 1), 200);
  const m = schema.messages;

  const scope: SQL[] = [eq(m.orgId, ctx.org.id)];
  if (process.env.NODE_ENV !== "production") {
    scope.push(and(isNull(m.orgId), eq(m.recipient, ctx.user.email))!);
  }
  const conds: SQL[] = [or(...scope)!];
  const channel = sp.get("channel");
  if (channel && CHANNELS.includes(channel)) conds.push(eq(m.channel, channel));
  const kind = sp.get("kind");
  if (kind && KINDS.includes(kind)) conds.push(eq(m.kind, kind));
  const envelopeId = sp.get("envelopeId");
  if (envelopeId) conds.push(eq(m.envelopeId, envelopeId));
  const recipient = sp.get("recipient");
  if (recipient) conds.push(eq(m.recipient, recipient.trim().toLowerCase()));
  const before = sp.get("before");
  if (before && !Number.isNaN(Date.parse(before))) conds.push(lt(m.createdAt, new Date(before)));

  const rows = getDb()
    .select()
    .from(m)
    .where(and(...conds))
    .orderBy(desc(m.createdAt))
    .limit(limit + 1)
    .all();
  const page = rows.slice(0, limit);
  return Response.json({
    data: page.map((r) => ({
      id: r.id,
      channel: r.channel,
      kind: r.kind,
      recipient: r.recipient,
      subject: r.subject,
      body: r.body,
      status: r.status,
      provider: r.provider,
      error: r.error,
      envelopeId: r.envelopeId,
      signerId: r.signerId,
      createdAt: r.createdAt.toISOString(),
    })),
    nextBefore: rows.length > limit ? page[page.length - 1].createdAt.toISOString() : null,
  });
});
