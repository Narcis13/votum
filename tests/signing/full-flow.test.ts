import "./setup";
import http from "http";
import fs from "fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { PDFDocument, degrees } from "pdf-lib";
import {
  createEnvelope,
  getEnvelopeDetail,
  getSealedPdf,
  getSigningSession,
  markViewed,
  signAsSigner,
  uploadSignerAttachment,
  getSignerSealedPdf,
} from "@/lib/envelopes";
import { getDb, schema } from "@/lib/db";
import { id } from "@/lib/ids";
import { verifyPdf, listEmbeddedFiles, EVIDENCE_FILE_NAME } from "@/lib/verify/verify-pdf";
import { verifyAuditTrail } from "@/lib/audit";
import { META, auditEvents, makeOrg, makePdf, makePng, messagesFor, pngDataUrl, tokenOf, trustAnchors } from "./helpers";

const received: Array<{ type: string; data: Record<string, unknown>; signature: string }> = [];
let server: http.Server;
let hookUrl = "";

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body);
      received.push({ type: parsed.type, data: parsed.data, signature: String(req.headers["x-deacord-signature"] ?? "") });
      res.writeHead(200).end("ok");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const addr = server.address() as { port: number };
  hookUrl = `http://127.0.0.1:${addr.port}/hook`;
});

afterAll(() => server?.close());

describe("plic cu mai multe documente, toate tipurile de câmpuri, diacritice", () => {
  it("creează, semnează de către toți, sigilează și verifică offline", async () => {
    const ctx = makeOrg("pro", { name: "Ștefania Țepeș" });
    getDb()
      .insert(schema.webhooks)
      .values({ id: id("whk"), orgId: ctx.org.id, url: hookUrl, secret: "whsec_test", events: '["*"]', active: true, createdAt: new Date() })
      .run();

    const doc1 = await makePdf(2, "Contract de prestari servicii");
    const doc2 = await makePdf(1, "Anexa 1");
    const scan = makePng(800, 600);
    const created = await createEnvelope(
      ctx,
      {
        title: "Contract de colaborare — Țară, Șosea, Încercare, Ăsta, Âmbele",
        message: "Bună ziua! Vă rog să semnați până vineri.",
        documents: [
          { fileName: "contract-colaborare.pdf", buffer: doc1 },
          { fileName: "anexă.pdf", buffer: doc2 },
          { fileName: "scanare buletin.png", buffer: scan },
        ],
        signers: [
          { name: "Ștefan Țărănescu", email: "stefan@exemplu.ro" },
          { name: "Ioana Mărgărit", email: "ioana@exemplu.ro", phone: "0722 123 456" },
          { name: "Contabilitate", email: "contabil@exemplu.ro", role: "cc" },
        ],
        fields: [
          { documentIndex: 0, signerIndex: 0, type: "signature", page: 2, x: 10, y: 75, width: 30, height: 8 },
          { documentIndex: 0, signerIndex: 0, type: "initials", page: 1, x: 85, y: 92, width: 8, height: 4 },
          { documentIndex: 0, signerIndex: 0, type: "date", page: 2, x: 10, y: 85, width: 20, height: 4 },
          { documentIndex: 0, signerIndex: 0, type: "text", page: 1, x: 10, y: 40, width: 50, height: 4, label: "Funcția" },
          { documentIndex: 1, signerIndex: 1, type: "signature", page: 1, x: 55, y: 75, width: 30, height: 8 },
          { documentIndex: 1, signerIndex: 1, type: "name", page: 1, x: 55, y: 85, width: 30, height: 4 },
          { documentIndex: 1, signerIndex: 1, type: "checkbox", page: 1, x: 10, y: 60, width: 4, height: 3, required: true, label: "Am citit anexa" },
          { documentIndex: 1, signerIndex: 1, type: "stamp", page: 1, x: 10, y: 70, width: 20, height: 10, required: false },
          { documentIndex: 2, signerIndex: 1, type: "attachment", page: 1, x: 10, y: 10, width: 30, height: 5, label: "Copie CI" },
        ],
        tags: ["contracte", "2026"],
        send: true,
      },
      META,
    );
    expect(created.status).toBe("sent");
    expect(created.signers).toHaveLength(3);
    expect(created.signers[0].signUrl).toMatch(/^https:\/\/app\.deacord\.test\/sign\/[A-Za-z0-9]{32}$/);

    const detail = getEnvelopeDetail(ctx, created.envelopeId);
    expect(detail.documents.map((d) => d.fileName)).toEqual(["contract-colaborare.pdf", "anexă.pdf", "scanare buletin.pdf"]);
    expect(detail.documents[2].pageCount).toBe(1);
    expect(detail.signers[1].phone).toBe("+40722123456");
    // Invitații doar pentru semnatari (nu și pentru cc).
    const invites = messagesFor(created.envelopeId).filter((m) => m.kind === "invite");
    expect(invites.map((m) => m.recipient).sort()).toEqual(["ioana@exemplu.ro", "stefan@exemplu.ro"]);
    expect(invites[0].subject).toContain("te invită să semnezi");

    const [s1, s2] = detail.signers;
    const t1 = tokenOf(s1.id);
    const t2 = tokenOf(s2.id);

    // Sesiunea expune doar câmpurile proprii și fără contactele altora.
    const session = getSigningSession(t1);
    expect(session.state).toBe("ready");
    expect(session.fields).toHaveLength(4);
    expect(JSON.stringify(session.signers)).not.toContain("ioana@exemplu.ro");
    expect(session.signers.map((s) => s.name)).toEqual(["Ștefan Țărănescu", "Ioana Mărgărit"]);
    markViewed(t1, META);
    markViewed(t1, META); // a doua oară nu mai adaugă audit
    expect(auditEvents(created.envelopeId).filter((e) => e.event === "signer.viewed")).toHaveLength(1);

    // Câmp text obligatoriu lipsă → eroare.
    const textField = session.fields.find((f) => f.type === "text")!;
    await expect(signAsSigner(t1, { signature: { type: "typed", typedName: "Ștefan Țărănescu" }, consent: true }, META)).rejects.toThrow(/Completează/);
    // Fără consimțământ → eroare.
    await expect(signAsSigner(t1, { signature: { type: "typed", typedName: "Ștefan" }, fields: { [textField.id]: "x" }, consent: false }, META)).rejects.toThrow();

    const r1 = await signAsSigner(
      t1,
      {
        signature: { type: "drawn", dataUrl: pngDataUrl(), typedName: "Ștefan Țărănescu" },
        initials: pngDataUrl(40, 20),
        fields: { [textField.id]: "Director general — Iași" },
        consent: true,
      },
      META,
    );
    expect(r1.completed).toBe(false);
    await expect(signAsSigner(t1, { signature: { type: "typed", typedName: "Ștefan Țărănescu" }, fields: { [textField.id]: "x" }, consent: true }, META)).rejects.toThrow(/deja/);

    // Semnatarul 2: anexă + bifă + ștampilă.
    const s2Session = getSigningSession(t2);
    const att = s2Session.fields.find((f) => f.type === "attachment")!;
    const checkbox = s2Session.fields.find((f) => f.type === "checkbox")!;
    const stamp = s2Session.fields.find((f) => f.type === "stamp")!;
    await expect(
      signAsSigner(t2, { signature: { type: "typed", typedName: "Ioana Mărgărit" }, fields: { [checkbox.id]: true }, consent: true }, META),
    ).rejects.toThrow(/Încarcă fișierul/);
    await uploadSignerAttachment(t2, att.id, { fileName: "buletin ioana.pdf", buffer: await makePdf(1, "CI") }, META);
    await expect(
      signAsSigner(t2, { signature: { type: "typed", typedName: "Ioana Mărgărit" }, fields: { [checkbox.id]: false }, consent: true }, META),
    ).rejects.toThrow(/Bifează/);
    const r2 = await signAsSigner(
      t2,
      {
        signature: { type: "typed", typedName: "Ioana Mărgărit" },
        fields: { [checkbox.id]: true, [stamp.id]: pngDataUrl(80, 80) },
        consent: true,
      },
      META,
    );
    expect(r2.completed).toBe(true);
    expect(r2.envelopeStatus).toBe("completed");
    expect(r2.downloadUrl).toBe(`/api/sign/${t2}/download`);

    // PDF-ul sigilat.
    const sealed = getSealedPdf(ctx, created.envelopeId, META);
    expect(sealed.fileName).toMatch(/-semnat\.pdf$/);
    const bytes = new Uint8Array(sealed.buffer);
    const report = await verifyPdf(bytes, { trustAnchorsPem: trustAnchors(), originalPdf: new Uint8Array(doc2) });
    expect(report.verdict).toBe("valid");
    expect(report.signatures[0].signerSubject).toContain("DeAcord Electronic Seal");
    expect(report.evidence?.checks.auditChain.ok).toBe(true);
    expect(report.evidence?.checks.originalDocument?.ok).toBe(true);
    const ev = report.evidence!.data;
    expect(ev.format).toBe("deacord-evidence/1");
    expect(ev.documents.map((d) => [d.fileName, d.pages, d.firstPage])).toEqual([
      ["contract-colaborare.pdf", 2, 1],
      ["anexă.pdf", 1, 3],
      ["scanare buletin.pdf", 1, 4],
    ]);
    expect(ev.signers.filter((s) => s.role === "signer").every((s) => s.signedAt && s.ip === META.ip)).toBe(true);
    expect(ev.signers.find((s) => s.name === "Ștefan Țărănescu")?.method).toBe("drawn");
    expect(ev.signers.find((s) => s.name === "Ioana Mărgărit")?.method).toBe("typed");
    expect(ev.fields.find((f) => f.type === "text")?.value).toBe("Director general — Iași");
    expect(ev.attachments).toHaveLength(1);
    expect(ev.audit.map((a) => a.event)).toEqual(
      expect.arrayContaining(["envelope.created", "envelope.sent", "signer.notified", "signer.viewed", "signer.signed", "signer.attachment_uploaded"]),
    );

    // Structura: 4 pagini de document + certificat; font Unicode încorporat; anexa încorporată.
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(5);
    expect(Buffer.from(bytes).toString("latin1")).toMatch(/NotoSans-Bold/);
    const embedded = await listEmbeddedFiles(bytes);
    expect(embedded.map((f) => f.name)).toEqual(expect.arrayContaining([EVIDENCE_FILE_NAME, "anexa-1-buletin_ioana.pdf"]));
    fs.writeFileSync(`${process.env.DEACORD_DATA_DIR}/full-flow.pdf`, bytes);

    // Integritate: un octet modificat → invalid.
    const tampered = Buffer.from(bytes);
    const at = Math.floor(tampered.length / 3);
    tampered[at] = tampered[at] ^ 0x01;
    const bad = await verifyPdf(new Uint8Array(tampered), { trustAnchorsPem: trustAnchors() });
    expect(bad.verdict).toBe("invalid");
    // Actualizare incrementală adăugată după sigiliu → invalid.
    const appended = Buffer.concat([Buffer.from(bytes), Buffer.from("\n1 0 obj\n<<>>\nendobj\n%%EOF\n")]);
    const bad2 = await verifyPdf(new Uint8Array(appended), { trustAnchorsPem: trustAnchors() });
    expect(bad2.verdict).toBe("invalid");
    expect(bad2.signatures[0].checks.coversWholeFile.ok).toBe(false);
    // Ancoră necunoscută → intact dar neîncrezut.
    const untrusted = await verifyPdf(bytes, { trustAnchorsPem: [] });
    expect(untrusted.verdict).toBe("valid_untrusted");

    // Notificări de finalizare: expeditor + 2 semnatari + cc, cu PDF atașat (<10 MB).
    const completedMsgs = messagesFor(created.envelopeId).filter((m) => m.kind === "completed");
    expect(completedMsgs.map((m) => m.recipient).sort()).toEqual(
      [ctx.user.email, "contabil@exemplu.ro", "ioana@exemplu.ro", "stefan@exemplu.ro"].sort(),
    );
    expect(completedMsgs[0].subject).toContain("Semnat de toți");

    // Descărcare de către semnatar.
    const signerCopy = getSignerSealedPdf(t1, META);
    expect(signerCopy.buffer.equals(sealed.buffer)).toBe(true);

    // Lanțul de audit din DB e intact.
    expect(verifyAuditTrail(created.envelopeId).ok).toBe(true);
    const env = getDb().select().from(schema.envelopes).where(eq(schema.envelopes.id, created.envelopeId)).get()!;
    expect(env.sealedHash).toHaveLength(64);

    // Webhook-uri: sent, viewed, signed ×2, completed.
    await new Promise((r) => setTimeout(r, 300));
    const types = received.map((r) => r.type);
    expect(types).toEqual(expect.arrayContaining(["envelope.sent", "envelope.viewed", "envelope.signed", "envelope.completed"]));
    const completedHook = received.find((r) => r.type === "envelope.completed")!;
    expect(completedHook.signature).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    const data = completedHook.data as { envelope: { id: string; status: string }; signers: unknown[]; links: { download: string } };
    expect(data.envelope.id).toBe(created.envelopeId);
    expect(data.envelope.status).toBe("completed");
    expect(data.signers).toHaveLength(3);
    expect(data.links.download).toContain("/download");
  });

  it("modul test: filigran TEST, nu consumă din limită", async () => {
    const ctx = makeOrg("pro", { testMode: true, via: "apikey" });
    const created = await createEnvelope(ctx, {
      title: "Plic de test",
      documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
      signers: [{ name: "Test Semnatar", channel: "link" }],
      send: true,
    });
    const env = getDb().select().from(schema.envelopes).where(eq(schema.envelopes.id, created.envelopeId)).get()!;
    expect(env.testMode).toBe(true);
    expect(env.source).toBe("api");
    // Canal „link”: niciun mesaj trimis.
    expect(messagesFor(created.envelopeId).filter((m) => m.kind === "invite")).toHaveLength(0);
    const res = await signAsSigner(created.signers[0].signUrl.split("/").pop()!, {
      signature: { type: "typed", typedName: "Test Semnatar" },
      consent: true,
    });
    expect(res.completed).toBe(true);
    const sealed = getSealedPdf(ctx, created.envelopeId);
    const report = await verifyPdf(new Uint8Array(sealed.buffer), { trustAnchorsPem: trustAnchors() });
    expect(report.verdict).toBe("valid");
    expect(report.evidence?.data.testMode).toBe(true);
  });

  it("pagini rotite și cu cropBox: câmpurile se desenează în spațiul vizual", async () => {
    const ctx = makeOrg("pro");
    const src = await PDFDocument.load(await makePdf(3, "Rotit"));
    src.getPage(0).setRotation(degrees(90));
    src.getPage(1).setRotation(degrees(270));
    src.getPage(2).setCropBox(50, 50, 400, 600);
    const rotated = Buffer.from(await src.save());
    const created = await createEnvelope(ctx, {
      title: "Rotiri",
      documents: [{ fileName: "rotit.pdf", buffer: rotated }],
      signers: [{ name: "Radu Rotaru", email: "radu@exemplu.ro" }],
      fields: [1, 2, 3].map((page) => ({ documentIndex: 0, signerIndex: 0, type: "name" as const, page, x: 5, y: 5, width: 40, height: 5 })),
      send: true,
    });
    const res = await signAsSigner(tokenOf(created.signers[0].id), { signature: { type: "typed", typedName: "Radu Rotaru" }, consent: true }, META);
    expect(res.completed).toBe(true);
    const sealed = getSealedPdf(ctx, created.envelopeId);
    expect((await verifyPdf(new Uint8Array(sealed.buffer), { trustAnchorsPem: trustAnchors() })).verdict).toBe("valid");
    const doc = await PDFDocument.load(sealed.buffer);
    expect(doc.getPage(0).getRotation().angle).toBe(90);
    fs.writeFileSync(`${process.env.DEACORD_DATA_DIR}/rotated.pdf`, sealed.buffer);
  });
});
