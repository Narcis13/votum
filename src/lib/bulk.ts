/**
 * Trimitere în masă: un șablon + N rânduri (JSON sau CSV) → N plicuri.
 * Procesare secvențială în fundal; progresul se citește din `bulk_batches`.
 */
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "./db";
import { id } from "./ids";
import { ApiError, parseJson, requireFeature, type AuthContext } from "./auth";
import type { Plan } from "./plans";
import {
  buildEnvelopeInput,
  loadTemplateBundle,
  readTemplateDocuments,
  type TemplateBundle,
  type TemplateRole,
} from "./templates";

export const MAX_BULK_ROWS = 500;

/* -------------------------------------------------------------------- CSV */

/** Detectează delimitatorul din primul rând (în afara ghilimelelor): `;`, `,` sau TAB. */
export function detectDelimiter(text: string): string {
  const counts: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQuotes && text[i + 1] === '"') i++;
      else inQuotes = !inQuotes;
    } else if (!inQuotes && (c === "\n" || c === "\r")) break;
    else if (!inQuotes && c in counts) counts[c]++;
  }
  if (counts[";"] === 0 && counts[","] === 0 && counts["\t"] > 0) return "\t";
  return counts[";"] >= counts[","] && counts[";"] > 0 ? ";" : ",";
}

/**
 * Parser CSV (RFC 4180 + toleranțe): BOM UTF-8, CRLF/LF/CR, câmpuri între
 * ghilimele cu `""` și rânduri noi în interior, delimitator `;` sau `,`.
 * Rândurile complet goale sunt eliminate.
 */
export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = input.replace(/^﻿/, "");
  const delim = delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quotedField = false;
  const pushField = () => {
    row.push(quotedField ? field : field.trim());
    field = "";
    quotedField = false;
  };
  const pushRow = () => {
    pushField();
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
      continue;
    }
    if (c === '"' && field.trim() === "") {
      inQuotes = true;
      quotedField = true;
      field = "";
    } else if (c === delim) pushField();
    else if (c === "\r") {
      if (text[i + 1] === "\n") i++;
      pushRow();
    } else if (c === "\n") pushRow();
    else field += c;
  }
  if (field !== "" || row.length) pushRow();
  return rows;
}

export function normalizeHeader(h: string) {
  return h
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

type SignerAttr = "name" | "email" | "phone" | "channel";
const ATTR_ALIASES: Record<string, SignerAttr> = {
  nume: "name",
  name: "name",
  nume_complet: "name",
  nume_si_prenume: "name",
  email: "email",
  e_mail: "email",
  mail: "email",
  adresa_email: "email",
  adresa_de_email: "email",
  telefon: "phone",
  tel: "phone",
  phone: "phone",
  mobil: "phone",
  numar_telefon: "phone",
  numar_de_telefon: "phone",
  canal: "channel",
  channel: "channel",
};
const ENVELOPE_ALIASES: Record<string, "title" | "message"> = {
  titlu: "title",
  title: "title",
  titlu_document: "title",
  mesaj: "message",
  message: "message",
};

export type BulkSigner = { name: string; email?: string; phone?: string; channel?: string };
export type BulkRowInput = Record<string, BulkSigner | string | undefined> & {
  title?: string;
  message?: string;
};
export type ParsedRow = {
  /** 1 = primul rând de date (după antet). */
  row: number;
  signers: Record<string, BulkSigner>;
  title?: string;
  message?: string;
};
export type RowError = { row: number; error: string };

type ColumnMap = Array<
  | { kind: "signer"; role: string; attr: SignerAttr }
  | { kind: "envelope"; attr: "title" | "message" }
  | { kind: "ignored"; header: string }
>;

/** Mapează antetul CSV pe roluri / atribute. */
export function mapColumns(headers: string[], roles: TemplateRole[]): ColumnMap {
  const keys = [...roles.map((r) => r.key)].sort((a, b) => b.length - a.length);
  const single = roles.length === 1 ? roles[0].key : null;
  return headers.map((raw) => {
    const h = normalizeHeader(raw);
    if (ENVELOPE_ALIASES[h]) return { kind: "envelope" as const, attr: ENVELOPE_ALIASES[h] };
    for (const key of keys) {
      if (h.startsWith(`${key}_`)) {
        const attr = ATTR_ALIASES[h.slice(key.length + 1)];
        if (attr) return { kind: "signer" as const, role: key, attr };
      }
    }
    if (single && ATTR_ALIASES[h]) return { kind: "signer" as const, role: single, attr: ATTR_ALIASES[h] };
    return { kind: "ignored" as const, header: raw };
  });
}

/** CSV → rânduri structurate (fără validare de conținut). */
export function rowsFromCsv(text: string, roles: TemplateRole[]) {
  const table = parseCsv(text);
  if (table.length === 0) throw new ApiError(400, "Fișierul CSV este gol");
  const [header, ...data] = table;
  const map = mapColumns(header, roles);
  const mappedRoles = new Set(map.flatMap((m) => (m.kind === "signer" ? [m.role] : [])));
  const missing = roles.filter((r) => !mappedRoles.has(r.key));
  if (missing.length) {
    const hint =
      roles.length === 1
        ? "Folosește coloanele: nume, email, telefon."
        : `Folosește coloane de forma ${roles.map((r) => `${r.key}_nume`).join(", ")} (plus _email, _telefon).`;
    throw new ApiError(
      400,
      `Antetul CSV nu conține coloane pentru ${missing.map((r) => `„${r.label}”`).join(", ")}. ${hint}`,
    );
  }
  const rows: ParsedRow[] = data.map((cells, i) => {
    const signers: Record<string, BulkSigner> = {};
    const out: ParsedRow = { row: i + 1, signers };
    map.forEach((m, col) => {
      const v = (cells[col] ?? "").trim();
      if (!v) return;
      if (m.kind === "signer") {
        signers[m.role] ??= { name: "" };
        signers[m.role][m.attr] = v;
      } else if (m.kind === "envelope") out[m.attr] = v;
    });
    return out;
  });
  return {
    columns: header,
    ignoredColumns: map.flatMap((m) => (m.kind === "ignored" ? [m.header] : [])),
    rows,
  };
}

/** Rânduri JSON `{ <roleKey>: { name, email?, phone?, channel? }, title?, message? }` → ParsedRow. */
export function rowsFromJson(input: BulkRowInput[]): ParsedRow[] {
  return input.map((r, i) => {
    const signers: Record<string, BulkSigner> = {};
    for (const [k, v] of Object.entries(r)) {
      if (k === "title" || k === "message") continue;
      if (v && typeof v === "object") signers[k] = v as BulkSigner;
    }
    return {
      row: i + 1,
      signers,
      title: typeof r.title === "string" ? r.title : undefined,
      message: typeof r.message === "string" ? r.message : undefined,
    };
  });
}

/* ---------------------------------------------------------------- validare */

export { normalizePhone } from "./auth";
import { normalizePhone } from "./auth";

const CHANNEL_ALIASES: Record<string, "email" | "sms" | "whatsapp" | "link"> = {
  email: "email",
  "e-mail": "email",
  mail: "email",
  sms: "sms",
  whatsapp: "whatsapp",
  wa: "whatsapp",
  link: "link",
};

const emailCheck = z.email();

export type CleanSigner = {
  role: string;
  name: string;
  email?: string;
  phone?: string;
  channel: "email" | "sms" | "whatsapp" | "link";
};

/** Validează un rând; întoarce semnatarii curați sau o listă de erori. */
export function validateRow(
  row: ParsedRow,
  roles: TemplateRole[],
  plan: Plan,
): { signers: CleanSigner[]; errors: string[] } {
  const errors: string[] = [];
  const signers: CleanSigner[] = [];
  for (const key of Object.keys(row.signers)) {
    if (!roles.some((r) => r.key === key)) errors.push(`rol necunoscut „${key}”`);
  }
  for (const role of roles) {
    const s = row.signers[role.key];
    const label = roles.length > 1 ? `${role.label}: ` : "";
    if (!s || !s.name?.trim()) {
      errors.push(`${label}numele lipsește`);
      continue;
    }
    const email = s.email?.trim().toLowerCase() || undefined;
    if (email && !emailCheck.safeParse(email).success) errors.push(`${label}email invalid (${email})`);
    let phone: string | undefined;
    if (s.phone?.trim()) {
      phone = normalizePhone(s.phone) ?? undefined;
      if (!phone) errors.push(`${label}telefon invalid (${s.phone})`);
    }
    let channel: CleanSigner["channel"] | undefined;
    if (s.channel?.trim()) {
      channel = CHANNEL_ALIASES[s.channel.trim().toLowerCase()];
      if (!channel) errors.push(`${label}canal necunoscut (${s.channel}); folosește email, sms, whatsapp sau link`);
    }
    channel ??= email ? "email" : s.phone?.trim() ? "sms" : undefined;
    if (!channel) errors.push(`${label}completează emailul sau telefonul`);
    else if (channel === "email" && !email) errors.push(`${label}emailul este obligatoriu pentru canalul email`);
    else if ((channel === "sms" || channel === "whatsapp") && !s.phone?.trim()) {
      errors.push(`${label}telefonul este obligatoriu pentru canalul ${channel === "sms" ? "SMS" : "WhatsApp"}`);
    } else if ((channel === "sms" || channel === "whatsapp") && !plan.features.smsWhatsapp) {
      errors.push(`${label}trimiterea prin SMS/WhatsApp nu este inclusă în planul ${plan.name}`);
    }
    if (channel) signers.push({ role: role.key, name: s.name.trim(), email, phone, channel });
  }
  return { signers, errors };
}

export type PreviewResult = {
  total: number;
  valid: number;
  invalid: number;
  columns?: string[];
  ignoredColumns?: string[];
  rows: Array<{
    row: number;
    title?: string;
    signers: CleanSigner[];
    errors: string[];
  }>;
};

export const bulkJsonSchema = z.object({
  templateId: z.string().min(1, "templateId este obligatoriu"),
  name: z.string().trim().min(1, "Numele trimiterii este obligatoriu").max(200).optional(),
  rows: z.array(z.record(z.string(), z.any())).optional(),
  csv: z.string().optional(),
});

function parseInput(bundle: TemplateBundle, input: { rows?: BulkRowInput[]; csv?: string }) {
  const roles = rolesOf(bundle);
  if (input.csv !== undefined) return rowsFromCsv(input.csv, roles);
  if (input.rows) return { rows: rowsFromJson(input.rows), columns: undefined, ignoredColumns: undefined };
  throw new ApiError(400, "Trimite rândurile (`rows`) sau un fișier CSV");
}

function rolesOf(bundle: TemplateBundle): TemplateRole[] {
  try {
    return (JSON.parse(bundle.template.roles) as TemplateRole[]).sort((a, b) => a.order - b.order);
  } catch {
    return [];
  }
}

/** Validare fără trimitere: rânduri parsate + erori per rând. */
export function previewBulk(
  ctx: AuthContext,
  templateId: string,
  input: { rows?: BulkRowInput[]; csv?: string },
): PreviewResult {
  requireFeature(ctx, "bulkSend");
  const bundle = loadTemplateBundle(ctx, templateId);
  const parsed = parseInput(bundle, input);
  if (parsed.rows.length === 0) throw new ApiError(400, "Nu există niciun rând de trimis");
  if (parsed.rows.length > MAX_BULK_ROWS) {
    throw new ApiError(400, `Cel mult ${MAX_BULK_ROWS} rânduri per trimitere (ai ${parsed.rows.length})`);
  }
  const roles = rolesOf(bundle);
  const rows = parsed.rows.map((r) => {
    const v = validateRow(r, roles, ctx.plan);
    return { row: r.row, title: r.title, signers: v.signers, errors: v.errors };
  });
  const valid = rows.filter((r) => r.errors.length === 0).length;
  return {
    total: rows.length,
    valid,
    invalid: rows.length - valid,
    columns: parsed.columns,
    ignoredColumns: parsed.ignoredColumns,
    rows,
  };
}

/* --------------------------------------------------------------- procesare */

type BatchRow = typeof schema.bulkBatches.$inferSelect;

export function serializeBatch(b: BatchRow, templateName?: string | null) {
  let errors: RowError[] = [];
  try {
    errors = JSON.parse(b.errors);
  } catch {}
  return {
    id: b.id,
    name: b.name,
    templateId: b.templateId,
    templateName: templateName ?? null,
    status: b.status as "processing" | "done",
    total: b.total,
    created: b.created,
    failed: b.failed,
    processed: b.created + b.failed,
    errors,
    createdBy: b.userId,
    createdAt: b.createdAt.toISOString(),
  };
}

function rowTitle(templateName: string, row: ParsedRow, signers: CleanSigner[]) {
  if (row.title) return row.title.slice(0, 200);
  return `${templateName} — ${signers.map((s) => s.name).join(", ")}`.slice(0, 200);
}

/**
 * Procesează rândurile secvențial. Rândurile invalide sunt sărite (eroare
 * înregistrată); la depășirea limitei planului se opresc toate rândurile rămase.
 */
export async function processBatch(
  ctx: AuthContext,
  batchId: string,
  bundle: TemplateBundle,
  rows: ParsedRow[],
) {
  const db = getDb();
  const roles = rolesOf(bundle);
  const documents = readTemplateDocuments(bundle.docs);
  let created = 0;
  let failed = 0;
  const errors: RowError[] = [];
  const save = (status: "processing" | "done") =>
    db.update(schema.bulkBatches)
      .set({ created, failed, errors: JSON.stringify(errors), status })
      .where(eq(schema.bulkBatches.id, batchId))
      .run();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const v = validateRow(row, roles, ctx.plan);
    if (v.errors.length) {
      failed++;
      errors.push({ row: row.row, error: v.errors.join("; ") });
      save("processing");
      continue;
    }
    try {
      const input = buildEnvelopeInput(
        bundle,
        documents,
        {
          title: rowTitle(bundle.template.name, row, v.signers),
          message: row.message,
          signers: v.signers.map((s) => ({
            role: s.role,
            name: s.name,
            email: s.email,
            phone: s.phone,
            channel: s.channel,
          })),
          send: true,
        },
        { source: "bulk", bulkBatchId: batchId },
      );
      const { createEnvelope } = await import("./envelopes");
      await createEnvelope(ctx, input);
      created++;
    } catch (e) {
      failed++;
      const message = e instanceof Error ? e.message : String(e);
      errors.push({ row: row.row, error: message });
      const isPlanLimit =
        (e as { name?: string })?.name === "PlanLimitError" ||
        (e as { constructor?: { name?: string } })?.constructor?.name === "PlanLimitError" ||
        (e as { code?: string })?.code === "plan_limit";
      if (isPlanLimit) {
        for (const rest of rows.slice(i + 1)) {
          failed++;
          errors.push({ row: rest.row, error: `Neprocesat: ${message}` });
        }
        break;
      }
    }
    save("processing");
  }
  save("done");
}

/** Creează lotul și pornește procesarea în fundal. Întoarce imediat lotul. */
export function startBulk(
  ctx: AuthContext,
  input: { templateId: string; name?: string; rows?: BulkRowInput[]; csv?: string },
  opts: { wait?: boolean } = {},
) {
  requireFeature(ctx, "bulkSend");
  const bundle = loadTemplateBundle(ctx, input.templateId);
  if (bundle.template.archivedAt) throw new ApiError(400, "Șablonul este arhivat");
  const parsed = parseInput(bundle, input);
  if (parsed.rows.length === 0) throw new ApiError(400, "Nu există niciun rând de trimis");
  if (parsed.rows.length > MAX_BULK_ROWS) {
    throw new ApiError(400, `Cel mult ${MAX_BULK_ROWS} rânduri per trimitere (ai ${parsed.rows.length})`);
  }
  const batchId = id("blk");
  const now = new Date();
  getDb()
    .insert(schema.bulkBatches)
    .values({
      id: batchId,
      orgId: ctx.org.id,
      userId: ctx.user.id,
      templateId: bundle.template.id,
      name: input.name?.trim() || `${bundle.template.name} · ${now.toLocaleDateString("ro-RO")}`,
      total: parsed.rows.length,
      created: 0,
      failed: 0,
      errors: "[]",
      status: "processing",
      createdAt: now,
    })
    .run();
  const job = processBatch(ctx, batchId, bundle, parsed.rows).catch((e) => {
    console.error("[bulk] lot eșuat", batchId, e);
    getDb()
      .update(schema.bulkBatches)
      .set({ status: "done" })
      .where(eq(schema.bulkBatches.id, batchId))
      .run();
  });
  return { batch: getBatch(ctx, batchId), job: opts.wait ? job : undefined };
}

export function listBatches(ctx: AuthContext, opts: { limit?: number; offset?: number } = {}) {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  return getDb()
    .select({ b: schema.bulkBatches, templateName: schema.templates.name })
    .from(schema.bulkBatches)
    .leftJoin(schema.templates, eq(schema.templates.id, schema.bulkBatches.templateId))
    .where(eq(schema.bulkBatches.orgId, ctx.org.id))
    .orderBy(desc(schema.bulkBatches.createdAt))
    .limit(limit)
    .offset(Math.max(opts.offset ?? 0, 0))
    .all()
    .map((r) => serializeBatch(r.b, r.templateName));
}

export function getBatch(ctx: AuthContext, batchId: string) {
  const db = getDb();
  const r = db
    .select({ b: schema.bulkBatches, templateName: schema.templates.name })
    .from(schema.bulkBatches)
    .leftJoin(schema.templates, eq(schema.templates.id, schema.bulkBatches.templateId))
    .where(and(eq(schema.bulkBatches.id, batchId), eq(schema.bulkBatches.orgId, ctx.org.id)))
    .get();
  if (!r) throw new ApiError(404, "Trimiterea în masă nu există");
  const envelopes = db
    .select({
      id: schema.envelopes.id,
      title: schema.envelopes.title,
      status: schema.envelopes.status,
      createdAt: schema.envelopes.createdAt,
    })
    .from(schema.envelopes)
    .where(and(eq(schema.envelopes.bulkBatchId, batchId), eq(schema.envelopes.orgId, ctx.org.id)))
    .all()
    .map((e) => ({ ...e, createdAt: e.createdAt.toISOString() }));
  return { ...serializeBatch(r.b, r.templateName), envelopes };
}

/** Citește { templateId, name?, rows? | csv? } din JSON sau multipart (file = CSV). */
export async function readBulkRequest(req: Request) {
  const type = req.headers.get("content-type") || "";
  if (type.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file") ?? form.get("csv");
    let csv: string | undefined;
    if (file && typeof file !== "string") {
      if (file.size > 2 * 1024 * 1024) throw new ApiError(400, "Fișierul CSV depășește 2 MB");
      csv = Buffer.from(await file.arrayBuffer()).toString("utf8");
    } else if (typeof file === "string" && file.trim()) csv = file;
    const rowsRaw = form.get("rows");
    return bulkJsonSchema.parse({
      templateId: form.get("templateId") ?? undefined,
      name: form.get("name") || undefined,
      csv,
      rows: typeof rowsRaw === "string" && rowsRaw.trim() ? JSON.parse(rowsRaw) : undefined,
    });
  }
  return parseJson(req, bulkJsonSchema);
}


/* --------------------------------------------------------------- exemplu CSV */

function csvCell(v: string) {
  return /[";,\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** CSV exemplu (delimitator `;`, cu BOM pentru Excel) pentru un șablon. */
export function csvSample(roles: TemplateRole[]) {
  const sorted = [...roles].sort((a, b) => a.order - b.order);
  const single = sorted.length === 1;
  const header = sorted.flatMap((r) =>
    single ? ["nume", "email", "telefon"] : [`${r.key}_nume`, `${r.key}_email`, `${r.key}_telefon`],
  );
  const examples = [
    ["Andrei Popescu", "andrei.popescu@exemplu.ro", "0722123456"],
    ["Maria Ionescu", "maria.ionescu@exemplu.ro", ""],
    ["Ioana Dumitru", "", "+40733111222"],
  ];
  const lines = [header.join(";")];
  for (let i = 0; i < 2; i++) {
    lines.push(
      sorted
        .flatMap((_, ri) => examples[(i + ri) % examples.length])
        .map(csvCell)
        .join(";"),
    );
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}
