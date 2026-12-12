import "./setup";
import { describe, expect, it } from "vitest";
import {
  addDocuments,
  addSigner,
  createEnvelope,
  declineAsSigner,
  deleteDraft,
  duplicateEnvelope,
  getEnvelopeDetail,
  getOriginalDocument,
  getSigningSession,
  listEnvelopes,
  envelopeStats,
  remindEnvelope,
  removeDocument,
  removeSigner,
  replaceFields,
  resendSignerLink,
  sendEnvelope,
  signAsSigner,
  updateEnvelope,
  updateSigner,
  voidEnvelope,
} from "@/lib/envelopes";
import { verifyAuditTrail } from "@/lib/audit";
import { META, auditEvents, envelopeRow, makeOrg, makePdf, messagesFor, simpleSign, tokenOf } from "./helpers";

async function sent(ctx = makeOrg("pro"), extra: Partial<Parameters<typeof createEnvelope>[1]> = {}) {
  const created = await createEnvelope(ctx, {
    title: "Contract de închiriere",
    documents: [{ fileName: "inchiriere.pdf", buffer: await makePdf(2) }],
    signers: [
      { name: "Locator Ion", email: "ion@exemplu.ro" },
      { name: "Chiriaș Ana", email: "ana@exemplu.ro" },
    ],
    send: true,
    ...extra,
  });
  return { ctx, id: created.envelopeId, signers: created.signers };
}

describe("ciornă: modificări, documente, câmpuri, ștergere", () => {
  it("creează ciorna, adaugă/reordonează/șterge documente, înlocuiește câmpuri, trimite", async () => {
    const ctx = makeOrg("pro");
    const draft = await createEnvelope(ctx, { title: "Ciornă", documents: [], signers: [] });
    expect(draft.status).toBe("draft");
    await expect(sendEnvelope(ctx, draft.envelopeId)).rejects.toMatchObject({ code: "no_documents" });

    await addDocuments(ctx, draft.envelopeId, [
      { fileName: "a.pdf", buffer: await makePdf(1, "A") },
      { fileName: "b.pdf", buffer: await makePdf(3, "B") },
    ]);
    let d = getEnvelopeDetail(ctx, draft.envelopeId);
    expect(d.documents.map((x) => x.fileName)).toEqual(["a.pdf", "b.pdf"]);
    expect(getOriginalDocument(ctx, draft.envelopeId, d.documents[1].id).buffer.subarray(0, 5).toString()).toBe("%PDF-");

    await updateEnvelope(ctx, draft.envelopeId, {
      title: "Contract final",
      message: "Mulțumesc!",
      tags: ["vânzări", "vânzări", "Q4"],
      reminderDays: 2,
      expiresInDays: 10,
      documentOrder: [d.documents[1].id, d.documents[0].id],
      signers: [
        { name: "Semnatar Unu", email: "unu@exemplu.ro" },
        { name: "Semnatar Doi", phone: "0733 000 111", channel: "sms" },
      ],
      fields: [
        { documentIndex: 0, signerIndex: 0, type: "signature", page: 3, x: 10, y: 80, width: 30, height: 8 },
        { documentIndex: 1, signerIndex: 1, type: "signature", page: 1, x: 10, y: 80, width: 30, height: 8 },
      ],
    });
    d = getEnvelopeDetail(ctx, draft.envelopeId);
    expect(d.title).toBe("Contract final");
    expect(d.tags).toEqual(["vânzări", "Q4"]);
    expect(d.documents.map((x) => x.fileName)).toEqual(["b.pdf", "a.pdf"]);
    expect(d.fields).toHaveLength(2);
    expect(d.signers[1].phone).toBe("+40733000111");

    // Pagina inexistentă → eroare clară.
    await expect(
      Promise.resolve().then(() =>
        replaceFields(ctx, draft.envelopeId, [
          { documentId: d.documents[1].id, signerId: d.signers[0].id, type: "signature", page: 2, x: 1, y: 1, width: 10, height: 5 },
        ]),
      ),
    ).rejects.toThrow(/are doar 1 pagină/);
    replaceFields(ctx, draft.envelopeId, [
      { documentId: d.documents[0].id, signerId: d.signers[0].id, type: "date", page: 2, x: 1, y: 1, width: 10, height: 5 },
    ]);
    expect(getEnvelopeDetail(ctx, draft.envelopeId).fields).toHaveLength(1);

    removeDocument(ctx, draft.envelopeId, d.documents[0].id);
    d = getEnvelopeDetail(ctx, draft.envelopeId);
    expect(d.documents.map((x) => [x.fileName, x.orderIndex])).toEqual([["a.pdf", 0]]);
    expect(d.fields).toHaveLength(0);

    await sendEnvelope(ctx, draft.envelopeId, META);
    const after = envelopeRow(draft.envelopeId);
    expect(after.status).toBe("sent");
    expect(after.expiresAt!.getTime() - after.sentAt!.getTime()).toBeCloseTo(10 * 86_400_000, -4);
    const msgs = messagesFor(draft.envelopeId).filter((m) => m.kind === "invite");
    expect(msgs.map((m) => m.channel).sort()).toEqual(["email", "sms"]);
    expect(msgs.find((m) => m.channel === "sms")!.body).toContain("/sign/");
    // După trimitere: doar etichetele.
    await expect(updateEnvelope(ctx, draft.envelopeId, { title: "x" })).rejects.toMatchObject({ status: 409 });
    await updateEnvelope(ctx, draft.envelopeId, { tags: ["arhivă"] });
    expect(getEnvelopeDetail(ctx, draft.envelopeId).tags).toEqual(["arhivă"]);
    expect(() => deleteDraft(ctx, draft.envelopeId)).toThrow(/ciornele/);
  });

  it("șterge ciorna și duplică un plic trimis", async () => {
    const ctx = makeOrg("pro");
    const draft = await createEnvelope(ctx, {
      title: "De șters",
      documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
      signers: [{ name: "X", email: "x@exemplu.ro" }],
    });
    expect(deleteDraft(ctx, draft.envelopeId)).toEqual({ id: draft.envelopeId, deleted: true });
    expect(() => getEnvelopeDetail(ctx, draft.envelopeId)).toThrow(/nu există/);

    const { id } = await sent(ctx);
    const copy = duplicateEnvelope(ctx, id, META);
    const d = getEnvelopeDetail(ctx, copy.id);
    expect(d.status).toBe("draft");
    expect(d.title).toBe("Contract de închiriere (copie)");
    expect(d.signers.every((s) => s.status === "pending")).toBe(true);
    expect(d.documents[0].hash).toBe(getEnvelopeDetail(ctx, id).documents[0].hash);
    expect(d.signers[0].signUrl).not.toBe(getEnvelopeDetail(ctx, id).signers[0].signUrl);
  });

  it("izolare între organizații", async () => {
    const { id } = await sent();
    const other = makeOrg("pro");
    expect(() => getEnvelopeDetail(other, id)).toThrow(/nu există/);
    await expect(voidEnvelope(other, id, "nu e al meu")).rejects.toMatchObject({ status: 404 });
    expect(listEnvelopes(other).data.find((e) => e.id === id)).toBeUndefined();
  });
});

describe("refuz și anulare", () => {
  it("refuzul oprește plicul și anunță expeditorul", async () => {
    const { ctx, id, signers } = await sent();
    const t = tokenOf(signers[0].id);
    await expect(declineAsSigner(t, "x")).rejects.toThrow(/motiv/);
    const res = await declineAsSigner(t, "Prețul nu este cel convenit.", META);
    expect(res.envelopeStatus).toBe("declined");
    expect(getSigningSession(tokenOf(signers[1].id)).state).toBe("declined");
    await expect(signAsSigner(tokenOf(signers[1].id), simpleSign("Chiriaș Ana"))).rejects.toMatchObject({ code: "state_declined" });
    const msg = messagesFor(id).find((m) => m.kind === "declined")!;
    expect(msg.recipient).toBe(ctx.user.email);
    expect(msg.subject).toBe("Locator Ion a refuzat să semneze „Contract de închiriere”");
    expect(auditEvents(id).map((e) => e.event)).toEqual(expect.arrayContaining(["signer.declined", "envelope.declined"]));
  });

  it("anularea anunță semnatarii notificați și blochează linkurile", async () => {
    const { ctx, id, signers } = await sent();
    await signAsSigner(tokenOf(signers[0].id), simpleSign("Locator Ion"), META);
    await expect(voidEnvelope(ctx, id, "")).rejects.toThrow(/motiv/);
    await voidEnvelope(ctx, id, "Am trimis versiunea greșită", META);
    const d = getEnvelopeDetail(ctx, id);
    expect(d.status).toBe("voided");
    expect(d.voidReason).toBe("Am trimis versiunea greșită");
    const voided = messagesFor(id).filter((m) => m.kind === "voided");
    expect(voided.map((m) => m.recipient)).toEqual(["ana@exemplu.ro"]);
    expect(getSigningSession(tokenOf(signers[1].id)).state).toBe("voided");
    await expect(voidEnvelope(ctx, id, "din nou")).rejects.toMatchObject({ status: 409 });
  });
});

describe("editare după trimitere", () => {
  it("schimbă emailul (link nou + reinvitație), adaugă și elimină semnatari", async () => {
    const { ctx, id, signers } = await sent();
    const oldToken = tokenOf(signers[1].id);
    await updateSigner(ctx, id, signers[1].id, { email: "ana.noua@exemplu.ro", name: "Chiriaș Ana Maria" }, META);
    const d = getEnvelopeDetail(ctx, id);
    expect(d.signers[1].email).toBe("ana.noua@exemplu.ro");
    expect(() => getSigningSession(oldToken)).toThrow(/nu este valid/);
    const newToken = tokenOf(signers[1].id);
    expect(newToken).not.toBe(oldToken);
    expect(messagesFor(id).filter((m) => m.kind === "invite").map((m) => m.recipient)).toContain("ana.noua@exemplu.ro");
    const upd = auditEvents(id).find((e) => e.event === "signer.updated")!;
    expect(upd.detail).toContain("ana@exemplu.ro → ana.noua@exemplu.ro");

    await addSigner(ctx, id, { name: "Garant Vasile", email: "vasile@exemplu.ro" }, META);
    const withNew = getEnvelopeDetail(ctx, id);
    expect(withNew.signers).toHaveLength(3);
    expect(messagesFor(id).filter((m) => m.kind === "invite").map((m) => m.recipient)).toContain("vasile@exemplu.ro");

    await signAsSigner(tokenOf(signers[0].id), simpleSign("Locator Ion"), META);
    await expect(updateSigner(ctx, id, signers[0].id, { email: "z@exemplu.ro" })).rejects.toMatchObject({ status: 409 });
    await expect(removeSigner(ctx, id, signers[0].id)).rejects.toMatchObject({ status: 409 });

    await signAsSigner(newToken, simpleSign("Chiriaș Ana Maria"), META);
    // Eliminăm garantul (ultimul nesemnat) → plicul se finalizează.
    const garant = withNew.signers.find((s) => s.name === "Garant Vasile")!;
    await removeSigner(ctx, id, garant.id, META);
    expect(envelopeRow(id).status).toBe("completed");
    expect(auditEvents(id).map((e) => e.event)).toEqual(expect.arrayContaining(["signer.added", "signer.removed", "envelope.completed"]));
    expect(verifyAuditTrail(id).ok).toBe(true);
  });

  it("editarea după trimitere nu e disponibilă pe Business", async () => {
    const { ctx, id, signers } = await sent(makeOrg("business"));
    await expect(updateSigner(ctx, id, signers[0].id, { name: "Alt nume" })).rejects.toMatchObject({ code: "plan_limit", status: 402 });
    await expect(addSigner(ctx, id, { name: "Y", email: "y@exemplu.ro" })).rejects.toMatchObject({ code: "plan_limit" });
  });

  it("reamintire manuală și retrimitere link cu token nou", async () => {
    const { ctx, id, signers } = await sent();
    const res = await remindEnvelope(ctx, id, undefined, META);
    expect(res.map((r) => r.status)).toEqual(["logged", "logged"]);
    expect(messagesFor(id).filter((m) => m.kind === "reminder")).toHaveLength(2);
    expect(messagesFor(id).find((m) => m.kind === "reminder")!.subject).toContain("Reamintire");
    const one = await remindEnvelope(ctx, id, signers[0].id);
    expect(one).toHaveLength(1);

    const before = tokenOf(signers[0].id);
    const r = await resendSignerLink(ctx, id, signers[0].id, { rotateToken: true }, META);
    expect(r.delivery).toBe("logged");
    expect(tokenOf(signers[0].id)).not.toBe(before);
    expect(() => getSigningSession(before)).toThrow();
  });
});

describe("listare și statistici", () => {
  it("caută după titlu / semnatar / telefon, filtrează după status și etichetă", async () => {
    const ctx = makeOrg("pro");
    await sent(ctx, { title: "Contract Alfa", tags: ["alfa"] });
    await sent(ctx, {
      title: "Contract Beta",
      signers: [{ name: "Bogdan Știrbu", email: "bogdan@exemplu.ro", phone: "+40744555666" }],
    });
    await createEnvelope(ctx, { title: "Ciornă Gamma", documents: [], signers: [] });

    expect(listEnvelopes(ctx).pagination.total).toBe(3);
    expect(listEnvelopes(ctx, { q: "alfa" }).data.map((e) => e.title)).toEqual(["Contract Alfa"]);
    expect(listEnvelopes(ctx, { q: "Știrbu" }).data.map((e) => e.title)).toEqual(["Contract Beta"]);
    expect(listEnvelopes(ctx, { q: "0744 555 666" }).data.map((e) => e.title)).toEqual(["Contract Beta"]);
    expect(listEnvelopes(ctx, { q: "100%_" }).data).toHaveLength(0);
    expect(listEnvelopes(ctx, { tag: "alfa" }).data).toHaveLength(1);
    const drafts = listEnvelopes(ctx, { status: "draft" });
    expect(drafts.data.map((e) => e.title)).toEqual(["Ciornă Gamma"]);
    expect(drafts.counts).toMatchObject({ all: 3, draft: 1, sent: 2, completed: 0 });
    const page = listEnvelopes(ctx, { pageSize: 2, page: 2 });
    expect(page.data).toHaveLength(1);
    expect(page.pagination.totalPages).toBe(2);
    const item = listEnvelopes(ctx, { q: "Beta" }).data[0];
    expect(item.progress).toEqual({ signed: 0, total: 1 });
    expect(item.documentsCount).toBe(1);

    const stats = envelopeStats(ctx);
    expect(stats.counts).toMatchObject({ all: 3, draft: 1, sent: 2 });
    expect(stats.thisMonth.envelopesSent).toBe(2);
    expect(stats.awaitingSignatures).toBe(3);
  });
});
