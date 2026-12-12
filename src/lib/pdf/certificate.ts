/**
 * Certificatul de finalizare DeAcord: pagini A4 adăugate la finalul PDF-ului
 * sigilat. Se generează exclusiv din dovezi (Evidence) + imaginile
 * semnăturilor, cu paginare reală — jurnalul de audit nu e trunchiat niciodată.
 */
import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, type RGB } from "pdf-lib";
import type { Evidence } from "../verify/verify-pdf";
import { EVIDENCE_FILE_NAME } from "../verify/verify-pdf";
import type { Fonts } from "./fonts";
import {
  CHANNEL_LABEL,
  METHOD_LABEL,
  SIGNATURE_LEVEL_LABEL,
  auditLabel,
  formatBoth,
  formatDateTimeRo,
  formatUtc,
  summarizeUserAgent,
} from "./format";

const A4: [number, number] = [595.28, 841.89];
const M = { left: 48, right: 48, top: 56, bottom: 64 };
const CONTENT_W = A4[0] - M.left - M.right;

const C = {
  ink: rgb(0.07, 0.08, 0.1),
  text: rgb(0.17, 0.19, 0.23),
  muted: rgb(0.42, 0.46, 0.53),
  faint: rgb(0.6, 0.63, 0.68),
  line: rgb(0.86, 0.88, 0.91),
  accent: rgb(0.31, 0.55, 1),
  panel: rgb(0.965, 0.972, 0.98),
  danger: rgb(0.82, 0.16, 0.16),
  ok: rgb(0.1, 0.55, 0.3),
};

export type CertificateImage = { bytes: Uint8Array; kind: "png" | "jpg" };

type TextOpts = { size?: number; font?: PDFFont; color?: RGB; x?: number; width?: number; lineGap?: number };

/** Împarte textul pe rânduri care încap în `maxWidth` (sparge și cuvintele lungi, ex. hash-uri). */
export function wrapText(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let line = "";
    const pushWord = (word: string) => {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
        return;
      }
      if (line) lines.push(line);
      line = "";
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        line = word;
        return;
      }
      // Cuvânt mai lung decât rândul: îl spargem pe caractere.
      let chunk = "";
      for (const ch of word) {
        if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth && chunk) {
          lines.push(chunk);
          chunk = "";
        }
        chunk += ch;
      }
      line = chunk;
    };
    for (const word of words) pushWord(word);
    lines.push(line);
  }
  return lines;
}

class Writer {
  pages: PDFPage[] = [];
  page!: PDFPage;
  y = 0;

  constructor(
    private pdf: PDFDocument,
    private fonts: Fonts,
    private header: (page: PDFPage) => void,
  ) {
    this.newPage();
  }

  newPage() {
    this.page = this.pdf.addPage(A4);
    this.pages.push(this.page);
    this.header(this.page);
    this.y = A4[1] - M.top - 26;
  }

  ensure(height: number) {
    if (this.y - height < M.bottom) this.newPage();
  }

  lineHeight(size: number, gap = 0.45) {
    return size * (1 + gap);
  }

  /** Scrie text cu încadrare automată; întoarce înălțimea folosită. */
  text(raw: string, opts: TextOpts = {}) {
    const size = opts.size ?? 9;
    const font = opts.font ?? this.fonts.regular;
    const x = opts.x ?? M.left;
    const width = opts.width ?? CONTENT_W - (x - M.left);
    const lh = this.lineHeight(size, opts.lineGap);
    const lines = wrapText(font, this.fonts.safe(raw), size, width);
    for (const line of lines) {
      this.ensure(lh);
      this.page.drawText(line, { x, y: this.y - size, size, font, color: opts.color ?? C.text });
      this.y -= lh;
    }
    return lines.length * lh;
  }

  measure(raw: string, opts: TextOpts = {}) {
    const size = opts.size ?? 9;
    const font = opts.font ?? this.fonts.regular;
    const x = opts.x ?? M.left;
    const width = opts.width ?? CONTENT_W - (x - M.left);
    return wrapText(font, this.fonts.safe(raw), size, width).length * this.lineHeight(size, opts.lineGap);
  }

  gap(h: number) {
    this.y -= h;
  }

  hairline(color = C.line) {
    this.page.drawLine({
      start: { x: M.left, y: this.y },
      end: { x: A4[0] - M.right, y: this.y },
      thickness: 0.6,
      color,
    });
  }

  section(title: string, minFollowing = 60) {
    this.ensure(34 + minFollowing);
    this.gap(14);
    this.page.drawText(this.fonts.safe(title.toUpperCase()), {
      x: M.left,
      y: this.y - 8,
      size: 8,
      font: this.fonts.bold,
      color: C.accent,
    });
    this.gap(14);
    this.hairline();
    this.gap(8);
  }

  /** Rând „etichetă — valoare” pe două coloane. */
  fact(label: string, value: string, opts: { labelWidth?: number; x?: number; width?: number; color?: RGB } = {}) {
    const x = opts.x ?? M.left;
    const labelWidth = opts.labelWidth ?? 130;
    const width = opts.width ?? CONTENT_W - (x - M.left);
    const valueX = x + labelWidth;
    const valueW = width - labelWidth;
    const h = Math.max(this.measure(value, { x: valueX, width: valueW }), this.lineHeight(9));
    this.ensure(Math.min(h, 200));
    const top = this.y;
    this.page.drawText(this.fonts.safe(label), { x, y: top - 9, size: 8.5, font: this.fonts.regular, color: C.muted });
    this.text(value, { x: valueX, width: valueW, color: opts.color });
    if (this.y > top - this.lineHeight(9)) this.y = top - this.lineHeight(9);
    this.gap(1.5);
  }
}

export async function appendCertificate(params: {
  pdf: PDFDocument;
  fonts: Fonts;
  evidence: Evidence;
  signatureImages: Record<string, CertificateImage | null>;
  /** Pagini în documentele semnate (certificatul începe după ele). */
  documentPages: number;
}) {
  const { pdf, fonts, evidence } = params;
  const sealedAt = new Date(evidence.sealedAt);

  const header = (page: PDFPage) => {
    const top = A4[1] - 34;
    page.drawCircle({ x: M.left + 3.5, y: top + 4, size: 3.5, color: C.accent });
    page.drawText("deacord", { x: M.left + 11, y: top, size: 14, font: fonts.bold, color: C.ink });
    const right = "Certificat de finalizare și semnare electronică";
    const w = fonts.regular.widthOfTextAtSize(right, 8);
    page.drawText(right, { x: A4[0] - M.right - w, y: top + 2, size: 8, font: fonts.regular, color: C.muted });
    page.drawLine({
      start: { x: M.left, y: top - 10 },
      end: { x: A4[0] - M.right, y: top - 10 },
      thickness: 0.6,
      color: C.line,
    });
    if (evidence.testMode) {
      const label = "PLIC DE TEST — FĂRĂ VALOARE JURIDICĂ";
      const lw = fonts.bold.widthOfTextAtSize(label, 8);
      page.drawText(label, { x: (A4[0] - lw) / 2, y: top + 2, size: 8, font: fonts.bold, color: C.danger });
    }
  };

  const w = new Writer(pdf, fonts, header);

  // ---------------------------------------------------------------- antet
  w.text("CERTIFICAT DE FINALIZARE", { size: 8, font: fonts.bold, color: C.accent });
  w.gap(2);
  w.text(evidence.title, { size: 18, font: fonts.bold, color: C.ink, lineGap: 0.3 });
  w.gap(4);
  w.text(
    `Toți semnatarii au semnat. Documentul de mai sus, împreună cu acest certificat, poartă un sigiliu electronic PAdES aplicat de DeAcord la ${formatDateTimeRo(sealedAt)} (ora României).`,
    { size: 9.5, color: C.text },
  );
  w.gap(10);

  const signers = evidence.signers.filter((s) => s.role === "signer");
  const ccs = evidence.signers.filter((s) => s.role === "cc");
  w.fact("ID plic", evidence.envelopeId);
  w.fact("Expeditor", [evidence.sender.name, evidence.sender.email, evidence.sender.organization].filter(Boolean).join(" · "));
  w.fact("Creat", formatBoth(new Date(evidence.createdAt)));
  if (evidence.sentAt) w.fact("Trimis la semnat", formatBoth(new Date(evidence.sentAt)));
  w.fact("Finalizat și sigilat", formatBoth(sealedAt));
  w.fact("Nivel semnătură", SIGNATURE_LEVEL_LABEL[evidence.signatureLevel] ?? evidence.signatureLevel);
  w.fact(
    "Ordinea semnării",
    evidence.signingOrder === "sequential" ? "Secvențială (fiecare semnatar după cel anterior)" : "Paralelă",
  );
  w.fact(
    "Conținut",
    `${evidence.documents.length} ${evidence.documents.length === 1 ? "document" : "documente"} · ${params.documentPages} ${params.documentPages === 1 ? "pagină" : "pagini"} · ${signers.length} ${signers.length === 1 ? "semnatar" : "semnatari"}`,
  );
  if (evidence.testMode) {
    w.fact("Mod", "Plic de test: semnăturile nu au valoare juridică.", { color: C.danger });
  }

  // ----------------------------------------------------------- documente
  w.section("Documente semnate");
  for (const doc of evidence.documents) {
    w.ensure(36);
    const pages =
      doc.pages === 1 ? `pagina ${doc.firstPage}` : `paginile ${doc.firstPage}–${doc.firstPage + doc.pages - 1}`;
    w.text(`${doc.index + 1}. ${doc.fileName}`, { size: 9.5, font: fonts.bold, color: C.ink });
    w.text(`${doc.pages} ${doc.pages === 1 ? "pagină" : "pagini"} · ${pages} din acest PDF · ${formatBytes(doc.sizeBytes)}`, {
      size: 8.5,
      color: C.muted,
    });
    w.text(`SHA-256 original: ${doc.sha256}`, { size: 8, color: C.muted });
    w.gap(5);
  }

  // ----------------------------------------------------------- semnatari
  w.section("Semnatari", 120);
  const images = new Map<string, PDFImage>();
  for (const [signerId, img] of Object.entries(params.signatureImages)) {
    if (!img) continue;
    try {
      images.set(signerId, img.kind === "png" ? await pdf.embedPng(img.bytes) : await pdf.embedJpg(img.bytes));
    } catch {
      // imagine invalidă: certificatul afișează doar numele tastat
    }
  }

  for (const [i, s] of signers.entries()) {
    w.ensure(150);
    const top = w.y;
    const boxPage = w.page;
    const boxX = A4[0] - M.right - 150;
    w.text(`${i + 1}. ${s.name}`, { size: 11, font: fonts.bold, color: C.ink, width: CONTENT_W - 160 });
    w.gap(2);
    const factOpts = { width: CONTENT_W - 160, labelWidth: 110 };
    const contact = [s.email, s.phone].filter(Boolean).join(" · ") || "—";
    w.fact("Contact", contact, factOpts);
    w.fact("Invitație prin", CHANNEL_LABEL[s.channel] ?? s.channel, factOpts);
    if (s.notifiedAt) w.fact("Notificat", formatDateTimeRo(new Date(s.notifiedAt)), factOpts);
    if (s.viewedAt) w.fact("Deschis", formatDateTimeRo(new Date(s.viewedAt)), factOpts);
    if (s.signedAt) {
      const at = new Date(s.signedAt);
      w.fact("Semnat", `${formatDateTimeRo(at)} (ora României)\n${formatUtc(at)}`, factOpts);
    }
    w.fact("Semnătură", s.method ? `${METHOD_LABEL[s.method] ?? s.method}${s.typedName ? ` · „${s.typedName}”` : ""}` : "—", factOpts);
    if (s.otp) {
      w.fact(
        "Verificare OTP",
        `Cod unic confirmat prin ${CHANNEL_LABEL[s.otp.channel] ?? s.otp.channel} la ${s.otp.destination}, ${formatDateTimeRo(new Date(s.otp.verifiedAt))}`,
        factOpts,
      );
    }
    w.fact("Adresă IP", s.ip ?? "—", factOpts);
    w.fact("Dispozitiv", summarizeUserAgent(s.userAgent), factOpts);
    if (s.userAgent) w.fact("User-Agent", s.userAgent, { ...factOpts, color: C.muted });
    if (s.signatureImageSha256) w.fact("Hash imagine", s.signatureImageSha256, { ...factOpts, color: C.muted });

    // Caseta cu semnătura, în dreapta (pe pagina pe care a început blocul).
    const boxH = 58;
    boxPage.drawRectangle({
      x: boxX,
      y: top - boxH - 4,
      width: 150,
      height: boxH,
      borderColor: C.line,
      borderWidth: 0.6,
      color: C.panel,
    });
    const image = images.get(s.id);
    if (image) {
      const scale = Math.min(140 / image.width, (boxH - 10) / image.height);
      const iw = image.width * scale;
      const ih = image.height * scale;
      boxPage.drawImage(image, { x: boxX + (150 - iw) / 2, y: top - 4 - boxH + (boxH - ih) / 2, width: iw, height: ih });
    } else if (s.typedName) {
      const text = fonts.safe(s.typedName);
      let size = 16;
      while (size > 7 && fonts.bold.widthOfTextAtSize(text, size) > 138) size -= 1;
      boxPage.drawText(text, {
        x: boxX + (150 - fonts.bold.widthOfTextAtSize(text, size)) / 2,
        y: top - 4 - boxH / 2 - size / 3,
        size,
        font: fonts.bold,
        color: rgb(0.06, 0.14, 0.38),
      });
    }

    if (s.consentText) {
      w.gap(2);
      w.text(`Consimțământ exprimat: „${s.consentText}”`, { size: 8, color: C.muted });
    }
    if (w.page === boxPage && w.y > top - boxH - 8) w.y = top - boxH - 8;
    w.gap(8);
    w.hairline();
    w.gap(8);
  }

  if (ccs.length) {
    w.ensure(40);
    w.text("Destinatari în copie (primesc documentul final, nu semnează)", { size: 8.5, font: fonts.bold, color: C.muted });
    for (const c of ccs) {
      w.text(`• ${c.name} · ${[c.email, c.phone].filter(Boolean).join(" · ") || "—"}`, { size: 8.5 });
    }
  }

  if (evidence.attachments.length) {
    w.section("Anexe încărcate de semnatari");
    for (const a of evidence.attachments) {
      const who = evidence.signers.find((s) => s.id === a.signerId)?.name ?? a.signerId;
      w.text(`${a.fileName} · încărcat de ${who} · ${formatBytes(a.sizeBytes)}`, { size: 9 });
      w.text(`Fișier încorporat: ${a.embeddedAs} · SHA-256 ${a.sha256}`, { size: 8, color: C.muted });
      w.gap(4);
    }
  }

  // --------------------------------------------------------- jurnal audit
  w.section("Jurnal de audit", 60);
  w.text(
    "Fiecare eveniment conține hash-ul SHA-256 al evenimentului anterior; orice ștergere sau modificare rupe lanțul și este detectată la verificare. Orele sunt în ora României.",
    { size: 8, color: C.muted },
  );
  w.gap(6);
  const col = { time: M.left, event: M.left + 92, detail: M.left + 200, hash: A4[0] - M.right - 62 };
  const tableHeader = () => {
    w.ensure(18);
    const y = w.y - 8;
    const hs = { size: 7.5, font: fonts.bold, color: C.muted };
    w.page.drawText("DATA ȘI ORA", { x: col.time, y, ...hs });
    w.page.drawText("EVENIMENT", { x: col.event, y, ...hs });
    w.page.drawText("DETALII", { x: col.detail, y, ...hs });
    w.page.drawText("HASH", { x: col.hash, y, ...hs });
    w.gap(12);
    w.hairline();
    w.gap(4);
  };
  tableHeader();
  const signerName = new Map(evidence.signers.map((s) => [s.id, s.name]));
  for (const e of evidence.audit) {
    const size = 7.5;
    const lh = size * 1.4;
    const detailParts = [e.detail ?? ""];
    if (e.signerId && signerName.has(e.signerId) && !(e.detail ?? "").includes(signerName.get(e.signerId)!)) {
      detailParts.unshift(signerName.get(e.signerId)!);
    }
    if (e.ip) detailParts.push(`IP ${e.ip}`);
    const detail = fonts.safe(detailParts.filter(Boolean).join(" · ") || "—");
    const detailLines = wrapText(fonts.regular, detail, size, col.hash - col.detail - 8);
    const eventLines = wrapText(fonts.bold, fonts.safe(auditLabel(e.event)), size, col.detail - col.event - 6);
    const timeLines = [formatDateTimeRo(new Date(e.at))];
    const rows = Math.max(detailLines.length, eventLines.length, 2);
    const h = rows * lh + 5;
    if (w.y - h < M.bottom) {
      w.newPage();
      tableHeader();
    }
    const y0 = w.y - size;
    timeLines.forEach((t, i) => w.page.drawText(t, { x: col.time, y: y0 - i * lh, size, font: fonts.regular, color: C.text }));
    eventLines.forEach((t, i) => w.page.drawText(t, { x: col.event, y: y0 - i * lh, size, font: fonts.bold, color: C.ink }));
    detailLines.forEach((t, i) => w.page.drawText(t, { x: col.detail, y: y0 - i * lh, size, font: fonts.regular, color: C.text }));
    w.page.drawText(e.hash.slice(0, 12), { x: col.hash, y: y0, size, font: fonts.regular, color: C.muted });
    w.page.drawText(e.hash.slice(12, 24), { x: col.hash, y: y0 - lh, size, font: fonts.regular, color: C.faint });
    w.y -= h;
    w.page.drawLine({
      start: { x: M.left, y: w.y + 2 },
      end: { x: A4[0] - M.right, y: w.y + 2 },
      thickness: 0.3,
      color: C.line,
    });
  }
  w.gap(4);
  w.text(`${evidence.audit.length} evenimente · ultimul hash: ${evidence.audit.at(-1)?.hash ?? "—"}`, {
    size: 7.5,
    color: C.muted,
  });

  // --------------------------------------------------------- notă juridică
  w.section("Notă juridică", 80);
  const legal =
    evidence.signatureLevel === "advanced"
      ? [
          "Semnăturile din acest document au fost aplicate la nivelul avansat DeAcord, construit pentru cerințele art. 26 din Regulamentul (UE) nr. 910/2014 (eIDAS): fiecare semnatar și-a confirmat identitatea cu un cod de unică folosință (OTP) trimis pe canalul indicat mai sus, semnătura este legată de datele semnate, iar orice modificare ulterioară este detectabilă prin sigiliul electronic aplicat documentului. Încadrarea juridică a unei semnături ca semnătură avansată se apreciază, la nevoie, de instanță, de la caz la caz.",
          "Conform art. 25 alin. (1) eIDAS și Legii nr. 214/2024, efectele juridice și admisibilitatea ca probă în justiție a unei semnături electronice nu pot fi refuzate pe motiv că aceasta este în format electronic. Acestea NU sunt semnături electronice calificate (QES).",
        ]
      : [
          "Semnăturile din acest document sunt semnături electronice simple în sensul art. 3 pct. 10 din Regulamentul (UE) nr. 910/2014 (eIDAS). Conform art. 25 alin. (1) eIDAS și Legii nr. 214/2024, efectele juridice și admisibilitatea ca probă în justiție a unei semnături electronice nu pot fi refuzate pe motiv că aceasta este în format electronic.",
          "Acestea NU sunt semnături electronice calificate (QES). Pentru actele care cer formă autentică (notarială) sau semnătură electronică calificată, folosește procedura cerută de lege.",
        ];
  for (const p of legal) {
    w.text(p, { size: 8.5 });
    w.gap(4);
  }

  // ----------------------------------------------------- verificare offline
  w.section("Cum verifici documentul, fără internet", 80);
  const steps = [
    "1. Sigiliul electronic PAdES (ETSI.CAdES.detached, SHA-256) acoperă întregul fișier, inclusiv acest certificat. Orice modificare ulterioară, oricât de mică, invalidează sigiliul.",
    `2. Dovezile complete (documente cu hash-uri, semnatari, consimțământ, IP și dispozitiv, verificări OTP și jurnalul de audit înlănțuit) sunt încorporate în PDF ca fișier atașat: ${EVIDENCE_FILE_NAME}.`,
    "3. În Adobe Acrobat Reader, panoul „Semnături” arată dacă documentul a fost modificat după sigilare.",
    "4. Pe pagina /verify a DeAcord poți verifica fișierul direct în browser: PDF-ul nu este încărcat pe server.",
    "5. Din linia de comandă: node scripts/deacord-verify.ts document.pdf --trust deacord-root.pem (ancora de încredere se descarcă de la /api/v1/trust-anchors și poate fi păstrată local).",
  ];
  for (const s of steps) {
    w.text(s, { size: 8.5 });
    w.gap(3);
  }

  // ---------------------------------------------------------------- subsol
  const total = w.pages.length;
  w.pages.forEach((page, i) => {
    const left = fonts.safe(`DeAcord · ${evidence.envelopeId} · sigilat ${formatUtc(sealedAt)}`);
    page.drawText(left, { x: M.left, y: 32, size: 7.5, font: fonts.regular, color: C.faint });
    const right = `Certificat · pagina ${i + 1} din ${total}`;
    const rw = fonts.regular.widthOfTextAtSize(right, 7.5);
    page.drawText(right, { x: A4[0] - M.right - rw, y: 32, size: 7.5, font: fonts.regular, color: C.faint });
  });
  return total;
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
