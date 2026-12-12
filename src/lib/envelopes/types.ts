import { z } from "zod";
import type { schema } from "../db";

export type FieldType = "signature" | "initials" | "date" | "name" | "text" | "checkbox" | "stamp" | "attachment";
export const FIELD_TYPES = ["signature", "initials", "date", "name", "text", "checkbox", "stamp", "attachment"] as const;

export type EnvelopeStatus = "draft" | "sent" | "completed" | "declined" | "voided" | "expired";
export const ENVELOPE_STATUSES: EnvelopeStatus[] = ["draft", "sent", "completed", "declined", "voided", "expired"];
export type SignerStatus = "pending" | "notified" | "viewed" | "signed" | "declined";
export type SignerChannel = "email" | "sms" | "whatsapp" | "link";
export type OtpChannel = "sms" | "whatsapp" | "email";

export type EnvelopeRow = typeof schema.envelopes.$inferSelect;
export type DocumentRow = typeof schema.documents.$inferSelect;
export type SignerRow = typeof schema.signers.$inferSelect;
export type FieldRow = typeof schema.fields.$inferSelect;
export type AttachmentRow = typeof schema.attachments.$inferSelect;

/** Metadatele cererii (pentru audit): IP și User-Agent. */
export type RequestMeta = { ip?: string | null; ua?: string | null };

export type SignerInput = {
  name: string;
  email?: string;
  phone?: string;
  role?: "signer" | "cc";
  channel?: SignerChannel;
  otpChannel?: OtpChannel | null;
  order?: number;
  templateRole?: string;
};

export type FieldInput = {
  documentIndex: number;
  signerIndex: number;
  type: FieldType;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  required?: boolean;
  label?: string;
};

export type EnvelopeInput = {
  title: string;
  message?: string;
  documents: Array<{ fileName: string; buffer: Buffer }>;
  signers: Array<SignerInput>;
  fields?: Array<FieldInput>;
  signingOrder?: "parallel" | "sequential";
  signatureLevel?: "simple" | "advanced";
  tags?: string[];
  reminderDays?: number;
  expiresInDays?: number;
  redirectUrl?: string;
  source?: "app" | "api" | "bulk";
  templateId?: string;
  bulkBatchId?: string;
  send?: boolean;
};

/* ------------------------------------------------------------- validare */

/** Normalizează un număr de telefon la E.164 (implicit România pentru 07…). */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let p = String(raw).trim();
  if (!p) return null;
  p = p.replace(/[\s\-().\/]/g, "");
  if (p.startsWith("00")) p = "+" + p.slice(2);
  if (/^0\d{9}$/.test(p)) p = "+40" + p.slice(1);
  else if (/^40\d{9}$/.test(p)) p = "+" + p;
  if (!/^\+[1-9]\d{7,14}$/.test(p)) return "invalid";
  return p;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : undefined));

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .optional()
  .nullable()
  .transform((v) => (v ? v : undefined))
  .refine((v) => v === undefined || z.email().safeParse(v).success, { message: "adresă de email invalidă" });

export const phoneSchema = z
  .string()
  .max(32)
  .optional()
  .nullable()
  .transform((v) => normalizePhone(v) ?? undefined)
  .refine((v) => v !== "invalid", {
    message: "număr de telefon invalid (folosește formatul internațional, ex. +40722123456)",
  });

export const signerInputSchema = z.object({
  name: z.string().trim().min(1, "numele este obligatoriu").max(120),
  email: emailSchema,
  phone: phoneSchema,
  role: z.enum(["signer", "cc"]).optional().default("signer"),
  channel: z.enum(["email", "sms", "whatsapp", "link"]).optional(),
  otpChannel: z.enum(["sms", "whatsapp", "email"]).nullable().optional(),
  order: z.number().int().min(0).max(1000).optional(),
  templateRole: optionalText(100),
});

const percent = z.number().finite().min(0).max(100);
export const fieldGeometrySchema = {
  type: z.enum(FIELD_TYPES),
  page: z.number().int().min(1).max(10000),
  x: percent,
  y: percent,
  width: z.number().finite().gt(0).max(100),
  height: z.number().finite().gt(0).max(100),
  required: z.boolean().optional(),
  label: optionalText(200),
};

export const fieldInputSchema = z.object({
  documentIndex: z.number().int().min(0),
  signerIndex: z.number().int().min(0),
  ...fieldGeometrySchema,
});

export const fieldByIdSchema = z.object({
  documentId: z.string().min(1).max(64),
  signerId: z.string().min(1).max(64),
  ...fieldGeometrySchema,
});

export const tagsSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(20)
  .transform((tags) => Array.from(new Set(tags)));

export const redirectUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .nullable()
  .transform((v) => (v ? v : undefined))
  .refine((v) => v === undefined || /^https?:\/\/[^\s]+$/i.test(v), { message: "URL invalid (http/https)" });

export const settingsSchema = {
  title: z.string().trim().min(1, "titlul este obligatoriu").max(200),
  message: optionalText(2000),
  signingOrder: z.enum(["parallel", "sequential"]).optional(),
  signatureLevel: z.enum(["simple", "advanced"]).optional(),
  tags: tagsSchema.optional(),
  reminderDays: z.number().int().min(0).max(60).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
  redirectUrl: redirectUrlSchema,
};

export const envelopeInputSchema = z.object({
  ...settingsSchema,
  signers: z.array(signerInputSchema).max(100),
  fields: z.array(fieldInputSchema).max(2000).optional(),
  source: z.enum(["app", "api", "bulk"]).optional(),
  templateId: z.string().max(64).optional(),
  bulkBatchId: z.string().max(64).optional(),
  send: z.boolean().optional(),
});

export type ParsedSigner = z.output<typeof signerInputSchema>;

/** Canalul implicit al invitației: email dacă există, altfel SMS, altfel link. */
export function defaultChannel(s: { email?: string | null; phone?: string | null }): SignerChannel {
  if (s.email) return "email";
  if (s.phone) return "sms";
  return "link";
}
