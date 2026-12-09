import { PDFDocument, rgb, StandardFonts, AFRelationship } from "pdf-lib";
import fs from "fs";
import path from "path";
import { SignPdf } from "@signpdf/signpdf";
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib";
import { SUBFILTER_ETSI_CADES_DETACHED } from "@signpdf/utils";
import { sha256 } from "../crypto";
import { getSealIdentity } from "../pades/keystore";
import { VotumSealSigner } from "../pades/cms";
import { EVIDENCE_FILE_NAME, type Evidence } from "../verify/verify-pdf";

export type SealField = {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  type: string;
  value?: string | null;
  signaturePng?: string | null; // data URL
  typedName?: string | null;
};

export type SealInput = {
  sourcePath: string;
  outputPath: string;
  title: string;
  envelopeId: string;
  documentHash: string;
  signers: Array<{
    name: string;
    email: string;
    signedAt: string;
    ip?: string | null;
  }>;
  fields: SealField[];
  auditLines: Array<{ at: string; event: string; detail?: string | null }>;
  /** Dovezile complete, încorporate în PDF și acoperite de sigiliu. */
  evidence: Evidence;
  /** Momentul sigilării: apare în /M și în certificat. */
  sealedAt: Date;
};

function dataUrlToBytes(dataUrl: string) {
  const base64 = dataUrl.split(",")[1];
  return Buffer.from(base64, "base64");
}

function pdfSafe(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "?");
}

export async function sealDocument(input: SealInput) {
  const bytes = fs.readFileSync(input.sourcePath);
  const pdf = await PDFDocument.load(bytes);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  for (const field of input.fields) {
    const pageIndex = Math.max(0, field.page - 1);
    const page = pdf.getPage(pageIndex);
    const { width: pageW, height: pageH } = page.getSize();
    // Coordinates stored as percentages of page size (0-100)
    const x = (field.x / 100) * pageW;
    const y = pageH - (field.y / 100) * pageH - (field.height / 100) * pageH;
    const w = (field.width / 100) * pageW;
    const h = (field.height / 100) * pageH;

    if (field.type === "signature" && field.signaturePng) {
      try {
        const img = await pdf.embedPng(dataUrlToBytes(field.signaturePng));
        page.drawImage(img, { x, y, width: w, height: h });
      } catch {
        page.drawText(pdfSafe(field.typedName || "Semnat"), {
          x: x + 4,
          y: y + h / 2 - 6,
          size: 14,
          font: fontBold,
          color: rgb(0.05, 0.1, 0.2),
        });
      }
    } else if (field.type === "signature" && field.typedName) {
      page.drawText(pdfSafe(field.typedName), {
        x: x + 4,
        y: y + h / 2 - 6,
        size: Math.min(18, h * 0.45),
        font: fontBold,
        color: rgb(0.05, 0.1, 0.2),
      });
    } else if (field.type === "date") {
      page.drawText(
        pdfSafe(field.value || new Date().toLocaleDateString("en-GB")),
        {
          x: x + 2,
          y: y + h / 2 - 4,
          size: 10,
          font,
          color: rgb(0.1, 0.12, 0.16),
        },
      );
    } else if (field.value) {
      page.drawText(pdfSafe(field.value), {
        x: x + 2,
        y: y + h / 2 - 4,
        size: 10,
        font,
        color: rgb(0.1, 0.12, 0.16),
      });
    }

    // Subtle field underline
    page.drawLine({
      start: { x, y: y - 1 },
      end: { x: x + w, y: y - 1 },
      thickness: 0.5,
      color: rgb(0.12, 0.37, 1),
      opacity: 0.35,
    });
  }

  // Certificate page
  const cert = pdf.addPage([595, 842]);
  const { width, height } = cert.getSize();
  cert.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: rgb(0.95, 0.96, 0.97),
  });
  cert.drawText("VOTUM - Certificat de semnare", {
    x: 48,
    y: height - 64,
    size: 18,
    font: fontBold,
    color: rgb(0.04, 0.07, 0.12),
  });
  cert.drawText("Semnatura electronica simpla (SES) / eIDAS / Legea 214/2024", {
    x: 48,
    y: height - 86,
    size: 10,
    font,
    color: rgb(0.35, 0.4, 0.48),
  });

  const meta = [
    `Document: ${input.title}`,
    `Envelope ID: ${input.envelopeId}`,
    `Hash document original (SHA-256): ${input.documentHash}`,
    `Sigilat: ${input.sealedAt.toISOString()}`,
    "",
    "Semnatari:",
    ...input.signers.map(
      (s, i) =>
        `  ${i + 1}. ${s.name} <${s.email}> / ${s.signedAt}${s.ip ? ` / IP ${s.ip}` : ""}`,
    ),
    "",
    "Jurnal de audit (extras):",
    ...input.auditLines.slice(0, 18).map(
      (a) => `  ${a.at} / ${a.event}${a.detail ? ` - ${a.detail}` : ""}`,
    ),
    "",
    "Nota juridica: acest document poarta o semnatura electronica simpla",
    "in sensul art. 3 pct. 10 eIDAS si art. 2 alin. (2) lit. b) din Legea 214/2024.",
    "Produce efecte juridice si poate fi folosita ca mijloc de proba (art. 3 alin. (1)).",
    "",
    "Integritate si verificare offline:",
    "  - PDF-ul poarta un sigiliu electronic PAdES (ETSI.CAdES.detached, SHA-256)",
    "    aplicat de Votum; orice modificare ulterioara invalideaza sigiliul.",
    `  - Dovezile complete sunt incorporate ca fisier atasat: ${EVIDENCE_FILE_NAME}`,
    "    (semnatari, consimtamant, IP/UA, jurnal de audit cu hash-uri inlantuite).",
    "  - Verificare fara internet: Adobe Reader (panoul Semnaturi), pagina /verify",
    "    sau `node scripts/votum-verify.ts document.pdf --trust votum-root.pem`.",
  ].map(pdfSafe);

  let y = height - 120;
  for (const line of meta) {
    cert.drawText(line.slice(0, 95), {
      x: 48,
      y,
      size: 9,
      font,
      color: rgb(0.1, 0.12, 0.16),
    });
    y -= 14;
  }

  cert.drawText("VOTUM SEALED", {
    x: width - 180,
    y: 48,
    size: 12,
    font: fontBold,
    color: rgb(0.89, 0.23, 0.18),
  });

  // Dovezile intră în PDF *înainte* de semnare => sunt acoperite de sigiliu.
  await pdf.attach(
    Buffer.from(JSON.stringify(input.evidence, null, 2), "utf8"),
    EVIDENCE_FILE_NAME,
    {
      mimeType: "application/json",
      description: "Dovezi de semnare Votum (audit, consimtamant, hash-uri)",
      creationDate: input.sealedAt,
      modificationDate: input.sealedAt,
      afRelationship: AFRelationship.Supplement,
    },
  );
  pdf.setProducer("Votum");
  pdf.setModificationDate(input.sealedAt);

  const identity = getSealIdentity();
  pdflibAddPlaceholder({
    pdfDoc: pdf,
    reason: `Sigiliu Votum - envelope ${input.envelopeId}`,
    contactInfo: "verify@votum.app",
    name: "Votum Electronic Seal",
    location: "RO",
    signingTime: input.sealedAt,
    signatureLength: 16384, // loc și pentru timestamp RFC 3161 (PAdES B-T)
    subFilter: SUBFILTER_ETSI_CADES_DETACHED,
    appName: "Votum",
  });
  const unsigned = Buffer.from(await pdf.save({ useObjectStreams: false }));
  const sealed = await new SignPdf().sign(unsigned, new VotumSealSigner(identity));

  fs.mkdirSync(path.dirname(input.outputPath), { recursive: true });
  fs.writeFileSync(input.outputPath, sealed);
  return {
    sealedHash: sha256(sealed),
    bytes: sealed,
  };
}
