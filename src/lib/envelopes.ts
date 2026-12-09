import fs from "fs";
import path from "path";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { getDb, schema } from "./db";
import { sha256 } from "./crypto";
import { id, signToken } from "./ids";
import { appendAudit } from "./audit";
import { sealDocument } from "./pdf/seal";
import type { Evidence } from "./verify/verify-pdf";

const MAX_PDF_BYTES = 20 * 1024 * 1024;

/** Respinge din start fișierele pe care nu le-am putea sigila mai târziu. */
export async function assertSignablePdf(buffer: Buffer) {
  if (buffer.length === 0) throw new Error("Fișier gol");
  if (buffer.length > MAX_PDF_BYTES) throw new Error("PDF prea mare (max 20 MB)");
  if (!buffer.subarray(0, 1024).toString("latin1").includes("%PDF-")) {
    throw new Error("Fișierul nu este PDF");
  }
  try {
    await PDFDocument.load(buffer);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    throw new Error(
      /encrypt/i.test(msg)
        ? "PDF-ul este criptat / protejat cu parolă"
        : "PDF invalid sau corupt",
    );
  }
}

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");
const SEALED_DIR = path.join(process.cwd(), "data", "sealed");

function baseUrl() {
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}

export async function createEnvelope(params: {
  userId: string;
  title: string;
  fileName: string;
  fileBuffer: Buffer;
  message?: string;
  signers: Array<{ name: string; email: string }>;
  fields?: Array<{
    signerEmail: string;
    type: string;
    page: number;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
  send?: boolean;
}) {
  await assertSignablePdf(params.fileBuffer);
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const envelopeId = id("env");
  const storageName = `${envelopeId}.pdf`;
  const filePath = path.join(UPLOAD_DIR, storageName);
  fs.writeFileSync(filePath, params.fileBuffer);
  const documentHash = sha256(params.fileBuffer);
  const now = new Date();
  const db = getDb();

  db.insert(schema.envelopes)
    .values({
      id: envelopeId,
      userId: params.userId,
      title: params.title,
      status: params.send ? "sent" : "draft",
      fileName: params.fileName,
      filePath,
      documentHash,
      message: params.message ?? null,
      createdAt: now,
    })
    .run();

  const createdSigners = [];
  for (let i = 0; i < params.signers.length; i++) {
    const s = params.signers[i];
    const token = signToken();
    const signerId = id("sgn");
    const signUrl = `${baseUrl()}/sign/${token}`;
    db.insert(schema.signers)
      .values({
        id: signerId,
        envelopeId,
        name: s.name,
        email: s.email.toLowerCase(),
        orderIndex: i,
        status: "pending",
        token,
        signUrl,
      })
      .run();
    createdSigners.push({
      id: signerId,
      name: s.name,
      email: s.email.toLowerCase(),
      token,
      signUrl,
    });
  }

  if (params.fields?.length) {
    for (const f of params.fields) {
      const signer = createdSigners.find(
        (s) => s.email === f.signerEmail.toLowerCase(),
      );
      if (!signer) continue;
      db.insert(schema.fields)
        .values({
          id: id("fld"),
          envelopeId,
          signerId: signer.id,
          type: f.type,
          page: f.page,
          x: f.x,
          y: f.y,
          width: f.width,
          height: f.height,
          required: true,
        })
        .run();
    }
  } else if (createdSigners.length) {
    db.insert(schema.fields)
      .values({
        id: id("fld"),
        envelopeId,
        signerId: createdSigners[0].id,
        type: "signature",
        page: 1,
        x: 12,
        y: 78,
        width: 28,
        height: 8,
        required: true,
      })
      .run();
  }

  appendAudit({
    envelopeId,
    event: "envelope.created",
    detail: `Document încărcat: ${params.fileName}`,
  });

  if (params.send) {
    appendAudit({
      envelopeId,
      event: "envelope.sent",
      detail: `Trimis către ${createdSigners.map((s) => s.email).join(", ")}`,
    });
  }

  return { envelopeId, signers: createdSigners, documentHash };
}

export function listEnvelopes(userId: string) {
  const db = getDb();
  return db
    .select()
    .from(schema.envelopes)
    .where(eq(schema.envelopes.userId, userId))
    .orderBy(desc(schema.envelopes.createdAt))
    .all();
}

export function getEnvelopeForUser(userId: string, envelopeId: string) {
  const db = getDb();
  const envelope = db
    .select()
    .from(schema.envelopes)
    .where(
      and(
        eq(schema.envelopes.id, envelopeId),
        eq(schema.envelopes.userId, userId),
      ),
    )
    .get();
  if (!envelope) return null;
  const signers = db
    .select()
    .from(schema.signers)
    .where(eq(schema.signers.envelopeId, envelopeId))
    .all();
  const fields = db
    .select()
    .from(schema.fields)
    .where(eq(schema.fields.envelopeId, envelopeId))
    .all();
  const audit = db
    .select()
    .from(schema.auditEvents)
    .where(eq(schema.auditEvents.envelopeId, envelopeId))
    .orderBy(desc(sql`rowid`))
    .all();
  return { envelope, signers, fields, audit };
}

export function getSigningSession(token: string) {
  const db = getDb();
  const signer = db
    .select()
    .from(schema.signers)
    .where(eq(schema.signers.token, token))
    .get();
  if (!signer) return null;
  const envelope = db
    .select()
    .from(schema.envelopes)
    .where(eq(schema.envelopes.id, signer.envelopeId))
    .get();
  if (!envelope) return null;
  const fields = db
    .select()
    .from(schema.fields)
    .where(
      and(
        eq(schema.fields.envelopeId, envelope.id),
        eq(schema.fields.signerId, signer.id),
      ),
    )
    .all();
  return { signer, envelope, fields };
}

export function markViewed(
  token: string,
  meta: { ip?: string; ua?: string },
) {
  const session = getSigningSession(token);
  if (!session) return null;
  if (session.signer.status === "pending") {
    const db = getDb();
    db.update(schema.signers)
      .set({ status: "viewed" })
      .where(eq(schema.signers.id, session.signer.id))
      .run();
    appendAudit({
      envelopeId: session.envelope.id,
      signerId: session.signer.id,
      event: "signer.viewed",
      detail: `${session.signer.name} a deschis documentul`,
      ipAddress: meta.ip,
      userAgent: meta.ua,
    });
  }
  return getSigningSession(token);
}

export async function applySignature(params: {
  token: string;
  typedName: string;
  signaturePng?: string | null;
  consent: boolean;
  ip?: string;
  ua?: string;
}) {
  if (!params.consent) throw new Error("Consimțământul este obligatoriu");
  const session = getSigningSession(params.token);
  if (!session) throw new Error("Link invalid");
  if (session.signer.status === "signed") throw new Error("Deja semnat");
  if (session.envelope.status === "voided") throw new Error("Anulat");
  if (session.envelope.status === "completed") throw new Error("Finalizat");

  const db = getDb();
  const consentText =
    "Confirm că am citit documentul și îl semnez electronic cu semnătură electronică simplă, conform eIDAS și Legii 214/2024.";
  const signatureData = JSON.stringify({
    type: params.signaturePng ? "drawn" : "typed",
    value: params.signaturePng ?? null,
    typedName: params.typedName,
  });

  db.update(schema.signers)
    .set({
      status: "signed",
      signedAt: new Date(),
      signatureData,
      ipAddress: params.ip ?? null,
      userAgent: params.ua ?? null,
      consentText,
    })
    .where(eq(schema.signers.id, session.signer.id))
    .run();

  const fields = db
    .select()
    .from(schema.fields)
    .where(
      and(
        eq(schema.fields.envelopeId, session.envelope.id),
        eq(schema.fields.signerId, session.signer.id),
      ),
    )
    .all();

  for (const field of fields) {
    let value = params.typedName;
    if (field.type === "date") {
      value = new Date().toLocaleDateString("ro-RO");
    }
    db.update(schema.fields)
      .set({ value })
      .where(eq(schema.fields.id, field.id))
      .run();
  }

  appendAudit({
    envelopeId: session.envelope.id,
    signerId: session.signer.id,
    event: "signer.signed",
    detail: `${session.signer.name} a semnat (${params.signaturePng ? "desen" : "text"})`,
    ipAddress: params.ip,
    userAgent: params.ua,
  });

  const allSigners = db
    .select()
    .from(schema.signers)
    .where(eq(schema.signers.envelopeId, session.envelope.id))
    .all();
  const allDone = allSigners.every(
    (s) => s.id === session.signer.id || s.status === "signed",
  );

  if (allDone) {
    await finalizeEnvelope(session.envelope.id);
  }

  return { completed: allDone, envelopeId: session.envelope.id };
}

const finalizing = new Set<string>();

async function finalizeEnvelope(envelopeId: string) {
  // Două semnături finale simultane nu trebuie să sigileze de două ori.
  if (finalizing.has(envelopeId)) return;
  finalizing.add(envelopeId);
  try {
    await sealEnvelope(envelopeId);
  } finally {
    finalizing.delete(envelopeId);
  }
}

async function sealEnvelope(envelopeId: string) {
  const db = getDb();
  const envelope = db
    .select()
    .from(schema.envelopes)
    .where(eq(schema.envelopes.id, envelopeId))
    .get();
  if (!envelope || envelope.status === "completed") return;

  const signers = db
    .select()
    .from(schema.signers)
    .where(eq(schema.signers.envelopeId, envelopeId))
    .all();
  const fields = db
    .select()
    .from(schema.fields)
    .where(eq(schema.fields.envelopeId, envelopeId))
    .all();
  const audit = db
    .select()
    .from(schema.auditEvents)
    .where(eq(schema.auditEvents.envelopeId, envelopeId))
    .orderBy(asc(sql`rowid`))
    .all();

  const sealedAt = new Date();
  const evidence: Evidence = {
    format: "votum-evidence/1",
    envelopeId,
    title: envelope.title,
    fileName: envelope.fileName,
    documentHash: envelope.documentHash,
    sealedAt: sealedAt.toISOString(),
    signers: signers.map((s) => {
      let method: string | null = null;
      try {
        method = s.signatureData ? JSON.parse(s.signatureData).type : null;
      } catch {}
      return {
        id: s.id,
        name: s.name,
        email: s.email,
        signedAt: s.signedAt?.toISOString() ?? null,
        method,
        ip: s.ipAddress,
        userAgent: s.userAgent,
        consentText: s.consentText,
      };
    }),
    audit: audit.map((a) => ({
      event: a.event,
      detail: a.detail,
      signerId: a.signerId,
      ip: a.ipAddress,
      at: a.createdAt.toISOString(),
      hash: a.hash,
      prevHash: a.prevHash,
    })),
  };

  const sealFields = fields.map((f) => {
    const signer = signers.find((s) => s.id === f.signerId);
    let signaturePng: string | null = null;
    let typedName: string | null = null;
    if (signer?.signatureData) {
      try {
        const parsed = JSON.parse(signer.signatureData);
        signaturePng = parsed.value;
        typedName = parsed.typedName;
      } catch {
        typedName = signer.name;
      }
    }
    return {
      page: f.page,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      type: f.type,
      value: f.value,
      signaturePng,
      typedName,
    };
  });

  fs.mkdirSync(SEALED_DIR, { recursive: true });
  const sealedPath = path.join(SEALED_DIR, `${envelopeId}.pdf`);
  const { sealedHash } = await sealDocument({
    sourcePath: envelope.filePath,
    outputPath: sealedPath,
    title: envelope.title,
    envelopeId,
    documentHash: envelope.documentHash,
    signers: signers.map((s) => ({
      name: s.name,
      email: s.email,
      signedAt: s.signedAt?.toISOString() ?? new Date().toISOString(),
      ip: s.ipAddress,
    })),
    fields: sealFields,
    evidence,
    sealedAt,
    auditLines: audit.map((a) => ({
        at: a.createdAt.toISOString(),
        event: a.event,
        detail: a.detail,
      })),
  });

  db.update(schema.envelopes)
    .set({
      status: "completed",
      sealedPath,
      sealedHash,
      completedAt: new Date(),
    })
    .where(eq(schema.envelopes.id, envelopeId))
    .run();

  appendAudit({
    envelopeId,
    event: "envelope.completed",
    detail: `Document sigilat · hash ${sealedHash.slice(0, 16)}…`,
  });
}

export function sendEnvelope(userId: string, envelopeId: string) {
  const data = getEnvelopeForUser(userId, envelopeId);
  if (!data) throw new Error("Not found");
  const db = getDb();
  db.update(schema.envelopes)
    .set({ status: "sent" })
    .where(eq(schema.envelopes.id, envelopeId))
    .run();
  appendAudit({
    envelopeId,
    event: "envelope.sent",
    detail: `Trimis către ${data.signers.map((s) => s.email).join(", ")}`,
  });
  return data.signers.map((s) => ({
    id: s.id,
    email: s.email,
    name: s.name,
    signUrl: s.signUrl,
  }));
}
