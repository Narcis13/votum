import { describe, expect, it } from "vitest";
import { setupDataDir, makeUser } from "./helpers";

setupDataDir("auth");
const auth = await import("@/lib/auth");
const rl = await import("@/lib/rate-limit");
const { getDb, schema } = await import("@/lib/db");
const { eq } = await import("drizzle-orm");

function lastMessage(kind: string, to: string) {
  return getDb()
    .select()
    .from(schema.messages)
    .all()
    .filter((m) => m.kind === kind && m.recipient === to)
    .at(-1);
}

describe("token-uri de unică folosință", () => {
  it("se stochează doar hash-ul și se consumă o singură dată", async () => {
    const { userId } = await makeUser();
    const token = auth.issueAuthToken(userId, "password_reset", 60_000);
    const rows = getDb().select().from(schema.authTokens).all();
    expect(rows.some((r) => r.tokenHash === token)).toBe(false);
    expect(auth.consumeAuthToken(token, "email_verify")).toBeNull(); // tip greșit
    expect(auth.consumeAuthToken(token, "password_reset")).toBe(userId);
    expect(auth.consumeAuthToken(token, "password_reset")).toBeNull();
  });

  it("expiră și este invalidat de un token nou", async () => {
    const { userId } = await makeUser();
    const t1 = auth.issueAuthToken(userId, "password_reset", 60_000);
    const t2 = auth.issueAuthToken(userId, "password_reset", 60_000);
    expect(auth.consumeAuthToken(t1, "password_reset")).toBeNull();
    expect(auth.consumeAuthToken(t2, "password_reset", new Date(Date.now() + 120_000))).toBeNull();
    expect(auth.consumeAuthToken(t2, "password_reset")).toBe(userId);
  });

  it("resetare parolă: email trimis doar dacă există contul, închide toate sesiunile", async () => {
    const { userId, email } = await makeUser();
    auth.insertSession(userId);
    auth.insertSession(userId);
    await auth.requestPasswordReset("nu-exista@exemplu.ro");
    expect(lastMessage("password_reset", "nu-exista@exemplu.ro")).toBeUndefined();
    await auth.requestPasswordReset(email.toUpperCase());
    const msg = lastMessage("password_reset", email)!;
    const token = msg.body.match(/reset-password\/([A-Za-z0-9_-]+)/)![1];
    expect(auth.resetPasswordWithToken(token, "parola-noua-123")).toBe(userId);
    expect(auth.listSessions(userId)).toHaveLength(0);
    expect(() => auth.verifyPassword(email, "parola-sigura-1")).toThrow();
    expect(auth.verifyPassword(email, "parola-noua-123").id).toBe(userId);
    expect(auth.resetPasswordWithToken(token, "alta-parola-1")).toBeNull();
  });

  it("verificare email", async () => {
    const { userId, email } = await makeUser();
    expect(await auth.sendVerificationEmail(userId)).toBe(true);
    const token = lastMessage("email_verify", email)!.body.match(/verify-email\/([A-Za-z0-9_-]+)/)![1];
    expect(auth.verifyEmailToken("x".repeat(43))).toBeNull();
    expect(auth.verifyEmailToken(token)).toBe(userId);
    expect(auth.getUserById(userId)!.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await auth.sendVerificationEmail(userId)).toBe(false);
  });
});

describe("parole și sesiuni", () => {
  it("schimbarea parolei cere parola curentă și păstrează doar sesiunea curentă", async () => {
    const { userId, email } = await makeUser();
    const keep = auth.insertSession(userId).sessionId;
    auth.insertSession(userId);
    expect(() => auth.changePassword(userId, "gresit", "parola-noua-1", keep)).toThrow(/curentă/);
    auth.changePassword(userId, "parola-sigura-1", "parola-noua-1", keep);
    const sessions = auth.listSessions(userId, keep);
    expect(sessions.map((s) => s.id)).toEqual([keep]);
    expect(sessions[0].current).toBe(true);
    expect(auth.verifyPassword(email, "parola-noua-1").id).toBe(userId);
  });

  it("revocarea unei sesiuni e limitată la utilizatorul ei; 2FA pending nu apare în listă", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const sa = auth.insertSession(a.userId).sessionId;
    auth.insertSession(a.userId, { twoFactorPending: true });
    expect(auth.listSessions(a.userId)).toHaveLength(1);
    expect(auth.revokeSession(b.userId, sa)).toBe(false);
    expect(auth.revokeSession(a.userId, sa)).toBe(true);
  });

  it("verifyPassword nu face diferența între cont inexistent și parolă greșită", async () => {
    const { email } = await makeUser();
    expect(() => auth.verifyPassword("nimeni@exemplu.ro", "x")).toThrow("Email sau parolă incorectă");
    expect(() => auth.verifyPassword(email, "x")).toThrow("Email sau parolă incorectă");
  });

  it("schimbarea organizației active cere apartenență", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const s = auth.insertSession(a.userId).sessionId;
    expect(auth.setSessionOrg(s, a.userId, b.orgId)).toBe(false);
    expect(auth.setSessionOrg(s, a.userId, a.orgId)).toBe(true);
  });

  it("schema de parolă: minim 8 caractere", () => {
    expect(auth.passwordSchema.safeParse("1234567").success).toBe(false);
    expect(auth.passwordSchema.safeParse("12345678").success).toBe(true);
  });

  it("ensureUserHasOrg creează un spațiu Personal pentru utilizatorii fără organizație", async () => {
    const { userId } = auth.createUserOnly({ email: "fara.org@exemplu.ro", name: "Fără Org", password: "parola-sigura-1" });
    const orgId = auth.ensureUserHasOrg(userId);
    const org = getDb().select().from(schema.organizations).where(eq(schema.organizations.id, orgId)).get()!;
    expect(org.plan).toBe("personal");
    expect(auth.ensureUserHasOrg(userId)).toBe(orgId);
  });
});

describe("rate limiting", () => {
  it("blochează după limită și se resetează după fereastră", () => {
    rl.clearRateLimits();
    const now = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rl.rateLimit("k", 3, 60_000, now).ok).toBe(true);
    const blocked = rl.rateLimit("k", 3, 60_000, now + 1000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBe(59);
    expect(rl.rateLimit("k", 3, 60_000, now + 61_000).ok).toBe(true);
    expect(rl.rateLimitMessage(59)).toBe("Prea multe încercări. Încearcă din nou peste un minut.");
    expect(rl.rateLimitMessage(600)).toBe("Prea multe încercări. Încearcă din nou peste 10 minute.");
  });
  it("checkRateLimits întoarce regula depășită", async () => {
    rl.clearRateLimits();
    const rules = [
      { key: "ip", limit: 100, windowMs: 60_000 },
      { key: "email", limit: 1, windowMs: 60_000 },
    ];
    expect(rl.checkRateLimits(rules)).toBeNull();
    const res = rl.checkRateLimits(rules)!;
    expect(res.ok).toBe(false);
    const http = rl.tooManyRequests(res);
    expect(http.status).toBe(429);
    expect((await http.json()).error).toMatch(/Prea multe încercări/);
  });
});
