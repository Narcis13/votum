import type { EditorField } from "@/components/editor/types";
import { formatPhone, isEmail, normalizePhone } from "../labels";
import type { Channel, EnvelopeDetail, OtpChannel } from "../types";

/** Starea asistentului de trimitere — funcții pure, folosite și pe server. */

export type DraftDoc = { id: string; fileName: string; pageCount: number; sizeBytes: number; url: string };

export type DraftSigner = {
  /** Cheie stabilă pe client (id-ul de server pentru semnatarii încărcați). */
  key: string;
  serverId: string | null;
  name: string;
  email: string;
  phone: string;
  role: "signer" | "cc";
  channel: Channel;
  otpChannel: OtpChannel | null;
  templateRole: string | null;
  /** Numele salvat când semnatarul e încă un loc gol dintr-un șablon (eticheta rolului). */
  roleLabel: string | null;
};

export type DraftSettings = {
  title: string;
  message: string;
  tags: string[];
  signingOrder: "parallel" | "sequential";
  signatureLevel: "simple" | "advanced";
  reminderDays: number;
  expiresInDays: number | null;
};

export type DraftState = {
  envelopeId: string | null;
  docs: DraftDoc[];
  signers: DraftSigner[];
  fields: EditorField[];
  settings: DraftSettings;
};

export type SaveStatus =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "saving" }
  | { kind: "saved"; at: number }
  | { kind: "error"; message: string; planLimit: boolean };

const DAY = 86_400_000;

let tmp = 0;
export function tempKey(prefix = "tmp") {
  tmp += 1;
  return `${prefix}_${Date.now().toString(36)}${tmp}`;
}

export function docsFromDetail(d: EnvelopeDetail): DraftDoc[] {
  return d.documents.map((doc) => ({
    id: doc.id,
    fileName: doc.fileName,
    pageCount: doc.pageCount,
    sizeBytes: doc.sizeBytes,
    url: doc.url,
  }));
}

export function stateFromDetail(d: EnvelopeDetail): DraftState {
  const signers = [...d.signers].sort((a, b) => a.orderIndex - b.orderIndex);
  const placeholder = (s: (typeof signers)[number]) => Boolean(s.templateRole && !s.email && !s.phone && s.channel === "link");
  return {
    envelopeId: d.id,
    docs: docsFromDetail(d),
    signers: signers.map((s) => ({
      key: s.id,
      serverId: s.id,
      name: placeholder(s) ? "" : s.name,
      email: s.email ?? "",
      phone: s.phone ? formatPhone(s.phone) : "",
      role: s.role,
      // un loc gol din șablon pornește pe email (cel mai des folosit)
      channel: placeholder(s) ? "email" : (s.channel as Channel),
      otpChannel: (s.otpChannel as OtpChannel | null) ?? null,
      templateRole: s.templateRole,
      roleLabel: placeholder(s) ? s.name : null,
    })),
    fields: d.fields.map((f) => ({
      id: f.id,
      documentId: f.documentId,
      partyId: f.signerId,
      type: f.type as EditorField["type"],
      page: f.page,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      required: f.required,
      label: f.label,
    })),
    settings: {
      title: d.title,
      message: d.message ?? "",
      tags: d.tags,
      signingOrder: d.signingOrder as DraftSettings["signingOrder"],
      signatureLevel: d.signatureLevel as DraftSettings["signatureLevel"],
      reminderDays: d.reminderDays ?? 0,
      expiresInDays:
        d.expiresAt && d.createdAt
          ? Math.max(1, Math.round((Date.parse(d.expiresAt) - Date.parse(d.createdAt)) / DAY))
          : null,
    },
  };
}

/** Numele trimis serverului (un loc gol din șablon păstrează eticheta rolului). */
export function savedName(s: DraftSigner) {
  return s.name.trim() || s.roleLabel || "";
}

/** Corpul PATCH pentru semnatari + câmpuri (câmpurile referă semnatarii prin index). */
export function signersPayload(state: DraftState) {
  const sendable = state.signers.filter((s) => savedName(s));
  const signers = sendable.map((s, i) => {
    const phone = normalizePhone(s.phone);
    return {
      ...(s.serverId ? { id: s.serverId } : {}),
      name: savedName(s).slice(0, 120),
      email: s.email.trim() && isEmail(s.email) ? s.email.trim() : null,
      phone: phone && phone !== "invalid" ? phone : null,
      role: s.role,
      channel: s.channel,
      otpChannel: s.role === "cc" ? null : s.otpChannel,
      order: i,
      ...(s.templateRole ? { templateRole: s.templateRole } : {}),
    };
  });
  const index = new Map(sendable.map((s, i) => [s.key, i]));
  const docIds = new Set(state.docs.map((d) => d.id));
  const fields = state.fields
    .filter((f) => index.has(f.partyId) && docIds.has(f.documentId))
    .filter((f) => sendable[index.get(f.partyId)!].role === "signer")
    .map((f) => ({
      documentId: f.documentId,
      signerIndex: index.get(f.partyId)!,
      type: f.type,
      page: f.page,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      required: f.required,
      ...(f.label ? { label: f.label } : {}),
    }));
  return { signers, fields, sentKeys: sendable.map((s) => s.key) };
}

