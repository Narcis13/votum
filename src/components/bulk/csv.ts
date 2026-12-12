/**
 * Parser CSV pe client, identic ca reguli cu `src/lib/bulk.ts` (care importă
 * baza de date și nu poate rula în browser). Serverul rămâne sursa de adevăr:
 * rândurile se validează oricum prin `/api/v1/bulk/preview`.
 */

export type TemplateRole = { key: string; label: string; order: number };

export type SignerCells = { name: string; email: string; phone: string; channel: string };

export type GridRow = {
  key: string;
  title: string;
  signers: Record<string, SignerCells>;
};

export const MAX_BULK_ROWS = 500;

let seq = 0;
export function rowKey() {
  seq += 1;
  return `r${Date.now().toString(36)}${seq}`;
}

export function emptySigner(): SignerCells {
  return { name: "", email: "", phone: "", channel: "" };
}

export function emptyRow(roles: TemplateRole[]): GridRow {
  return { key: rowKey(), title: "", signers: Object.fromEntries(roles.map((r) => [r.key, emptySigner()])) };
}

export function isRowEmpty(r: GridRow) {
  return !r.title.trim() && Object.values(r.signers).every((s) => !s.name.trim() && !s.email.trim() && !s.phone.trim() && !s.channel);
}

export function detectDelimiter(text: string): string {
  const counts: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQuotes && text[i + 1] === '"') i++;
      else inQuotes = !inQuotes;
    } else if (!inQuotes && (c === "\n" || c === "\r")) break;
    else if (!inQuotes && c in counts) counts[c]++;
  }
  if (counts[";"] === 0 && counts[","] === 0 && counts["\t"] > 0) return "\t";
  return counts[";"] >= counts[","] && counts[";"] > 0 ? ";" : ",";
}

export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = input.replace(/^﻿/, "");
  const delim = delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quotedField = false;
  const pushField = () => {
    row.push(quotedField ? field : field.trim());
    field = "";
    quotedField = false;
  };
  const pushRow = () => {
    pushField();
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
      continue;
    }
    if (c === '"' && field.trim() === "") {
      inQuotes = true;
      quotedField = true;
      field = "";
    } else if (c === delim) pushField();
    else if (c === "\r") {
      if (text[i + 1] === "\n") i++;
      pushRow();
    } else if (c === "\n") pushRow();
    else field += c;
  }
  if (field !== "" || row.length) pushRow();
  return rows;
}

export function normalizeHeader(h: string) {
  return h
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

type Attr = keyof SignerCells;
const ATTR_ALIASES: Record<string, Attr> = {
  nume: "name",
  name: "name",
  nume_complet: "name",
  nume_si_prenume: "name",
  email: "email",
  e_mail: "email",
  mail: "email",
  adresa_email: "email",
  adresa_de_email: "email",
  telefon: "phone",
  tel: "phone",
  phone: "phone",
  mobil: "phone",
  numar_telefon: "phone",
  numar_de_telefon: "phone",
  canal: "channel",
  channel: "channel",
};
const TITLE_ALIASES = new Set(["titlu", "title", "titlu_document"]);
const MESSAGE_ALIASES = new Set(["mesaj", "message"]);

const CHANNELS: Record<string, string> = {
  email: "email",
  "e-mail": "email",
  mail: "email",
  sms: "sms",
  whatsapp: "whatsapp",
  wa: "whatsapp",
  link: "link",
};

export type CsvImport = {
  rows: GridRow[];
  columns: string[];
  ignoredColumns: string[];
  /** Coloana „mesaj” e acceptată de server dar nu e editabilă în grilă. */
  hasMessage: boolean;
};

export class CsvImportError extends Error {}

/** CSV/TSV (cu antet) → rânduri pentru grilă. Aruncă `CsvImportError` cu mesaj în română. */
export function importCsv(text: string, roles: TemplateRole[]): CsvImport {
  const table = parseCsv(text);
  if (table.length === 0) throw new CsvImportError("Fișierul este gol.");
  const [header, ...data] = table;
  const keys = roles.map((r) => r.key).sort((a, b) => b.length - a.length);
  const single = roles.length === 1 ? roles[0].key : null;
  type Col = { kind: "signer"; role: string; attr: Attr } | { kind: "title" } | { kind: "message" } | { kind: "ignored"; header: string };
  const map: Col[] = header.map((raw) => {
    const h = normalizeHeader(raw);
    if (TITLE_ALIASES.has(h)) return { kind: "title" };
    if (MESSAGE_ALIASES.has(h)) return { kind: "message" };
    for (const key of keys) {
      if (h.startsWith(`${key}_`)) {
        const attr = ATTR_ALIASES[h.slice(key.length + 1)];
        if (attr) return { kind: "signer", role: key, attr };
      }
    }
    if (single && ATTR_ALIASES[h]) return { kind: "signer", role: single, attr: ATTR_ALIASES[h] };
    return { kind: "ignored", header: raw };
  });
  const mapped = new Set(map.flatMap((m) => (m.kind === "signer" ? [m.role] : [])));
  const missing = roles.filter((r) => !mapped.has(r.key));
  if (missing.length) {
    const hint =
      roles.length === 1
        ? "Primul rând trebuie să fie antetul, cu coloanele: nume, email, telefon."
        : `Primul rând trebuie să fie antetul, cu coloane de forma ${roles.map((r) => `${r.key}_nume`).join(", ")} (plus _email, _telefon).`;
    throw new CsvImportError(`Nu am găsit coloane pentru ${missing.map((r) => `„${r.label}”`).join(", ")}. ${hint}`);
  }
  if (data.length === 0) throw new CsvImportError("Fișierul are doar antetul — adaugă cel puțin un rând cu date.");
  if (data.length > MAX_BULK_ROWS) {
    throw new CsvImportError(`Cel mult ${MAX_BULK_ROWS} de rânduri per trimitere (fișierul are ${data.length}). Împarte-l în mai multe trimiteri.`);
  }
  const rows = data.map((cells) => {
    const row = emptyRow(roles);
    map.forEach((m, col) => {
      const v = (cells[col] ?? "").trim();
      if (!v) return;
      if (m.kind === "signer") {
        row.signers[m.role][m.attr] = m.attr === "channel" ? (CHANNELS[v.toLowerCase()] ?? v) : v;
      } else if (m.kind === "title") row.title = v;
    });
    return row;
  });
  return {
    rows,
    columns: header,
    ignoredColumns: map.flatMap((m) => (m.kind === "ignored" ? [m.header] : [])),
    hasMessage: map.some((m) => m.kind === "message"),
  };
}

/** Rândul din grilă → formatul JSON acceptat de `/api/v1/bulk`. */
export function toApiRow(r: GridRow, roles: TemplateRole[]) {
  const out: Record<string, unknown> = {};
  for (const role of roles) {
    const s = r.signers[role.key] ?? emptySigner();
    const signer: Record<string, string> = { name: s.name.trim() };
    if (s.email.trim()) signer.email = s.email.trim();
    if (s.phone.trim()) signer.phone = s.phone.trim();
    if (s.channel) signer.channel = s.channel;
    out[role.key] = signer;
  }
  if (r.title.trim()) out.title = r.title.trim();
  return out;
}

function csvCell(v: string) {
  return /[";,\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** CSV cu `;` și BOM, ca să se deschidă corect în Excel. */
export function toCsv(rows: string[][]) {
  return `﻿${rows.map((r) => r.map(csvCell).join(";")).join("\r\n")}\r\n`;
}
