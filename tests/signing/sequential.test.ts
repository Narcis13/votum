import "./setup";
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { createEnvelope, getEnvelopeDetail, getSigningSession, signAsSigner, EnvelopeError } from "@/lib/envelopes";
import { SEALED_DIR } from "@/lib/paths";
import { verifyPdf } from "@/lib/verify/verify-pdf";
import { readStored } from "@/lib/envelopes/storage";
import { pngDataUrl } from "./helpers";
import { META, auditEvents, envelopeRow, makeOrg, makePdf, messagesFor, simpleSign, tokenOf, trustAnchors } from "./helpers";

describe("ordine secvențială", () => {
  it("notifică și permite semnarea doar grupului curent, apoi următorul", async () => {
    const ctx = makeOrg("pro");
    const created = await createEnvelope(ctx, {
      title: "Proces-verbal de predare",
      documents: [{ fileName: "pv.pdf", buffer: await makePdf(1) }],
      signers: [
        { name: "Primul Semnatar", email: "unu@exemplu.ro", order: 1 },
        { name: "Al Doilea", email: "doi@exemplu.ro", order: 2 },
        { name: "Al Treilea", email: "trei@exemplu.ro", order: 2 },
      ],
      signingOrder: "sequential",
      send: true,
    });
    const [a, b, c] = getEnvelopeDetail(ctx, created.envelopeId).signers;
    expect(a.isCurrent).toBe(true);
    expect(b.isCurrent).toBe(false);
    expect(messagesFor(created.envelopeId).filter((m) => m.kind === "invite").map((m) => m.recipient)).toEqual(["unu@exemplu.ro"]);

    // Al doilea nu poate semna încă.
    expect(getSigningSession(tokenOf(b.id)).state).toBe("waiting");
    await expect(signAsSigner(tokenOf(b.id), simpleSign("Al Doilea"), META)).rejects.toMatchObject({
      status: 409,
      code: "state_waiting",
    });

    await signAsSigner(tokenOf(a.id), simpleSign("Primul Semnatar"), META);
    const invites = messagesFor(created.envelopeId).filter((m) => m.kind === "invite").map((m) => m.recipient);
    expect(invites.sort()).toEqual(["doi@exemplu.ro", "trei@exemplu.ro", "unu@exemplu.ro"]);
    expect(getSigningSession(tokenOf(b.id)).state).toBe("ready");
    expect(getSigningSession(tokenOf(c.id)).state).toBe("ready");

    // Grupul 2 semnează simultan: o singură sigilare.
    const [rb, rc] = await Promise.all([
      signAsSigner(tokenOf(b.id), simpleSign("Al Doilea"), META),
      signAsSigner(tokenOf(c.id), simpleSign("Al Treilea"), META),
    ]);
    expect(rb.completed || rc.completed).toBe(true);
    const env = envelopeRow(created.envelopeId);
    expect(env.status).toBe("completed");
    expect(auditEvents(created.envelopeId).filter((e) => e.event === "envelope.completed")).toHaveLength(1);
    const sealedFiles = fs.readdirSync(SEALED_DIR).filter((f) => f.startsWith(created.envelopeId));
    expect(sealedFiles).toHaveLength(1);
    expect(path.join(SEALED_DIR, sealedFiles[0])).toBe(path.resolve(process.env.DEACORD_DATA_DIR!, env.sealedPath!));
    const report = await verifyPdf(new Uint8Array(readStored(env.sealedPath!)), { trustAnchorsPem: trustAnchors() });
    expect(report.verdict).toBe("valid");
    expect(report.evidence?.data.signingOrder).toBe("sequential");
  });

  it("refuză ordinea secvențială pe planul Personal", async () => {
    const ctx = makeOrg("personal");
    await expect(
      createEnvelope(ctx, {
        title: "x",
        documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
        signers: [{ name: "A", email: "a@exemplu.ro" }],
        signingOrder: "sequential",
      }),
    ).rejects.toMatchObject({ code: "plan_limit", status: 402 });
  });

  it("dublu submit al aceluiași semnatar: a doua cerere e respinsă", async () => {
    const ctx = makeOrg("pro");
    const created = await createEnvelope(ctx, {
      title: "Dublu click",
      documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
      signers: [
        { name: "A", email: "a@exemplu.ro" },
        { name: "B", email: "b@exemplu.ro" },
      ],
      send: true,
    });
    const t = tokenOf(created.signers[0].id);
    const results = await Promise.allSettled([signAsSigner(t, simpleSign("A A"), META), signAsSigner(t, simpleSign("A A"), META)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(EnvelopeError);
    expect(auditEvents(created.envelopeId).filter((e) => e.event === "signer.signed")).toHaveLength(1);
  });

  it("semnătura tastată păstrează imaginea randată de UI; fără imagine rămâne valabilă", async () => {
    const ctx = makeOrg("pro");
    const created = await createEnvelope(ctx, {
      title: "Tastată",
      documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
      signers: [
        { name: "Cu Imagine", email: "img@exemplu.ro" },
        { name: "Fără Imagine", email: "fara@exemplu.ro" },
      ],
      fields: [{ documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 70, width: 30, height: 8 }],
      send: true,
    });
    await expect(
      signAsSigner(tokenOf(created.signers[0].id), { signature: { type: "typed", typedName: "Cu Imagine", dataUrl: "data:image/png;base64,AAAA" }, consent: true }),
    ).rejects.toThrow();
    await signAsSigner(tokenOf(created.signers[0].id), { signature: { type: "typed", typedName: "Cu Imagine", dataUrl: pngDataUrl() }, consent: true }, META);
    await signAsSigner(tokenOf(created.signers[1].id), { signature: { type: "typed", typedName: "Fără Imagine" }, consent: true }, META);
    const env = envelopeRow(created.envelopeId);
    expect(env.status).toBe("completed");
    const report = await verifyPdf(new Uint8Array(readStored(env.sealedPath!)), { trustAnchorsPem: trustAnchors() });
    const [a, b] = report.evidence!.data.signers;
    expect(a.method).toBe("typed");
    expect(a.signatureImageSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(b.signatureImageSha256 ?? null).toBeNull();
    expect(auditEvents(created.envelopeId).find((e) => e.event === "signer.signed")!.detail).toContain("semnătură tastată");
  });
});
