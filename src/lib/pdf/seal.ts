/**
 * Sigilarea unui plic finalizat:
 *   documente unite (în ordine) → câmpuri completate (semnături, inițiale,
 *   date, text, bife, ștampile) → filigran TEST (dacă e cazul) →
 *   certificat de finalizare → dovezi JSON + anexe încorporate →
 *   sigiliu PAdES (ETSI.CAdES.detached, opțional cu marcă temporală RFC 3161).
 *
 * Modul pur: nu atinge baza de date. Primește tot ce are nevoie în SealInput.
 */
import {
  AFRelationship,
  PDFDocument,
  PDFPage,
  concatTransformationMatrix,
  degrees,
  popGraphicsState,
  pushGraphicsState,
  rgb,
} from "pdf-lib";
import { SignPdf } from "@signpdf/signpdf";
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib";
import { SUBFILTER_ETSI_CADES_DETACHED } from "@signpdf/utils";
import { sha256 } from "../crypto";
import { getSealIdentity } from "../pades/keystore";
import { DeacordSealSigner } from "../pades/cms";
import { EVIDENCE_FILE_NAME, type Evidence } from "../verify/verify-pdf";
import { embedFonts, type Fonts } from "./fonts";
import { appendCertificate, type CertificateImage } from "./certificate";

export const SEAL_NAME = "DeAcord Electronic Seal";

export type RenderField = {
  documentId: string;
  type: string;
  page: number;
  /** Procente 0–100, origine stânga-sus. */
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string | null;
  image?: CertificateImage | null;
  checked?: boolean;
};

export type SealInput = {
  evidence: Evidence;
  /** În ordinea din plic. */
  documents: Array<{ id: string; buffer: Buffer }>;
  fields: RenderField[];
  signatureImages: Record<string, CertificateImage | null>;
  attachments: Array<{ embeddedAs: string; buffer: Buffer; mimeType: string; description: string }>;
};

export type SealResult = {
  bytes: Buffer;
  sha256: string;
  pageCount: number;
  documentPages: number;
  timestamp: { ok: boolean; error?: string } | null;
};

/** Detectează PNG / JPEG după primii octeți. */
export function imageKind(bytes: Uint8Array): "png" | "jpg" | null {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  return null;
}

/**
 * Desenează în coordonatele *vizuale* ale paginii (cum o vede utilizatorul în
 * viewer: ține cont de /Rotate și de originea CropBox), origine stânga-jos.
 */
function drawInVisualSpace(page: PDFPage, draw: (width: number, height: number) => void) {
  const box = page.getCropBox();
  const angle = ((page.getRotation().angle % 360) + 360) % 360;
  const W = box.width;
  const H = box.height;
  let m: [number, number, number, number, number, number];
  let vw = W;
  let vh = H;
  if (angle === 90) {
    m = [0, 1, -1, 0, W, 0];
    vw = H;
    vh = W;
  } else if (angle === 180) {
    m = [-1, 0, 0, -1, W, H];
  } else if (angle === 270) {
    m = [0, -1, 1, 0, 0, H];
    vw = H;
    vh = W;
  } else {
    m = [1, 0, 0, 1, 0, 0];
  }
  m[4] += box.x;
  m[5] += box.y;
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...m));
  draw(vw, vh);
  page.pushOperators(popGraphicsState());
}

function fitText(font: Fonts["regular"], text: string, maxW: number, maxSize: number, minSize = 5) {
  let size = maxSize;
  while (size > minSize && font.widthOfTextAtSize(text, size) > maxW) size -= 0.5;
  let out = text;
  if (font.widthOfTextAtSize(out, size) > maxW) {
    while (out.length > 1 && font.widthOfTextAtSize(out + "…", size) > maxW) out = out.slice(0, -1);
    out += "…";
  }
  return { text: out, size };
}

async function renderField(pdf: PDFDocument, page: PDFPage, fonts: Fonts, f: RenderField) {
  const image = f.image
    ? await (f.image.kind === "png" ? pdf.embedPng(f.image.bytes) : pdf.embedJpg(f.image.bytes)).catch(() => null)
    : null;
  drawInVisualSpace(page, (pw, ph) => {
    const w = (f.width / 100) * pw;
    const h = (f.height / 100) * ph;
    const x = (f.x / 100) * pw;
    const y = ph - (f.y / 100) * ph - h;
    const ink = rgb(0.06, 0.14, 0.38);

    if (f.type === "checkbox") {
      const s = Math.min(w, h) * 0.9;
      const bx = x + (w - s) / 2;
      const by = y + (h - s) / 2;
      page.drawRectangle({ x: bx, y: by, width: s, height: s, borderColor: rgb(0.2, 0.22, 0.28), borderWidth: Math.max(0.6, s / 18) });
      if (f.checked) {
        const t = Math.max(1, s / 9);
        page.drawLine({ start: { x: bx + s * 0.2, y: by + s * 0.52 }, end: { x: bx + s * 0.42, y: by + s * 0.28 }, thickness: t, color: ink });
        page.drawLine({ start: { x: bx + s * 0.42, y: by + s * 0.28 }, end: { x: bx + s * 0.82, y: by + s * 0.76 }, thickness: t, color: ink });
      }
      return;
    }

    if (image) {
      const scale = Math.min(w / image.width, h / image.height);
      const iw = image.width * scale;
      const ih = image.height * scale;
      page.drawImage(image, { x: x + (w - iw) / 2, y: y + (h - ih) / 2, width: iw, height: ih });
      return;
    }

    const raw = fonts.safe(f.text ?? "").replace(/\n/g, " ").trim();
    if (!raw) return;
    const isSignature = f.type === "signature" || f.type === "initials";
    const font = isSignature ? fonts.bold : fonts.regular;
    const { text, size } = fitText(font, raw, w - 4, Math.min(isSignature ? 22 : 11, h * (isSignature ? 0.62 : 0.7)));
    page.drawText(text, {
      x: x + 2,
      y: y + (h - size) / 2 + size * 0.22,
      size,
      font,
      color: isSignature ? ink : rgb(0.08, 0.09, 0.12),
    });
  });
}

function drawWatermarkAndStamp(page: PDFPage, fonts: Fonts, envelopeId: string, testMode: boolean) {
  drawInVisualSpace(page, (pw, ph) => {
    const stamp = `DeAcord · ${envelopeId}`;
    page.drawText(stamp, { x: 10, y: 8, size: 6, font: fonts.regular, color: rgb(0.55, 0.58, 0.63) });
    if (testMode) {
      const size = Math.min(pw, ph) * 0.28;
      const tw = fonts.bold.widthOfTextAtSize("TEST", size);
      const rad = Math.PI / 4;
      page.drawText("TEST", {
        x: pw / 2 - (tw / 2) * Math.cos(rad) + (size / 3) * Math.sin(rad),
        y: ph / 2 - (tw / 2) * Math.sin(rad) - (size / 3) * Math.cos(rad),
        size,
        font: fonts.bold,
        color: rgb(0.85, 0.1, 0.1),
        opacity: 0.16,
        rotate: degrees(45),
      });
    }
  });
}

export async function sealEnvelopePdf(input: SealInput): Promise<SealResult> {
  const { evidence } = input;
  const sealedAt = new Date(evidence.sealedAt);
  const pdf = await PDFDocument.create();
  const fonts = await embedFonts(pdf);

  // 1) unim documentele
  const pagesByDoc = new Map<string, PDFPage[]>();
  for (const doc of input.documents) {
    const src = await PDFDocument.load(doc.buffer, { updateMetadata: false });
    const copied = await pdf.copyPages(src, src.getPageIndices());
    const added = copied.map((p) => pdf.addPage(p));
    pagesByDoc.set(doc.id, added);
  }
  const documentPages = pdf.getPageCount();

  // 2) câmpurile completate
  for (const field of input.fields) {
    const page = pagesByDoc.get(field.documentId)?.[field.page - 1];
    if (!page) continue;
    await renderField(pdf, page, fonts, field);
  }

  // 3) identificatorul plicului pe fiecare pagină + filigran TEST
  for (const pages of pagesByDoc.values()) {
    for (const page of pages) drawWatermarkAndStamp(page, fonts, evidence.envelopeId, evidence.testMode);
  }

  // 4) certificatul de finalizare
  await appendCertificate({
    pdf,
    fonts,
    evidence,
    signatureImages: input.signatureImages,
    documentPages,
  });

  // 5) dovezi + anexe încorporate *înainte* de sigilare => acoperite de sigiliu
  await pdf.attach(Buffer.from(JSON.stringify(evidence, null, 2), "utf8"), EVIDENCE_FILE_NAME, {
    mimeType: "application/json",
    description: "Dovezi de semnare DeAcord (documente, semnatari, OTP, audit înlănțuit)",
    creationDate: sealedAt,
    modificationDate: sealedAt,
    afRelationship: AFRelationship.Supplement,
  });
  for (const a of input.attachments) {
    await pdf.attach(a.buffer, a.embeddedAs, {
      mimeType: a.mimeType,
      description: a.description,
      creationDate: sealedAt,
      modificationDate: sealedAt,
      afRelationship: AFRelationship.Supplement,
    });
  }

  pdf.setTitle(fonts.safe(evidence.title).replace(/\n/g, " "), { showInWindowTitleBar: true });
  pdf.setSubject(`Plic DeAcord ${evidence.envelopeId}`);
  pdf.setProducer("DeAcord");
  pdf.setCreator("DeAcord");
  pdf.setCreationDate(sealedAt);
  pdf.setModificationDate(sealedAt);
  pdf.setLanguage("ro-RO");

  // 6) sigiliul PAdES
  const identity = getSealIdentity();
  pdflibAddPlaceholder({
    pdfDoc: pdf,
    reason: `Sigiliu DeAcord — plic ${evidence.envelopeId}`,
    contactInfo: "verificare@deacord.eu",
    name: SEAL_NAME,
    location: "RO",
    signingTime: sealedAt,
    signatureLength: 20000, // loc și pentru marca temporală RFC 3161 (PAdES B-T)
    subFilter: SUBFILTER_ETSI_CADES_DETACHED,
    appName: "DeAcord",
  });
  const pageCount = pdf.getPageCount();
  const unsigned = Buffer.from(await pdf.save({ useObjectStreams: false }));
  const signer = new DeacordSealSigner(identity);
  const sealed = await new SignPdf().sign(unsigned, signer);
  return { bytes: sealed, sha256: sha256(sealed), pageCount, documentPages, timestamp: signer.timestamp };
}
