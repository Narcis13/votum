import { describe, expect, it } from "vitest";
import { setupDataDir } from "./helpers";

setupDataDir("csv");
const bulk = await import("@/lib/bulk");
const { getPlan } = await import("@/lib/plans");

const ONE = [{ key: "semnatar", label: "Semnatar", order: 1 }];
const TWO = [
  { key: "client", label: "Client", order: 1 },
  { key: "garant_principal", label: "Garant principal", order: 2 },
];

describe("parseCsv", () => {
  it("BOM, `;`, ghilimele cu delimitator, \"\" escapat, rând nou în ghilimele, CRLF, rânduri goale", () => {
    const text = '﻿nume;email;nota\r\n"Popescu; Ion";ion@ex.ro;"spune ""da"""\r\n\r\n"Ana\nMaria";ana@ex.ro;\r\n';
    expect(bulk.parseCsv(text)).toEqual([
      ["nume", "email", "nota"],
      ["Popescu; Ion", "ion@ex.ro", 'spune "da"'],
      ["Ana\nMaria", "ana@ex.ro", ""],
    ]);
  });
  it("detectează `,` și TAB; tolerează lipsa newline final și spațiile", () => {
    expect(bulk.parseCsv("a, b ,c\n1,2,3")).toEqual([["a", "b", "c"], ["1", "2", "3"]]);
    expect(bulk.parseCsv("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(bulk.detectDelimiter('"x;y",b,c\n')).toBe(",");
    expect(bulk.parseCsv("nume\rIon\r")).toEqual([["nume"], ["Ion"]]);
  });
  it("normalizează antetele (diacritice, spații, majuscule)", () => {
    expect(bulk.normalizeHeader(" Număr de telefon ")).toBe("numar_de_telefon");
    expect(bulk.normalizeHeader("E-mail")).toBe("e_mail");
  });
});

describe("mapare coloane → roluri", () => {
  it("un singur rol: nume/email/telefon (+ alias-uri, titlu)", () => {
    const { rows, ignoredColumns } = bulk.rowsFromCsv(
      "Nume;E-mail;Telefon;Titlu;Observații\nIon Pop;ion@ex.ro;0722 123 456;Contract Ion;x\n",
      ONE,
    );
    expect(ignoredColumns).toEqual(["Observații"]);
    expect(rows[0]).toEqual({
      row: 1,
      signers: { semnatar: { name: "Ion Pop", email: "ion@ex.ro", phone: "0722 123 456" } },
      title: "Contract Ion",
    });
  });
  it("mai multe roluri: <rol>_nume etc.; cheile cu _ se potrivesc pe cel mai lung prefix", () => {
    const { rows } = bulk.rowsFromCsv(
      "client_nume,client_email,garant_principal_nume,garant_principal_telefon\nA,a@ex.ro,B,+40733111222\n",
      TWO,
    );
    expect(rows[0].signers).toEqual({
      client: { name: "A", email: "a@ex.ro" },
      garant_principal: { name: "B", phone: "+40733111222" },
    });
  });
  it("rol fără coloane → 400 cu indicație", () => {
    expect(() => bulk.rowsFromCsv("client_nume\nA\n", TWO)).toThrow(/Garant principal/);
    expect(() => bulk.rowsFromCsv("", ONE)).toThrow(/gol/);
  });
});

describe("validare rânduri", () => {
  const pro = getPlan("pro");
  it("telefon RO normalizat, canal implicit, erori clare", () => {
    expect(bulk.normalizePhone("0722 123 456")).toBe("+40722123456");
    expect(bulk.normalizePhone("0040-722-123-456")).toBe("+40722123456");
    expect(bulk.normalizePhone("40722123456")).toBe("+40722123456");
    expect(bulk.normalizePhone("+44 20 7946 0958")).toBe("+442079460958");
    expect(bulk.normalizePhone("123")).toBeNull();

    const ok = bulk.validateRow({ row: 1, signers: { semnatar: { name: "Ion", phone: "0722123456" } } }, ONE, pro);
    expect(ok).toEqual({ errors: [], signers: [{ role: "semnatar", name: "Ion", email: undefined, phone: "+40722123456", channel: "sms" }] });

    const bad = bulk.validateRow(
      { row: 2, signers: { client: { name: "", email: "x" }, garant_principal: { name: "B", email: "nu-e-email", channel: "fax" } } },
      TWO,
      pro,
    );
    expect(bad.errors).toEqual([
      "Client: numele lipsește",
      "Garant principal: email invalid (nu-e-email)",
      "Garant principal: canal necunoscut (fax); folosește email, sms, whatsapp sau link",
    ]);
  });
  it("SMS pe un plan fără SMS → eroare per rând", () => {
    const r = bulk.validateRow({ row: 1, signers: { semnatar: { name: "Ion", phone: "0722123456" } } }, ONE, getPlan("personal"));
    expect(r.errors[0]).toMatch(/SMS\/WhatsApp nu este inclusă/);
  });
});

describe("CSV exemplu", () => {
  it("poate fi citit înapoi de parser pentru același șablon", () => {
    for (const roles of [ONE, TWO]) {
      const sample = bulk.csvSample(roles);
      expect(sample.startsWith("﻿")).toBe(true);
      const { rows } = bulk.rowsFromCsv(sample, roles);
      expect(rows).toHaveLength(2);
      for (const r of rows) expect(bulk.validateRow(r, roles, getPlan("pro")).errors).toEqual([]);
    }
  });
});
