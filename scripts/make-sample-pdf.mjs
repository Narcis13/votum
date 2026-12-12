import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import fs from "fs";
import path from "path";

const out = path.join(process.cwd(), "public", "sample-contract.pdf");
const pdf = await PDFDocument.create();
const page = pdf.addPage([595, 842]);
// Font Unicode (același ca în certificatul de audit), pentru diacritice corecte.
pdf.registerFontkit(fontkit);
const fontsDir = path.join(process.cwd(), "src", "lib", "pdf", "fonts");
const font = await pdf.embedFont(fs.readFileSync(path.join(fontsDir, "NotoSans-Regular.ttf")), { subset: true });
const bold = await pdf.embedFont(fs.readFileSync(path.join(fontsDir, "NotoSans-Bold.ttf")), { subset: true });

page.drawText("CONTRACT DE PRESTĂRI SERVICII", {
  x: 48,
  y: 780,
  size: 16,
  font: bold,
  color: rgb(0.05, 0.08, 0.12),
});
page.drawText("Document demonstrativ DeAcord — nu produce efecte juridice", {
  x: 48,
  y: 758,
  size: 10,
  font,
  color: rgb(0.4, 0.45, 0.5),
});

const body = [
  "Art. 1 — Părțile",
  "Prestatorul și Beneficiarul convin să semneze electronic acest document",
  "cu semnătură electronică simplă, conform eIDAS și Legii 214/2024.",
  "",
  "Art. 2 — Obiectul",
  "Prestarea de servicii digitale pe o perioadă de 12 luni, conform ofertei.",
  "",
  "Art. 3 — Prețul",
  "Remunerația lunară este de 2.500 RON, plătibilă în 15 zile de la factură.",
  "",
  "Art. 4 — Confidențialitate",
  "Părțile păstrează confidențialitatea informațiilor schimbate pe durata",
  "contractului și 24 de luni după încetare.",
  "",
  "Art. 5 — Semnătura electronică",
  "Părțile acceptă că semnătura electronică aplicată prin platforma DeAcord",
  "produce efecte juridice și poate fi folosită ca mijloc de probă.",
  "",
  "Încheiat la data semnării electronice.",
];

let y = 720;
for (const line of body) {
  page.drawText(line, {
    x: 48,
    y,
    size: 11,
    font: line.startsWith("Art") ? bold : font,
    color: rgb(0.1, 0.12, 0.16),
  });
  y -= 18;
}

page.drawText("Semnătura Beneficiarului:", {
  x: 48,
  y: 160,
  size: 10,
  font,
  color: rgb(0.35, 0.4, 0.48),
});
page.drawLine({
  start: { x: 48, y: 120 },
  end: { x: 260, y: 120 },
  thickness: 0.8,
  color: rgb(0.7, 0.74, 0.8),
});

const bytes = await pdf.save();
fs.writeFileSync(out, bytes);
console.log("Wrote", out);
