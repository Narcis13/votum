/**
 * TOTP (RFC 6238) peste HOTP (RFC 4226), implementat cu `crypto` din Node.
 * Plus fluxurile 2FA ale utilizatorului: setup → enable → coduri de recuperare → disable.
 */
import { createHmac, randomBytes } from "crypto";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb, schema } from "./db";
import { decryptSecret, encryptSecret, hashToken, safeEqual } from "./crypto";

/* ------------------------------------------------------------------ base32 */

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error("Secret base32 invalid");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/* -------------------------------------------------------------- HOTP / TOTP */

export type TotpAlgorithm = "sha1" | "sha256" | "sha512";

export function hotp(key: Buffer, counter: number, digits = 6, algorithm: TotpAlgorithm = "sha1") {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac(algorithm, key).update(msg).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const bin =
    ((mac[offset] & 0x7f) << 24) |
    ((mac[offset + 1] & 0xff) << 16) |
    ((mac[offset + 2] & 0xff) << 8) |
    (mac[offset + 3] & 0xff);
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export const TOTP_STEP = 30;

export function totpCounter(timeMs = Date.now(), step = TOTP_STEP) {
  return Math.floor(timeMs / 1000 / step);
}

export function totp(
  key: Buffer,
  timeMs = Date.now(),
  opts: { digits?: number; step?: number; algorithm?: TotpAlgorithm } = {},
) {
  return hotp(key, totpCounter(timeMs, opts.step), opts.digits ?? 6, opts.algorithm);
}

/**
 * Verifică un cod TOTP cu fereastră ±`window` pași. Întoarce contorul potrivit
 * (pentru protecția la reutilizare) sau null.
 */
export function verifyTotp(
  secretBase32: string,
  code: string,
  opts: { timeMs?: number; window?: number } = {},
): number | null {
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return null;
  const key = base32Decode(secretBase32);
  const now = totpCounter(opts.timeMs ?? Date.now());
  const w = opts.window ?? 1;
  let match: number | null = null;
  for (let i = -w; i <= w; i++) {
    // fără ieșire timpurie: comparăm toate ferestrele în timp constant
    if (safeEqual(hotp(key, now + i), clean) && match === null) match = now + i;
  }
  return match;
}

export function generateTotpSecret(bytes = 20) {
  return base32Encode(randomBytes(bytes));
}

export function otpauthUri(secretBase32: string, account: string, issuer = "DeAcord") {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: String(TOTP_STEP),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/* ------------------------------------------------------- coduri de recuperare */

const RC_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function normalizeRecoveryCode(code: string) {
  return code.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function generateRecoveryCodes(n = 10) {
  const codes: string[] = [];
  for (let i = 0; i < n; i++) {
    const bytes = randomBytes(10);
    let s = "";
    for (const b of bytes) s += RC_ALPHABET[b % RC_ALPHABET.length];
    codes.push(`${s.slice(0, 5)}-${s.slice(5)}`);
  }
  return codes;
}

export function hashRecoveryCode(code: string) {
  return hashToken(`recovery:${normalizeRecoveryCode(code)}`);
}

/* --------------------------------------------------- fluxuri 2FA utilizator */

export class TwoFactorError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Protecție la reutilizarea aceluiași cod TOTP (în memorie, per utilizator). */
const lastUsedCounter = (() => {
  const g = globalThis as unknown as { __deacordTotpUsed?: Map<string, number> };
  if (!g.__deacordTotpUsed) g.__deacordTotpUsed = new Map();
  return g.__deacordTotpUsed;
})();

function getUser(userId: string) {
  const user = getDb().select().from(schema.users).where(eq(schema.users.id, userId)).get();
  if (!user) throw new TwoFactorError("Utilizator inexistent", 404);
  return user;
}

function checkTotpForUser(userId: string, secretEnc: string, code: string, timeMs?: number) {
  const counter = verifyTotp(decryptSecret(secretEnc), code, { timeMs });
  if (counter === null) return false;
  const last = lastUsedCounter.get(userId);
  if (last !== undefined && counter <= last) return false;
  lastUsedCounter.set(userId, counter);
  return true;
}

/** Pasul 1: generează un secret nou (încă inactiv). QR-ul îl desenează UI-ul din `otpauthUri`. */
export function beginTotpSetup(userId: string) {
  const user = getUser(userId);
  if (user.totpEnabled) throw new TwoFactorError("Autentificarea în doi pași este deja activă");
  const secret = generateTotpSecret();
  getDb()
    .update(schema.users)
    .set({ totpSecret: encryptSecret(secret) })
    .where(eq(schema.users.id, userId))
    .run();
  return { secret, otpauthUri: otpauthUri(secret, user.email) };
}

/** Pasul 2: confirmă cu un cod din aplicație; întoarce codurile de recuperare (afișate o singură dată). */
export function enableTotp(userId: string, code: string, timeMs?: number) {
  const user = getUser(userId);
  if (user.totpEnabled) throw new TwoFactorError("Autentificarea în doi pași este deja activă");
  if (!user.totpSecret) throw new TwoFactorError("Pornește mai întâi configurarea (setup)");
  if (!checkTotpForUser(userId, user.totpSecret, code, timeMs)) {
    throw new TwoFactorError("Cod incorect. Verifică ora telefonului și încearcă din nou.");
  }
  const codes = generateRecoveryCodes();
  getDb()
    .update(schema.users)
    .set({ totpEnabled: true, recoveryCodes: JSON.stringify(codes.map(hashRecoveryCode)) })
    .where(eq(schema.users.id, userId))
    .run();
  return { recoveryCodes: codes };
}

/**
 * Verifică al doilea factor: cod TOTP (6 cifre) sau cod de recuperare
 * (consumat la folosire). Întoarce metoda folosită sau null.
 */
export function verifySecondFactor(
  userId: string,
  code: string,
  timeMs?: number,
): "totp" | "recovery" | null {
  const user = getUser(userId);
  if (!user.totpEnabled || !user.totpSecret) return null;
  const trimmed = code.trim();
  if (/^\d{3}\s?\d{3}$/.test(trimmed)) {
    return checkTotpForUser(userId, user.totpSecret, trimmed, timeMs) ? "totp" : null;
  }
  const hashes: string[] = user.recoveryCodes ? JSON.parse(user.recoveryCodes) : [];
  const h = hashRecoveryCode(trimmed);
  let idx = -1;
  hashes.forEach((x, i) => {
    if (safeEqual(x, h) && idx === -1) idx = i;
  });
  if (idx === -1) return null;
  hashes.splice(idx, 1);
  getDb()
    .update(schema.users)
    .set({ recoveryCodes: JSON.stringify(hashes) })
    .where(eq(schema.users.id, userId))
    .run();
  return "recovery";
}

export function remainingRecoveryCodes(userId: string) {
  const user = getUser(userId);
  return user.recoveryCodes ? (JSON.parse(user.recoveryCodes) as string[]).length : 0;
}

function assertPassword(user: { passwordHash: string }, password: string) {
  if (!bcrypt.compareSync(password, user.passwordHash)) {
    throw new TwoFactorError("Parola curentă este incorectă", 403);
  }
}

/** Dezactivează 2FA: cere parola și un cod valid (TOTP sau recuperare). */
export function disableTotp(userId: string, password: string, code: string, timeMs?: number) {
  const user = getUser(userId);
  if (!user.totpEnabled) throw new TwoFactorError("Autentificarea în doi pași nu este activă");
  assertPassword(user, password);
  if (!verifySecondFactor(userId, code, timeMs)) throw new TwoFactorError("Cod incorect", 403);
  getDb()
    .update(schema.users)
    .set({ totpEnabled: false, totpSecret: null, recoveryCodes: null })
    .where(eq(schema.users.id, userId))
    .run();
  lastUsedCounter.delete(userId);
}

/** Generează coduri de recuperare noi (le invalidează pe cele vechi). */
export function regenerateRecoveryCodes(userId: string, password: string, code: string, timeMs?: number) {
  const user = getUser(userId);
  if (!user.totpEnabled) throw new TwoFactorError("Autentificarea în doi pași nu este activă");
  assertPassword(user, password);
  if (!verifySecondFactor(userId, code, timeMs)) throw new TwoFactorError("Cod incorect", 403);
  const codes = generateRecoveryCodes();
  getDb()
    .update(schema.users)
    .set({ recoveryCodes: JSON.stringify(codes.map(hashRecoveryCode)) })
    .where(eq(schema.users.id, userId))
    .run();
  return { recoveryCodes: codes };
}
