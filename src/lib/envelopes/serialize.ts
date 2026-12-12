/** Formele JSON stabile pentru API (/api/v1/envelopes/**) și webhook-uri. */
import { emitEvent, type WebhookEvent } from "../webhooks";
import { appUrl } from "../paths";
import {
  currentSigners,
  getAttachments,
  getDocuments,
  getFields,
  getMessages,
  getSender,
  getSigners,
  parseTags,
  signUrl,
} from "./queries";
import { auditLabel, getAuditTrail } from "../audit";
import type { DocumentRow, EnvelopeRow, FieldRow, SignerRow } from "./types";

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export function serializeDocument(env: EnvelopeRow, d: DocumentRow) {
  return {
    id: d.id,
    fileName: d.fileName,
    orderIndex: d.orderIndex,
    pageCount: d.pageCount,
    sizeBytes: d.sizeBytes,
    hash: d.hash,
    url: `/api/v1/envelopes/${env.id}/documents/${d.id}`,
  };
}

export function serializeSigner(s: SignerRow, current: Set<string>) {
  return {
    id: s.id,
    name: s.name,
    email: s.email,
    phone: s.phone,
    role: s.role as "signer" | "cc",
    orderIndex: s.orderIndex,
    status: s.status,
    channel: s.channel,
    otpChannel: s.otpChannel,
    otpVerifiedAt: iso(s.otpVerifiedAt),
    notifiedAt: iso(s.notifiedAt),
    viewedAt: iso(s.viewedAt),
    signedAt: iso(s.signedAt),
    declineReason: s.declineReason,
    ipAddress: s.ipAddress,
    userAgent: s.userAgent,
    templateRole: s.templateRole,
    isCurrent: current.has(s.id),
    signUrl: s.role === "cc" ? null : signUrl(s.token),
  };
}

export function serializeField(f: FieldRow) {
  return {
    id: f.id,
    documentId: f.documentId,
    signerId: f.signerId,
    type: f.type,
    page: f.page,
    x: f.x,
    y: f.y,
    width: f.width,
    height: f.height,
    required: f.required,
    label: f.label,
    value: f.value,
  };
}

/** Detaliul complet al unui plic (GET /api/v1/envelopes/:id). */
export function serializeEnvelopeDetail(env: EnvelopeRow) {
  const documents = getDocuments(env.id);
  const signers = getSigners(env.id);
  const current = new Set(env.status === "sent" ? currentSigners(env, signers).map((s) => s.id) : []);
  const sender = getSender(env);
  return {
    id: env.id,
    title: env.title,
    message: env.message,
    status: env.status,
    signingOrder: env.signingOrder,
    signatureLevel: env.signatureLevel,
    tags: parseTags(env.tags),
    source: env.source,
    testMode: env.testMode,
    templateId: env.templateId,
    bulkBatchId: env.bulkBatchId,
    reminderDays: env.reminderDays,
    lastReminderAt: iso(env.lastReminderAt),
    expiresAt: iso(env.expiresAt),
    redirectUrl: env.redirectUrl,
    voidReason: env.voidReason,
    sealedHash: env.sealedHash,
    createdAt: iso(env.createdAt),
    sentAt: iso(env.sentAt),
    completedAt: iso(env.completedAt),
    voidedAt: iso(env.voidedAt),
    sender: { id: sender.id, name: sender.name, email: sender.email },
    progress: {
      signed: signers.filter((s) => s.role !== "cc" && s.status === "signed").length,
      total: signers.filter((s) => s.role !== "cc").length,
    },
    documents: documents.map((d) => serializeDocument(env, d)),
    signers: signers.map((s) => serializeSigner(s, current)),
    fields: getFields(env.id).map(serializeField),
    attachments: getAttachments(env.id).map((a) => ({
      id: a.id,
      signerId: a.signerId,
      fieldId: a.fieldId,
      fileName: a.fileName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      hash: a.hash,
      createdAt: iso(a.createdAt),
      url: `/api/v1/envelopes/${env.id}/attachments/${a.id}`,
    })),
    messages: getMessages(env.id).map((m) => ({
      id: m.id,
      signerId: m.signerId,
      channel: m.channel,
      kind: m.kind,
      recipient: m.recipient,
      subject: m.subject,
      status: m.status,
      error: m.error,
      createdAt: iso(m.createdAt),
    })),
    audit: serializeAudit(env.id),
    links: {
      self: `/api/v1/envelopes/${env.id}`,
      audit: `/api/v1/envelopes/${env.id}/audit`,
      download: env.status === "completed" ? `/api/v1/envelopes/${env.id}/download` : null,
      app: `/app/envelopes/${env.id}`,
    },
  };
}

export type EnvelopeDetail = ReturnType<typeof serializeEnvelopeDetail>;

export function serializeAudit(envelopeId: string) {
  return getAuditTrail(envelopeId).map((a) => ({
    id: a.id,
    event: a.event,
    label: auditLabel(a.event),
    detail: a.detail,
    signerId: a.signerId,
    ipAddress: a.ipAddress,
    userAgent: a.userAgent,
    hash: a.hash,
    prevHash: a.prevHash,
    createdAt: iso(a.createdAt),
  }));
}

/** Payload stabil pentru webhook-uri `envelope.*`. */
export function webhookPayload(env: EnvelopeRow, extra: { signerId?: string; reason?: string } = {}) {
  const signers = getSigners(env.id);
  const actor = extra.signerId ? signers.find((s) => s.id === extra.signerId) : undefined;
  const base = appUrl();
  const summary = (s: SignerRow) => ({
    id: s.id,
    name: s.name,
    email: s.email,
    phone: s.phone,
    role: s.role,
    status: s.status,
    orderIndex: s.orderIndex,
    signedAt: iso(s.signedAt),
  });
  return {
    envelope: {
      id: env.id,
      title: env.title,
      status: env.status,
      signatureLevel: env.signatureLevel,
      signingOrder: env.signingOrder,
      source: env.source,
      testMode: env.testMode,
      tags: parseTags(env.tags),
      templateId: env.templateId,
      bulkBatchId: env.bulkBatchId,
      createdAt: iso(env.createdAt),
      sentAt: iso(env.sentAt),
      completedAt: iso(env.completedAt),
      voidedAt: iso(env.voidedAt),
      expiresAt: iso(env.expiresAt),
      sealedHash: env.sealedHash,
    },
    signer: actor ? summary(actor) : null,
    signers: signers.map(summary),
    reason: extra.reason ?? null,
    links: {
      api: `${base}/api/v1/envelopes/${env.id}`,
      app: `${base}/app/envelopes/${env.id}`,
      download: env.status === "completed" ? `${base}/api/v1/envelopes/${env.id}/download` : null,
    },
  };
}

export function emitEnvelopeEvent(env: EnvelopeRow, event: WebhookEvent, extra: { signerId?: string; reason?: string } = {}) {
  emitEvent(env.orgId, event, webhookPayload(env, extra));
}
