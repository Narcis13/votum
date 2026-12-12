import { beforeAll, describe, expect, it } from "vitest";
import { setupDataDir, makeUser } from "./helpers";

setupDataDir("totp");
const totp = await import("@/lib/totp");

// RFC 4226, anexa D: secret ASCII "12345678901234567890"
const RFC_KEY = Buffer.from("12345678901234567890", "ascii");

describe("HOTP (RFC 4226)", () => {
  it("reproduce vectorii de test", () => {
    const expected = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"];
    expected.forEach((code, counter) => expect(totp.hotp(RFC_KEY, counter)).toBe(code));
  });
});

describe("TOTP (RFC 6238, SHA-1, 8 cifre)", () => {
  const vectors: Array<[number, string]> = [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
    [20000000000, "65353130"],
  ];
  it.each(vectors)("t=%i → %s", (t, code) => {
    expect(totp.totp(RFC_KEY, t * 1000, { digits: 8 })).toBe(code);
  });
  it("SHA-256 / SHA-512 (secrete de 32 / 64 octeți)", () => {
    const k256 = Buffer.from("12345678901234567890123456789012", "ascii");
    const k512 = Buffer.from("1234567890123456789012345678901234567890123456789012345678901234", "ascii");
    expect(totp.totp(k256, 59_000, { digits: 8, algorithm: "sha256" })).toBe("46119246");
    expect(totp.totp(k512, 59_000, { digits: 8, algorithm: "sha512" })).toBe("90693936");
  });
});

describe("base32", () => {
  it("RFC 4648", () => {
    expect(totp.base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(totp.base32Decode("MZXW6YTBOI").toString()).toBe("foobar");
    expect(totp.base32Decode("mzxw 6ytb oi====").toString()).toBe("foobar");
  });
  it("round-trip pentru secret aleator", () => {
    const s = totp.generateTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(totp.base32Encode(totp.base32Decode(s))).toBe(s);
  });
});

describe("verifyTotp", () => {
  const secret = totp.base32Encode(RFC_KEY);
  const now = 1_700_000_000_000;
  it("acceptă fereastra ±1 pas și respinge ±2", () => {
    const at = (offset: number) => totp.totp(RFC_KEY, now + offset * 30_000);
    expect(totp.verifyTotp(secret, at(0), { timeMs: now })).not.toBeNull();
    expect(totp.verifyTotp(secret, at(-1), { timeMs: now })).not.toBeNull();
    expect(totp.verifyTotp(secret, at(1), { timeMs: now })).not.toBeNull();
    expect(totp.verifyTotp(secret, at(2), { timeMs: now })).toBeNull();
    expect(totp.verifyTotp(secret, at(-2), { timeMs: now })).toBeNull();
    expect(totp.verifyTotp(secret, "12345", { timeMs: now })).toBeNull();
    expect(totp.verifyTotp(secret, "abcdef", { timeMs: now })).toBeNull();
  });
  it("URI otpauth", () => {
    const uri = totp.otpauthUri("JBSWY3DPEHPK3PXP", "ana@exemplu.ro");
    expect(uri).toBe(
      "otpauth://totp/DeAcord%3Aana%40exemplu.ro?secret=JBSWY3DPEHPK3PXP&issuer=DeAcord&algorithm=SHA1&digits=6&period=30",
    );
  });
});

describe("flux 2FA utilizator", () => {
  let userId: string;
  beforeAll(async () => {
    userId = (await makeUser()).userId;
  });

  it("setup → enable → login cu TOTP / recuperare → disable", async () => {
    const { decryptSecret } = await import("@/lib/crypto");
    const { getDb, schema } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    const { secret, otpauthUri } = totp.beginTotpSetup(userId);
    expect(otpauthUri).toContain(secret);
    const row = getDb().select().from(schema.users).where(eq(schema.users.id, userId)).get()!;
    expect(row.totpSecret).not.toContain(secret); // criptat
    expect(decryptSecret(row.totpSecret!)).toBe(secret);
    expect(row.totpEnabled).toBe(false);

    const key = totp.base32Decode(secret);
    const t0 = Date.now();
    expect(() => totp.enableTotp(userId, "000000", t0)).toThrow(/Cod incorect/);
    const { recoveryCodes } = totp.enableTotp(userId, totp.totp(key, t0), t0);
    expect(recoveryCodes).toHaveLength(10);
    expect(new Set(recoveryCodes).size).toBe(10);
    const stored = getDb().select().from(schema.users).where(eq(schema.users.id, userId)).get()!;
    expect(stored.totpEnabled).toBe(true);
    expect(stored.recoveryCodes).not.toContain(recoveryCodes[0]); // doar hash-uri

    // același cod nu poate fi refolosit (replay)
    expect(totp.verifySecondFactor(userId, totp.totp(key, t0), t0)).toBeNull();
    const t1 = t0 + 30_000;
    expect(totp.verifySecondFactor(userId, totp.totp(key, t1), t1)).toBe("totp");

    // cod de recuperare: o singură folosire, insensibil la majuscule/cratimă
    const rc = recoveryCodes[3].toUpperCase().replace("-", " ");
    expect(totp.verifySecondFactor(userId, rc)).toBe("recovery");
    expect(totp.verifySecondFactor(userId, recoveryCodes[3])).toBeNull();
    expect(totp.remainingRecoveryCodes(userId)).toBe(9);

    // dezactivare: parolă greșită / cod greșit / corect
    const t2 = t0 + 60_000;
    expect(() => totp.disableTotp(userId, "gresit", totp.totp(key, t2), t2)).toThrow(/Parola/);
    expect(() => totp.disableTotp(userId, "parola-sigura-1", "000000", t2)).toThrow(/Cod incorect/);
    totp.disableTotp(userId, "parola-sigura-1", recoveryCodes[0]);
    const after = getDb().select().from(schema.users).where(eq(schema.users.id, userId)).get()!;
    expect(after.totpEnabled).toBe(false);
    expect(after.totpSecret).toBeNull();
    expect(after.recoveryCodes).toBeNull();
  });
});
