/**
 * Coduri OTP de unică folosință pentru semnătura avansată.
 * 6 cifre, stocate doar ca hash (hashToken), valabile 10 minute,
 * maxim 5 încercări per cod, retrimitere după cel puțin 45 de secunde.
 */
import { randomInt } from "crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "./db";
import { hashToken, safeEqual } from "./crypto";
import { id } from "./ids";

export const OTP_TTL_MS = 10 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 45_000;

export class OtpError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "OtpError";
  }
}

export function generateOtpCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function codeHash(signerId: string, code: string) {
  return hashToken(`otp:${signerId}:${code}`);
}

export function latestOtp(signerId: string) {
  return (
    getDb()
      .select()
      .from(schema.otpCodes)
      .where(eq(schema.otpCodes.signerId, signerId))
      .orderBy(desc(schema.otpCodes.createdAt))
      .get() ?? null
  );
}

/** Ultimul cod confirmat (pentru dovezi: canal + destinație). */
export function verifiedOtp(signerId: string) {
  return (
    getDb()
      .select()
      .from(schema.otpCodes)
      .where(and(eq(schema.otpCodes.signerId, signerId)))
      .orderBy(desc(schema.otpCodes.usedAt))
      .all()
      .find((c) => c.usedAt) ?? null
  );
}

/** Emite un cod nou (invalidează codurile anterioare nefolosite). Respectă pauza de retrimitere. */
export function issueOtp(signerId: string, channel: string, destination: string, now = new Date()) {
  const code = generateOtpCode();
  const run = () => {
    const last = latestOtp(signerId);
    if (last && now.getTime() - last.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
      const retryAfter = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now.getTime() - last.createdAt.getTime())) / 1000);
      throw new OtpError(`Poți cere un cod nou peste ${secondsRo(retryAfter)}.`, 429, "otp_cooldown", { retryAfter });
    }
    const db = getDb();
    // Codurile anterioare nefolosite devin inutilizabile.
    db.update(schema.otpCodes)
      .set({ attempts: OTP_MAX_ATTEMPTS })
      .where(and(eq(schema.otpCodes.signerId, signerId), isNull(schema.otpCodes.usedAt)))
      .run();
    const row = {
      id: id("otp"),
      signerId,
      codeHash: codeHash(signerId, code),
      channel,
      destination,
      attempts: 0,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      usedAt: null,
      createdAt: now,
    };
    db.insert(schema.otpCodes).values(row).run();
    return row;
  };
  const sqlite = getSqlite();
  const row = sqlite.inTransaction ? run() : sqlite.transaction(run).immediate();
  return { code, id: row.id, expiresAt: row.expiresAt, resendAfter: new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS) };
}

export type OtpCheck =
  | { ok: true; codeId: string; channel: string; destination: string }
  | { ok: false; reason: "none" | "expired" | "too_many" | "invalid"; attemptsLeft: number };

/** Verifică un cod. Incrementarea încercărilor e atomică. */
export function checkOtp(signerId: string, code: string, now = new Date()): OtpCheck {
  const run = (): OtpCheck => {
    const last = latestOtp(signerId);
    if (!last || last.usedAt) return { ok: false, reason: "none", attemptsLeft: 0 };
    if (last.attempts >= OTP_MAX_ATTEMPTS) return { ok: false, reason: "too_many", attemptsLeft: 0 };
    if (last.expiresAt.getTime() < now.getTime()) return { ok: false, reason: "expired", attemptsLeft: 0 };
    const db = getDb();
    const normalized = String(code ?? "").replace(/\D/g, "");
    if (normalized.length === 6 && safeEqual(codeHash(signerId, normalized), last.codeHash)) {
      db.update(schema.otpCodes).set({ usedAt: now }).where(eq(schema.otpCodes.id, last.id)).run();
      return { ok: true, codeId: last.id, channel: last.channel, destination: last.destination };
    }
    const attempts = last.attempts + 1;
    db.update(schema.otpCodes).set({ attempts }).where(eq(schema.otpCodes.id, last.id)).run();
    return {
      ok: false,
      reason: attempts >= OTP_MAX_ATTEMPTS ? "too_many" : "invalid",
      attemptsLeft: Math.max(0, OTP_MAX_ATTEMPTS - attempts),
    };
  };
  const sqlite = getSqlite();
  return sqlite.inTransaction ? run() : sqlite.transaction(run).immediate();
}

/** Invalidează toate codurile active ale unui semnatar (ex. după schimbarea telefonului). */
export function revokeOtps(signerId: string) {
  getDb()
    .update(schema.otpCodes)
    .set({ attempts: OTP_MAX_ATTEMPTS })
    .where(and(eq(schema.otpCodes.signerId, signerId), isNull(schema.otpCodes.usedAt)))
    .run();
}

/** „1 secundă”, „5 secunde”, „45 de secunde” (numeralele ≥ 20 cer „de”). */
export function secondsRo(n: number): string {
  const unit = n === 1 ? "secundă" : "secunde";
  const mod = n % 100;
  return n >= 20 && (mod === 0 || mod >= 20) ? `${n} de ${unit}` : `${n} ${unit}`;
}
