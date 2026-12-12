import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "crypto";

const DEV_SECRET = "deacord-dev-secret-change-me-in-production";

function secret() {
  const s = process.env.DEACORD_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("DEACORD_SECRET lipsește (obligatoriu în producție)");
  }
  return DEV_SECRET;
}

export function sha256(input: Buffer | string) {
  return createHash("sha256").update(input).digest("hex");
}

export function hmac(input: string, key: string = secret()) {
  return createHmac("sha256", key).update(input).digest("hex");
}

export function hashApiKey(key: string) {
  return sha256(`deacord-key:${key}`);
}

/** Hash pentru token-uri de unică folosință și coduri OTP (legat de secretul serverului). */
export function hashToken(token: string) {
  return hmac(`token:${token}`);
}

export function chainHash(prev: string | null, payload: string) {
  return sha256(`${prev ?? "genesis"}|${payload}`);
}

export function randomSalt(bytes = 16) {
  return randomBytes(bytes).toString("hex");
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/** AES-256-GCM pentru secrete stocate în DB (ex. secret TOTP). Format: iv.tag.ciphertext (base64url). */
export function encryptSecret(plain: string) {
  const key = createHash("sha256").update(`enc:${secret()}`).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

export function decryptSecret(payload: string) {
  const [iv, tag, enc] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
  const key = createHash("sha256").update(`enc:${secret()}`).digest();
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}
