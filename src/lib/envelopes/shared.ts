/** Utilitare interne comune modulelor din lib/envelopes. */
import { and, eq, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "../db";
import { appendAudit } from "../audit";
import { CHANNEL_LABEL } from "../pdf/format";
import { currentSigners, getDocuments, getEnvelopeById, getSender, getSigners } from "./queries";
import { sendInvitation } from "./notifications";
import { invalid } from "./errors";
import type { RequestMeta, SignerRow } from "./types";

/** Tranzacție IMMEDIATE (scriere exclusivă) — sincronă, ca better-sqlite3. */
export function tx<T>(fn: () => T): T {
  const sqlite = getSqlite();
  if (sqlite.inTransaction) return fn();
  return sqlite.transaction(fn).immediate();
}

/** Problemele de contact ale unui semnatar (null = gata de trimis). */
export function signerContactProblem(
  s: Pick<SignerRow, "name" | "email" | "phone" | "channel" | "otpChannel" | "role">,
  signatureLevel: string,
): string | null {
  if (s.channel === "email" && !s.email) return `${s.name}: lipsește adresa de email pentru invitație.`;
  if ((s.channel === "sms" || s.channel === "whatsapp") && !s.phone) {
    return `${s.name}: lipsește numărul de telefon pentru ${CHANNEL_LABEL[s.channel]}.`;
  }
  if (s.role !== "cc" && signatureLevel === "advanced") {
    if (!s.otpChannel) return `${s.name}: semnătura avansată cere un canal pentru codul OTP.`;
    if (s.otpChannel === "email" && !s.email) return `${s.name}: lipsește adresa de email pentru codul OTP.`;
    if ((s.otpChannel === "sms" || s.otpChannel === "whatsapp") && !s.phone) {
      return `${s.name}: lipsește numărul de telefon pentru codul OTP.`;
    }
  }
  if (s.role === "cc" && !s.email && !s.phone) return `${s.name}: destinatarul în copie are nevoie de email sau telefon.`;
  return null;
}

export function assertSignerContact(s: Parameters<typeof signerContactProblem>[0], level: string) {
  const problem = signerContactProblem(s, level);
  if (problem) throw invalid(problem, "invalid_signer");
}

/** Canalul OTP implicit pentru semnătura avansată. */
export function defaultOtpChannel(
  s: { email?: string | null; phone?: string | null; otpChannel?: string | null },
  smsAllowed: boolean,
): "sms" | "whatsapp" | "email" | null {
  if (s.otpChannel) return s.otpChannel as "sms" | "whatsapp" | "email";
  if (s.phone && smsAllowed) return "sms";
  if (s.email) return "email";
  return null;
}

/**
 * Notifică semnatarii „la rând” care n-au primit încă invitația.
 * Fiecare semnatar e „revendicat” atomic (notified_at IS NULL), deci două
 * semnări simultane nu trimit invitația de două ori.
 */
export async function notifyCurrentSigners(envelopeId: string, meta?: RequestMeta) {
  const env = getEnvelopeById(envelopeId);
  if (!env || env.status !== "sent") return [];
  const signers = getSigners(env.id);
  const targets = currentSigners(env, signers).filter((s) => !s.notifiedAt && s.channel !== "link");
  if (!targets.length) return [];
  const sender = getSender(env);
  const documentsCount = getDocuments(env.id).length;
  const db = getDb();
  const results: Array<{ signerId: string; status: string }> = [];
  for (const s of targets) {
    const now = new Date();
    const claimed = db
      .update(schema.signers)
      .set({ notifiedAt: now })
      .where(and(eq(schema.signers.id, s.id), isNull(schema.signers.notifiedAt)))
      .run();
    if (claimed.changes === 0) continue;
    const res = await sendInvitation(env, s, sender, { kind: "invite", documentsCount });
    if (!res) continue;
    const to = s.channel === "email" ? s.email : s.phone;
    if (res.status === "failed") {
      db.update(schema.signers).set({ notifiedAt: null }).where(eq(schema.signers.id, s.id)).run();
    } else if (s.status === "pending") {
      db.update(schema.signers).set({ status: "notified" }).where(eq(schema.signers.id, s.id)).run();
    }
    appendAudit({
      envelopeId: env.id,
      signerId: s.id,
      event: "signer.notified",
      detail: deliveryDetail("Invitație", s.channel, to, res.status, res.error),
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
    results.push({ signerId: s.id, status: res.status });
  }
  return results;
}

export function deliveryDetail(what: string, channel: string, to: string | null, status: string, error?: string) {
  const via = `${CHANNEL_LABEL[channel] ?? channel} către ${to ?? "—"}`;
  if (status === "failed") return `${what}: trimiterea a eșuat (${via})${error ? `: ${error.slice(0, 120)}` : ""}`;
  if (status === "logged") return `${what} înregistrată în outbox (${via}; niciun furnizor configurat)`;
  return `${what} trimisă prin ${via}`;
}

export function slugFileName(title: string) {
  const base = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60);
  return base || "document";
}
