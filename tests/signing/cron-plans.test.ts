import "./setup";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createEnvelope, getSigningSession, sendEnvelope, signAsSigner, usageSummary, PlanLimitError } from "@/lib/envelopes";
import { runTick } from "@/lib/cron";
import { getDb, schema } from "@/lib/db";
import { META, auditEvents, envelopeRow, makeOrg, makePdf, messagesFor, simpleSign, tokenOf } from "./helpers";

const DAY = 86_400_000;

describe("cron: reamintiri automate și expirare", () => {
  it("trimite reamintiri la fiecare reminderDays și nu dublează", async () => {
    const ctx = makeOrg("pro");
    const { envelopeId, signers } = await createEnvelope(ctx, {
      title: "Reamintiri",
      documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
      signers: [
        { name: "Unu", email: "unu@exemplu.ro" },
        { name: "Doi", email: "doi@exemplu.ro" },
        { name: "Link", channel: "link" },
      ],
      reminderDays: 2,
      send: true,
    });
    await signAsSigner(tokenOf(signers[0].id), simpleSign("Unu Unu"), META);

    const early = await runTick(new Date(Date.now() + 1 * DAY));
    expect(early.reminded).toBe(0);
    const due = await runTick(new Date(Date.now() + 2 * DAY + 60_000));
    expect(due.reminded).toBe(1);
    expect(due.errors).toEqual([]);
    const reminders = messagesFor(envelopeId).filter((m) => m.kind === "reminder");
    expect(reminders.map((m) => m.recipient)).toEqual(["doi@exemplu.ro"]);
    const again = await runTick(new Date(Date.now() + 2 * DAY + 120_000));
    expect(again.reminded).toBe(0);
    expect(auditEvents(envelopeId).filter((e) => e.event === "signer.reminded")[0].detail).toContain("Reamintire automată");
  });

  it("expiră plicurile cu termen depășit (cron și accesare leneșă)", async () => {
    const ctx = makeOrg("pro");
    const a = await createEnvelope(ctx, {
      title: "Expiră",
      documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
      signers: [{ name: "Unu", email: "unu@exemplu.ro" }],
      expiresInDays: 3,
      reminderDays: 1,
      send: true,
    });
    const res = await runTick(new Date(Date.now() + 4 * DAY));
    expect(res.expired).toBe(1);
    expect(messagesFor(a.envelopeId).filter((m) => m.kind === "reminder")).toHaveLength(0);
    expect(envelopeRow(a.envelopeId).status).toBe("expired");
    expect(getSigningSession(tokenOf(a.signers[0].id)).state).toBe("expired");
    await expect(signAsSigner(tokenOf(a.signers[0].id), simpleSign("Unu Unu"))).rejects.toMatchObject({ code: "state_expired" });
    await new Promise((r) => setTimeout(r, 50));
    expect(messagesFor(a.envelopeId).some((m) => m.subject?.includes("a expirat"))).toBe(true);

    // Accesare leneșă: termenul a trecut, dar cron-ul n-a rulat încă.
    const b = await createEnvelope(ctx, {
      title: "Expiră leneș",
      documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
      signers: [{ name: "Doi", email: "doi@exemplu.ro" }],
      expiresInDays: 1,
      send: true,
    });
    getDb()
      .update(schema.envelopes)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.envelopes.id, b.envelopeId))
      .run();
    expect(getSigningSession(tokenOf(b.signers[0].id)).state).toBe("expired");
    expect(auditEvents(b.envelopeId).filter((e) => e.event === "envelope.expired")).toHaveLength(1);
  });

  it("reia sigilarea rămasă în urmă", async () => {
    const ctx = makeOrg("pro");
    const created = await createEnvelope(ctx, {
      title: "Sigilare reluată",
      documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
      signers: [{ name: "Unu", email: "unu@exemplu.ro" }],
      send: true,
    });
    // Simulăm o semnătură salvată dar nesigilată (ex. proces oprit în timpul sigilării).
    getDb()
      .update(schema.signers)
      .set({ status: "signed", signedAt: new Date(), signatureData: JSON.stringify({ type: "typed", value: null, typedName: "Unu" }) })
      .where(eq(schema.signers.id, created.signers[0].id))
      .run();
    const res = await runTick();
    expect(res.sealed).toBe(1);
    expect(envelopeRow(created.envelopeId).status).toBe("completed");
  });
});

describe("limite de plan", () => {
  it("Personal: documente, destinatari, mărime fișier, SMS, etichete, 5 plicuri/lună", async () => {
    const ctx = makeOrg("personal");
    const pdf = await makePdf(1);
    const base = { title: "P", signers: [{ name: "A", email: "a@exemplu.ro" }] };
    await expect(
      createEnvelope(ctx, { ...base, documents: [{ fileName: "a.pdf", buffer: pdf }, { fileName: "b.pdf", buffer: pdf }] }),
    ).rejects.toBeInstanceOf(PlanLimitError);
    await expect(
      createEnvelope(ctx, {
        ...base,
        documents: [{ fileName: "a.pdf", buffer: pdf }],
        signers: [1, 2, 3, 4].map((i) => ({ name: `S${i}`, email: `s${i}@exemplu.ro` })),
      }),
    ).rejects.toMatchObject({ code: "plan_limit", limit: "signersPerEnvelope" });
    const big = Buffer.concat([pdf, Buffer.alloc(3 * 1024 * 1024, 0x20)]);
    await expect(createEnvelope(ctx, { ...base, documents: [{ fileName: "mare.pdf", buffer: big }] })).rejects.toMatchObject({
      limit: "maxFileMb",
    });
    await expect(
      createEnvelope(ctx, { ...base, documents: [{ fileName: "a.pdf", buffer: pdf }], signers: [{ name: "A", phone: "0722000000", channel: "sms" }] }),
    ).rejects.toMatchObject({ limit: "smsWhatsapp" });
    await expect(createEnvelope(ctx, { ...base, documents: [{ fileName: "a.pdf", buffer: pdf }], tags: ["x"] })).rejects.toMatchObject({
      limit: "tags",
    });

    for (let i = 0; i < 5; i++) {
      await createEnvelope(ctx, { ...base, title: `P${i}`, documents: [{ fileName: "a.pdf", buffer: pdf }], send: true });
    }
    const draft = await createEnvelope(ctx, { ...base, documents: [{ fileName: "a.pdf", buffer: pdf }] });
    await expect(sendEnvelope(ctx, draft.envelopeId)).rejects.toMatchObject({ code: "plan_limit", status: 402, limit: "envelopesPerMonth" });
    expect(usageSummary(ctx)).toMatchObject({ envelopesSent: 5, envelopesLimit: 5, envelopesRemaining: 0 });
  });

  it("Pro: fără limită lunară; API numărat separat; plicurile de test nu se numără", async () => {
    const pro = makeOrg("pro");
    const api = { ...pro, via: "apikey" as const };
    const testKey = { ...pro, via: "apikey" as const, testMode: true };
    const pdf = await makePdf(1);
    const input = { title: "API", documents: [{ fileName: "a.pdf", buffer: pdf }], signers: [{ name: "A", email: "a@exemplu.ro" }], send: true };
    for (let i = 0; i < 6; i++) await createEnvelope(pro, input);
    await createEnvelope(api, input);
    await createEnvelope(api, input);
    await createEnvelope(testKey, input);
    expect(usageSummary(pro)).toMatchObject({ envelopesSent: 8, envelopesLimit: null, apiSends: 2, apiSendsIncluded: 50, apiOverage: 0 });

    // Business nu are API.
    const business = { ...makeOrg("business"), via: "apikey" as const };
    await expect(createEnvelope(business, input)).rejects.toMatchObject({ limit: "api" });
  });

  it("validare: email / telefon invalid, câmpuri în afara documentului", async () => {
    const ctx = makeOrg("pro");
    const pdf = await makePdf(1);
    await expect(
      createEnvelope(ctx, { title: "V", documents: [{ fileName: "a.pdf", buffer: pdf }], signers: [{ name: "A", email: "nu-e-email" }] }),
    ).rejects.toThrow(/email/);
    await expect(
      createEnvelope(ctx, { title: "V", documents: [{ fileName: "a.pdf", buffer: pdf }], signers: [{ name: "A", phone: "123" }] }),
    ).rejects.toThrow(/telefon/);
    await expect(
      createEnvelope(ctx, {
        title: "V",
        documents: [{ fileName: "a.pdf", buffer: pdf }],
        signers: [{ name: "A", email: "a@exemplu.ro" }],
        fields: [{ documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 90, y: 10, width: 30, height: 5 }],
      }),
    ).rejects.toThrow(/iese din pagină/);
    await expect(
      createEnvelope(ctx, {
        title: "V",
        documents: [{ fileName: "a.pdf", buffer: pdf }],
        signers: [{ name: "A", email: "a@exemplu.ro", role: "cc" }],
        send: true,
      }),
    ).rejects.toMatchObject({ code: "no_signers" });
    await expect(
      createEnvelope(ctx, {
        title: "V",
        documents: [{ fileName: "a.pdf", buffer: pdf }],
        signers: [{ name: "A", channel: "email" }],
        send: true,
      }),
    ).rejects.toThrow(/lipsește adresa de email/);
  });
});
