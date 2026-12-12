import { customAlphabet } from "nanoid";

const nano = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 16);
const tokenAlphabet = customAlphabet(
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  32,
);
const keyAlphabet = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 40);

/** Prefixe: usr org mem inv ses tok key env doc sgn otp fld att aud tpl tdoc tfld blk whk whd msg */
export function id(prefix: string) {
  return `${prefix}_${nano()}`;
}

export function signToken() {
  return tokenAlphabet();
}

export function apiKeyPlain(mode: "live" | "test" = "live") {
  return `deacord_${mode}_${keyAlphabet()}`;
}

export function webhookSecret() {
  return `whsec_${keyAlphabet()}`;
}
