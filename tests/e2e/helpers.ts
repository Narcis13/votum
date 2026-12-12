/**
 * Ajutoare comune pentru testele E2E (server deja pornit, vezi playwright.config.ts).
 * Folosesc cheia API demo (mod test) — nu ating date reale.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { APIRequestContext } from "@playwright/test";

export const DEMO_API_KEY = "deacord_test_demo_key_for_agents_0000000000000001";
export const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3000";
export const ROOT = path.resolve(__dirname, "..", "..");
export const SAMPLE_PDF = path.join(ROOT, "public", "sample-contract.pdf");

export const authHeaders = { Authorization: `Bearer ${DEMO_API_KEY}` };

export type CreatedEnvelope = {
  id: string;
  title: string;
  status: string;
  signers: Array<{ id: string; name: string; role: string; signUrl: string | null; status: string }>;
  fields: Array<{ id: string; type: string; signerId: string; documentId: string; page: number }>;
  documents: Array<{ id: string; fileName: string; pageCount: number }>;
};

/** Creează (și trimite) un plic prin API-ul v1. `documents` = buffere PDF. */
export async function createEnvelope(
  request: APIRequestContext,
  body: Record<string, unknown> & { documents?: Array<{ fileName: string; buffer: Buffer }> },
): Promise<CreatedEnvelope> {
  const docs = (body.documents ?? [{ fileName: "contract.pdf", buffer: fs.readFileSync(SAMPLE_PDF) }]).map((d) => ({
    fileName: d.fileName,
    contentBase64: d.buffer.toString("base64"),
  }));
  const res = await request.post(`${BASE_URL}/api/v1/envelopes`, {
    headers: authHeaders,
    data: { send: true, ...body, documents: docs },
  });
  if (res.status() !== 201) throw new Error(`createEnvelope ${res.status()}: ${await res.text()}`);
  return (await res.json()) as CreatedEnvelope;
}

/** Calea relativă `/sign/<token>` din signUrl (indiferent de APP_URL). */
export function signPath(signUrl: string | null | undefined): string {
  if (!signUrl) throw new Error("semnatarul nu are link de semnare");
  return new URL(signUrl).pathname;
}

export function tokenOf(signUrl: string | null | undefined): string {
  return signPath(signUrl).split("/").pop()!;
}

/** PDF cu `pages` pagini A4 și text cu diacritice (font Noto din proiect). */
export async function makePdf(pages: number, title = "Document de test"): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  let font;
  try {
    const fontkit = (await import("@pdf-lib/fontkit")).default;
    pdf.registerFontkit(fontkit);
    font = await pdf.embedFont(fs.readFileSync(path.join(ROOT, "src", "lib", "pdf", "fonts", "NotoSans-Regular.ttf")), { subset: true });
  } catch {
    font = await pdf.embedFont(StandardFonts.Helvetica);
  }
  for (let i = 1; i <= pages; i++) {
    const page = pdf.addPage([595.28, 841.89]);
    page.drawText(`${title} — pagina ${i} din ${pages}`, { x: 56, y: 780, size: 16, font, color: rgb(0.1, 0.1, 0.12) });
    for (let l = 0; l < 30; l++) {
      page.drawText(`Clauza ${i}.${l + 1}: părțile își asumă obligațiile din prezentul contract, în condițiile legii.`, {
        x: 56,
        y: 740 - l * 20,
        size: 10,
        font,
        color: rgb(0.2, 0.2, 0.24),
      });
    }
  }
  return Buffer.from(await pdf.save());
}

/* ----------------------------------------------------------- PNG minimal */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** PNG RGB generat dintr-o funcție de pixel (pentru „ștampile” și semnături scanate). */
export function makePng(w: number, h: number, pixel: (x: number, y: number) => [number, number, number]): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = pixel(x, y);
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Ștampilă: inel albastru pe fond alb (fundalul trebuie eliminat de UI). */
export function stampPng(size = 240): Buffer {
  const c = size / 2;
  return makePng(size, size, (x, y) => {
    const d = Math.hypot(x - c, y - c);
    const ring = (d > size * 0.36 && d < size * 0.45) || (d < size * 0.2 && Math.abs(x - y) < size * 0.05);
    return ring ? [30, 60, 170] : [252, 252, 250];
  });
}
