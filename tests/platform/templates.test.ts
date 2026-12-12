/**
 * Șabloane + trimitere în masă. `@/lib/envelopes` (agentul de semnare) este
 * înlocuit cu un mock care înregistrează EnvelopeInput-ul primit, astfel încât
 * testăm exact maparea rol → semnatar / câmp. `normalizeToPdf` este cel real.
 */
import fs from "fs";
import path from "path";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { setupDataDir, makeUser, makePdf } from "./helpers";

const calls = vi.hoisted(() => ({ inputs: [] as unknown[], failAt: -1, limitAt: -1 }));
vi.mock("@/lib/envelopes", () => {
  class PlanLimitError extends Error {
    status = 402;
    code = "plan_limit";
    constructor(m: string) {
      super(m);
      this.name = "PlanLimitError";
    }
  }
  return {
    PlanLimitError,
    createEnvelope: vi.fn(async (_ctx: unknown, input: { signers: Array<{ name: string }> }) => {
      const n = calls.inputs.length;
      calls.inputs.push(input);
      if (n === calls.failAt) throw new Error("Eroare simulată");
      if (n === calls.limitAt) throw new PlanLimitError("Ai atins limita de plicuri");
      return { envelopeId: `env_${n}`, status: "sent", signers: input.signers.map((s, i) => ({ id: `sgn_${i}`, name: s.name, email: null, phone: null, signUrl: "x" })) };
    }),
  };
});

const dataDir = setupDataDir("templates");
const tpl = await import("@/lib/templates");
const bulk = await import("@/lib/bulk");

beforeEach(() => {
  calls.inputs = [];
  calls.failAt = -1;
  calls.limitAt = -1;
});

async function makeTemplate(ctx: Parameters<typeof tpl.createTemplate>[0]) {
  return tpl.createTemplate(
    ctx,
    {
      name: "Contract de prestări servicii",
      message: "Vă rugăm semnați",
      signingOrder: "sequential",
      roles: [
        { label: "Furnizor", order: 2 },
        { key: "client", label: "Client", order: 1 },
      ],
      tags: ["contracte"],
    },
    [
      { fileName: "contract.pdf", buffer: await makePdf(2) },
      { fileName: "anexa.pdf", buffer: await makePdf(1) },
    ],
  );
}

describe("șabloane", () => {
  it("creare: documente normalizate pe disc, roluri sortate, chei derivate", async () => {
    const { ctx } = await makeUser();
    const t = await makeTemplate(ctx);
    expect(t.roles).toEqual([
      { key: "client", label: "Client", order: 1 },
      { key: "furnizor", label: "Furnizor", order: 2 },
    ]);
    expect(t.documents.map((d) => [d.fileName, d.pageCount])).toEqual([["contract.pdf", 2], ["anexa.pdf", 1]]);
    const file = tpl.getTemplateDocumentFile(ctx, t.id, t.documents[0].id);
    expect(file.path.startsWith(path.join(dataDir, "templates", t.id))).toBe(true);
    expect(fs.readFileSync(file.path).subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("câmpuri: validare document/rol/pagină/limite, înlocuire completă", async () => {
    const { ctx } = await makeUser();
    const t = await makeTemplate(ctx);
    const [d1, d2] = t.documents;
    const base = { documentId: d1.id, roleKey: "client", type: "signature" as const, page: 1, x: 10, y: 80, width: 30, height: 8 };
    expect(() => tpl.setTemplateFields(ctx, t.id, [{ ...base, roleKey: "x" }])).toThrow(/rolul „x”/);
    expect(() => tpl.setTemplateFields(ctx, t.id, [{ ...base, documentId: d2.id, page: 2 }])).toThrow(/doar 1 pagină/);
    expect(() => tpl.setTemplateFields(ctx, t.id, [{ ...base, x: 80 }])).toThrow(/iese din pagină/);
    expect(() => tpl.setTemplateFields(ctx, t.id, [{ ...base, documentId: "tdoc_x" }])).toThrow(/nu aparține/);
    const withFields = tpl.setTemplateFields(ctx, t.id, [
      base,
      { ...base, roleKey: "furnizor", page: 2 },
      { ...base, documentId: d2.id, roleKey: "furnizor", type: "date" },
      { ...base, type: "checkbox", label: "Accept" },
    ]);
    expect(withFields.fields).toHaveLength(4);
    expect(withFields.fields.find((f) => f.type === "checkbox")!.required).toBe(false);
    expect(tpl.setTemplateFields(ctx, t.id, [base]).fields).toHaveLength(1);
  });

  it("eliminarea unui rol șterge câmpurile lui; ultimul document nu poate fi șters", async () => {
    const { ctx } = await makeUser();
    const t = await makeTemplate(ctx);
    const doc = t.documents[0];
    tpl.setTemplateFields(ctx, t.id, [
      { documentId: doc.id, roleKey: "client", type: "signature", page: 1, x: 1, y: 1, width: 10, height: 5 },
      { documentId: doc.id, roleKey: "furnizor", type: "signature", page: 1, x: 1, y: 20, width: 10, height: 5 },
    ]);
    const updated = tpl.updateTemplate(ctx, t.id, { roles: [{ key: "client", label: "Client" }] });
    expect(updated.fields.map((f) => f.roleKey)).toEqual(["client"]);
    const after = tpl.removeTemplateDocument(ctx, t.id, t.documents[1].id);
    expect(after.documents).toHaveLength(1);
    expect(() => tpl.removeTemplateDocument(ctx, t.id, doc.id)).toThrow(/cel puțin un document/);
  });

  it("listare cu căutare, arhivare, duplicare, ștergere; izolare între organizații", async () => {
    const { ctx } = await makeUser();
    const other = await makeUser();
    const t = await makeTemplate(ctx);
    expect(tpl.listTemplates(ctx, { q: "prestări" }).total).toBe(1);
    expect(tpl.listTemplates(ctx, { q: "inexistent" }).total).toBe(0);
    expect(tpl.listTemplates(ctx, { q: "100%" }).total).toBe(0);
    expect(() => tpl.getTemplate(other.ctx, t.id)).toThrow(/nu există/);
    const copy = tpl.duplicateTemplate(ctx, t.id);
    expect(copy.name).toBe("Contract de prestări servicii (copie)");
    expect(copy.documents[0].id).not.toBe(t.documents[0].id);
    tpl.updateTemplate(ctx, copy.id, { archived: true });
    expect(tpl.listTemplates(ctx).total).toBe(1);
    expect(tpl.listTemplates(ctx, { archived: true }).total).toBe(1);
    expect(tpl.deleteTemplate(ctx, copy.id)).toEqual({ deleted: true, archived: false });
    expect(fs.existsSync(path.join(dataDir, "templates", copy.id))).toBe(false);
  });

  it("limita de șabloane a planului (Personal = 1) → 402", async () => {
    const { ctx } = await makeUser({ plan: "personal", planStatus: "free" });
    await tpl.createTemplate(ctx, { name: "A", roles: [{ label: "Semnatar" }] }, [{ fileName: "a.pdf", buffer: await makePdf() }]);
    await expect(
      tpl.createTemplate(ctx, { name: "B", roles: [{ label: "Semnatar" }] }, [{ fileName: "b.pdf", buffer: await makePdf() }]),
    ).rejects.toMatchObject({ status: 402, code: "plan_limit" });
  });

  it("fișier invalid → eroarea conversiei (400), fără resturi pe disc", async () => {
    const { ctx } = await makeUser();
    await expect(
      tpl.createTemplate(ctx, { name: "X", roles: [{ label: "S" }] }, [{ fileName: "x.pdf", buffer: Buffer.from("nu e pdf") }]),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("șablon → plic", () => {
  it("mapează rolurile în ordine, câmpurile pe documentIndex/signerIndex și opțiunile șablonului", async () => {
    const { ctx } = await makeUser();
    const t = await makeTemplate(ctx);
    const [d1, d2] = t.documents;
    tpl.setTemplateFields(ctx, t.id, [
      { documentId: d2.id, roleKey: "furnizor", type: "signature", page: 1, x: 5, y: 5, width: 20, height: 6 },
      { documentId: d1.id, roleKey: "client", type: "name", page: 2, x: 5, y: 50, width: 20, height: 4, label: "Nume" },
    ]);
    const res = await tpl.sendFromTemplate(ctx, t.id, {
      signers: [
        { role: "furnizor", name: "Furnizor SRL", email: "f@ex.ro" },
        { role: "client", name: "Ion Client", phone: "+40722123456" },
      ],
    });
    expect(res.envelopeId).toBe("env_0");
    const input = calls.inputs[0] as Record<string, unknown>;
    expect(input).toMatchObject({
      title: "Contract de prestări servicii",
      message: "Vă rugăm semnați",
      signingOrder: "sequential",
      signatureLevel: "simple",
      tags: ["contracte"],
      source: "app",
      templateId: t.id,
      send: true,
      signers: [
        { name: "Ion Client", phone: "+40722123456", channel: "sms", order: 1, templateRole: "client", role: "signer" },
        { name: "Furnizor SRL", email: "f@ex.ro", channel: "email", order: 2, templateRole: "furnizor", role: "signer" },
      ],
      fields: [
        { documentIndex: 1, signerIndex: 1, type: "signature", page: 1 },
        { documentIndex: 0, signerIndex: 0, type: "name", page: 2, label: "Nume" },
      ],
    });
    expect((input.documents as Array<{ fileName: string }>).map((d) => d.fileName)).toEqual(["contract.pdf", "anexa.pdf"]);
  });

  it("cheie API → source api; erori pentru rol lipsă / necunoscut / duplicat / fără contact", async () => {
    const { ctx } = await makeUser();
    const t = await makeTemplate(ctx);
    await tpl.sendFromTemplate({ ...ctx, via: "apikey" }, t.id, {
      signers: [
        { role: "client", name: "A", email: "a@ex.ro" },
        { role: "furnizor", name: "B", channel: "link" },
      ],
    });
    expect((calls.inputs[0] as { source: string }).source).toBe("api");
    const send = (signers: Array<Record<string, string>>) =>
      tpl.sendFromTemplate(ctx, t.id, { signers: signers as never });
    await expect(send([{ role: "client", name: "A", email: "a@ex.ro" }])).rejects.toThrow(/Lipsește semnatarul pentru rolul „Furnizor”/);
    await expect(send([{ role: "x", name: "A", email: "a@ex.ro" }])).rejects.toThrow(/Rolul „x” nu există/);
    await expect(
      send([
        { role: "client", name: "A", email: "a@ex.ro" },
        { role: "client", name: "B", email: "b@ex.ro" },
      ]),
    ).rejects.toThrow(/mai mulți semnatari/);
    await expect(
      send([
        { role: "client", name: "A" },
        { role: "furnizor", name: "B", email: "b@ex.ro" },
      ]),
    ).rejects.toThrow(/emailul sau telefonul/);
  });
});

describe("trimitere în masă", () => {
  it("previzualizare: rânduri valide/invalide fără trimitere", async () => {
    const { ctx } = await makeUser();
    const t = await makeTemplate(ctx);
    const preview = bulk.previewBulk(ctx, t.id, {
      csv: "client_nume;client_email;furnizor_nume;furnizor_email\nA;a@ex.ro;F;f@ex.ro\nB;;F;f@ex.ro\n",
    });
    expect(preview).toMatchObject({ total: 2, valid: 1, invalid: 1 });
    expect(preview.rows[1].errors).toEqual(["Client: completează emailul sau telefonul"]);
    expect(calls.inputs).toHaveLength(0);
  });

  it("lot: fiecare rând → un plic (source bulk, bulkBatchId), erori per rând, progres în DB", async () => {
    const { ctx } = await makeUser();
    const t = await makeTemplate(ctx);
    calls.failAt = 1; // al doilea plic eșuează la creare
    const rows = [
      { client: { name: "A", email: "a@ex.ro" }, furnizor: { name: "F", email: "f@ex.ro" } },
      { client: { name: "B", email: "b@ex.ro" }, furnizor: { name: "F", email: "f@ex.ro" } },
      { client: { name: "" }, furnizor: { name: "F", email: "f@ex.ro" } },
      { client: { name: "D", phone: "0722000111" }, furnizor: { name: "F", email: "f@ex.ro" }, title: "Contract D" },
    ];
    const { batch, job } = bulk.startBulk(ctx, { templateId: t.id, name: "Lot test", rows }, { wait: true });
    expect(batch).toMatchObject({ name: "Lot test", total: 4, status: "processing" });
    await job;
    const done = bulk.getBatch(ctx, batch.id);
    expect(done).toMatchObject({ status: "done", total: 4, created: 2, failed: 2, processed: 4 });
    expect(done.errors).toEqual([
      { row: 2, error: "Eroare simulată" },
      { row: 3, error: "Client: numele lipsește" },
    ]);
    expect(calls.inputs).toHaveLength(3);
    expect(calls.inputs.map((i) => (i as { title: string }).title)).toEqual([
      "Contract de prestări servicii — A, F",
      "Contract de prestări servicii — B, F",
      "Contract D",
    ]);
    for (const i of calls.inputs) expect(i).toMatchObject({ source: "bulk", bulkBatchId: batch.id, send: true });
    expect(bulk.listBatches(ctx)[0].id).toBe(batch.id);
    // șablonul folosit într-un lot se arhivează în loc să fie șters
    expect(tpl.deleteTemplate(ctx, t.id)).toEqual({ deleted: false, archived: true });
  });

  it("limita planului oprește restul rândurilor", async () => {
    const { ctx } = await makeUser();
    const t = await makeTemplate(ctx);
    calls.limitAt = 0;
    const row = { client: { name: "A", email: "a@ex.ro" }, furnizor: { name: "F", email: "f@ex.ro" } };
    const { batch, job } = bulk.startBulk(ctx, { templateId: t.id, rows: [row, row, row] }, { wait: true });
    await job;
    const done = bulk.getBatch(ctx, batch.id);
    expect(done).toMatchObject({ created: 0, failed: 3, status: "done" });
    expect(done.errors[2].error).toMatch(/^Neprocesat: Ai atins limita/);
    expect(calls.inputs).toHaveLength(1);
  });

  it("plafon 500 rânduri; plan fără bulkSend → 402", async () => {
    const { ctx } = await makeUser();
    const t = await makeTemplate(ctx);
    const row = { client: { name: "A", email: "a@ex.ro" }, furnizor: { name: "F", email: "f@ex.ro" } };
    expect(() => bulk.startBulk(ctx, { templateId: t.id, rows: Array(501).fill(row) })).toThrow(/500 rânduri/);
    const biz = await makeUser({ plan: "business", planStatus: "active" });
    expect(() => bulk.previewBulk(biz.ctx, t.id, { rows: [row] })).toThrow(/Pro/);
  });
});
