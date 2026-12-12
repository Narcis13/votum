/**
 * Sesiunea de semnare (fără cont): tokenul din link este singura credențială.
 * Un token expune doar plicul lui, documentele, câmpurile proprii și numele +
 * statusul celorlalți semnatari — niciodată contactele sau câmpurile lor.
 */
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../db";
import { sha256 } from "../crypto";
import { id } from "../ids";
import { appendAudit } from "../audit";
import { configuredChannels, type Channel } from "../notify";
import { checkOtp, issueOtp, OTP_MAX_ATTEMPTS, OtpError } from "../otp";
import { CHANNEL_LABEL, formatDateRo, maskDestination, summarizeUserAgent } from "../pdf/format";
import { imageKind } from "../pdf/seal";
import { conflict, EnvelopeError, forbidden, invalid, notFound, parseInput } from "./errors";
import { dataUrlImage, finalizeEnvelope, type SignatureData } from "./finalize";
import { sendDeclinedToSender, sendOtpMessage } from "./notifications";
import {
  getAttachments,
  getDocuments,
  getEnvelopeById,
  getFields,
  getSender,
  getSigners,
  isSignerTurn,
  isSigningRole,
} from "./queries";
import { emitEnvelopeEvent } from "./serialize";
import { notifyCurrentSigners, slugFileName, tx } from "./shared";
import { contentDisposition, readStored, removeStored, writeAttachmentFile } from "./storage";
import { expireEnvelope } from "./expiry";
import type { EnvelopeRow, RequestMeta, SignerRow } from "./types";

const TOKEN_RE = /^[A-Za-z0-9]{20,64}$/;
export const MAX_ATTACHMENT_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export type SigningState = "ready" | "waiting" | "signed" | "cc" | "completed" | "declined" | "voided" | "expired";

function load(token: string) {
  if (!TOKEN_RE.test(token || "")) throw notFound("Linkul de semnare nu este valid.");
  const signer = getDb().select().from(schema.signers).where(eq(schema.signers.token, token)).get();
  if (!signer) throw notFound("Linkul de semnare nu este valid sau a fost înlocuit.");
  let env = getEnvelopeById(signer.envelopeId);
  if (!env || env.status === "draft") throw notFound("Linkul de semnare nu este valid.");
  // Expirare „leneșă”: dacă termenul a trecut, marcăm plicul acum.
  if (env.status === "sent" && env.expiresAt && env.expiresAt.getTime() <= Date.now()) {
    expireEnvelope(env.id);
    env = getEnvelopeById(env.id)!;
  }
  return { signer, env };
}

function stateOf(env: EnvelopeRow, signers: SignerRow[], signer: SignerRow): SigningState {
  if (env.status === "completed") return "completed";
  if (env.status === "voided") return "voided";
  if (env.status === "expired") return "expired";
  if (env.status === "declined") return "declined";
  if (!isSigningRole(signer)) return "cc";
  if (signer.status === "signed") return "signed";
  if (signer.status === "declined") return "declined";
  return isSignerTurn(env, signers, signer) ? "ready" : "waiting";
}

function otpDestination(signer: SignerRow): { channel: Channel; to: string } | null {
  if (signer.otpChannel === "email" && signer.email) return { channel: "email", to: signer.email };
  if ((signer.otpChannel === "sms" || signer.otpChannel === "whatsapp") && signer.phone) {
    return { channel: signer.otpChannel, to: signer.phone };
  }
  return null;
}

/* --------------------------------------------------------------- sesiune */

export function getSigningSession(token: string) {
  const { signer, env } = load(token);
  const signers = getSigners(env.id);
  const sender = getSender(env);
  const state = stateOf(env, signers, signer);
  const documents = getDocuments(env.id);
  const fields = getFields(env.id).filter((f) => f.signerId === signer.id);
  const attachments = getAttachments(env.id).filter((a) => a.signerId === signer.id);
  const advanced = env.signatureLevel === "advanced" && isSigningRole(signer);
  const otpTarget = advanced ? otpDestination(signer) : null;
  return {
    state,
    envelope: {
      id: env.id,
      title: env.title,
      message: env.message,
      status: env.status,
      signatureLevel: env.signatureLevel,
      signingOrder: env.signingOrder,
      testMode: env.testMode,
      expiresAt: env.expiresAt?.toISOString() ?? null,
      completedAt: env.completedAt?.toISOString() ?? null,
      voidReason: env.status === "voided" ? env.voidReason : null,
      redirectUrl: env.redirectUrl,
      sender: { name: sender.name, email: sender.email, organization: sender.organization },
    },
    documents: documents.map((d) => ({
      id: d.id,
      fileName: d.fileName,
      pageCount: d.pageCount,
      orderIndex: d.orderIndex,
      url: `/api/sign/${token}/documents/${d.id}`,
    })),
    signer: {
      id: signer.id,
      name: signer.name,
      email: signer.email,
      phone: signer.phone,
      role: signer.role,
      status: signer.status,
      channel: signer.channel,
      viewedAt: signer.viewedAt?.toISOString() ?? null,
      signedAt: signer.signedAt?.toISOString() ?? null,
      declineReason: signer.declineReason,
      isMyTurn: state === "ready",
      canSign: state === "ready",
      otp: {
        required: advanced,
        verified: Boolean(advanced && signer.otpVerifiedAt),
        channel: advanced ? signer.otpChannel : null,
        destination: otpTarget ? maskDestination(otpTarget.to) : null,
      },
    },
    fields: fields.map((f) => ({
      id: f.id,
      documentId: f.documentId,
      type: f.type,
      page: f.page,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      required: f.required,
      label: f.label,
      value: f.type === "attachment" ? (attachments.find((a) => a.id === f.value)?.fileName ?? null) : f.value,
    })),
    attachments: attachments.map((a) => ({ id: a.id, fieldId: a.fieldId, fileName: a.fileName, sizeBytes: a.sizeBytes })),
    signers: signers
      .filter(isSigningRole)
      .map((s) => ({ name: s.name, status: s.status, orderIndex: s.orderIndex, isYou: s.id === signer.id, signedAt: s.signedAt?.toISOString() ?? null })),
    consentText: consentText(env, signer),
    downloadUrl: env.status === "completed" ? `/api/sign/${token}/download` : null,
  };
}

export type SigningSession = ReturnType<typeof getSigningSession>;

export function consentText(env: EnvelopeRow, signer: SignerRow) {
  const base =
    "Am citit documentele și sunt de acord să le semnez electronic. Înțeleg că semnătura mea electronică produce efecte juridice și poate fi folosită ca probă, conform Regulamentului (UE) nr. 910/2014 (eIDAS) și Legii nr. 214/2024.";
  if (env.signatureLevel !== "advanced") return base;
  const target = otpDestination(signer);
  return `${base} Identitatea mea este confirmată prin codul unic primit prin ${CHANNEL_LABEL[signer.otpChannel ?? ""] ?? "OTP"}${target ? ` la ${maskDestination(target.to)}` : ""}.`;
}

/** Prima deschidere: semnatarul trece în „viewed”, audit + webhook envelope.viewed. */
export function markViewed(token: string, meta: RequestMeta = {}) {
  const { signer, env } = load(token);
  if (env.status !== "sent" || signer.viewedAt) return { viewed: Boolean(signer.viewedAt) };
  const now = new Date();
  const first = tx(() => {
    const res = getDb()
      .update(schema.signers)
      .set({ viewedAt: now, status: signer.status === "pending" || signer.status === "notified" ? "viewed" : signer.status })
      .where(and(eq(schema.signers.id, signer.id), eq(schema.signers.token, token)))
      .run();
    if (!res.changes) return false;
    appendAudit({
      envelopeId: env.id,
      signerId: signer.id,
      event: "signer.viewed",
      detail: `${signer.name} a deschis documentele · ${summarizeUserAgent(meta.ua)}`,
      ipAddress: meta.ip,
      userAgent: meta.ua,
    });
    return true;
  });
  if (first) emitEnvelopeEvent(getEnvelopeById(env.id)!, "envelope.viewed", { signerId: signer.id });
  return { viewed: true };
}

export function getSignerDocument(token: string, documentId: string) {
  const { env } = load(token);
  const doc = getDocuments(env.id).find((d) => d.id === documentId);
  if (!doc) throw notFound("Documentul nu există");
  return { buffer: readStored(doc.filePath), fileName: doc.fileName, disposition: contentDisposition("inline", doc.fileName) };
}

function assertCanAct(env: EnvelopeRow, signer: SignerRow) {
  const state = stateOf(env, getSigners(env.id), signer);
  const messages: Record<SigningState, string> = {
    ready: "",
    waiting: "Nu este încă rândul tău să semnezi. Vei primi un mesaj când îți vine rândul.",
    signed: "Ai semnat deja acest document.",
    cc: "Primești doar o copie a documentului final; nu ai nimic de semnat.",
    completed: "Documentul a fost deja semnat de toate părțile.",
    declined: "Semnarea a fost refuzată, iar plicul nu mai poate fi semnat.",
    voided: "Expeditorul a anulat această cerere de semnare.",
    expired: "Termenul de semnare a expirat.",
  };
  if (state !== "ready") throw conflict(messages[state], `state_${state}`);
}

/* ------------------------------------------------------------------- OTP */

export async function sendSignerOtp(token: string, meta: RequestMeta = {}) {
  const { signer, env } = load(token);
  if (env.signatureLevel !== "advanced") throw invalid("Acest document nu cere cod de confirmare.");
  assertCanAct(env, signer);
  const target = otpDestination(signer);
  if (!target) throw invalid("Nu există un număr de telefon sau email pentru codul de confirmare. Contactează expeditorul.");
  let issued;
  try {
    issued = issueOtp(signer.id, target.channel, target.to);
  } catch (e) {
    if (e instanceof OtpError) throw new EnvelopeError(e.message, e.status, e.code);
    throw e;
  }
  const res = await sendOtpMessage(env, signer, target, issued.code);
  appendAudit({
    envelopeId: env.id,
    signerId: signer.id,
    event: "otp.sent",
    detail: `Cod trimis prin ${CHANNEL_LABEL[target.channel]} la ${maskDestination(target.to)}${res.status === "failed" ? " · livrarea a eșuat" : res.status === "logged" ? " · niciun furnizor configurat (outbox)" : ""}`,
    ipAddress: meta.ip,
    userAgent: meta.ua,
  });
  if (res.status === "failed") {
    throw new EnvelopeError("Nu am putut trimite codul. Încearcă din nou peste un minut.", 502, "otp_delivery_failed");
  }
  const devCode =
    process.env.NODE_ENV !== "production" && !configuredChannels()[target.channel] ? issued.code : undefined;
  return {
    sent: true,
    channel: target.channel,
    destination: maskDestination(target.to),
    expiresAt: issued.expiresAt.toISOString(),
    resendAfter: issued.resendAfter.toISOString(),
    ...(devCode ? { devCode } : {}),
  };
}

export function verifySignerOtp(token: string, code: string, meta: RequestMeta = {}) {
  const { signer, env } = load(token);
  if (env.signatureLevel !== "advanced") throw invalid("Acest document nu cere cod de confirmare.");
  assertCanAct(env, signer);
  const result = checkOtp(signer.id, String(code ?? ""));
  if (!result.ok) {
    appendAudit({
      envelopeId: env.id,
      signerId: signer.id,
      event: "otp.failed",
      detail:
        result.reason === "expired"
          ? "Cod expirat"
          : result.reason === "too_many"
            ? `Prea multe încercări greșite (${OTP_MAX_ATTEMPTS})`
            : result.reason === "none"
              ? "Niciun cod activ"
              : `Cod greșit · ${result.attemptsLeft} încercări rămase`,
      ipAddress: meta.ip,
      userAgent: meta.ua,
    });
    const messages = {
      expired: "Codul a expirat. Cere un cod nou.",
      too_many: "Ai introdus greșit codul de prea multe ori. Cere un cod nou.",
      none: "Nu există un cod activ. Cere un cod nou.",
      invalid: `Cod incorect. Mai ai ${result.attemptsLeft} ${result.attemptsLeft === 1 ? "încercare" : "încercări"}.`,
    } as const;
    const err = new EnvelopeError(messages[result.reason], 400, `otp_${result.reason}`);
    (err as EnvelopeError & { attemptsLeft?: number }).attemptsLeft = result.attemptsLeft;
    throw err;
  }
  const now = new Date();
  getDb().update(schema.signers).set({ otpVerifiedAt: now }).where(eq(schema.signers.id, signer.id)).run();
  appendAudit({
    envelopeId: env.id,
    signerId: signer.id,
    event: "otp.verified",
    detail: `${signer.name} a confirmat codul primit prin ${CHANNEL_LABEL[result.channel] ?? result.channel} la ${maskDestination(result.destination)}`,
    ipAddress: meta.ip,
    userAgent: meta.ua,
  });
  return { verified: true, verifiedAt: now.toISOString() };
}

/* ----------------------------------------------------------------- semnare */

const dataUrlSchema = z
  .string()
  .max(4_000_000)
  .regex(/^data:image\/(png|jpeg|jpg);base64,[A-Za-z0-9+/=\s]+$/, "imagine invalidă (PNG sau JPEG ca data URL)");

export const signPayloadSchema = z.object({
  signature: z.object({
    type: z.enum(["drawn", "typed", "uploaded"]),
    dataUrl: dataUrlSchema.optional().nullable(),
    typedName: z.string().trim().min(2, "scrie-ți numele complet").max(120),
  }),
  initials: dataUrlSchema.optional().nullable(),
  fields: z.record(z.string(), z.union([z.string().max(4_000_000), z.boolean(), z.null()])).optional(),
  consent: z.literal(true, { message: "trebuie să îți exprimi acordul pentru semnarea electronică" }),
});

export type SignPayload = z.input<typeof signPayloadSchema>;

function checkImage(dataUrl: string, what: string) {
  const img = dataUrlImage(dataUrl);
  if (!img || !imageKind(img.bytes)) throw invalid(`${what}: imaginea nu este PNG sau JPEG valid.`);
  if (img.bytes.length > MAX_IMAGE_BYTES) throw invalid(`${what}: imaginea depășește 2 MB.`);
  return img;
}

export async function signAsSigner(token: string, payload: unknown, meta: RequestMeta = {}) {
  const p = parseInput(signPayloadSchema, payload);
  const { signer, env } = load(token);
  assertCanAct(env, signer);
  if (env.signatureLevel === "advanced" && !signer.otpVerifiedAt) {
    throw forbidden("Confirmă mai întâi codul primit prin " + (CHANNEL_LABEL[signer.otpChannel ?? ""] ?? "OTP") + ".", "otp_required");
  }
  if (p.signature.type !== "typed" && !p.signature.dataUrl) throw invalid("Semnătura desenată sau încărcată lipsește.");
  // La semnătura tastată, UI-ul poate trimite numele randat (PNG transparent): se sigilează exact ce a văzut semnatarul.
  if (p.signature.dataUrl) checkImage(p.signature.dataUrl, "Semnătura");
  if (p.initials) checkImage(p.initials, "Inițialele");

  const myFields = getFields(env.id).filter((f) => f.signerId === signer.id);
  const values = p.fields ?? {};
  const now = new Date();
  const updates: Array<{ id: string; value: string | null }> = [];
  for (const f of myFields) {
    const raw = values[f.id];
    const label = f.label ? `„${f.label}”` : `câmpul de tip ${f.type}`;
    switch (f.type) {
      case "signature":
      case "initials":
        updates.push({ id: f.id, value: null });
        break;
      case "date":
        updates.push({ id: f.id, value: formatDateRo(now) });
        break;
      case "name": {
        const v = typeof raw === "string" && raw.trim() ? raw.trim().slice(0, 200) : p.signature.typedName;
        updates.push({ id: f.id, value: v });
        break;
      }
      case "text": {
        const v = typeof raw === "string" ? raw.trim().slice(0, 2000) : "";
        if (f.required && !v) throw invalid(`Completează ${label}.`, "field_required");
        updates.push({ id: f.id, value: v || null });
        break;
      }
      case "checkbox": {
        const checked = raw === true || raw === "true";
        if (f.required && !checked) throw invalid(`Bifează ${label}.`, "field_required");
        updates.push({ id: f.id, value: checked ? "true" : "false" });
        break;
      }
      case "stamp": {
        const v = typeof raw === "string" && raw ? raw : null;
        if (v) {
          if (!dataUrlSchema.safeParse(v).success) throw invalid(`${label}: ștampila trebuie să fie o imagine PNG sau JPEG.`);
          checkImage(v, "Ștampila");
        } else if (f.required) throw invalid(`Încarcă ștampila pentru ${label}.`, "field_required");
        updates.push({ id: f.id, value: v });
        break;
      }
      case "attachment":
        if (f.required && !f.value) throw invalid(`Încarcă fișierul cerut pentru ${label}.`, "field_required");
        break;
    }
  }

  const signatureData: SignatureData = {
    type: p.signature.type,
    value: p.signature.dataUrl ?? null,
    typedName: p.signature.typedName,
    initials: p.initials ?? null,
  };
  const consent = consentText(env, signer);
  const methodLabel = { drawn: "semnătură desenată", typed: "semnătură tastată", uploaded: "imagine de semnătură încărcată" }[p.signature.type];

  const { allSigned } = tx(() => {
    const db = getDb();
    // Reverificăm în tranzacție: dublu-click, două tab-uri, link rotit între timp.
    const fresh = db.select().from(schema.signers).where(eq(schema.signers.id, signer.id)).get();
    const freshEnv = getEnvelopeById(env.id)!;
    if (!fresh || fresh.token !== token) throw notFound("Linkul de semnare nu mai este valid.");
    assertCanAct(freshEnv, fresh);
    db.update(schema.signers)
      .set({
        status: "signed",
        signedAt: now,
        signatureData: JSON.stringify(signatureData),
        ipAddress: meta.ip ?? null,
        userAgent: meta.ua ?? null,
        consentText: consent,
      })
      .where(eq(schema.signers.id, signer.id))
      .run();
    for (const u of updates) db.update(schema.fields).set({ value: u.value }).where(eq(schema.fields.id, u.id)).run();
    const imageHash = signatureData.value ? sha256(Buffer.from(dataUrlImage(signatureData.value)!.bytes)) : null;
    appendAudit({
      envelopeId: env.id,
      signerId: signer.id,
      event: "signer.signed",
      detail: `${signer.name} a semnat (${methodLabel}: „${p.signature.typedName}”)${imageHash ? ` · hash imagine ${imageHash.slice(0, 16)}…` : ""}${env.signatureLevel === "advanced" ? " · identitate confirmată prin OTP" : ""} · ${summarizeUserAgent(meta.ua)}`,
      ipAddress: meta.ip,
      userAgent: meta.ua,
    });
    const remaining = db
      .select({ id: schema.signers.id })
      .from(schema.signers)
      .where(and(eq(schema.signers.envelopeId, env.id), eq(schema.signers.role, "signer")))
      .all()
      .filter((s) => s.id !== signer.id);
    const statuses = remaining.length
      ? db.select({ status: schema.signers.status }).from(schema.signers).where(inArray(schema.signers.id, remaining.map((r) => r.id))).all()
      : [];
    return { allSigned: statuses.every((s) => s.status === "signed") };
  });

  emitEnvelopeEvent(getEnvelopeById(env.id)!, "envelope.signed", { signerId: signer.id });
  let completed = false;
  if (allSigned) {
    try {
      completed = await finalizeEnvelope(env.id);
    } catch (e) {
      // Semnătura e salvată; sigilarea va fi reluată de cron.
      console.error(`[envelopes] sigilarea plicului ${env.id} a eșuat`, e);
    }
  } else {
    await notifyCurrentSigners(env.id, meta);
  }
  const after = getEnvelopeById(env.id)!;
  return {
    signed: true,
    signerStatus: "signed" as const,
    envelopeStatus: after.status,
    completed: after.status === "completed" || completed,
    redirectUrl: after.redirectUrl,
    downloadUrl: after.status === "completed" ? `/api/sign/${token}/download` : null,
  };
}

/* ----------------------------------------------------------------- anexe */

export async function uploadSignerAttachment(
  token: string,
  fieldId: string,
  file: { fileName: string; buffer: Buffer },
  meta: RequestMeta = {},
) {
  const { signer, env } = load(token);
  assertCanAct(env, signer);
  const field = getFields(env.id).find((f) => f.id === fieldId && f.signerId === signer.id);
  if (!field || field.type !== "attachment") throw notFound("Câmpul pentru anexă nu există.");
  if (!file.buffer?.length) throw invalid("Fișierul este gol.");
  if (file.buffer.length > MAX_ATTACHMENT_UPLOAD_BYTES) throw invalid("Fișierul depășește 10 MB.");
  const isPdf = file.buffer.subarray(0, 1024).toString("latin1").includes("%PDF-");
  const kind = isPdf ? "pdf" : imageKind(file.buffer);
  if (!kind) throw invalid("Sunt acceptate doar fișiere PDF, JPG sau PNG.");
  const mimeType = kind === "pdf" ? "application/pdf" : kind === "png" ? "image/png" : "image/jpeg";
  const attId = id("att");
  const filePath = writeAttachmentFile(env.id, attId, kind, file.buffer);
  const fileName = (String(file.fileName || "anexa").split(/[\\/]/).pop() || "anexa").slice(0, 200);
  const hash = sha256(file.buffer);
  let previous: string | null = null;
  try {
    tx(() => {
      const db = getDb();
      const fresh = db.select().from(schema.fields).where(eq(schema.fields.id, field.id)).get();
      previous = fresh?.value ?? null;
      db.insert(schema.attachments)
        .values({
          id: attId,
          envelopeId: env.id,
          signerId: signer.id,
          fieldId: field.id,
          fileName,
          filePath,
          mimeType,
          hash,
          sizeBytes: file.buffer.length,
          createdAt: new Date(),
        })
        .run();
      db.update(schema.fields).set({ value: attId }).where(eq(schema.fields.id, field.id)).run();
      if (previous) {
        const old = db.select().from(schema.attachments).where(eq(schema.attachments.id, previous)).get();
        if (old) {
          db.delete(schema.attachments).where(eq(schema.attachments.id, old.id)).run();
          removeStored(old.filePath);
        }
      }
      appendAudit({
        envelopeId: env.id,
        signerId: signer.id,
        event: "signer.attachment_uploaded",
        detail: `${signer.name} a încărcat „${fileName}” (${Math.round(file.buffer.length / 1024)} KB, SHA-256 ${hash.slice(0, 16)}…)`,
        ipAddress: meta.ip,
        userAgent: meta.ua,
      });
    });
  } catch (e) {
    removeStored(filePath);
    throw e;
  }
  return { id: attId, fieldId: field.id, fileName, mimeType, sizeBytes: file.buffer.length, hash };
}

/* ----------------------------------------------------------------- refuz */

export async function declineAsSigner(token: string, reason: unknown, meta: RequestMeta = {}) {
  const why = parseInput(z.string().trim().min(3, "Scrie pe scurt motivul refuzului (minimum 3 caractere).").max(1000), reason ?? "");
  const { signer, env } = load(token);
  const state = stateOf(env, getSigners(env.id), signer);
  if (state !== "ready" && state !== "waiting") assertCanAct(env, signer);
  tx(() => {
    const db = getDb();
    const res = db
      .update(schema.envelopes)
      .set({ status: "declined" })
      .where(and(eq(schema.envelopes.id, env.id), eq(schema.envelopes.status, "sent")))
      .run();
    if (!res.changes) throw conflict("Plicul nu mai este în curs de semnare.");
    db.update(schema.signers)
      .set({ status: "declined", declineReason: why, ipAddress: meta.ip ?? null, userAgent: meta.ua ?? null })
      .where(eq(schema.signers.id, signer.id))
      .run();
    appendAudit({
      envelopeId: env.id,
      signerId: signer.id,
      event: "signer.declined",
      detail: `${signer.name} a refuzat semnarea: ${why}`,
      ipAddress: meta.ip,
      userAgent: meta.ua,
    });
    appendAudit({ envelopeId: env.id, event: "envelope.declined", detail: `Plic oprit după refuzul lui ${signer.name}` });
  });
  const after = getEnvelopeById(env.id)!;
  await sendDeclinedToSender(after, signer, getSender(after), why);
  emitEnvelopeEvent(after, "envelope.declined", { signerId: signer.id, reason: why });
  return { declined: true, envelopeStatus: after.status };
}

/* ------------------------------------------------------------- descărcare */

export function getSignerSealedPdf(token: string, meta: RequestMeta = {}) {
  const { signer, env } = load(token);
  if (env.status !== "completed" || !env.sealedPath) throw conflict("Documentul final nu este încă disponibil.", "not_sealed");
  const buffer = readStored(env.sealedPath);
  appendAudit({
    envelopeId: env.id,
    signerId: signer.id,
    event: "signer.downloaded",
    detail: `${signer.name} a descărcat documentul final`,
    ipAddress: meta.ip,
    userAgent: meta.ua,
  });
  const fileName = `${slugFileName(env.title)}-semnat.pdf`;
  return { buffer, fileName, disposition: contentDisposition("attachment", fileName) };
}

/** Pentru teste / unelte: semnatarul unui token (fără efecte). */
export function signerForToken(token: string) {
  return load(token).signer;
}
