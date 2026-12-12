/**
 * Fișierele plicurilor pe disc. Căile sunt construite DOAR din ID-uri generate
 * de server (niciodată din numele trimise de client) și sunt stocate relativ
 * la DATA_DIR, ca datele să poată fi mutate (volum Docker etc.).
 */
import fs from "fs";
import path from "path";
import { ATTACHMENT_DIR, DATA_DIR, SEALED_DIR, UPLOAD_DIR } from "../paths";

const SAFE_ID = /^[a-z]{2,5}_[a-z0-9]{8,32}$/;

function assertId(value: string) {
  if (!SAFE_ID.test(value)) throw new Error(`ID invalid pentru stocare: ${value}`);
}

function toStored(abs: string) {
  return path.relative(DATA_DIR, abs).split(path.sep).join("/");
}

/** Calea absolută a unui fișier stocat; refuză orice cale din afara DATA_DIR. */
export function resolveStored(stored: string): string {
  const abs = path.resolve(path.isAbsolute(stored) ? stored : path.join(DATA_DIR, stored));
  const root = path.resolve(DATA_DIR) + path.sep;
  if (!abs.startsWith(root)) throw new Error("Cale de fișier în afara directorului de date");
  return abs;
}

export function readStored(stored: string): Buffer {
  return fs.readFileSync(resolveStored(stored));
}

export function removeStored(stored: string | null | undefined) {
  if (!stored) return;
  try {
    fs.rmSync(resolveStored(stored), { force: true });
  } catch {
    // fișier deja șters / cale invalidă: nimic de făcut
  }
}

export function writeDocumentFile(envelopeId: string, documentId: string, buffer: Buffer): string {
  assertId(envelopeId);
  assertId(documentId);
  const dir = path.join(UPLOAD_DIR, envelopeId);
  fs.mkdirSync(dir, { recursive: true });
  const abs = path.join(dir, `${documentId}.pdf`);
  fs.writeFileSync(abs, buffer);
  return toStored(abs);
}

export function writeAttachmentFile(envelopeId: string, attachmentId: string, ext: string, buffer: Buffer): string {
  assertId(envelopeId);
  assertId(attachmentId);
  if (!/^(pdf|png|jpg)$/.test(ext)) throw new Error("Extensie de anexă invalidă");
  const dir = path.join(ATTACHMENT_DIR, envelopeId);
  fs.mkdirSync(dir, { recursive: true });
  const abs = path.join(dir, `${attachmentId}.${ext}`);
  fs.writeFileSync(abs, buffer);
  return toStored(abs);
}

/** Fișier sigilat cu nume unic (două sigilări concurente nu se suprascriu). */
export function writeSealedFile(envelopeId: string, buffer: Buffer): string {
  assertId(envelopeId);
  fs.mkdirSync(SEALED_DIR, { recursive: true });
  const abs = path.join(SEALED_DIR, `${envelopeId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`);
  fs.writeFileSync(abs, buffer);
  return toStored(abs);
}

export function removeEnvelopeDirs(envelopeId: string) {
  assertId(envelopeId);
  for (const dir of [path.join(UPLOAD_DIR, envelopeId), path.join(ATTACHMENT_DIR, envelopeId)]) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Nume de fișier sigur pentru antetul Content-Disposition. */
export function contentDisposition(kind: "inline" | "attachment", fileName: string) {
  const ascii = fileName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.\- ]+/g, "_")
    .slice(0, 150);
  return `${kind}; filename="${ascii || "document.pdf"}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
