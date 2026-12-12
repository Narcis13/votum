/**
 * Șabloane: documente normalizate la PDF + roluri + câmpuri per rol.
 * „Folosește șablonul” mapează rolurile pe semnatari și apelează createEnvelope.
 */
import fs from "fs";
import path from "path";
import { and, asc, desc, eq, isNotNull, isNull, like, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "./db";
import { id } from "./ids";
import { sha256 } from "./crypto";
import { TEMPLATE_DIR } from "./paths";
import { ApiError, planLimit, type AuthContext } from "./auth";
import { activeTemplates } from "./usage";
import { normalizeToPdf } from "./pdf/convert";
import type { EnvelopeInput } from "./envelopes";

export const FIELD_TYPES = [
  "signature",
  "initials",
  "date",
  "name",
  "text",
  "checkbox",
  "stamp",
  "attachment",
] as const;

export type TemplateRole = { key: string; label: string; order: number };
export type UploadedFile = { fileName: string; buffer: Buffer };

type TemplateRow = typeof schema.templates.$inferSelect;
type TemplateDocRow = typeof schema.templateDocuments.$inferSelect;
type TemplateFieldRow = typeof schema.templateFields.$inferSelect;

/* ------------------------------------------------------------------ scheme */

export const ROLE_KEY_RE = /^[a-z][a-z0-9_]{0,31}$/;

/** Cheie de rol derivată din etichetă: „Client Persoană fizică” → client_persoana_fizica. */
export function slugRoleKey(label: string) {
  const s = label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return /^[a-z]/.test(s) ? s : `rol_${s || "1"}`.slice(0, 32);
}

export const roleInputSchema = z.object({
  key: z
    .string()
    .regex(ROLE_KEY_RE, "Cheia rolului: litere mici, cifre și _, începe cu o literă (max. 32)")
    .optional(),
  label: z.string().trim().min(1, "Eticheta rolului este obligatorie").max(80),
  order: z.number().int().min(0).max(100).optional(),
});

export function normalizeRoles(input: Array<z.infer<typeof roleInputSchema>>): TemplateRole[] {
  if (!input.length) throw new ApiError(400, "Șablonul trebuie să aibă cel puțin un rol");
  const roles = input.map((r, i) => ({
    key: r.key ?? slugRoleKey(r.label),
    label: r.label.trim(),
    order: r.order ?? i + 1,
  }));
  const keys = new Set<string>();
  for (const r of roles) {
    if (keys.has(r.key)) throw new ApiError(400, `Cheia de rol „${r.key}” apare de două ori`);
    keys.add(r.key);
  }
  return roles.sort((a, b) => a.order - b.order);
}

export const templateMetaSchema = z.object({
  name: z.string().trim().min(1, "Numele șablonului este obligatoriu").max(200),
  description: z.string().trim().max(2000).nullish(),
  message: z.string().trim().max(5000).nullish(),
  signingOrder: z.enum(["parallel", "sequential"]).optional(),
  signatureLevel: z.enum(["simple", "advanced"]).optional(),
  roles: z.array(roleInputSchema).min(1, "Șablonul trebuie să aibă cel puțin un rol").max(50),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
});

export const templatePatchSchema = templateMetaSchema
  .partial()
  .extend({ archived: z.boolean().optional() });

export const templateFieldSchema = z.object({
  documentId: z.string().min(1),
  roleKey: z.string().min(1),
  type: z.enum(FIELD_TYPES),
  page: z.number().int().min(1),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().gt(0).max(100),
  height: z.number().gt(0).max(100),
  required: z.boolean().optional(),
  label: z.string().trim().max(120).nullish(),
});

export const templateSendSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  message: z.string().trim().max(5000).optional(),
  signers: z
    .array(
      z.object({
        role: z.string().min(1, "Rolul semnatarului este obligatoriu"),
        name: z.string().trim().min(1, "Numele semnatarului este obligatoriu").max(120),
        email: z.string().trim().toLowerCase().pipe(z.email("Email invalid")).optional(),
        phone: z.string().trim().min(6).max(20).optional(),
        channel: z.enum(["email", "sms", "whatsapp", "link"]).optional(),
        otpChannel: z.enum(["sms", "whatsapp", "email"]).nullish(),
      }),
    )
    .min(1, "Adaugă cel puțin un semnatar"),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  send: z.boolean().optional(),
  reminderDays: z.number().int().min(0).max(30).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
  redirectUrl: z.url().optional(),
});
export type TemplateSendInput = z.infer<typeof templateSendSchema>;

/* ------------------------------------------------------------- încărcare */

export const MAX_UPLOAD_FILES = 10;

/** Fișierele dintr-un formular multipart (câmpurile `files`, `file` sau `documents`). */
export async function filesFromForm(form: FormData): Promise<UploadedFile[]> {
  const entries = [...form.getAll("files"), ...form.getAll("file"), ...form.getAll("documents")];
  const files: UploadedFile[] = [];
  for (const e of entries) {
    if (typeof e === "string") continue;
    files.push({ fileName: e.name || "document.pdf", buffer: Buffer.from(await e.arrayBuffer()) });
  }
  if (files.length > MAX_UPLOAD_FILES) throw new ApiError(400, `Cel mult ${MAX_UPLOAD_FILES} fișiere odată`);
  return files;
}

export const jsonDocumentSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentBase64: z.string().min(1).optional(),
  fileBase64: z.string().min(1).optional(),
});

/** Documente trimise ca JSON: `[{ fileName, contentBase64 }]`. */
export function filesFromJson(docs: Array<z.infer<typeof jsonDocumentSchema>> | undefined): UploadedFile[] {
  if (!docs) return [];
  if (docs.length > MAX_UPLOAD_FILES) throw new ApiError(400, `Cel mult ${MAX_UPLOAD_FILES} fișiere odată`);
  return docs.map((d) => {
    const b64 = (d.contentBase64 ?? d.fileBase64 ?? "").replace(/^data:[^;]+;base64,/, "");
    if (!b64) throw new ApiError(400, `${d.fileName}: conținutul (contentBase64) lipsește`);
    return { fileName: d.fileName, buffer: Buffer.from(b64, "base64") };
  });
}

/** Valoare JSON dintr-un câmp de formular (ex. roles='[{"label":"Client"}]'); tags acceptă și „a, b”. */
export function formJson(form: FormData, key: string): unknown {
  const v = form.get(key);
  if (v === null || typeof v !== "string" || v.trim() === "") return undefined;
  try {
    return JSON.parse(v);
  } catch {
    if (key === "tags") return v.split(",").map((s) => s.trim()).filter(Boolean);
    throw new ApiError(400, `Câmpul „${key}” trebuie să fie JSON valid`);
  }
}

export function formString(form: FormData, key: string): string | undefined {
  const v = form.get(key);
  return typeof v === "string" && v.trim() !== "" ? v : undefined;
}

export const DEFAULT_ROLES = [{ key: "semnatar", label: "Semnatar", order: 1 }];

/* -------------------------------------------------------------- utilitare */

function parseJsonArray<T>(raw: string | null | undefined, fallback: T[] = []): T[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

export function templateFilePath(stored: string) {
  return path.isAbsolute(stored) ? stored : path.join(TEMPLATE_DIR, stored);
}

function loadTemplate(orgId: string, templateId: string) {
  const tpl = getDb()
    .select()
    .from(schema.templates)
    .where(and(eq(schema.templates.id, templateId), eq(schema.templates.orgId, orgId)))
    .get();
  if (!tpl) throw new ApiError(404, "Șablonul nu există");
  return tpl;
}

function loadDocs(templateId: string) {
  return getDb()
    .select()
    .from(schema.templateDocuments)
    .where(eq(schema.templateDocuments.templateId, templateId))
    .orderBy(asc(schema.templateDocuments.orderIndex))
    .all();
}

function loadFields(templateId: string) {
  return getDb()
    .select()
    .from(schema.templateFields)
    .where(eq(schema.templateFields.templateId, templateId))
    .all();
}

export function serializeTemplate(tpl: TemplateRow, docs: TemplateDocRow[], fields: TemplateFieldRow[]) {
  return {
    id: tpl.id,
    name: tpl.name,
    description: tpl.description,
    message: tpl.message,
    signingOrder: tpl.signingOrder as "parallel" | "sequential",
    signatureLevel: tpl.signatureLevel as "simple" | "advanced",
    roles: parseJsonArray<TemplateRole>(tpl.roles),
    tags: parseJsonArray<string>(tpl.tags),
    createdBy: tpl.userId,
    createdAt: tpl.createdAt.toISOString(),
    updatedAt: tpl.updatedAt.toISOString(),
    archivedAt: tpl.archivedAt?.toISOString() ?? null,
    documents: docs.map((d) => ({
      id: d.id,
      fileName: d.fileName,
      orderIndex: d.orderIndex,
      pageCount: d.pageCount,
      sizeBytes: d.sizeBytes,
      hash: d.hash,
      url: `/api/v1/templates/${tpl.id}/documents/${d.id}`,
    })),
    fields: fields.map((f) => ({
      id: f.id,
      documentId: f.documentId,
      roleKey: f.roleKey,
      type: f.type,
      page: f.page,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      required: f.required,
      label: f.label,
    })),
  };
}

function assertTemplateQuota(ctx: AuthContext) {
  const max = ctx.plan.limits.templates;
  if (max !== null && activeTemplates(ctx.org.id) >= max) {
    throw planLimit(
      `Planul ${ctx.plan.name} permite ${max} ${max === 1 ? "șablon" : "șabloane"}. Arhivează unul sau treci la un plan superior.`,
    );
  }
}

function assertPlanOptions(ctx: AuthContext, opts: { signingOrder?: string; signatureLevel?: string }) {
  if (opts.signingOrder === "sequential" && !ctx.plan.features.signingOrder) {
    throw planLimit("Ordinea de semnare este disponibilă începând cu planul Business.");
  }
  if (opts.signatureLevel === "advanced" && !ctx.plan.features.advancedSignature) {
    throw planLimit("Semnătura avansată cu OTP este disponibilă în planul Pro.");
  }
}

/** Normalizează și scrie documentele pe disc. Întoarce rândurile de inserat. */
async function storeDocuments(
  ctx: AuthContext,
  templateId: string,
  files: UploadedFile[],
  startIndex: number,
): Promise<TemplateDocRow[]> {
  const maxBytes = ctx.plan.limits.maxFileMb * 1024 * 1024;
  const dir = path.join(TEMPLATE_DIR, templateId);
  fs.mkdirSync(dir, { recursive: true });
  const rows: TemplateDocRow[] = [];
  for (const [i, f] of files.entries()) {
    if (f.buffer.length > maxBytes) {
      throw planLimit(
        `„${f.fileName}” depășește ${ctx.plan.limits.maxFileMb} MB, limita planului ${ctx.plan.name}.`,
      );
    }
    const pdf = await normalizeToPdf(f.fileName, f.buffer);
    const docId = id("tdoc");
    const rel = path.join(templateId, `${docId}.pdf`);
    fs.writeFileSync(path.join(TEMPLATE_DIR, rel), pdf.buffer);
    rows.push({
      id: docId,
      templateId,
      orderIndex: startIndex + i,
      fileName: pdf.fileName,
      filePath: rel,
      hash: sha256(pdf.buffer),
      pageCount: pdf.pageCount,
      sizeBytes: pdf.buffer.length,
    });
  }
  return rows;
}

function assertDocCount(ctx: AuthContext, count: number) {
  if (count < 1) throw new ApiError(400, "Încarcă cel puțin un document");
  const max = ctx.plan.limits.documentsPerEnvelope;
  if (count > max) {
    throw planLimit(`Planul ${ctx.plan.name} permite cel mult ${max} ${max === 1 ? "document" : "documente"} per șablon.`);
  }
}

/* -------------------------------------------------------------- operații */

export async function createTemplate(
  ctx: AuthContext,
  meta: z.infer<typeof templateMetaSchema>,
  files: UploadedFile[],
) {
  assertTemplateQuota(ctx);
  assertPlanOptions(ctx, meta);
  assertDocCount(ctx, files.length);
  const roles = normalizeRoles(meta.roles);
  if (roles.length > ctx.plan.limits.signersPerEnvelope) {
    throw planLimit(`Planul ${ctx.plan.name} permite cel mult ${ctx.plan.limits.signersPerEnvelope} semnatari.`);
  }
  const templateId = id("tpl");
  let docs: TemplateDocRow[] = [];
  try {
    docs = await storeDocuments(ctx, templateId, files, 0);
    const now = new Date();
    getDb().transaction((tx) => {
      tx.insert(schema.templates)
        .values({
          id: templateId,
          orgId: ctx.org.id,
          userId: ctx.user.id,
          name: meta.name,
          description: meta.description ?? null,
          message: meta.message ?? null,
          signingOrder: meta.signingOrder ?? "parallel",
          signatureLevel: meta.signatureLevel ?? "simple",
          roles: JSON.stringify(roles),
          tags: JSON.stringify(meta.tags ?? []),
          createdAt: now,
          updatedAt: now,
        })
        .run();
      for (const d of docs) tx.insert(schema.templateDocuments).values(d).run();
    });
  } catch (e) {
    fs.rmSync(path.join(TEMPLATE_DIR, templateId), { recursive: true, force: true });
    throw e;
  }
  return getTemplate(ctx, templateId);
}

export function getTemplate(ctx: AuthContext, templateId: string) {
  const tpl = loadTemplate(ctx.org.id, templateId);
  return serializeTemplate(tpl, loadDocs(tpl.id), loadFields(tpl.id));
}

export function listTemplates(
  ctx: AuthContext,
  opts: { q?: string; archived?: boolean; limit?: number; offset?: number } = {},
) {
  const db = getDb();
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const offset = Math.max(opts.offset ?? 0, 0);
  const conds = [
    eq(schema.templates.orgId, ctx.org.id),
    opts.archived ? isNotNull(schema.templates.archivedAt) : isNull(schema.templates.archivedAt),
  ];
  if (opts.q?.trim()) {
    const q = `%${opts.q.trim().replace(/[%_]/g, (m) => `\\${m}`)}%`;
    conds.push(
      or(
        sql`${schema.templates.name} LIKE ${q} ESCAPE '\\'`,
        sql`${schema.templates.description} LIKE ${q} ESCAPE '\\'`,
        like(schema.templates.tags, q),
      )!,
    );
  }
  const where = and(...conds);
  const rows = db
    .select()
    .from(schema.templates)
    .where(where)
    .orderBy(desc(schema.templates.updatedAt))
    .limit(limit)
    .offset(offset)
    .all();
  const total =
    (db.select({ n: sql<number>`count(*)` }).from(schema.templates).where(where).get()?.n as number) ?? 0;
  const data = rows.map((t) => {
    const docs = loadDocs(t.id);
    return {
      id: t.id,
      name: t.name,
      description: t.description,
      signingOrder: t.signingOrder,
      signatureLevel: t.signatureLevel,
      roles: parseJsonArray<TemplateRole>(t.roles),
      tags: parseJsonArray<string>(t.tags),
      documentCount: docs.length,
      pageCount: docs.reduce((s, d) => s + d.pageCount, 0),
      fieldCount: loadFields(t.id).length,
      createdBy: t.userId,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
      archivedAt: t.archivedAt?.toISOString() ?? null,
    };
  });
  return { data, total, limit, offset };
}

export function updateTemplate(ctx: AuthContext, templateId: string, patch: z.infer<typeof templatePatchSchema>) {
  const tpl = loadTemplate(ctx.org.id, templateId);
  assertPlanOptions(ctx, patch);
  const set: Partial<typeof schema.templates.$inferInsert> = { updatedAt: new Date() };
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.description !== undefined) set.description = patch.description ?? null;
  if (patch.message !== undefined) set.message = patch.message ?? null;
  if (patch.signingOrder !== undefined) set.signingOrder = patch.signingOrder;
  if (patch.signatureLevel !== undefined) set.signatureLevel = patch.signatureLevel;
  if (patch.tags !== undefined) set.tags = JSON.stringify(patch.tags);
  let removedRoleKeys: string[] = [];
  if (patch.roles !== undefined) {
    const roles = normalizeRoles(patch.roles);
    if (roles.length > ctx.plan.limits.signersPerEnvelope) {
      throw planLimit(`Planul ${ctx.plan.name} permite cel mult ${ctx.plan.limits.signersPerEnvelope} semnatari.`);
    }
    const newKeys = new Set(roles.map((r) => r.key));
    removedRoleKeys = parseJsonArray<TemplateRole>(tpl.roles)
      .map((r) => r.key)
      .filter((k) => !newKeys.has(k));
    set.roles = JSON.stringify(roles);
  }
  if (patch.archived !== undefined) {
    if (patch.archived) set.archivedAt = tpl.archivedAt ?? new Date();
    else if (tpl.archivedAt) {
      assertTemplateQuota(ctx);
      set.archivedAt = null;
    }
  }
  getDb().transaction((tx) => {
    tx.update(schema.templates).set(set).where(eq(schema.templates.id, tpl.id)).run();
    for (const key of removedRoleKeys) {
      tx.delete(schema.templateFields)
        .where(and(eq(schema.templateFields.templateId, tpl.id), eq(schema.templateFields.roleKey, key)))
        .run();
    }
  });
  return getTemplate(ctx, tpl.id);
}

export async function addTemplateDocuments(ctx: AuthContext, templateId: string, files: UploadedFile[]) {
  const tpl = loadTemplate(ctx.org.id, templateId);
  const existing = loadDocs(tpl.id);
  if (!files.length) throw new ApiError(400, "Încarcă cel puțin un document");
  assertDocCount(ctx, existing.length + files.length);
  const startIndex = existing.reduce((m, d) => Math.max(m, d.orderIndex + 1), 0);
  const docs = await storeDocuments(ctx, tpl.id, files, startIndex);
  getDb().transaction((tx) => {
    for (const d of docs) tx.insert(schema.templateDocuments).values(d).run();
    tx.update(schema.templates).set({ updatedAt: new Date() }).where(eq(schema.templates.id, tpl.id)).run();
  });
  return getTemplate(ctx, tpl.id);
}

export function removeTemplateDocument(ctx: AuthContext, templateId: string, docId: string) {
  const tpl = loadTemplate(ctx.org.id, templateId);
  const docs = loadDocs(tpl.id);
  const doc = docs.find((d) => d.id === docId);
  if (!doc) throw new ApiError(404, "Documentul nu există în acest șablon");
  if (docs.length === 1) throw new ApiError(400, "Șablonul trebuie să păstreze cel puțin un document");
  getDb().transaction((tx) => {
    tx.delete(schema.templateFields).where(eq(schema.templateFields.documentId, doc.id)).run();
    tx.delete(schema.templateDocuments).where(eq(schema.templateDocuments.id, doc.id)).run();
    docs
      .filter((d) => d.id !== doc.id)
      .forEach((d, i) => {
        tx.update(schema.templateDocuments).set({ orderIndex: i }).where(eq(schema.templateDocuments.id, d.id)).run();
      });
    tx.update(schema.templates).set({ updatedAt: new Date() }).where(eq(schema.templates.id, tpl.id)).run();
  });
  fs.rmSync(templateFilePath(doc.filePath), { force: true });
  return getTemplate(ctx, tpl.id);
}

export function getTemplateDocumentFile(ctx: AuthContext, templateId: string, docId: string) {
  const tpl = loadTemplate(ctx.org.id, templateId);
  const doc = loadDocs(tpl.id).find((d) => d.id === docId);
  if (!doc) throw new ApiError(404, "Documentul nu există în acest șablon");
  const file = templateFilePath(doc.filePath);
  if (!fs.existsSync(file)) throw new ApiError(404, "Fișierul documentului lipsește de pe disc");
  return { path: file, fileName: doc.fileName, sizeBytes: doc.sizeBytes };
}

/** Înlocuiește toate câmpurile șablonului. */
export function setTemplateFields(
  ctx: AuthContext,
  templateId: string,
  fields: Array<z.infer<typeof templateFieldSchema>>,
) {
  const tpl = loadTemplate(ctx.org.id, templateId);
  const docs = new Map(loadDocs(tpl.id).map((d) => [d.id, d]));
  const roleKeys = new Set(parseJsonArray<TemplateRole>(tpl.roles).map((r) => r.key));
  if (fields.length > 500) throw new ApiError(400, "Prea multe câmpuri (max. 500)");
  fields.forEach((f, i) => {
    const where = `Câmpul ${i + 1}`;
    const doc = docs.get(f.documentId);
    if (!doc) throw new ApiError(400, `${where}: documentul ${f.documentId} nu aparține șablonului`);
    if (!roleKeys.has(f.roleKey)) throw new ApiError(400, `${where}: rolul „${f.roleKey}” nu există în șablon`);
    if (f.page > doc.pageCount) {
      throw new ApiError(400, `${where}: documentul are doar ${doc.pageCount} ${doc.pageCount === 1 ? "pagină" : "pagini"}`);
    }
    if (f.x + f.width > 100.5 || f.y + f.height > 100.5) {
      throw new ApiError(400, `${where}: câmpul iese din pagină`);
    }
  });
  getDb().transaction((tx) => {
    tx.delete(schema.templateFields).where(eq(schema.templateFields.templateId, tpl.id)).run();
    for (const f of fields) {
      tx.insert(schema.templateFields)
        .values({
          id: id("tfld"),
          templateId: tpl.id,
          documentId: f.documentId,
          roleKey: f.roleKey,
          type: f.type,
          page: f.page,
          x: f.x,
          y: f.y,
          width: f.width,
          height: f.height,
          required: f.required ?? f.type !== "checkbox",
          label: f.label ?? null,
        })
        .run();
    }
    tx.update(schema.templates).set({ updatedAt: new Date() }).where(eq(schema.templates.id, tpl.id)).run();
  });
  return getTemplate(ctx, tpl.id);
}

export function duplicateTemplate(ctx: AuthContext, templateId: string) {
  const tpl = loadTemplate(ctx.org.id, templateId);
  assertTemplateQuota(ctx);
  const docs = loadDocs(tpl.id);
  const fields = loadFields(tpl.id);
  const newId = id("tpl");
  const dir = path.join(TEMPLATE_DIR, newId);
  fs.mkdirSync(dir, { recursive: true });
  const docMap = new Map<string, string>();
  const newDocs = docs.map((d) => {
    const docId = id("tdoc");
    docMap.set(d.id, docId);
    const rel = path.join(newId, `${docId}.pdf`);
    fs.copyFileSync(templateFilePath(d.filePath), path.join(TEMPLATE_DIR, rel));
    return { ...d, id: docId, templateId: newId, filePath: rel };
  });
  const now = new Date();
  try {
    getDb().transaction((tx) => {
      tx.insert(schema.templates)
        .values({
          ...tpl,
          id: newId,
          userId: ctx.user.id,
          name: `${tpl.name} (copie)`.slice(0, 200),
          createdAt: now,
          updatedAt: now,
          archivedAt: null,
        })
        .run();
      for (const d of newDocs) tx.insert(schema.templateDocuments).values(d).run();
      for (const f of fields) {
        tx.insert(schema.templateFields)
          .values({ ...f, id: id("tfld"), templateId: newId, documentId: docMap.get(f.documentId)! })
          .run();
      }
    });
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  }
  return getTemplate(ctx, newId);
}

/**
 * Șterge definitiv șablonul. Dacă a fost folosit într-o trimitere în masă îl
 * arhivăm (istoricul trimiterii trebuie să rămână consistent).
 */
export function deleteTemplate(ctx: AuthContext, templateId: string): { deleted: boolean; archived: boolean } {
  const tpl = loadTemplate(ctx.org.id, templateId);
  const db = getDb();
  const usedInBulk = db
    .select({ id: schema.bulkBatches.id })
    .from(schema.bulkBatches)
    .where(eq(schema.bulkBatches.templateId, tpl.id))
    .get();
  if (usedInBulk) {
    db.update(schema.templates)
      .set({ archivedAt: tpl.archivedAt ?? new Date(), updatedAt: new Date() })
      .where(eq(schema.templates.id, tpl.id))
      .run();
    return { deleted: false, archived: true };
  }
  db.transaction((tx) => {
    tx.delete(schema.templateFields).where(eq(schema.templateFields.templateId, tpl.id)).run();
    tx.delete(schema.templateDocuments).where(eq(schema.templateDocuments.templateId, tpl.id)).run();
    tx.delete(schema.templates).where(eq(schema.templates.id, tpl.id)).run();
  });
  fs.rmSync(path.join(TEMPLATE_DIR, tpl.id), { recursive: true, force: true });
  return { deleted: true, archived: false };
}

/* --------------------------------------------------- șablon → plic (mapare) */

export type TemplateBundle = {
  template: TemplateRow;
  docs: TemplateDocRow[];
  fields: TemplateFieldRow[];
};

export function loadTemplateBundle(ctx: AuthContext, templateId: string): TemplateBundle {
  const template = loadTemplate(ctx.org.id, templateId);
  return { template, docs: loadDocs(template.id), fields: loadFields(template.id) };
}

/**
 * Mapare pură: rolurile șablonului → semnatari, câmpurile per rol → câmpuri per
 * semnatar. Fiecare rol trebuie acoperit exact o dată.
 */
export function buildEnvelopeInput(
  bundle: TemplateBundle,
  documents: Array<{ fileName: string; buffer: Buffer }>,
  input: TemplateSendInput,
  opts: { source: "app" | "api" | "bulk"; bulkBatchId?: string },
): EnvelopeInput {
  const { template, docs, fields } = bundle;
  const roles = parseJsonArray<TemplateRole>(template.roles).sort((a, b) => a.order - b.order);
  const byRole = new Map<string, TemplateSendInput["signers"][number]>();
  for (const s of input.signers) {
    if (!roles.some((r) => r.key === s.role)) {
      throw new ApiError(400, `Rolul „${s.role}” nu există în șablon. Roluri: ${roles.map((r) => r.key).join(", ")}`);
    }
    if (byRole.has(s.role)) throw new ApiError(400, `Rolul „${s.role}” are mai mulți semnatari`);
    byRole.set(s.role, s);
  }
  const signers = roles.map((role) => {
    const s = byRole.get(role.key);
    if (!s) throw new ApiError(400, `Lipsește semnatarul pentru rolul „${role.label}” (${role.key})`);
    const channel = s.channel ?? (s.email ? "email" : s.phone ? "sms" : undefined);
    if (!channel) {
      throw new ApiError(400, `${s.name}: completează emailul sau telefonul (sau alege canalul „link”)`);
    }
    if (channel === "email" && !s.email) throw new ApiError(400, `${s.name}: emailul este obligatoriu pentru canalul email`);
    if ((channel === "sms" || channel === "whatsapp") && !s.phone) {
      throw new ApiError(400, `${s.name}: telefonul este obligatoriu pentru canalul ${channel === "sms" ? "SMS" : "WhatsApp"}`);
    }
    return {
      name: s.name,
      email: s.email,
      phone: s.phone,
      role: "signer" as const,
      channel,
      otpChannel: s.otpChannel ?? null,
      order: role.order,
      templateRole: role.key,
    };
  });
  const docIndex = new Map(docs.map((d, i) => [d.id, i]));
  const roleIndex = new Map(roles.map((r, i) => [r.key, i]));
  const envFields = fields
    .filter((f) => docIndex.has(f.documentId) && roleIndex.has(f.roleKey))
    .map((f) => ({
      documentIndex: docIndex.get(f.documentId)!,
      signerIndex: roleIndex.get(f.roleKey)!,
      type: f.type as (typeof FIELD_TYPES)[number],
      page: f.page,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      required: f.required,
      label: f.label ?? undefined,
    }));
  const tags = input.tags ?? parseJsonArray<string>(template.tags);
  return {
    title: input.title ?? template.name,
    message: input.message ?? template.message ?? undefined,
    documents,
    signers,
    fields: envFields,
    signingOrder: template.signingOrder as "parallel" | "sequential",
    signatureLevel: template.signatureLevel as "simple" | "advanced",
    tags: tags.length ? tags : undefined,
    reminderDays: input.reminderDays,
    expiresInDays: input.expiresInDays,
    redirectUrl: input.redirectUrl,
    source: opts.source,
    templateId: template.id,
    bulkBatchId: opts.bulkBatchId,
    send: input.send ?? true,
  };
}

export function readTemplateDocuments(docs: TemplateDocRow[]) {
  return docs.map((d) => ({ fileName: d.fileName, buffer: fs.readFileSync(templateFilePath(d.filePath)) }));
}

/** „Folosește șablonul”: creează (și implicit trimite) un plic. */
export async function sendFromTemplate(
  ctx: AuthContext,
  templateId: string,
  input: TemplateSendInput,
  opts: { source?: "app" | "api" | "bulk"; bulkBatchId?: string; bundle?: TemplateBundle } = {},
) {
  const bundle = opts.bundle ?? loadTemplateBundle(ctx, templateId);
  if (bundle.template.archivedAt) throw new ApiError(400, "Șablonul este arhivat. Dezarhivează-l înainte de folosire.");
  const envInput = buildEnvelopeInput(bundle, readTemplateDocuments(bundle.docs), input, {
    source: opts.source ?? (ctx.via === "apikey" ? "api" : "app"),
    bulkBatchId: opts.bulkBatchId,
  });
  // import dinamic: modulul de semnare nu e încărcat de rutele care nu trimit plicuri
  const { createEnvelope } = await import("./envelopes");
  return createEnvelope(ctx, envInput);
}
