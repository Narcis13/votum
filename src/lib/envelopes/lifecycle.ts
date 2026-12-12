/**
 * Ciclul de viață al plicurilor din zona autentificată (org-scoped):
 * creare, ciornă, documente, câmpuri, trimitere, anulare, ștergere, duplicare,
 * listare, statistici, descărcări.
 */
import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { AuthContext } from "../auth";
import { getDb, schema } from "../db";
import { sha256 } from "../crypto";
import { id, signToken } from "../ids";
import { appendAudit } from "../audit";
import { normalizeToPdf } from "../pdf/convert";
import { conflict, invalid, notFound, parseInput } from "./errors";
import {
  assertCanSend,
  assertFileSize,
  assertPlanFeatures,
  usageSummary,
} from "./limits";
import {
  getAttachments,
  getDocuments,
  getFields,
  getOrgEnvelope,
  getSender,
  getSigners,
  isSigningRole,
  parseTags,
  signUrl,
} from "./queries";
import {
  emitEnvelopeEvent,
  serializeEnvelopeDetail,
} from "./serialize";
import {
  assertSignerContact,
  defaultOtpChannel,
  notifyCurrentSigners,
  slugFileName,
  tx,
} from "./shared";
import { sendVoided } from "./notifications";
import { contentDisposition, readStored, removeEnvelopeDirs, removeStored, writeDocumentFile } from "./storage";
import {
  ENVELOPE_STATUSES,
  envelopeInputSchema,
  fieldGeometrySchema,
  settingsSchema,
  signerInputSchema,
  tagsSchema,
  defaultChannel,
  type DocumentRow,
  type EnvelopeInput,
  type EnvelopeRow,
  type FieldType,
  type ParsedSigner,
  type RequestMeta,
  type SignerRow,
} from "./types";

const DAY = 86_400_000;

/* ------------------------------------------------------------ documente */

type PreparedDocument = { id: string; fileName: string; buffer: Buffer; pageCount: number };

async function prepareDocuments(ctx: AuthContext, docs: Array<{ fileName: string; buffer: Buffer }>) {
  const out: PreparedDocument[] = [];
  for (const d of docs) {
    if (!d || !Buffer.isBuffer(d.buffer)) throw invalid("Document lipsă sau invalid.");
    const name = String(d.fileName || "document").slice(0, 255);
    assertFileSize(ctx, d.buffer.length, name);
    const pdf = await normalizeToPdf(name, d.buffer);
    out.push({ id: id("doc"), fileName: pdf.fileName, buffer: pdf.buffer, pageCount: pdf.pageCount });
  }
  return out;
}

function insertDocuments(envelopeId: string, docs: PreparedDocument[], startIndex: number) {
  const db = getDb();
  const rows: DocumentRow[] = [];
  docs.forEach((d, i) => {
    const filePath = writeDocumentFile(envelopeId, d.id, d.buffer);
    const row: DocumentRow = {
      id: d.id,
      envelopeId,
      orderIndex: startIndex + i,
      fileName: d.fileName,
      filePath,
      hash: sha256(d.buffer),
      pageCount: d.pageCount,
      sizeBytes: d.buffer.length,
    };
    db.insert(schema.documents).values(row).run();
    rows.push(row);
  });
  return rows;
}

/* ------------------------------------------------------------ semnatari */

function resolveSigner(ctx: AuthContext, s: ParsedSigner, level: string) {
  const channel = s.channel ?? defaultChannel(s);
  const otpChannel =
    s.role === "cc"
      ? null
      : level === "advanced"
        ? defaultOtpChannel(s, ctx.plan.features.smsWhatsapp)
        : (s.otpChannel ?? null);
  return {
    name: s.name,
    email: s.email ?? null,
    phone: s.phone ?? null,
    role: s.role,
    channel,
    otpChannel,
    templateRole: s.templateRole ?? null,
    order: s.order,
  };
}

type ResolvedSigner = ReturnType<typeof resolveSigner>;

function insertSigner(envelopeId: string, s: ResolvedSigner, orderIndex: number): SignerRow {
  const row: SignerRow = {
    id: id("sgn"),
    envelopeId,
    name: s.name,
    email: s.email,
    phone: s.phone,
    role: s.role,
    orderIndex,
    status: "pending",
    token: signToken(),
    channel: s.channel,
    otpChannel: s.otpChannel,
    otpVerifiedAt: null,
    notifiedAt: null,
    viewedAt: null,
    signedAt: null,
    signatureData: null,
    ipAddress: null,
    userAgent: null,
    consentText: null,
    declineReason: null,
    templateRole: s.templateRole,
  };
  getDb().insert(schema.signers).values(row).run();
  return row;
}

/* -------------------------------------------------------------- câmpuri */

type FieldSpec = {
  documentId: string;
  signerId: string;
  type: FieldType;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  required?: boolean;
  label?: string;
};

function validateFields(fields: FieldSpec[], documents: DocumentRow[], signers: SignerRow[]) {
  const docs = new Map(documents.map((d) => [d.id, d]));
  const people = new Map(signers.map((s) => [s.id, s]));
  fields.forEach((f, i) => {
    const doc = docs.get(f.documentId);
    if (!doc) throw invalid(`Câmpul #${i + 1}: documentul nu există în acest plic.`, "invalid_field");
    const signer = people.get(f.signerId);
    if (!signer) throw invalid(`Câmpul #${i + 1}: semnatarul nu există în acest plic.`, "invalid_field");
    if (!isSigningRole(signer)) {
      throw invalid(`Câmpul #${i + 1}: ${signer.name} primește doar o copie și nu poate avea câmpuri.`, "invalid_field");
    }
    if (f.page > doc.pageCount) {
      throw invalid(
        `Câmpul #${i + 1}: documentul „${doc.fileName}” are doar ${doc.pageCount} ${doc.pageCount === 1 ? "pagină" : "pagini"}.`,
        "invalid_field",
      );
    }
    if (f.x + f.width > 100.5 || f.y + f.height > 100.5) {
      throw invalid(`Câmpul #${i + 1} iese din pagină.`, "invalid_field");
    }
  });
}

function insertFields(envelopeId: string, fields: FieldSpec[]) {
  const db = getDb();
  for (const f of fields) {
    db.insert(schema.fields)
      .values({
        id: id("fld"),
        envelopeId,
        documentId: f.documentId,
        signerId: f.signerId,
        type: f.type,
        page: f.page,
        x: round(f.x),
        y: round(f.y),
        width: round(f.width),
        height: round(f.height),
        required: f.required ?? f.type !== "checkbox",
        label: f.label ?? null,
        value: null,
      })
      .run();
  }
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/* --------------------------------------------------------------- creare */

/**
 * Creează un plic (ciornă sau trimis direct cu `send: true`).
 * Folosit de rutele API, de șabloane și de trimiterea în masă.
 */
export async function createEnvelope(
  ctx: AuthContext,
  input: EnvelopeInput,
  meta?: RequestMeta,
): Promise<{
  envelopeId: string;
  status: string;
  signers: Array<{ id: string; name: string; email: string | null; phone: string | null; signUrl: string }>;
}> {
  const parsed = parseInput(envelopeInputSchema, input);
  const documents = Array.isArray(input.documents) ? input.documents : [];
  const level = parsed.signatureLevel ?? "simple";
  const order = parsed.signingOrder ?? "parallel";
  const signers = parsed.signers.map((s) => resolveSigner(ctx, s, level));
  const source = parsed.source ?? (ctx.via === "apikey" ? "api" : "app");

  assertPlanFeatures(ctx, {
    signingOrder: order,
    signatureLevel: level,
    tags: parsed.tags,
    signers,
    documentsCount: documents.length,
    recipientsCount: signers.length,
  });
  if (parsed.send) {
    if (!documents.length) throw invalid("Adaugă cel puțin un document înainte de trimitere.", "no_documents");
    if (!signers.some((s) => s.role !== "cc")) throw invalid("Adaugă cel puțin un semnatar.", "no_signers");
    signers.forEach((s) => assertSignerContact(s, level));
    assertCanSend(ctx, { testMode: ctx.testMode, source });
  }

  const prepared = await prepareDocuments(ctx, documents);
  const envelopeId = id("env");
  const now = new Date();

  try {
    tx(() => {
      const db = getDb();
      db.insert(schema.envelopes)
        .values({
          id: envelopeId,
          orgId: ctx.org.id,
          userId: ctx.user.id,
          title: parsed.title,
          status: "draft",
          message: parsed.message ?? null,
          signingOrder: order,
          signatureLevel: level,
          tags: JSON.stringify(parsed.tags ?? []),
          source,
          testMode: ctx.testMode,
          templateId: parsed.templateId ?? null,
          bulkBatchId: parsed.bulkBatchId ?? null,
          reminderDays: parsed.reminderDays ?? ctx.org.defaultReminderDays ?? 0,
          expiresAt: parsed.expiresInDays ? new Date(now.getTime() + parsed.expiresInDays * DAY) : null,
          redirectUrl: parsed.redirectUrl ?? null,
          createdAt: now,
        })
        .run();
      const docRows = insertDocuments(envelopeId, prepared, 0);
      const signerRows = signers.map((s, i) => insertSigner(envelopeId, s, s.order ?? i));
      const fieldSpecs: FieldSpec[] = (parsed.fields ?? []).map((f, i) => {
        const doc = docRows[f.documentIndex];
        const signer = signerRows[f.signerIndex];
        if (!doc) throw invalid(`Câmpul #${i + 1}: documentIndex ${f.documentIndex} nu există.`, "invalid_field");
        if (!signer) throw invalid(`Câmpul #${i + 1}: signerIndex ${f.signerIndex} nu există.`, "invalid_field");
        return { ...f, documentId: doc.id, signerId: signer.id };
      });
      validateFields(fieldSpecs, docRows, signerRows);
      insertFields(envelopeId, fieldSpecs);
      appendAudit({
        envelopeId,
        event: "envelope.created",
        detail: `Creat de ${ctx.user.name} (${ctx.user.email}) · ${docRows.length} ${docRows.length === 1 ? "document" : "documente"}: ${docRows.map((d) => d.fileName).join(", ") || "—"} · sursa ${source}${ctx.testMode ? " · mod test" : ""}`,
        ipAddress: meta?.ip,
        userAgent: meta?.ua,
      });
    });
  } catch (e) {
    removeEnvelopeDirs(envelopeId);
    throw e;
  }

  if (parsed.send) await sendEnvelope(ctx, envelopeId, meta);
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  return {
    envelopeId,
    status: env.status,
    signers: getSigners(envelopeId).map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      phone: s.phone,
      signUrl: signUrl(s.token),
    })),
  };
}

/* ------------------------------------------------------ modificare ciornă */

const fieldRefSchema = z.object({
  documentId: z.string().max(64).optional(),
  documentIndex: z.number().int().min(0).optional(),
  signerId: z.string().max(64).optional(),
  signerIndex: z.number().int().min(0).optional(),
  ...fieldGeometrySchema,
});

const draftPatchSchema = z.object({
  title: settingsSchema.title.optional(),
  message: settingsSchema.message,
  signingOrder: settingsSchema.signingOrder,
  signatureLevel: settingsSchema.signatureLevel,
  tags: tagsSchema.optional(),
  reminderDays: settingsSchema.reminderDays,
  expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
  redirectUrl: settingsSchema.redirectUrl,
  signers: z.array(signerInputSchema.extend({ id: z.string().max(64).optional() })).max(100).optional(),
  fields: z.array(fieldRefSchema).max(2000).optional(),
  documentOrder: z.array(z.string().max(64)).max(50).optional(),
});

export type DraftPatch = z.input<typeof draftPatchSchema>;

function resolveFieldRefs(
  fields: Array<z.output<typeof fieldRefSchema>>,
  docs: DocumentRow[],
  signers: SignerRow[],
): FieldSpec[] {
  return fields.map((f, i) => {
    const documentId = f.documentId ?? (f.documentIndex !== undefined ? docs[f.documentIndex]?.id : undefined);
    const signerId = f.signerId ?? (f.signerIndex !== undefined ? signers[f.signerIndex]?.id : undefined);
    if (!documentId) throw invalid(`Câmpul #${i + 1}: indică documentul (documentId sau documentIndex).`, "invalid_field");
    if (!signerId) throw invalid(`Câmpul #${i + 1}: indică semnatarul (signerId sau signerIndex).`, "invalid_field");
    const { documentIndex: _d, signerIndex: _s, ...rest } = f;
    void _d;
    void _s;
    return { ...rest, documentId, signerId };
  });
}

/**
 * Modifică o ciornă. După trimitere se pot modifica doar etichetele (restul
 * schimbărilor de semnatari trec prin rutele de editare după trimitere).
 */
export async function updateEnvelope(ctx: AuthContext, envelopeId: string, patch: DraftPatch, meta?: RequestMeta) {
  const p = parseInput(draftPatchSchema, patch);
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  const keys = Object.keys(p).filter((k) => (p as Record<string, unknown>)[k] !== undefined);
  if (env.status !== "draft") {
    if (keys.some((k) => k !== "tags")) {
      throw conflict("Plicul a fost trimis: poți modifica doar etichetele. Pentru semnatari folosește editarea după trimitere.");
    }
  }
  const level = p.signatureLevel ?? env.signatureLevel;
  const order = p.signingOrder ?? env.signingOrder;
  const resolved = p.signers?.map((s) => ({ id: s.id, ...resolveSigner(ctx, s, level) }));
  assertPlanFeatures(ctx, {
    signingOrder: order,
    signatureLevel: level,
    tags: p.tags,
    signers: resolved,
    recipientsCount: resolved?.length,
  });

  tx(() => {
    const db = getDb();
    const set: Partial<EnvelopeRow> = {};
    if (p.title !== undefined) set.title = p.title;
    if ("message" in p && patch.message !== undefined) set.message = p.message ?? null;
    if (p.signingOrder) set.signingOrder = p.signingOrder;
    if (p.signatureLevel) set.signatureLevel = p.signatureLevel;
    if (p.tags) set.tags = JSON.stringify(p.tags);
    if (p.reminderDays !== undefined) set.reminderDays = p.reminderDays;
    if (p.expiresInDays !== undefined) {
      set.expiresAt = p.expiresInDays === null ? null : new Date(env.createdAt.getTime() + p.expiresInDays * DAY);
    }
    if (patch.redirectUrl !== undefined) set.redirectUrl = p.redirectUrl ?? null;
    if (Object.keys(set).length) db.update(schema.envelopes).set(set).where(eq(schema.envelopes.id, env.id)).run();

    if (p.documentOrder) {
      const docs = getDocuments(env.id);
      const ids = new Set(docs.map((d) => d.id));
      if (p.documentOrder.length !== docs.length || !p.documentOrder.every((d) => ids.has(d))) {
        throw invalid("documentOrder trebuie să conțină exact documentele plicului.", "invalid_order");
      }
      p.documentOrder.forEach((docId, i) =>
        db.update(schema.documents).set({ orderIndex: i }).where(eq(schema.documents.id, docId)).run(),
      );
    }

    if (resolved) {
      const existing = getSigners(env.id);
      const byId = new Map(existing.map((s) => [s.id, s]));
      const keep = new Set<string>();
      resolved.forEach((s, i) => {
        const orderIndex = s.order ?? i;
        if (s.id && byId.has(s.id)) {
          keep.add(s.id);
          db.update(schema.signers)
            .set({
              name: s.name,
              email: s.email,
              phone: s.phone,
              role: s.role,
              channel: s.channel,
              otpChannel: s.otpChannel,
              templateRole: s.templateRole,
              orderIndex,
            })
            .where(eq(schema.signers.id, s.id))
            .run();
        } else {
          keep.add(insertSigner(env.id, s, orderIndex).id);
        }
      });
      for (const s of existing) {
        if (!keep.has(s.id)) deleteSignerRows(s.id);
      }
      // Rolul cc nu poate avea câmpuri.
      for (const s of getSigners(env.id).filter((x) => !isSigningRole(x))) {
        db.delete(schema.fields).where(eq(schema.fields.signerId, s.id)).run();
      }
    }

    if (p.fields) {
      const specs = resolveFieldRefs(p.fields, getDocuments(env.id), getSigners(env.id));
      validateFields(specs, getDocuments(env.id), getSigners(env.id));
      db.delete(schema.fields).where(eq(schema.fields.envelopeId, env.id)).run();
      insertFields(env.id, specs);
    }

    appendAudit({
      envelopeId: env.id,
      event: "envelope.updated",
      detail: `Modificat de ${ctx.user.name}: ${keys.join(", ") || "—"}`,
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
  });
  return getOrgEnvelope(ctx.org.id, envelopeId);
}

/** Șterge un semnatar cu tot ce ține de el (doar în ciornă sau înainte să semneze). */
export function deleteSignerRows(signerId: string) {
  const db = getDb();
  const atts = db.select().from(schema.attachments).where(eq(schema.attachments.signerId, signerId)).all();
  for (const a of atts) removeStored(a.filePath);
  db.delete(schema.attachments).where(eq(schema.attachments.signerId, signerId)).run();
  db.delete(schema.fields).where(eq(schema.fields.signerId, signerId)).run();
  db.delete(schema.otpCodes).where(eq(schema.otpCodes.signerId, signerId)).run();
  db.delete(schema.signers).where(eq(schema.signers.id, signerId)).run();
}

/** Înlocuiește toate câmpurile unei ciorne (PUT /fields). */
export function replaceFields(
  ctx: AuthContext,
  envelopeId: string,
  fields: unknown,
  meta?: RequestMeta,
) {
  const list = parseInput(z.array(fieldRefSchema).max(2000), fields);
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  if (env.status !== "draft") throw conflict("Câmpurile se pot modifica doar înainte de trimitere.");
  tx(() => {
    const docs = getDocuments(env.id);
    const signers = getSigners(env.id);
    const specs = resolveFieldRefs(list, docs, signers);
    validateFields(specs, docs, signers);
    const db = getDb();
    db.delete(schema.fields).where(eq(schema.fields.envelopeId, env.id)).run();
    insertFields(env.id, specs);
    appendAudit({
      envelopeId: env.id,
      event: "fields.updated",
      detail: `${specs.length} câmpuri plasate de ${ctx.user.name}`,
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
  });
  return getOrgEnvelope(ctx.org.id, envelopeId);
}

export async function addDocuments(
  ctx: AuthContext,
  envelopeId: string,
  docs: Array<{ fileName: string; buffer: Buffer }>,
  meta?: RequestMeta,
) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  if (env.status !== "draft") throw conflict("Documentele se pot adăuga doar înainte de trimitere.");
  if (!docs.length) throw invalid("Niciun fișier primit.");
  const existing = getDocuments(env.id);
  assertPlanFeatures(ctx, { documentsCount: existing.length + docs.length });
  const prepared = await prepareDocuments(ctx, docs);
  tx(() => {
    const fresh = getOrgEnvelope(ctx.org.id, envelopeId);
    if (fresh.status !== "draft") throw conflict("Documentele se pot adăuga doar înainte de trimitere.");
    const current = getDocuments(env.id);
    assertPlanFeatures(ctx, { documentsCount: current.length + prepared.length });
    const rows = insertDocuments(env.id, prepared, current.length);
    appendAudit({
      envelopeId: env.id,
      event: "document.added",
      detail: rows.map((r) => `${r.fileName} (${r.pageCount} p., SHA-256 ${r.hash.slice(0, 16)}…)`).join(", "),
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
  });
  return getOrgEnvelope(ctx.org.id, envelopeId);
}

export function removeDocument(ctx: AuthContext, envelopeId: string, documentId: string, meta?: RequestMeta) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  if (env.status !== "draft") throw conflict("Documentele se pot elimina doar înainte de trimitere.");
  const doc = getDocuments(env.id).find((d) => d.id === documentId);
  if (!doc) throw notFound("Documentul nu există");
  tx(() => {
    const db = getDb();
    db.delete(schema.fields).where(eq(schema.fields.documentId, doc.id)).run();
    db.delete(schema.documents).where(eq(schema.documents.id, doc.id)).run();
    getDocuments(env.id).forEach((d, i) =>
      db.update(schema.documents).set({ orderIndex: i }).where(eq(schema.documents.id, d.id)).run(),
    );
    appendAudit({
      envelopeId: env.id,
      event: "document.removed",
      detail: doc.fileName,
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
  });
  removeStored(doc.filePath);
  return getOrgEnvelope(ctx.org.id, envelopeId);
}

/* -------------------------------------------------------------- trimitere */

export async function sendEnvelope(ctx: AuthContext, envelopeId: string, meta?: RequestMeta) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  if (env.status !== "draft") throw conflict("Plicul a fost deja trimis.");
  const docs = getDocuments(env.id);
  const signers = getSigners(env.id);
  if (!docs.length) throw invalid("Adaugă cel puțin un document înainte de trimitere.", "no_documents");
  if (!signers.some(isSigningRole)) throw invalid("Adaugă cel puțin un semnatar.", "no_signers");
  signers.forEach((s) => assertSignerContact(s, env.signatureLevel));
  assertPlanFeatures(ctx, {
    signingOrder: env.signingOrder,
    signatureLevel: env.signatureLevel,
    tags: parseTags(env.tags),
    signers,
    documentsCount: docs.length,
    recipientsCount: signers.length,
  });
  assertCanSend(ctx, env);

  const now = new Date();
  tx(() => {
    // Limita lunară e reverificată în tranzacție (două trimiteri simultane).
    assertCanSend(ctx, env);
    const expiresAt = env.expiresAt ? new Date(env.expiresAt.getTime() + (now.getTime() - env.createdAt.getTime())) : null;
    const res = getDb()
      .update(schema.envelopes)
      .set({ status: "sent", sentAt: now, expiresAt, lastReminderAt: null })
      .where(and(eq(schema.envelopes.id, env.id), eq(schema.envelopes.status, "draft")))
      .run();
    if (res.changes === 0) throw conflict("Plicul a fost deja trimis.");
    const recipients = signers.filter(isSigningRole).map((s) => s.name);
    const ccs = signers.filter((s) => !isSigningRole(s)).map((s) => s.name);
    appendAudit({
      envelopeId: env.id,
      event: "envelope.sent",
      detail: `Trimis de ${ctx.user.name} către ${recipients.join(", ")}${ccs.length ? ` · în copie: ${ccs.join(", ")}` : ""} · ${env.signingOrder === "sequential" ? "ordine secvențială" : "semnare în paralel"} · ${env.signatureLevel === "advanced" ? "semnătură avansată (OTP)" : "semnătură simplă"}`,
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
  });
  await notifyCurrentSigners(env.id, meta);
  const sent = getOrgEnvelope(ctx.org.id, envelopeId);
  emitEnvelopeEvent(sent, "envelope.sent");
  return sent;
}

/* --------------------------------------------------------------- anulare */

export async function voidEnvelope(ctx: AuthContext, envelopeId: string, reason: string, meta?: RequestMeta) {
  const why = parseInput(z.string().trim().min(3, "Scrie motivul anulării (minimum 3 caractere).").max(1000), reason ?? "");
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  if (env.status !== "sent") {
    throw conflict(
      env.status === "draft" ? "O ciornă nu se anulează: o poți șterge." : "Doar plicurile în curs de semnare pot fi anulate.",
    );
  }
  const now = new Date();
  tx(() => {
    const res = getDb()
      .update(schema.envelopes)
      .set({ status: "voided", voidReason: why, voidedAt: now })
      .where(and(eq(schema.envelopes.id, env.id), eq(schema.envelopes.status, "sent")))
      .run();
    if (res.changes === 0) throw conflict("Plicul nu mai este în curs de semnare.");
    appendAudit({
      envelopeId: env.id,
      event: "envelope.voided",
      detail: `Anulat de ${ctx.user.name}: ${why}`,
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });
  });
  const voided = getOrgEnvelope(ctx.org.id, envelopeId);
  const sender = getSender(voided);
  for (const s of getSigners(env.id)) {
    if (isSigningRole(s) && s.notifiedAt && s.status !== "signed" && s.status !== "declined") {
      await sendVoided(voided, s, sender, why);
    }
  }
  emitEnvelopeEvent(voided, "envelope.voided", { reason: why });
  return voided;
}

/* --------------------------------------------------------------- ștergere */

export function deleteDraft(ctx: AuthContext, envelopeId: string) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  if (env.status !== "draft") throw conflict("Doar ciornele pot fi șterse. Plicurile trimise rămân pentru audit.");
  const docs = getDocuments(env.id);
  tx(() => {
    const db = getDb();
    for (const s of getSigners(env.id)) deleteSignerRows(s.id);
    db.delete(schema.fields).where(eq(schema.fields.envelopeId, env.id)).run();
    db.delete(schema.attachments).where(eq(schema.attachments.envelopeId, env.id)).run();
    db.delete(schema.documents).where(eq(schema.documents.envelopeId, env.id)).run();
    db.delete(schema.auditEvents).where(eq(schema.auditEvents.envelopeId, env.id)).run();
    db.delete(schema.envelopes).where(eq(schema.envelopes.id, env.id)).run();
  });
  for (const d of docs) removeStored(d.filePath);
  removeEnvelopeDirs(env.id);
  return { id: env.id, deleted: true };
}

/* -------------------------------------------------------------- duplicare */

export function duplicateEnvelope(ctx: AuthContext, envelopeId: string, meta?: RequestMeta) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  const docs = getDocuments(env.id);
  const signers = getSigners(env.id);
  const fields = getFields(env.id);
  assertPlanFeatures(ctx, {
    signingOrder: env.signingOrder,
    signatureLevel: env.signatureLevel,
    tags: parseTags(env.tags),
    signers,
    documentsCount: docs.length,
    recipientsCount: signers.length,
  });
  const newId = id("env");
  const now = new Date();
  try {
    tx(() => {
      const db = getDb();
      const title = `${env.title} (copie)`.slice(0, 200);
      db.insert(schema.envelopes)
        .values({
          id: newId,
          orgId: ctx.org.id,
          userId: ctx.user.id,
          title,
          status: "draft",
          message: env.message,
          signingOrder: env.signingOrder,
          signatureLevel: env.signatureLevel,
          tags: env.tags,
          source: ctx.via === "apikey" ? "api" : "app",
          testMode: ctx.testMode,
          templateId: env.templateId,
          reminderDays: env.reminderDays,
          expiresAt: env.expiresAt
            ? new Date(now.getTime() + (env.expiresAt.getTime() - (env.sentAt ?? env.createdAt).getTime()))
            : null,
          redirectUrl: env.redirectUrl,
          createdAt: now,
        })
        .run();
      const docMap = new Map<string, string>();
      const prepared = docs.map((d) => {
        const newDocId = id("doc");
        docMap.set(d.id, newDocId);
        return { id: newDocId, fileName: d.fileName, buffer: readStored(d.filePath), pageCount: d.pageCount };
      });
      insertDocuments(newId, prepared, 0);
      const signerMap = new Map<string, string>();
      for (const s of signers) {
        const row = insertSigner(
          newId,
          {
            name: s.name,
            email: s.email,
            phone: s.phone,
            role: s.role as "signer" | "cc",
            channel: s.channel as "email",
            otpChannel: s.otpChannel as "sms" | null,
            templateRole: s.templateRole,
            order: s.orderIndex,
          },
          s.orderIndex,
        );
        signerMap.set(s.id, row.id);
      }
      insertFields(
        newId,
        fields.map((f) => ({
          documentId: docMap.get(f.documentId)!,
          signerId: signerMap.get(f.signerId)!,
          type: f.type as FieldType,
          page: f.page,
          x: f.x,
          y: f.y,
          width: f.width,
          height: f.height,
          required: f.required,
          label: f.label ?? undefined,
        })),
      );
      appendAudit({
        envelopeId: newId,
        event: "envelope.created",
        detail: `Creat de ${ctx.user.name} (${ctx.user.email}) ca duplicat al plicului ${env.id}`,
        ipAddress: meta?.ip,
        userAgent: meta?.ua,
      });
    });
  } catch (e) {
    removeEnvelopeDirs(newId);
    throw e;
  }
  return getOrgEnvelope(ctx.org.id, newId);
}

/* ---------------------------------------------------------------- listare */

export const listQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.string().max(200).optional(),
  tag: z.string().trim().max(40).optional(),
  page: z.coerce.number().int().min(1).max(10000).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort: z.enum(["created_desc", "created_asc", "updated_desc"]).optional().default("created_desc"),
});

export type ListQuery = z.input<typeof listQuerySchema>;

function likeEscape(s: string) {
  return `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export function listEnvelopes(ctx: AuthContext, query: ListQuery = {}) {
  const q = parseInput(listQuerySchema, query);
  const db = getDb();
  const e = schema.envelopes;
  const base: SQL[] = [eq(e.orgId, ctx.org.id)];
  if (q.q) {
    const like = likeEscape(q.q);
    const digits = q.q.replace(/[^\d]/g, "");
    const phoneLike = digits.length >= 4 ? likeEscape(digits) : null;
    base.push(sql`(${e.title} LIKE ${like} ESCAPE '\\' OR ${e.id} = ${q.q} OR EXISTS (
      SELECT 1 FROM signers s WHERE s.envelope_id = ${e.id} AND (
        s.name LIKE ${like} ESCAPE '\\' OR s.email LIKE ${like} ESCAPE '\\' OR s.phone LIKE ${like} ESCAPE '\\'
        ${phoneLike ? sql`OR s.phone LIKE ${phoneLike} ESCAPE '\\'` : sql``}
      )))`);
  }
  if (q.tag) base.push(sql`EXISTS (SELECT 1 FROM json_each(${e.tags}) WHERE json_each.value = ${q.tag})`);

  const statuses = (q.status ?? "")
    .split(",")
    .map((s) => s.trim())
    .map((s) => (s === "in_progress" || s === "pending" ? "sent" : s))
    .filter((s): s is (typeof ENVELOPE_STATUSES)[number] => (ENVELOPE_STATUSES as string[]).includes(s));
  const where = statuses.length ? and(...base, inArray(e.status, statuses)) : and(...base);

  const total = Number(db.select({ n: sql<number>`count(*)` }).from(e).where(where).get()?.n ?? 0);
  const order =
    q.sort === "created_asc"
      ? asc(e.createdAt)
      : q.sort === "updated_desc"
        ? desc(sql`coalesce(${e.completedAt}, ${e.voidedAt}, ${e.sentAt}, ${e.createdAt})`)
        : desc(e.createdAt);
  const rows = db
    .select()
    .from(e)
    .where(where)
    .orderBy(order)
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize)
    .all();

  const ids = rows.map((r) => r.id);
  const signers = ids.length
    ? db.select().from(schema.signers).where(inArray(schema.signers.envelopeId, ids)).orderBy(asc(schema.signers.orderIndex)).all()
    : [];
  const docCounts = ids.length
    ? db
        .select({ envelopeId: schema.documents.envelopeId, n: sql<number>`count(*)` })
        .from(schema.documents)
        .where(inArray(schema.documents.envelopeId, ids))
        .groupBy(schema.documents.envelopeId)
        .all()
    : [];
  const users = rows.length
    ? db
        .select({ id: schema.users.id, name: schema.users.name })
        .from(schema.users)
        .where(inArray(schema.users.id, Array.from(new Set(rows.map((r) => r.userId)))))
        .all()
    : [];

  const counts = statusCounts(ctx.org.id, and(...base));
  return {
    data: rows.map((r) => {
      const own = signers.filter((s) => s.envelopeId === r.id);
      const signing = own.filter(isSigningRole);
      return {
        id: r.id,
        title: r.title,
        status: r.status,
        signatureLevel: r.signatureLevel,
        signingOrder: r.signingOrder,
        tags: parseTags(r.tags),
        source: r.source,
        testMode: r.testMode,
        createdAt: r.createdAt.toISOString(),
        sentAt: r.sentAt?.toISOString() ?? null,
        completedAt: r.completedAt?.toISOString() ?? null,
        voidedAt: r.voidedAt?.toISOString() ?? null,
        expiresAt: r.expiresAt?.toISOString() ?? null,
        sender: { id: r.userId, name: users.find((u) => u.id === r.userId)?.name ?? "" },
        documentsCount: Number(docCounts.find((d) => d.envelopeId === r.id)?.n ?? 0),
        progress: { signed: signing.filter((s) => s.status === "signed").length, total: signing.length },
        signers: own.map((s) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          phone: s.phone,
          role: s.role,
          status: s.status,
          orderIndex: s.orderIndex,
        })),
      };
    }),
    pagination: {
      page: q.page,
      pageSize: q.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
    },
    counts,
  };
}

function statusCounts(orgId: string, where?: SQL) {
  const rows = getDb()
    .select({ status: schema.envelopes.status, n: sql<number>`count(*)` })
    .from(schema.envelopes)
    .where(where ?? eq(schema.envelopes.orgId, orgId))
    .groupBy(schema.envelopes.status)
    .all();
  const counts: Record<string, number> = { all: 0 };
  for (const s of ENVELOPE_STATUSES) counts[s] = 0;
  for (const r of rows) {
    counts[r.status] = Number(r.n);
    counts.all += Number(r.n);
  }
  return counts as Record<(typeof ENVELOPE_STATUSES)[number] | "all", number>;
}

/** Cifre pentru dashboard: plicuri pe status + consumul lunii. */
export function envelopeStats(ctx: AuthContext) {
  const db = getDb();
  const counts = statusCounts(ctx.org.id);
  const usage = usageSummary(ctx);
  const since = new Date(usage.periodStart);
  const completedThisMonth = Number(
    db
      .select({ n: sql<number>`count(*)` })
      .from(schema.envelopes)
      .where(
        and(
          eq(schema.envelopes.orgId, ctx.org.id),
          eq(schema.envelopes.status, "completed"),
          sql`${schema.envelopes.completedAt} >= ${since.getTime()}`,
        ),
      )
      .get()?.n ?? 0,
  );
  const avg = db
    .select({ ms: sql<number>`avg(${schema.envelopes.completedAt} - ${schema.envelopes.sentAt})` })
    .from(schema.envelopes)
    .where(and(eq(schema.envelopes.orgId, ctx.org.id), eq(schema.envelopes.status, "completed")))
    .get();
  const awaitingSignatures = Number(
    db
      .select({ n: sql<number>`count(*)` })
      .from(schema.signers)
      .innerJoin(schema.envelopes, eq(schema.envelopes.id, schema.signers.envelopeId))
      .where(
        and(
          eq(schema.envelopes.orgId, ctx.org.id),
          eq(schema.envelopes.status, "sent"),
          eq(schema.signers.role, "signer"),
          sql`${schema.signers.status} NOT IN ('signed', 'declined')`,
        ),
      )
      .get()?.n ?? 0,
  );
  return {
    plan: { id: ctx.plan.id, name: ctx.plan.name },
    counts,
    awaitingSignatures,
    averageCompletionHours: avg?.ms ? Math.round((Number(avg.ms) / 3_600_000) * 10) / 10 : null,
    thisMonth: { ...usage, completed: completedThisMonth },
  };
}

/* ------------------------------------------------------------ detalii etc. */

export function getEnvelopeDetail(ctx: AuthContext, envelopeId: string) {
  return serializeEnvelopeDetail(getOrgEnvelope(ctx.org.id, envelopeId));
}

export function getOriginalDocument(ctx: AuthContext, envelopeId: string, documentId: string) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  const doc = getDocuments(env.id).find((d) => d.id === documentId);
  if (!doc) throw notFound("Documentul nu există");
  return { buffer: readStored(doc.filePath), fileName: doc.fileName, disposition: contentDisposition("inline", doc.fileName) };
}

export function getSealedPdf(ctx: AuthContext, envelopeId: string, meta?: RequestMeta) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  if (env.status !== "completed" || !env.sealedPath) throw conflict("Documentul final nu este încă disponibil.", "not_sealed");
  const buffer = readStored(env.sealedPath);
  appendAudit({
    envelopeId: env.id,
    event: "envelope.downloaded",
    detail: `Descărcat de ${ctx.user.name} (${ctx.via === "apikey" ? "API" : "aplicație"})`,
    ipAddress: meta?.ip,
    userAgent: meta?.ua,
  });
  const fileName = `${slugFileName(env.title)}-semnat.pdf`;
  return { buffer, fileName, sha256: env.sealedHash, disposition: contentDisposition("attachment", fileName) };
}

export function getAttachmentFile(ctx: AuthContext, envelopeId: string, attachmentId: string) {
  const env = getOrgEnvelope(ctx.org.id, envelopeId);
  const att = getAttachments(env.id).find((a) => a.id === attachmentId);
  if (!att) throw notFound("Anexa nu există");
  return {
    buffer: readStored(att.filePath),
    mimeType: att.mimeType,
    disposition: contentDisposition("attachment", att.fileName),
  };
}
