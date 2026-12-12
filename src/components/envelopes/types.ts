/**
 * Tipurile răspunsurilor API folosite de ecranele de plicuri și șabloane.
 * Importuri doar de tip din modulele de server (șterse la compilare).
 */
import type { EnvelopeDetail as ServerEnvelopeDetail } from "@/lib/envelopes";
import type { listEnvelopes, envelopeStats } from "@/lib/envelopes/lifecycle";
import type { serializeTemplate, listTemplates } from "@/lib/templates";

export type EnvelopeDetail = ServerEnvelopeDetail;
export type EnvelopeSigner = EnvelopeDetail["signers"][number];
export type EnvelopeDocument = EnvelopeDetail["documents"][number];
export type EnvelopeField = EnvelopeDetail["fields"][number];
export type AuditEvent = EnvelopeDetail["audit"][number];

export type EnvelopeList = ReturnType<typeof listEnvelopes>;
export type EnvelopeListItem = EnvelopeList["data"][number];
export type EnvelopeStats = ReturnType<typeof envelopeStats>;

export type TemplateDetail = ReturnType<typeof serializeTemplate>;
export type TemplateList = ReturnType<typeof listTemplates>;
export type TemplateListItem = TemplateList["data"][number];

export type AuditResponse = {
  envelopeId: string;
  chain: { ok: boolean; count: number; brokenAt: number | null };
  events: AuditEvent[];
};

export type OutboxMessage = {
  id: string;
  channel: string;
  kind: string;
  recipient: string;
  subject: string | null;
  body: string | null;
  status: string;
  provider: string | null;
  error: string | null;
  envelopeId: string | null;
  signerId: string | null;
  createdAt: string;
};

export type Channel = "email" | "sms" | "whatsapp" | "link";
export type OtpChannel = "sms" | "whatsapp" | "email";
export type FieldType = "signature" | "initials" | "date" | "name" | "text" | "checkbox" | "stamp" | "attachment";

/** Ce trimite serverul paginilor despre planul efectiv (subset serializabil din `Plan`). */
export type PlanInfo = {
  id: string;
  name: string;
  limits: {
    envelopesPerMonth: number | null;
    signersPerEnvelope: number;
    documentsPerEnvelope: number;
    maxFileMb: number;
    templates: number | null;
  };
  features: {
    signingOrder: boolean;
    smsWhatsapp: boolean;
    advancedSignature: boolean;
    bulkSend: boolean;
    editAfterSend: boolean;
    tags: boolean;
  };
  /** Numele celui mai mic plan care deblochează fiecare funcție (pentru badge-uri). */
  unlocks: Partial<Record<"signingOrder" | "smsWhatsapp" | "advancedSignature" | "editAfterSend" | "tags" | "bulkSend", string>>;
};

/** Configurarea serverului (din /api/account/system). */
export type SystemInfo = {
  channels: { email: boolean; sms: boolean; whatsapp: boolean };
  officeConversion: boolean | null;
};

export type Me = { name: string; email: string; phone: string | null };
