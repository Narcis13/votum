import { customAlphabet } from "nanoid";

const nano = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 16);

export function id(prefix: string) {
  return `${prefix}_${nano()}`;
}

export function signToken() {
  return customAlphabet(
    "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
    32,
  )();
}

export function apiKeyPlain() {
  return `votum_live_${customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 40)()}`;
}
