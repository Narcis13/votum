import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

const SECRET =
  process.env.VOTUM_SECRET || "votum-dev-secret-change-me-in-production";

export function sha256(input: Buffer | string) {
  return createHash("sha256").update(input).digest("hex");
}

export function hmac(input: string) {
  return createHmac("sha256", SECRET).update(input).digest("hex");
}

export function hashApiKey(key: string) {
  return sha256(`votum-key:${key}`);
}

export function chainHash(prev: string | null, payload: string) {
  return sha256(`${prev ?? "genesis"}|${payload}`);
}

export function randomSalt(bytes = 16) {
  return randomBytes(bytes).toString("hex");
}

export function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
