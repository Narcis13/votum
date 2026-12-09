import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import fs from "fs";
import path from "path";

const out = path.join(process.cwd(), "public", "sample-contract.pdf");
const pdf = await PDFDocument.create();
const page = pdf.addPage([595, 842]);
const font = await pdf.embedFont(StandardFonts.Helvetica);
const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

page.drawText("CONTRACT DE PRESTARI SERVICII", {
  x: 48,
  y: 780,
  size: 16,
  font: bold,
  color: rgb(0.05, 0.08, 0.12),
});
page.drawText("Exemplu generat pentru demo Votum", {
  x: 48,
  y: 758,
  size: 10,
  font,
  color: rgb(0.4, 0.45, 0.5),
});

const body = [
  "Art. 1 — Partile",
  "Prestatorul si Beneficiarul convin sa semneze electronic acest document",
  "cu semnatura electronica simpla, conform eIDAS si Legii 214/2024.",
  "",
  "Art. 2 — Obiectul",
  "Prestarea de servicii digitale pe o perioada de 12 luni, conform ofertei.",
  "",
  "Art. 3 — Pret",
  "Remuneratia lunara este de 2.500 RON, platibila in 15 zile de la factura.",
  "",
  "Art. 4 — Confidentialitate",
  "Partile pastreaza confidentialitatea informatiilor schimbate pe durata",
  "contractului si 24 de luni dupa incetare.",
  "",
  "Art. 5 — Semnatura electronica",
  "Partile accepta ca semnatura electronica aplicata prin platforma Votum",
  "produce efecte juridice si poate fi folosita ca mijloc de proba.",
  "",
  "Incheiat la data semnarii electronice.",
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

page.drawText("Semnatura Beneficiar:", {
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
