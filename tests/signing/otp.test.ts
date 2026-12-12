import "./setup";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  createEnvelope,
  getSealedPdf,
  getSigningSession,
  sendSignerOtp,
  signAsSigner,
  verifySignerOtp,
} from "@/lib/envelopes";
import { getDb, schema } from "@/lib/db";
import { verifyPdf } from "@/lib/verify/verify-pdf";
import { META, auditEvents, makeOrg, makePdf, messagesFor, simpleSign, tokenOf, trustAnchors } from "./helpers";

async function advancedEnvelope() {
  const ctx = makeOrg("pro");
  const created = await createEnvelope(ctx, {
    title: "Contract de împrumut",
    documents: [{ fileName: "imprumut.pdf", buffer: await makePdf(1) }],
    signers: [{ name: "Mihai Șerban", email: "mihai@exemplu.ro", phone: "+40722111333", otpChannel: "sms" }],
    signatureLevel: "advanced",
    send: true,
  });
  return { ctx, envelopeId: created.envelopeId, token: tokenOf(created.signers[0].id), signerId: created.signers[0].id };
}

/** Mută ultimul cod în trecut ca să ocolim pauza de 45 s / să simulăm expirarea. */
function ageLastCode(signerId: string, ms: number, expire = false) {
  const db = getDb();
  const codes = db.select().from(schema.otpCodes).where(eq(schema.otpCodes.signerId, signerId)).all();
  for (const c of codes) {
    db.update(schema.otpCodes)
      .set({
        createdAt: new Date(c.createdAt.getTime() - ms),
        ...(expire ? { expiresAt: new Date(Date.now() - 1000) } : {}),
      })
      .where(eq(schema.otpCodes.id, c.id))
      .run();
  }
}

describe("semnătură avansată cu OTP", () => {
  it("cere OTP, respinge cod greșit / expirat / prea multe încercări, acceptă codul corect", async () => {
    const { ctx, envelopeId, token, signerId } = await advancedEnvelope();
    const session = getSigningSession(token);
    expect(session.signer.otp).toEqual({ required: true, verified: false, channel: "sms", destination: "+40 7•• ••• 333" });
    expect(session.consentText).toContain("codul unic");

    // Fără OTP nu se poate semna.
    await expect(signAsSigner(token, simpleSign("Mihai Șerban"), META)).rejects.toMatchObject({ status: 403, code: "otp_required" });

    const sent = await sendSignerOtp(token, META);
    expect(sent.destination).toBe("+40 7•• ••• 333");
    expect(sent.devCode).toMatch(/^\d{6}$/);
    const smsBody = messagesFor(envelopeId).find((m) => m.kind === "otp")!;
    expect(smsBody.channel).toBe("sms");
    expect(smsBody.body).toContain(sent.devCode!);
    // Codul nu e stocat în clar.
    const stored = getDb().select().from(schema.otpCodes).where(eq(schema.otpCodes.signerId, signerId)).all();
    expect(stored[0].codeHash).not.toContain(sent.devCode!);

    // Pauza de retrimitere.
    await expect(sendSignerOtp(token, META)).rejects.toMatchObject({ status: 429, code: "otp_cooldown" });

    // Cod greșit → încercări rămase.
    const wrong = sent.devCode === "000000" ? "111111" : "000000";
    await expect(Promise.resolve().then(() => verifySignerOtp(token, wrong, META))).rejects.toMatchObject({
      code: "otp_invalid",
      attemptsLeft: 4,
    });

    // Expirare.
    ageLastCode(signerId, 11 * 60_000, true);
    await expect(Promise.resolve().then(() => verifySignerOtp(token, sent.devCode!, META))).rejects.toMatchObject({
      code: "otp_expired",
    });

    // Cod nou → 5 încercări greșite → blocat chiar și cu codul corect.
    const second = await sendSignerOtp(token, META);
    const bad = second.devCode === "999999" ? "888888" : "999999";
    for (let i = 0; i < 4; i++) {
      await expect(Promise.resolve().then(() => verifySignerOtp(token, bad, META))).rejects.toMatchObject({ code: "otp_invalid" });
    }
    await expect(Promise.resolve().then(() => verifySignerOtp(token, bad, META))).rejects.toMatchObject({ code: "otp_too_many" });
    await expect(Promise.resolve().then(() => verifySignerOtp(token, second.devCode!, META))).rejects.toMatchObject({
      code: "otp_too_many",
    });

    // Un cod nou (după pauză) invalidează codul vechi și funcționează.
    ageLastCode(signerId, 60_000);
    const third = await sendSignerOtp(token, META);
    if (third.devCode !== second.devCode) {
      await expect(Promise.resolve().then(() => verifySignerOtp(token, second.devCode!, META))).rejects.toThrow();
    }
    const ok = verifySignerOtp(token, third.devCode!, META);
    expect(ok.verified).toBe(true);
    expect(getSigningSession(token).signer.otp.verified).toBe(true);

    const res = await signAsSigner(token, simpleSign("Mihai Șerban"), META);
    expect(res.completed).toBe(true);

    const events = auditEvents(envelopeId).map((e) => e.event);
    expect(events.filter((e) => e === "otp.sent")).toHaveLength(3);
    expect(events).toContain("otp.failed");
    expect(events).toContain("otp.verified");

    const sealed = getSealedPdf(ctx, envelopeId);
    const report = await verifyPdf(new Uint8Array(sealed.buffer), { trustAnchorsPem: trustAnchors() });
    expect(report.verdict).toBe("valid");
    const signer = report.evidence!.data.signers[0];
    expect(report.evidence!.data.signatureLevel).toBe("advanced");
    expect(signer.otp).toMatchObject({ channel: "sms", destination: "+40 7•• ••• 333" });
    expect(signer.consentText).toContain("+40 7•• ••• 333");
  });

  it("OTP pe email și refuzul semnăturii avansate pe planul Business", async () => {
    const business = makeOrg("business");
    await expect(
      createEnvelope(business, {
        title: "x",
        documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
        signers: [{ name: "A", email: "a@exemplu.ro" }],
        signatureLevel: "advanced",
      }),
    ).rejects.toMatchObject({ code: "plan_limit" });

    const ctx = makeOrg("pro");
    const created = await createEnvelope(ctx, {
      title: "OTP pe email",
      documents: [{ fileName: "a.pdf", buffer: await makePdf(1) }],
      signers: [{ name: "Doar Email", email: "doar@exemplu.ro" }],
      signatureLevel: "advanced",
      send: true,
    });
    const token = tokenOf(created.signers[0].id);
    expect(getSigningSession(token).signer.otp.channel).toBe("email");
    const sent = await sendSignerOtp(token);
    expect(sent.destination).toBe("d•••@e•••.ro");
    const msg = messagesFor(created.envelopeId).find((m) => m.kind === "otp")!;
    expect(msg.channel).toBe("email");
    expect(msg.subject).toContain(sent.devCode!);
  });

  it("nu expune devCode în producție", async () => {
    const { token } = await advancedEnvelope();
    const prev = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "production";
    process.env.DEACORD_SECRET = "secret-de-test-pentru-productie";
    try {
      const sent = await sendSignerOtp(token);
      expect(sent).not.toHaveProperty("devCode");
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prev;
      delete process.env.DEACORD_SECRET;
    }
  });
});
