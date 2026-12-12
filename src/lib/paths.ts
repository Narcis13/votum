import fs from "fs";
import path from "path";

/** Rădăcina datelor persistente (DB, fișiere, chei). În producție: volum montat. */
export const DATA_DIR = process.env.DEACORD_DATA_DIR
  ? path.resolve(process.env.DEACORD_DATA_DIR)
  : path.join(process.cwd(), "data");

export const DB_PATH = path.join(DATA_DIR, "deacord.db");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
export const SEALED_DIR = path.join(DATA_DIR, "sealed");
export const TEMPLATE_DIR = path.join(DATA_DIR, "templates");
export const ATTACHMENT_DIR = path.join(DATA_DIR, "attachments");
export const KEYS_DIR = path.join(DATA_DIR, "keys");

export function ensureDataDirs() {
  for (const dir of [DATA_DIR, UPLOAD_DIR, SEALED_DIR, TEMPLATE_DIR, ATTACHMENT_DIR, KEYS_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * URL-ul public al aplicației, fără slash final.
 * DEACORD_APP_URL se citește la rulare; NEXT_PUBLIC_APP_URL este înghețat de
 * Next la build, deci singur nu ajunge pentru linkurile din emailuri.
 */
export function appUrl() {
  const runtime = process.env["DEACORD_APP_URL"];
  return (runtime || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}
