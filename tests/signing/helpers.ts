import zlib from "zlib";
import { eq } from "drizzle-orm";
import { PDFDocument, StandardFonts } from "pdf-lib";
import type { AuthContext } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { id } from "@/lib/ids";
import { getPlan, type PlanId } from "@/lib/plans";
import { getSealIdentity } from "@/lib/pades/keystore";

export function makeOrg(planId: PlanId = "pro", opts: { testMode?: boolean; via?: "session" | "apikey"; name?: string } = {}): AuthContext {
  const db = getDb();
  const now = new Date();
  const userId = id("usr");
  const orgId = id("org");
  const name = opts.name ?? "Ana Pop";
  db.insert(schema.users)
    .values({ id: userId, email: `${userId}@exemplu.ro`, name, passwordHash: "x", createdAt: now })
    .run();
  db.insert(schema.organizations)
    .values({ id: orgId, name: `Firma ${name} SRL`, plan: planId, planStatus: "active", createdAt: now, defaultReminderDays: 3 })
    .run();
  db.insert(schema.memberships).values({ id: id("mem"), orgId, userId, role: "owner", createdAt: now }).run();
  const org = db.select().from(schema.organizations).where(eq(schema.organizations.id, orgId)).get()!;
  return {
    user: { id: userId, email: `${userId}@exemplu.ro`, name },
    org,
    role: "owner",
    plan: getPlan(planId),
    via: opts.via ?? "session",
    testMode: opts.testMode ?? false,
  };
}

export async function makePdf(pages = 1, label = "Contract") {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const page = pdf.addPage([595.28, 841.89]);
    page.drawText(`${label} - pagina ${i + 1}`, { x: 50, y: 780, size: 16, font });
  }
  return Buffer.from(await pdf.save());
}

/** PNG RGBA minimal (fundal transparent, o linie diagonală) — fără dependențe. */
export function makePng(width = 120, height = 40) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const o = y * (width * 4 + 1) + 1 + x * 4;
      const onLine = Math.abs(y - (x * height) / width) < 2;
      raw[o] = 10;
      raw[o + 1] = 30;
      raw[o + 2] = 90;
      raw[o + 3] = onLine ? 255 : 0;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export const pngDataUrl = (w = 120, h = 40) => `data:image/png;base64,${makePng(w, h).toString("base64")}`;

export function trustAnchors() {
  return getSealIdentity().trustAnchorsPem;
}

export function tokenOf(signerId: string) {
  return getDb().select().from(schema.signers).where(eq(schema.signers.id, signerId)).get()!.token;
}

export function messagesFor(envelopeId: string) {
  return getDb().select().from(schema.messages).where(eq(schema.messages.envelopeId, envelopeId)).all();
}

export function envelopeRow(envelopeId: string) {
  return getDb().select().from(schema.envelopes).where(eq(schema.envelopes.id, envelopeId)).get()!;
}

export function auditEvents(envelopeId: string) {
  return getDb().select().from(schema.auditEvents).where(eq(schema.auditEvents.envelopeId, envelopeId)).all();
}

export const META = { ip: "203.0.113.7", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15" };

export function simpleSign(name: string, fields: Record<string, string | boolean> = {}) {
  return {
    signature: { type: "drawn" as const, dataUrl: pngDataUrl(), typedName: name },
    fields,
    consent: true as const,
  };
}
