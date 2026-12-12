/**
 * Normalizare documente încărcate → PDF.
 *
 *  - PDF: validat (nu criptat, nu corupt, cel puțin o pagină) și păstrat
 *    octet cu octet (hash-ul rămâne cel al fișierului trimis).
 *  - JPG / PNG: încadrat într-o pagină A4 (portret sau peisaj) cu pdf-lib.
 *  - DOCX / DOC / XLSX / XLS / ODT / ODS / RTF: convertit cu LibreOffice
 *    (`soffice --headless --convert-to pdf`) dacă binarul există
 *    (DEACORD_SOFFICE_PATH, apoi PATH). Altfel: eroare clară.
 *
 * Tipul se detectează după conținut (magic bytes), nu după extensie; numele
 * fișierului trimis de client nu e folosit niciodată pentru căi pe disc.
 */
import fs from "fs";
import os from "os";
import path from "path";
import { execFile } from "child_process";
import { PDFDocument } from "pdf-lib";

export class DocumentError extends Error {
  status = 400;
  code = "invalid_document";
  constructor(message: string) {
    super(message);
    this.name = "DocumentError";
  }
}

/** Limita absolută (indiferent de plan). Limita per plan se aplică în lib/envelopes. */
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const OFFICE_EXTENSIONS = ["docx", "doc", "xlsx", "xls", "odt", "ods", "rtf"] as const;
const OFFICE_TIMEOUT_MS = 90_000;

type Kind = "pdf" | "png" | "jpg" | "office" | "unknown";

function extensionOf(fileName: string) {
  return path.extname(fileName || "").replace(/^\./, "").toLowerCase();
}

function detectKind(fileName: string, buffer: Buffer): Kind {
  const head = buffer.subarray(0, 1024);
  if (head.toString("latin1").includes("%PDF-")) return "pdf";
  if (buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "png";
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
  const ext = extensionOf(fileName);
  const isZip = buffer.length > 4 && buffer.readUInt32BE(0) === 0x504b0304;
  const isOle = buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"));
  const isRtf = head.toString("latin1").startsWith("{\\rtf");
  if ((OFFICE_EXTENSIONS as readonly string[]).includes(ext) && (isZip || isOle || isRtf)) return "office";
  return "unknown";
}

/** Numele afișat al documentului (fără căi, cu extensia .pdf). */
export function displayPdfName(fileName: string) {
  const base = path.basename(String(fileName || "document").replace(/\\/g, "/")).trim();
  const withoutExt = base.replace(/\.[A-Za-z0-9]{1,5}$/, "").trim() || "document";
  return `${withoutExt.slice(0, 150)}.pdf`;
}

/** Validează un PDF și întoarce numărul de pagini. */
export async function inspectPdf(buffer: Buffer): Promise<number> {
  if (!buffer.subarray(0, 1024).toString("latin1").includes("%PDF-")) {
    throw new DocumentError("Fișierul nu este un PDF valid.");
  }
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(buffer, { updateMetadata: false });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/encrypt/i.test(msg)) {
      throw new DocumentError(
        "PDF-ul este protejat cu parolă sau criptat. Salvează-l fără parolă și încarcă-l din nou.",
      );
    }
    throw new DocumentError("PDF-ul este deteriorat sau nu poate fi citit.");
  }
  // pdf-lib citește /Encrypt doar din trailer; verificăm și dicționarele xref-stream de la final.
  const tail = buffer.subarray(Math.max(0, buffer.length - 8192)).toString("latin1");
  if (doc.isEncrypted || /\/Encrypt\s*(<<|\d+\s+\d+\s+R)/.test(tail)) {
    throw new DocumentError(
      "PDF-ul este protejat cu parolă sau criptat. Salvează-l fără parolă și încarcă-l din nou.",
    );
  }
  let pages: number;
  try {
    pages = doc.getPageCount();
    // Paginile trebuie să fie utilizabile la sigilare (copiere + desenare).
    for (const page of doc.getPages()) page.getSize();
  } catch {
    throw new DocumentError("PDF-ul este deteriorat sau nu poate fi citit.");
  }
  if (pages < 1) throw new DocumentError("PDF-ul nu are nicio pagină.");
  return pages;
}

async function imageToPdf(kind: "png" | "jpg", buffer: Buffer): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  let image;
  try {
    image = kind === "png" ? await pdf.embedPng(buffer) : await pdf.embedJpg(buffer);
  } catch {
    throw new DocumentError("Imaginea este deteriorată sau într-un format neacceptat.");
  }
  const A4: [number, number] = [595.28, 841.89];
  const landscape = image.width > image.height;
  const [pw, ph] = landscape ? [A4[1], A4[0]] : A4;
  const margin = 28;
  const scale = Math.min((pw - 2 * margin) / image.width, (ph - 2 * margin) / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  const page = pdf.addPage([pw, ph]);
  page.drawImage(image, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
  pdf.setProducer("DeAcord");
  pdf.setCreator("DeAcord");
  return Buffer.from(await pdf.save());
}

function isExecutable(p: string) {
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/**
 * Calea către binarul LibreOffice (`soffice`) sau null dacă nu e disponibil.
 * Ordine: DEACORD_SOFFICE_PATH, apoi PATH (soffice, libreoffice), apoi
 * locațiile standard pe macOS / Linux.
 */
export function officeConversionAvailable(): string | null {
  const explicit = process.env.DEACORD_SOFFICE_PATH;
  if (explicit) return isExecutable(explicit) ? explicit : null;
  const names = process.platform === "win32" ? ["soffice.exe", "soffice.com"] : ["soffice", "libreoffice"];
  const dirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (isExecutable(candidate)) return candidate;
    }
  }
  const known = [
    "/Applications/LibreOffice.app/Contents/MacOS/soffice",
    "/usr/lib/libreoffice/program/soffice",
    "/opt/libreoffice/program/soffice",
  ];
  return known.find(isExecutable) ?? null;
}

export const OFFICE_UNAVAILABLE_MESSAGE =
  "Conversia Word/Excel nu este disponibilă pe acest server. Salvează documentul ca PDF (Fișier → Salvare ca → PDF) și încarcă PDF-ul.";

async function officeToPdf(fileName: string, buffer: Buffer): Promise<Buffer> {
  const soffice = officeConversionAvailable();
  if (!soffice) throw new DocumentError(OFFICE_UNAVAILABLE_MESSAGE);
  const ext = extensionOf(fileName);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "deacord-convert-"));
  try {
    // Nume fix pe disc: nu folosim niciodată numele trimis de client.
    const input = path.join(work, `input.${ext}`);
    fs.writeFileSync(input, buffer);
    const profile = path.join(work, "profile");
    await new Promise<void>((resolve, reject) => {
      execFile(
        soffice,
        [
          `-env:UserInstallation=file://${profile.replace(/\\/g, "/")}`,
          "--headless",
          "--norestore",
          "--nolockcheck",
          "--convert-to",
          "pdf",
          "--outdir",
          work,
          input,
        ],
        { timeout: OFFICE_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 },
        (err) => (err ? reject(err) : resolve()),
      );
    }).catch(() => {
      throw new DocumentError("Conversia documentului în PDF a eșuat. Salvează-l ca PDF și încearcă din nou.");
    });
    const output = path.join(work, "input.pdf");
    if (!fs.existsSync(output)) {
      throw new DocumentError("Conversia documentului în PDF a eșuat. Salvează-l ca PDF și încearcă din nou.");
    }
    return fs.readFileSync(output);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/**
 * Transformă orice document acceptat într-un PDF semnabil.
 * Aruncă DocumentError (mesaj în română) pentru fișiere invalide.
 */
export async function normalizeToPdf(
  fileName: string,
  buffer: Buffer,
): Promise<{ buffer: Buffer; pageCount: number; fileName: string }> {
  if (!buffer?.length) throw new DocumentError("Fișierul este gol.");
  if (buffer.length > MAX_SOURCE_BYTES) {
    throw new DocumentError(`Fișierul depășește ${MAX_SOURCE_BYTES / 1024 / 1024} MB.`);
  }
  const kind = detectKind(fileName, buffer);
  let pdf: Buffer;
  switch (kind) {
    case "pdf":
      pdf = buffer;
      break;
    case "png":
    case "jpg":
      pdf = await imageToPdf(kind, buffer);
      break;
    case "office":
      pdf = await officeToPdf(fileName, buffer);
      break;
    default:
      throw new DocumentError(
        "Format neacceptat. Încarcă PDF, imagine (JPG, PNG) sau document Word/Excel/OpenDocument.",
      );
  }
  const pageCount = await inspectPdf(pdf);
  return { buffer: pdf, pageCount, fileName: displayPdfName(fileName) };
}
