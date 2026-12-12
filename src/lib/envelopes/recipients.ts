/**
 * Semnatari: adăugare / modificare / eliminare (în ciornă sau după trimitere,
 * cu funcția editAfterSend din plan), reamintiri manuale, retrimitere link.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { AuthContext } from "../auth";
import { getDb, schema } from "../db";
import { id, signToken } from "../ids";
import { appendAudit } from "../audit";
import { revokeOtps } from "../otp";
import { CHANNEL_LABEL } from "../pdf/format";
import { conflict, invalid, notFound, parseInput, PlanLimitError } from "./errors";
import { assertPlanFeatures } from "./limits";
import { sendInvitation } from "./notifications";
import { currentSigners, getDocuments, getOrgEnvelope, getSender, getSigners, isSigningRole } from "./queries";
import { assertSignerContact, defaultOtpChannel, deliveryDetail, notifyCurrentSigners, tx } from "./shared";
import { deleteSignerRows } from "./lifecycle";
import { finalizeEnvelope } from "./finalize";
import { defaultChannel, emailSchema, phoneSchema, signerInputSchema, type EnvelopeRow, type RequestMeta, type SignerRow } from "./types";

function assertEditable(ctx: AuthContext, env: EnvelopeRow) {
  if (env.status === "draft") return;
  if (env.status !== "sent") throw conflict("Plicul nu mai este în curs de semnare.");
  if (!ctx.plan.features.editAfterSend) {
    throw new PlanLimitError(`Editarea după trimitere nu este inclusă în planul ${ctx.plan.name}.`, "editAfterSend");
  }
}

function getSignerOf(env: EnvelopeRow, signerId: string) {
  const signer = getSigners(env.id).find((s) => s.id === signerId);
  if (!signer) throw notFound("Semnatarul nu există");
  return signer;
}

function describe(s: Pick<SignerRow, "name" | "email" | "phone" | "channel">) {
  return `${s.name} (${[s.email, s.phone].filter(Boolean).join(", ") || "fără contact"}; ${CHANNEL_LABEL[s.channel] ?? s.channel})`;
}

/* ------------------------------------------------------------------ add */

export async function addSigner(ctx: AuthContext, envelopeId: string, input: unknown, meta?: RequestMeta) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  assertEditable(ctx, env);
  const s = parseInput(signerInputSchema, input);
  const existing = getSigners(env.id);
  const channel = s.channel ?? defaultChannel(s);
  const otpChannel =
    s.role === "cc" ? null : env.signatureLevel === "advanced" ? defaultOtpChannel(s, ctx.plan.features.smsWhatsapp) : (s.otpChannel ?? null);
  const candidate = {
    name: s.name,
    email: s.email ?? null,
    phone: s.phone ?? null,
    role: s.role,
    channel,
    otpChannel,
  };
  assertPlanFeatures(ctx, { signers: [candidate], recipientsCount: existing.length + 1 });
  if (env.status === "sent") {
    assertSignerContact(candidate, env.signatureLevel);
    if (env.signingOrder === "sequential" && s.order !== undefined) {
      const signedMax = Math.max(-1, ...existing.filter((x) => x.status === "signed").map((x) => x.orderIndex));
      if (s.order < signedMax) throw invalid("Nu poți adăuga un semnatar înaintea celor care au semnat deja.");
    }
  }
  const orderIndex = s.order ?? (existing.length ? Math.max(...existing.map((x) => x.orderIndex)) + 1 : 0);
  const signerId = id("sgn");
  tx(() => {
    const fresh = getOrgEnvelope(ctx.org.id, envelopeId);
    assertEditable(ctx, fresh);
    getDb()
      .insert(schema.signers)
      .values({
        id: signerId,
        envelopeId: env.id,
        name: candidate.name,
        email: candidate.email,
        phone: candidate.phone,
        role: candidate.role,
        orderIndex,
        status: "pending",
        token: signToken(),
        channel,
        otpChannel,
        templateRole: s.templateRole ?? null,
      })
      .run();
    appendAudit({
      envelopeId: env.id,
      signerId,
      event: "signer.added",
      detail: `${ctx.user.name} a adăugat ${candidate.role === "cc" ? "destinatarul în copie" : "semnatarul"} ${describe(candidate)}`,
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
  });
  if (env.status === "sent") await notifyCurrentSigners(env.id, meta);
  return getOrgEnvelope(ctx.org.id, envelopeId);
}

/* --------------------------------------------------------------- update */

const signerPatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: emailSchema,
  phone: phoneSchema,
  channel: z.enum(["email", "sms", "whatsapp", "link"]).optional(),
  otpChannel: z.enum(["sms", "whatsapp", "email"]).nullable().optional(),
  order: z.number().int().min(0).max(1000).optional(),
  role: z.enum(["signer", "cc"]).optional(),
});

export async function updateSigner(
  ctx: AuthContext,
  envelopeId: string,
  signerId: string,
  input: unknown,
  meta?: RequestMeta,
) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  assertEditable(ctx, env);
  const raw = (input ?? {}) as Record<string, unknown>;
  const p = parseInput(signerPatchSchema, input);
  const signer = getSignerOf(env, signerId);
  const sent = env.status === "sent";
  if (sent && (signer.status === "signed" || signer.status === "declined")) {
    throw conflict(`${signer.name} a ${signer.status === "signed" ? "semnat" : "refuzat"} deja; datele nu mai pot fi schimbate.`);
  }
  if (sent && (p.order !== undefined || p.role !== undefined)) {
    throw conflict("După trimitere nu se pot schimba rolul sau ordinea semnatarilor.");
  }
  const next = {
    name: p.name ?? signer.name,
    email: "email" in raw ? (p.email ?? null) : signer.email,
    phone: "phone" in raw ? (p.phone ?? null) : signer.phone,
    channel: p.channel ?? signer.channel,
    otpChannel: "otpChannel" in raw ? (p.otpChannel ?? null) : signer.otpChannel,
    role: p.role ?? signer.role,
  };
  if (next.role === "cc") next.otpChannel = null;
  else if (env.signatureLevel === "advanced" && !next.otpChannel) {
    next.otpChannel = defaultOtpChannel(next, ctx.plan.features.smsWhatsapp);
  }
  assertPlanFeatures(ctx, { signers: [next] });
  if (sent) assertSignerContact(next, env.signatureLevel);

  const contactChanged =
    next.email !== signer.email || next.phone !== signer.phone || next.channel !== signer.channel;
  const otpChanged = next.otpChannel !== signer.otpChannel || contactChanged;
  const changes: string[] = [];
  if (next.name !== signer.name) changes.push(`nume: ${signer.name} → ${next.name}`);
  if (next.email !== signer.email) changes.push(`email: ${signer.email ?? "—"} → ${next.email ?? "—"}`);
  if (next.phone !== signer.phone) changes.push(`telefon: ${signer.phone ?? "—"} → ${next.phone ?? "—"}`);
  if (next.channel !== signer.channel) changes.push(`canal: ${signer.channel} → ${next.channel}`);
  if (next.otpChannel !== signer.otpChannel) changes.push(`canal OTP: ${signer.otpChannel ?? "—"} → ${next.otpChannel ?? "—"}`);
  if (p.order !== undefined && p.order !== signer.orderIndex) changes.push(`ordine: ${signer.orderIndex} → ${p.order}`);
  if (next.role !== signer.role) changes.push(`rol: ${signer.role} → ${next.role}`);
  if (!changes.length) return env;

  tx(() => {
    const db = getDb();
    const set: Partial<SignerRow> = { ...next, orderIndex: p.order ?? signer.orderIndex };
    if (sent && contactChanged) {
      // Linkul vechi a putut ajunge la o altă persoană: îl invalidăm și retrimitem.
      Object.assign(set, { token: signToken(), status: "pending", notifiedAt: null, viewedAt: null, otpVerifiedAt: null });
    } else if (sent && otpChanged) {
      set.otpVerifiedAt = null;
    }
    db.update(schema.signers).set(set).where(eq(schema.signers.id, signer.id)).run();
    if (otpChanged) revokeOtps(signer.id);
    if (next.role === "cc") db.delete(schema.fields).where(eq(schema.fields.signerId, signer.id)).run();
    appendAudit({
      envelopeId: env.id,
      signerId: signer.id,
      event: "signer.updated",
      detail: `${ctx.user.name} a modificat ${signer.name}: ${changes.join("; ")}${sent && contactChanged ? " · linkul anterior a fost invalidat" : ""}`,
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
  });
  if (sent && contactChanged) await notifyCurrentSigners(env.id, meta);
  return getOrgEnvelope(ctx.org.id, envelopeId);
}

/* --------------------------------------------------------------- remove */

export async function removeSigner(ctx: AuthContext, envelopeId: string, signerId: string, meta?: RequestMeta) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  assertEditable(ctx, env);
  const signer = getSignerOf(env, signerId);
  const sent = env.status === "sent";
  if (sent && signer.status === "signed") throw conflict(`${signer.name} a semnat deja și nu mai poate fi eliminat.`);
  const remaining = getSigners(env.id).filter((s) => s.id !== signer.id);
  if (sent && isSigningRole(signer) && !remaining.some(isSigningRole)) {
    throw conflict("Plicul trebuie să aibă cel puțin un semnatar. Dacă nu mai e nevoie de el, anulează-l.");
  }
  tx(() => {
    deleteSignerRows(signer.id);
    appendAudit({
      envelopeId: env.id,
      event: "signer.removed",
      detail: `${ctx.user.name} a eliminat ${describe(signer)}`,
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
  });
  if (sent) {
    const left = getSigners(env.id).filter(isSigningRole);
    if (left.length && left.every((s) => s.status === "signed")) await finalizeEnvelope(env.id);
    else await notifyCurrentSigners(env.id, meta);
  }
  return getOrgEnvelope(ctx.org.id, envelopeId);
}

/* ------------------------------------------------------------- reminders */

export type ReminderResult = { signerId: string; name: string; channel: string; status: string };

/** Trimite o reamintire semnatarilor „la rând” care n-au semnat (sau unuia anume). */
export async function remindSigners(
  env: EnvelopeRow,
  opts: { signerId?: string; actor?: string; automatic?: boolean; now?: Date },
  meta?: RequestMeta,
): Promise<ReminderResult[]> {
  if (env.status !== "sent") throw conflict("Doar plicurile în curs de semnare pot primi reamintiri.");
  const signers = getSigners(env.id);
  let targets = currentSigners(env, signers);
  if (opts.signerId) {
    const one = signers.find((s) => s.id === opts.signerId);
    if (!one) throw notFound("Semnatarul nu există");
    if (!isSigningRole(one) || one.status === "signed" || one.status === "declined") {
      throw conflict(`${one.name} nu mai are nimic de semnat.`);
    }
    if (!targets.some((t) => t.id === one.id)) throw conflict(`Nu este încă rândul lui ${one.name} să semneze.`);
    targets = [one];
  }
  const sender = getSender(env);
  const documentsCount = getDocuments(env.id).length;
  const db = getDb();
  const out: ReminderResult[] = [];
  for (const s of targets) {
    const res = await sendInvitation(env, s, sender, { kind: s.notifiedAt ? "reminder" : "invite", documentsCount });
    if (!res) {
      out.push({ signerId: s.id, name: s.name, channel: s.channel, status: "skipped" });
      continue;
    }
    if (res.status !== "failed" && !s.notifiedAt) {
      db.update(schema.signers)
        .set({ notifiedAt: new Date(), status: s.status === "pending" ? "notified" : s.status })
        .where(eq(schema.signers.id, s.id))
        .run();
    }
    appendAudit({
      envelopeId: env.id,
      signerId: s.id,
      event: "signer.reminded",
      detail: deliveryDetail(
        opts.automatic ? "Reamintire automată" : `Reamintire (${opts.actor ?? "expeditor"})`,
        s.channel,
        s.channel === "email" ? s.email : s.phone,
        res.status,
        res.error,
      ),
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
    out.push({ signerId: s.id, name: s.name, channel: s.channel, status: res.status });
  }
  db.update(schema.envelopes).set({ lastReminderAt: opts.now ?? new Date() }).where(eq(schema.envelopes.id, env.id)).run();
  return out;
}

export async function remindEnvelope(ctx: AuthContext, envelopeId: string, signerId?: string, meta?: RequestMeta) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  return remindSigners(env, { signerId, actor: ctx.user.name }, meta);
}

/** Retrimite invitația unui semnatar; opțional cu link nou (cel vechi nu mai funcționează). */
export async function resendSignerLink(
  ctx: AuthContext,
  envelopeId: string,
  signerId: string,
  opts: { rotateToken?: boolean } = {},
  meta?: RequestMeta,
) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  if (env.status !== "sent") throw conflict("Plicul nu este în curs de semnare.");
  const signer = getSignerOf(env, signerId);
  if (!isSigningRole(signer) || signer.status === "signed" || signer.status === "declined") {
    throw conflict(`${signer.name} nu mai are nimic de semnat.`);
  }
  if (!currentSigners(env, getSigners(env.id)).some((s) => s.id === signer.id)) {
    throw conflict(`Nu este încă rândul lui ${signer.name} să semneze.`);
  }
  let current = signer;
  if (opts.rotateToken) {
    const token = signToken();
    getDb()
      .update(schema.signers)
      .set({ token })
      .where(and(eq(schema.signers.id, signer.id), eq(schema.signers.envelopeId, env.id)))
      .run();
    current = { ...signer, token };
  }
  const res = await sendInvitation(env, current, getSender(env), { kind: "invite", documentsCount: getDocuments(env.id).length });
  if (res && res.status !== "failed") {
    getDb()
      .update(schema.signers)
      .set({ notifiedAt: new Date(), status: signer.status === "pending" ? "notified" : signer.status })
      .where(eq(schema.signers.id, signer.id))
      .run();
  }
  appendAudit({
    envelopeId: env.id,
    signerId: signer.id,
    event: "signer.link_resent",
    detail: `${ctx.user.name} a retrimis linkul${opts.rotateToken ? " (link nou; cel vechi a fost invalidat)" : ""}${
      res ? ` · ${deliveryDetail("Invitație", signer.channel, signer.channel === "email" ? signer.email : signer.phone, res.status, res.error)}` : " · canal link: fără mesaj"
    }`,
    ipAddress: meta?.ip,
    userAgent: meta?.ua,
  });
  return { envelope: getOrgEnvelope(ctx.org.id, envelopeId), delivery: res?.status ?? "skipped" };
}
