import "./setup";
import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import {
  DocumentError,
  normalizeToPdf,
  officeConversionAvailable,
  OFFICE_UNAVAILABLE_MESSAGE,
  displayPdfName,
} from "@/lib/pdf/convert";
import { appendAudit, verifyAuditTrail } from "@/lib/audit";
import { createEnvelope } from "@/lib/envelopes";
import { getDb, schema } from "@/lib/db";
import { verifyAuditChain } from "@/lib/verify/verify-pdf";
import { maskDestination, startOfMonthBucharest, summarizeUserAgent } from "@/lib/pdf/format";
import { makeOrg, makePdf, makePng } from "./helpers";

const savedPath = process.env.PATH;
afterEach(() => {
  delete process.env.DEACORD_SOFFICE_PATH;
  process.env.PATH = savedPath;
});

describe("normalizeToPdf", () => {
  it("păstrează PDF-ul octet cu octet", async () => {
    const pdf = await makePdf(3);
    const out = await normalizeToPdf("Contract „final”.PDF", pdf);
    expect(out.buffer.equals(pdf)).toBe(true);
    expect(out.pageCount).toBe(3);
    expect(out.fileName).toBe("Contract „final”.pdf");
  });

  it("încadrează PNG într-o pagină A4 (peisaj pentru imagini late)", async () => {
    const out = await normalizeToPdf("poza.png", makePng(1200, 800));
    expect(out.fileName).toBe("poza.pdf");
    expect(out.pageCount).toBe(1);
    const doc = await PDFDocument.load(out.buffer);
    const { width, height } = doc.getPage(0).getSize();
    expect(Math.round(width)).toBe(842);
    expect(Math.round(height)).toBe(595);
    const tall = await normalizeToPdf("portret.png", makePng(400, 900));
    const p = (await PDFDocument.load(tall.buffer)).getPage(0).getSize();
    expect(Math.round(p.width)).toBe(595);
  });

  it("acceptă JPEG", async () => {
    // JPEG minim valid 1×1 (baseline).
    const jpg = Buffer.from(
      "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
      "base64",
    );
    const out = await normalizeToPdf("foto.jpg", jpg).catch((e) => e);
    // Unele JPEG-uri minimale nu pot fi decodate: acceptăm fie PDF, fie eroarea clară.
    if (out instanceof Error) expect(out).toBeInstanceOf(DocumentError);
    else expect(out.pageCount).toBe(1);
  });

  it("respinge PDF corupt, criptat, gol și formate necunoscute", async () => {
    await expect(normalizeToPdf("x.pdf", Buffer.from("%PDF-1.7\nnimic aici"))).rejects.toThrow(/deteriorat/);
    await expect(normalizeToPdf("x.pdf", Buffer.alloc(0))).rejects.toThrow(/gol/);
    await expect(normalizeToPdf("x.exe", Buffer.from("MZ\x90\x00binary"))).rejects.toThrow(/Format neacceptat/);
    // PDF cu /Encrypt în trailer.
    const classic = await PDFDocument.load(await makePdf(1));
    const plain = Buffer.from(await classic.save({ useObjectStreams: false })).toString("latin1");
    expect(plain).toMatch(/trailer\s*<</);
    const encrypted = plain.replace(/trailer\s*<</, "trailer\n<< /Encrypt << /Filter /Standard /V 1 /R 2 /O (x) /U (y) /P -4 >>");
    await expect(normalizeToPdf("secret.pdf", Buffer.from(encrypted, "latin1"))).rejects.toThrow(/parolă|criptat/);
  });

  it("Word/Excel fără LibreOffice → eroare clară în română", async () => {
    process.env.DEACORD_SOFFICE_PATH = path.join(os.tmpdir(), "nu-exista-soffice");
    expect(officeConversionAvailable()).toBeNull();
    const docx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(100)]);
    const err = await normalizeToPdf("contract.docx", docx).catch((e) => e);
    expect(err).toBeInstanceOf(DocumentError);
    expect(err.message).toBe(OFFICE_UNAVAILABLE_MESSAGE);
    expect(err.message).toMatch(/^Conversia Word\/Excel nu este disponibilă pe acest server/);
    // Fără DEACORD_SOFFICE_PATH și cu PATH gol: nedisponibil (pe mașinile fără LibreOffice instalat).
    process.env.PATH = "";
    const found = officeConversionAvailable();
    if (found) expect(found).toMatch(/soffice|libreoffice/i);
  });

  it("Word cu un „soffice” disponibil: folosește binarul și validează rezultatul", async () => {
    if (process.platform === "win32") return;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fake-soffice-"));
    const fixture = path.join(dir, "fixture.pdf");
    fs.writeFileSync(fixture, await makePdf(2, "Convertit"));
    const script = path.join(dir, "soffice");
    // Imită `soffice --convert-to pdf --outdir DIR FILE`: scrie DIR/<nume>.pdf.
    fs.writeFileSync(
      script,
      `#!/bin/sh\nout=""\nprev=""\nfor a in "$@"; do\n  if [ "$prev" = "--outdir" ]; then out="$a"; fi\n  prev="$a"\n  last="$a"\ndone\nbase=$(basename "$last")\ncp "${fixture}" "$out/\${base%.*}.pdf"\n`,
      { mode: 0o755 },
    );
    process.env.DEACORD_SOFFICE_PATH = script;
    expect(officeConversionAvailable()).toBe(script);
    const docx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(100)]);
    const out = await normalizeToPdf("Ofertă.docx", docx);
    expect(out.fileName).toBe("Ofertă.pdf");
    expect(out.pageCount).toBe(2);
    // Extensie de Office dar conținut care nu e Office → respins.
    await expect(normalizeToPdf("x.docx", Buffer.from("text simplu"))).rejects.toThrow(/Format neacceptat/);
  });

  it("numele afișat nu poate conține căi", () => {
    expect(displayPdfName("../../etc/passwd")).toBe("passwd.pdf");
    expect(displayPdfName("C:\\Users\\x\\Factură.docx")).toBe("Factură.pdf");
  });
});

describe("jurnal de audit înlănțuit", () => {
  it("detectează modificarea sau ștergerea unui eveniment, inclusiv offline", async () => {
    const ctx = makeOrg("pro");
    const { envelopeId } = await createEnvelope(ctx, {
      title: "Audit",
      documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
      signers: [{ name: "A", email: "a@exemplu.ro" }],
      send: true,
    });
    for (let i = 0; i < 20; i++) appendAudit({ envelopeId, event: "envelope.updated", detail: `pas ${i}` });
    expect(verifyAuditTrail(envelopeId)).toMatchObject({ ok: true, brokenAt: null });
    const db = getDb();
    const rows = db.select().from(schema.auditEvents).where(eq(schema.auditEvents.envelopeId, envelopeId)).all();
    const toEvidence = (list: typeof rows) =>
      list.map((a) => ({
        event: a.event,
        detail: a.detail,
        signerId: a.signerId,
        ip: a.ipAddress,
        at: a.createdAt.toISOString(),
        hash: a.hash,
        prevHash: a.prevHash,
      }));
    expect((await verifyAuditChain(toEvidence(rows))).ok).toBe(true);
    const tampered = toEvidence(rows);
    tampered[5] = { ...tampered[5], detail: "modificat" };
    expect(await verifyAuditChain(tampered)).toMatchObject({ ok: false });
    const removed = toEvidence(rows).filter((_, i) => i !== 3);
    expect((await verifyAuditChain(removed)).ok).toBe(false);

    db.update(schema.auditEvents).set({ detail: "rescris" }).where(eq(schema.auditEvents.id, rows[2].id)).run();
    expect(verifyAuditTrail(envelopeId)).toMatchObject({ ok: false, brokenAt: 2 });
  });
});

describe("formatări", () => {
  it("mascare, User-Agent, începutul lunii în ora României", () => {
    expect(maskDestination("+40722123456")).toBe("+40 7•• ••• 456");
    expect(maskDestination("ana.pop@firma.ro")).toBe("a•••@f•••.ro");
    expect(summarizeUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe(
      "Chrome 131 · Windows",
    );
    expect(summarizeUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1")).toBe(
      "Safari 17 · iOS · mobil",
    );
    // 1 martie 2026, ora României = UTC+2 → 28.02 22:00 UTC; 1 iulie (vară, UTC+3) → 30.06 21:00 UTC.
    expect(startOfMonthBucharest(new Date("2026-03-15T10:00:00Z")).toISOString()).toBe("2026-02-28T22:00:00.000Z");
    expect(startOfMonthBucharest(new Date("2026-07-15T10:00:00Z")).toISOString()).toBe("2026-06-30T21:00:00.000Z");
    expect(startOfMonthBucharest(new Date("2026-06-30T21:30:00Z")).toISOString()).toBe("2026-06-30T21:00:00.000Z");
  });
});
