/**
 * Finalizarea unui plic: construiește dovezile, sigilează PDF-ul și marchează
 * plicul „completed”. Protejat împotriva sigilării duble:
 *   - în proces: un Set cu plicurile în curs de sigilare;
 *   - între procese: fișier cu nume unic + UPDATE condiționat
 *     (status = 'sent' AND sealed_path IS NULL); pierzătorul își șterge fișierul.
 * Dacă sigilarea eșuează, plicul rămâne „sent” cu toți semnatarii semnați și
 * e reluat de cron (retryPendingSeals).
 */
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "../db";
import { sha256 } from "../crypto";
import { appendAudit, getAuditTrail } from "../audit";
import { verifiedOtp } from "../otp";
import { maskDestination } from "../pdf/format";
import { imageKind, sealEnvelopePdf, type RenderField } from "../pdf/seal";
import type { CertificateImage } from "../pdf/certificate";
import { EVIDENCE_FORMAT, type Evidence } from "../verify/verify-pdf";
import {
  getAttachments,
  getDocuments,
  getEnvelopeById,
  getFields,
  getSender,
  getSigners,
  isSigningRole,
} from "./queries";
import { emitEnvelopeEvent } from "./serialize";
import { sendCompleted } from "./notifications";
import { readStored, removeStored, writeSealedFile } from "./storage";
import { slugFileName } from "./shared";
import type { SignerRow } from "./types";

const g = globalThis as unknown as { __deacordSealing?: Set<string> };
const sealing = (g.__deacordSealing ??= new Set<string>());

export type SignatureData = {
  type: "drawn" | "typed" | "uploaded";
  value: string | null;
  typedName: string;
  initials?: string | null;
};

export function parseSignatureData(raw: string | null): SignatureData | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SignatureData;
  } catch {
    return null;
  }
}

export function dataUrlImage(dataUrl: string | null | undefined): CertificateImage | null {
  if (!dataUrl) return null;
  const m = dataUrl.match(/^data:image\/[a-z+]+;base64,(.*)$/s);
  if (!m) return null;
  const bytes = new Uint8Array(Buffer.from(m[1].replace(/\s/g, ""), "base64"));
  const kind = imageKind(bytes);
  return kind ? { bytes, kind } : null;
}

export function initialsOf(name: string) {
  return name
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((p) => p[0]!.toUpperCase())
    .slice(0, 3)
    .join("");
}

function safeAttachmentName(index: number, fileName: string) {
  const ascii = fileName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .slice(-80);
  return `anexa-${index + 1}-${ascii || "fisier"}`;
}

function buildEvidence(envelopeId: string, sealedAt: Date) {
  const env = getEnvelopeById(envelopeId)!;
  const docs = getDocuments(envelopeId);
  const signers = getSigners(envelopeId);
  const fields = getFields(envelopeId);
  const attachments = getAttachments(envelopeId);
  const sender = getSender(env);
  let firstPage = 1;
  const documents = docs.map((d, index) => {
    const item = {
      id: d.id,
      index,
      fileName: d.fileName,
      sha256: d.hash,
      pages: d.pageCount,
      firstPage,
      sizeBytes: d.sizeBytes,
    };
    firstPage += d.pageCount;
    return item;
  });
  const evidenceSigner = (s: SignerRow): Evidence["signers"][number] => {
    const sig = parseSignatureData(s.signatureData);
    const img = dataUrlImage(sig?.value);
    const otp = s.otpVerifiedAt ? verifiedOtp(s.id) : null;
    return {
      id: s.id,
      name: s.name,
      email: s.email,
      phone: s.phone,
      role: (s.role === "cc" ? "cc" : "signer") as "signer" | "cc",
      order: s.orderIndex,
      channel: s.channel,
      status: s.status,
      notifiedAt: s.notifiedAt?.toISOString() ?? null,
      viewedAt: s.viewedAt?.toISOString() ?? null,
      signedAt: s.signedAt?.toISOString() ?? null,
      method: sig?.type ?? null,
      typedName: sig?.typedName ?? null,
      signatureImageSha256: img ? sha256(Buffer.from(img.bytes)) : null,
      ip: s.ipAddress,
      userAgent: s.userAgent,
      consentText: s.consentText,
      otp:
        s.otpVerifiedAt && otp
          ? { channel: otp.channel, destination: maskDestination(otp.destination), verifiedAt: s.otpVerifiedAt.toISOString() }
          : null,
      declinedAt: null,
      declineReason: s.declineReason,
    };
  };
  const evidenceAttachments = attachments.map((a, i) => ({
    id: a.id,
    signerId: a.signerId,
    fieldId: a.fieldId,
    fileName: a.fileName,
    embeddedAs: safeAttachmentName(i, a.fileName),
    mimeType: a.mimeType,
    sha256: a.hash,
    sizeBytes: a.sizeBytes,
  }));
  const evidence: Evidence = {
    format: EVIDENCE_FORMAT,
    envelopeId: env.id,
    title: env.title,
    testMode: env.testMode,
    signatureLevel: env.signatureLevel === "advanced" ? "advanced" : "simple",
    signingOrder: env.signingOrder === "sequential" ? "sequential" : "parallel",
    sender: { name: sender.name, email: sender.email, organization: sender.organization },
    createdAt: env.createdAt.toISOString(),
    sentAt: env.sentAt?.toISOString() ?? null,
    sealedAt: sealedAt.toISOString(),
    documents,
    signers: signers.map(evidenceSigner),
    fields: fields.map((f) => ({
      id: f.id,
      documentId: f.documentId,
      signerId: f.signerId,
      type: f.type,
      page: f.page,
      label: f.label,
      value: ["text", "name", "date", "checkbox"].includes(f.type) ? f.value : null,
    })),
    attachments: evidenceAttachments,
    audit: getAuditTrail(env.id).map((a) => ({
      event: a.event,
      detail: a.detail,
      signerId: a.signerId,
      ip: a.ipAddress,
      at: a.createdAt.toISOString(),
      hash: a.hash,
      prevHash: a.prevHash,
    })),
  };

  const renderFields: RenderField[] = fields.map((f) => {
    const signer = signers.find((s) => s.id === f.signerId);
    const sig = parseSignatureData(signer?.signatureData ?? null);
    const base = { documentId: f.documentId, type: f.type, page: f.page, x: f.x, y: f.y, width: f.width, height: f.height };
    switch (f.type) {
      case "signature":
        return { ...base, image: dataUrlImage(sig?.value), text: sig?.typedName ?? signer?.name ?? null };
      case "initials":
        return { ...base, image: dataUrlImage(sig?.initials), text: initialsOf(sig?.typedName ?? signer?.name ?? "") };
      case "stamp":
        return { ...base, image: dataUrlImage(f.value) };
      case "checkbox":
        return { ...base, checked: f.value === "true" };
      case "attachment": {
        const att = attachments.find((a) => a.id === f.value);
        return { ...base, text: att ? `Anexă: ${att.fileName}` : null };
      }
      default:
        return { ...base, text: f.value };
    }
  });

  const signatureImages: Record<string, CertificateImage | null> = {};
  for (const s of signers) signatureImages[s.id] = dataUrlImage(parseSignatureData(s.signatureData)?.value);

  return {
    env,
    signers,
    evidence,
    renderFields,
    signatureImages,
    documents: docs.map((d) => ({ id: d.id, buffer: readStored(d.filePath) })),
    attachments: attachments.map((a, i) => ({
      embeddedAs: evidenceAttachments[i].embeddedAs,
      buffer: readStored(a.filePath),
      mimeType: a.mimeType,
      description: `Anexă încărcată de ${signers.find((s) => s.id === a.signerId)?.name ?? "semnatar"}: ${a.fileName}`,
    })),
  };
}

/**
 * Sigilează plicul dacă toți semnatarii au semnat. Idempotent.
 * Întoarce true dacă acest apel a finalizat plicul.
 */
export async function finalizeEnvelope(envelopeId: string): Promise<boolean> {
  if (sealing.has(envelopeId)) return false;
  sealing.add(envelopeId);
  try {
    const env = getEnvelopeById(envelopeId);
    if (!env || env.status !== "sent" || env.sealedPath) return false;
    const signers = getSigners(envelopeId);
    const signing = signers.filter(isSigningRole);
    if (!signing.length || signing.some((s) => s.status !== "signed")) return false;

    const sealedAt = new Date();
    const input = buildEvidence(envelopeId, sealedAt);
    const result = await sealEnvelopePdf({
      evidence: input.evidence,
      documents: input.documents,
      fields: input.renderFields,
      signatureImages: input.signatureImages,
      attachments: input.attachments,
    });
    const sealedPath = writeSealedFile(envelopeId, result.bytes);
    const completedAt = new Date();
    const res = getDb()
      .update(schema.envelopes)
      .set({ status: "completed", sealedPath, sealedHash: result.sha256, completedAt })
      .where(
        and(eq(schema.envelopes.id, envelopeId), eq(schema.envelopes.status, "sent"), isNull(schema.envelopes.sealedPath)),
      )
      .run();
    if (res.changes === 0) {
      removeStored(sealedPath);
      return false;
    }
    appendAudit({
      envelopeId,
      event: "envelope.completed",
      detail: `Document final sigilat (PAdES${result.timestamp?.ok ? " cu marcă temporală RFC 3161" : ""}) · ${result.pageCount} pagini · SHA-256 ${result.sha256}${result.timestamp && !result.timestamp.ok ? ` · marca temporală nu a putut fi obținută (${(result.timestamp.error ?? "eroare TSA").slice(0, 120)})` : ""}`,
    });
    const completed = getEnvelopeById(envelopeId)!;
    emitEnvelopeEvent(completed, "envelope.completed");
    try {
      await sendCompleted(completed, signers, getSender(completed), {
        bytes: result.bytes,
        fileName: `${slugFileName(completed.title)}-semnat.pdf`,
      });
      const db = getDb();
      for (const c of signers.filter((s) => !isSigningRole(s))) {
        db.update(schema.signers).set({ notifiedAt: completedAt }).where(eq(schema.signers.id, c.id)).run();
      }
    } catch (e) {
      console.error("[envelopes] trimiterea notificărilor de finalizare a eșuat", e);
    }
    return true;
  } finally {
    sealing.delete(envelopeId);
  }
}

/** Plicuri cu toți semnatarii semnați dar nesigilate (ex. eroare la sigilare). */
export async function retryPendingSeals() {
  const rows = getDb()
    .select({ id: schema.envelopes.id })
    .from(schema.envelopes)
    .where(and(eq(schema.envelopes.status, "sent"), isNull(schema.envelopes.sealedPath)))
    .all();
  let sealed = 0;
  for (const r of rows) {
    const signing = getSigners(r.id).filter(isSigningRole);
    if (!signing.length || signing.some((s) => s.status !== "signed")) continue;
    try {
      if (await finalizeEnvelope(r.id)) sealed++;
    } catch (e) {
      console.error(`[envelopes] sigilarea plicului ${r.id} a eșuat`, e);
    }
  }
  return sealed;
}
