/**
 * Fonturi Unicode pentru PDF-urile generate (diacritice românești corecte).
 *
 * Noto Sans (SIL Open Font License 1.1, vezi fonts/OFL.txt) e citit de pe disc
 * cu `fs`. Căutăm, în ordine:
 *   1. DEACORD_FONTS_DIR (dacă e setat)
 *   2. <cwd>/src/lib/pdf/fonts           (dev, `next start`, teste)
 *   3. <cwd>/fonts                        (imagini Docker minimaliste)
 * Într-un build `output: "standalone"` directorul src/ NU e copiat automat:
 * în Dockerfile adaugă `COPY src/lib/pdf/fonts ./src/lib/pdf/fonts`
 * (sau setează DEACORD_FONTS_DIR).
 */
import fs from "fs";
import path from "path";
import fontkit from "@pdf-lib/fontkit";
import type { PDFDocument, PDFFont } from "pdf-lib";

export const FONT_FILES = { regular: "NotoSans-Regular.ttf", bold: "NotoSans-Bold.ttf" } as const;

export function fontsDir(): string {
  const candidates = [
    process.env.DEACORD_FONTS_DIR,
    path.join(process.cwd(), "src", "lib", "pdf", "fonts"),
    path.join(process.cwd(), "fonts"),
  ].filter((p): p is string => Boolean(p));
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, FONT_FILES.regular))) return dir;
  }
  throw new Error(
    `Fonturile PDF lipsesc (${FONT_FILES.regular}). Copiază src/lib/pdf/fonts în imagine sau setează DEACORD_FONTS_DIR.`,
  );
}

const cache = new Map<string, Uint8Array>();
function fontBytes(file: string) {
  const dir = fontsDir();
  const key = path.join(dir, file);
  let bytes = cache.get(key);
  if (!bytes) {
    bytes = new Uint8Array(fs.readFileSync(key));
    cache.set(key, bytes);
  }
  return bytes;
}

export type Fonts = {
  regular: PDFFont;
  bold: PDFFont;
  /** Înlocuiește caracterele pe care fontul nu le are (ex. emoji) cu „?”. */
  safe: (text: string) => string;
};

export async function embedFonts(pdf: PDFDocument): Promise<Fonts> {
  pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(fontBytes(FONT_FILES.regular), { subset: true });
  const bold = await pdf.embedFont(fontBytes(FONT_FILES.bold), { subset: true });
  const supported = new Set(regular.getCharacterSet());
  const safe = (text: string) => {
    let out = "";
    const normalized = text
      .replace(/[\t\u00a0\u2007\u202f]/g, " ")
      .replace(/\r\n?/g, "\n")
      .normalize("NFC");
    for (const ch of normalized) {
      const cp = ch.codePointAt(0)!;
      if (cp === 0x0a) {
        out += ch;
        continue;
      }
      if (cp < 0x20) continue;
      out += supported.has(cp) ? ch : "?";
    }
    return out;
  };
  return { regular, bold, safe };
}
