/**
 * E2E — ecranele principale ale aplicației: Documente, Trimite la semnat (asistent + editor de câmpuri),
 * detaliul plicului, șabloane.
 *   E2E_BASE_URL=http://localhost:3111 npx playwright test tests/e2e/envelopes.spec.ts
 *
 * Folosește contul demo (demo@deacord.eu) pentru interfață și cheia API de test pentru datele de fundal.
 * Fiecare rulare își marchează datele cu un sufix unic, deci testele pot rula pe același server de mai multe ori.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { BASE_URL, authHeaders, createEnvelope, makePdf, tokenOf } from "./helpers";

const RUN = Date.now().toString(36).slice(-5);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "deacord-e2e-"));

type Detail = {
  id: string;
  title: string;
  status: string;
  templateId: string | null;
  signers: Array<{ id: string; name: string; email: string | null; role: string; status: string; signUrl: string | null; orderIndex: number }>;
  fields: Array<{ id: string; signerId: string; documentId: string; type: string; page: number; x: number; y: number; width: number; height: number }>;
  documents: Array<{ id: string; fileName: string; pageCount: number }>;
};

async function pdfFile(name: string, pages: number) {
  const p = path.join(TMP, name);
  if (!fs.existsSync(p)) fs.writeFileSync(p, await makePdf(pages, name.replace(/\.pdf$/, "")));
  return p;
}

/** Fără erori în consolă (ignorăm doar avertismentele zgomotoase ale serverului de dezvoltare). */
function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    if (/Failed to load resource: the server responded with a status of (401|404)/.test(t)) return;
    errors.push(t);
  });
  return errors;
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("demo@deacord.eu");
  await page.getByLabel("Parolă").fill("demo1234");
  await page.getByRole("button", { name: /Intră|Autentific|Conectează/ }).click();
  await page.waitForURL(/\/app(\?|$|\/)/);
}

/** Tragere reală cu mouse-ul: din paletă pe pagină, la poziția relativă (fx, fy). */
async function dragFieldTo(page: Page, type: string, pageEl: Locator, fx: number, fy: number) {
  const src = (await page.locator(`[data-palette="${type}"]`).boundingBox())!;
  // punctul țintă în mijlocul zonei vizibile (paginile sunt mai înalte decât ecranul)
  await pageEl.evaluate((el, f) => {
    const scroller = el.closest(".overflow-auto") as HTMLElement;
    const r = el.getBoundingClientRect();
    const s = scroller.getBoundingClientRect();
    scroller.scrollTop += r.top + r.height * f - (s.top + s.height / 2);
  }, fy);
  await page.waitForTimeout(150);
  const dst = (await pageEl.boundingBox())!;
  await page.mouse.move(src.x + src.width / 2, src.y + src.height / 2);
  await page.mouse.down();
  await page.mouse.move(src.x + src.width / 2 + 30, src.y + src.height / 2 + 10, { steps: 4 });
  await page.mouse.move(dst.x + dst.width * fx, dst.y + dst.height * fy, { steps: 12 });
  await page.mouse.up();
}

async function waitSaved(page: Page) {
  await expect(page.getByRole("status").filter({ hasText: /^✓?\s*Salvat$/ }).first()).toBeVisible({ timeout: 15_000 });
}

async function apiDetail(page: Page, id: string): Promise<Detail> {
  const r = await page.request.get(`${BASE_URL}/api/v1/envelopes/${id}`);
  expect(r.status()).toBe(200);
  return (await r.json()) as Detail;
}

async function signViaApi(page: Page, signUrl: string | null, name: string) {
  const token = tokenOf(signUrl);
  await page.request.post(`${BASE_URL}/api/sign/${token}/view`, { data: {} });
  const res = await page.request.post(`${BASE_URL}/api/sign/${token}/sign`, {
    data: { signature: { type: "typed", typedName: name }, fields: {}, consent: true },
  });
  expect(res.status(), await res.text()).toBe(200);
  return res.json();
}

test.describe("Aplicație — documente", () => {
  test("flux complet: încărcare 2 PDF-uri → 2 semnatari pe rând → câmpuri trase cu mouse-ul → trimitere → semnare → PDF sigilat valid", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    const a = await pdfFile(`Contract-${RUN}.pdf`, 2);
    const b = await pdfFile(`Anexa-${RUN}.pdf`, 3);

    // 1. Documente
    await page.goto("/app/new", { waitUntil: "networkidle" });
    await page.locator("input[type=file]").setInputFiles([a, b]);
    await expect(page.locator(`a[href*="/documents/"]`)).toHaveCount(2, { timeout: 20_000 });
    await expect(page.getByLabel("Titlul documentului")).toHaveValue(`Contract-${RUN}`);
    const title = `Contract E2E ${RUN}`;
    await page.getByLabel("Titlul documentului").fill(title);
    await expect(page).toHaveURL(/\/app\/new\?draft=env_/);
    const envId = new URL(page.url()).searchParams.get("draft")!;
    await page.getByRole("button", { name: /Continuă la semnatari/ }).click();

    // 2. Semnatari: validare, apoi doi semnatari pe rând
    await page.getByRole("button", { name: /Continuă la câmpuri/ }).click();
    await expect(page.getByText("Cel puțin o persoană trebuie să semneze.")).toBeVisible();
    await page.getByRole("radio", { name: /Pe rând/ }).click();
    await page.getByRole("button", { name: "Adaugă semnatar" }).click();
    await page.locator("[id$='-name']").nth(0).fill("Ion Popescu");
    await page.locator("[id$='-email']").nth(0).fill(`ion.${RUN}@example.ro`);
    await page.getByRole("button", { name: "Adaugă semnatar" }).click();
    await page.locator("[id$='-name']").nth(1).fill("Maria Ionescu");
    await page.locator("[id$='-email']").nth(1).fill("maria@invalid");
    await page.getByRole("button", { name: /Continuă la câmpuri/ }).click();
    await expect(page.getByText("Adresă de email invalidă.")).toBeVisible();
    await page.locator("[id$='-email']").nth(1).fill(`maria.${RUN}@example.ro`);
    await page.getByRole("button", { name: /Continuă la câmpuri/ }).click();

    // 3. Câmpuri: tragere reală cu mouse-ul
    const page1 = page.locator('[data-editor-page][data-page="1"]');
    await expect(page1.locator("canvas")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("radio", { name: /Ion Popescu/ }).click();
    await dragFieldTo(page, "signature", page1, 0.3, 0.8);
    await expect(page.locator("[data-field-id]")).toHaveCount(1);
    await page.getByRole("radio", { name: /Maria Ionescu/ }).click();
    await dragFieldTo(page, "signature", page1, 0.7, 0.8);
    await dragFieldTo(page, "date", page1, 0.7, 0.88);
    await expect(page.locator("[data-field-id]")).toHaveCount(3);
    // documentul al doilea: semnătura lui Ion pe ultima pagină
    await page.getByLabel("Documentul afișat").selectOption({ index: 1 });
    const doc2p3 = page.locator('[data-editor-page][data-page="3"]');
    await expect(doc2p3).toBeVisible({ timeout: 20_000 });
    await page.getByRole("radio", { name: /Ion Popescu/ }).click();
    await dragFieldTo(page, "signature", doc2p3, 0.3, 0.85);
    await expect(page.locator("[data-field-id]")).toHaveCount(1);
    // tastatura: anulează / refă
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator("[data-field-id]")).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+Shift+z");
    await expect(page.locator("[data-field-id]")).toHaveCount(1);
    await waitSaved(page);

    const saved = await apiDetail(page, envId);
    expect(saved.fields).toHaveLength(4);
    const ion = saved.signers.find((s) => s.name === "Ion Popescu")!;
    const maria = saved.signers.find((s) => s.name === "Maria Ionescu")!;
    expect(ion.orderIndex).toBeLessThan(maria.orderIndex);
    const ionSig = saved.fields.find((f) => f.signerId === ion.id && f.documentId === saved.documents[0].id)!;
    // centrul câmpului e unde am eliberat mouse-ul (± snapping)
    expect(ionSig.x + ionSig.width / 2).toBeGreaterThan(24);
    expect(ionSig.x + ionSig.width / 2).toBeLessThan(36);
    expect(ionSig.y + ionSig.height / 2).toBeGreaterThan(75);
    expect(ionSig.y + ionSig.height / 2).toBeLessThan(85);

    // 4. Trimite
    await page.getByRole("button", { name: /^Continuă/ }).click();
    await expect(page.getByRole("heading", { name: "Rezumat" })).toBeVisible();
    await page.getByLabel(/Mesaj pentru semnatari/).fill("Vă rog să semnați. Mulțumesc!");
    await page.getByRole("button", { name: "Trimite la semnat" }).last().click();
    await expect(page.getByText("Trimis la semnat").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Copiază linkul" })).toHaveCount(2);

    // Lista
    await page.goto(`/app?q=${encodeURIComponent(title)}`);
    const row = page.locator("tr", { hasText: title });
    await expect(row).toBeVisible();
    await expect(row.getByText("În semnare")).toBeVisible();
    await expect(row.getByText("0/2 semnate")).toBeVisible();

    // Detaliu
    await row.getByRole("link", { name: title }).click();
    await page.waitForURL(`**/app/envelopes/${envId}`);
    await expect(page.getByRole("heading", { name: "Semnatari, în ordine" })).toBeVisible();
    await expect(page.getByText("Ion Popescu").first()).toBeVisible();
    await expect(page.getByText("la rând")).toBeVisible();
    await expect(page.getByText("Plic trimis")).toBeVisible();
    await expect(page.getByText(/Lanț intact/)).toBeVisible();

    // Semnare prin API-ul public, în ordine
    const sent = await apiDetail(page, envId);
    const s1 = sent.signers.find((s) => s.name === "Ion Popescu")!;
    const s2 = sent.signers.find((s) => s.name === "Maria Ionescu")!;
    await signViaApi(page, s1.signUrl, "Ion Popescu");
    const last = await signViaApi(page, s2.signUrl, "Maria Ionescu");
    expect(last.completed).toBe(true);

    // Detaliul se actualizează singur (polling) → finalizat
    await expect(page.getByText("Semnat de toți și sigilat")).toBeVisible({ timeout: 20_000 });
    const dl = page.getByRole("link", { name: "Descarcă PDF sigilat" });
    await expect(dl).toBeVisible();
    const res = await page.request.get(`${BASE_URL}${await dl.getAttribute("href")}`);
    expect(res.status()).toBe(200);
    const sealed = await res.body();
    fs.writeFileSync(path.join(TMP, "sealed.pdf"), sealed);
    const v = await page.request.post(`${BASE_URL}/api/v1/verify`, {
      multipart: { file: { name: "semnat.pdf", mimeType: "application/pdf", buffer: sealed } },
    });
    expect(v.status()).toBe(200);
    expect(["valid", "valid_untrusted"]).toContain((await v.json()).verdict);

    // Previzualizarea PDF-ului sigilat
    await page.getByRole("button", { name: "PDF sigilat" }).click();
    await expect(page.locator(".paper canvas").first()).toBeVisible({ timeout: 20_000 });
    expect(errors).toEqual([]);
  });

  test("ciornă: salvare automată și reluare exactă", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await page.goto("/app/new", { waitUntil: "networkidle" });
    await page.locator("input[type=file]").setInputFiles(await pdfFile(`Ciorna-${RUN}.pdf`, 1));
    await expect(page.locator(`a[href*="/documents/"]`)).toHaveCount(1, { timeout: 20_000 });
    const id = new URL(page.url()).searchParams.get("draft")!;
    await page.getByRole("button", { name: /Continuă la semnatari/ }).click();
    await page.getByRole("button", { name: "Adaugă-mă pe mine" }).click();
    await page.getByRole("button", { name: "Adaugă semnatar" }).click();
    await page.locator("[id$='-name']").nth(1).fill("Andrei Pop");
    await page.locator("[id$='-phone']").nth(1).fill("0722 111 222");
    await page.getByRole("radio", { name: "SMS" }).nth(1).click();
    await waitSaved(page);

    // reîncărcare → reluare pe pasul câmpurilor, cu totul păstrat
    await page.goto(`/app/new?draft=${id}`);
    await expect(page.getByRole("radio", { name: /Andrei Pop/ })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: /Înapoi/ }).click();
    await expect(page.locator("[id$='-name']").nth(1)).toHaveValue("Andrei Pop");
    await expect(page.locator("[id$='-phone']").nth(1)).toHaveValue("+40 722 111 222");
    await expect(page.getByRole("radio", { name: "SMS" }).nth(1)).toBeChecked();

    // „Salvează ca ciornă” → apare în tabul Ciorne
    await page.getByRole("button", { name: "Salvează ca ciornă" }).click();
    await page.waitForURL(/\/app\?status=draft/);
    await expect(page.getByRole("tab", { name: /Ciorne/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("tr", { hasText: `Ciorna-${RUN}` })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("listă: căutare, filtre, etichete, paginare în URL + înapoi/înainte", async ({ page, request }) => {
    const tag = `e2e-${RUN}`;
    for (let i = 1; i <= 23; i++) {
      await createEnvelope(request, {
        title: `Lot ${RUN} nr. ${String(i).padStart(2, "0")}`,
        tags: [tag],
        send: i % 4 !== 0,
        signers: [{ name: `Persoana ${i}`, email: `p${i}.${RUN}@example.ro` }],
      });
    }
    const errors = watchConsole(page);
    await login(page);
    await page.goto(`/app?tag=${tag}`);
    await expect(page.locator("tbody tr")).toHaveCount(20);
    await expect(page.getByText("1–20 din 23")).toBeVisible();
    await page.getByRole("button", { name: "Pagina 2" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.locator("tbody tr")).toHaveCount(3);

    // tab Ciorne (5 ciorne: 4, 8, 12, 16, 20)
    await page.getByRole("tab", { name: /Ciorne/ }).click();
    await expect(page).toHaveURL(/status=draft/);
    await expect(page).not.toHaveURL(/page=2/);
    await expect(page.locator("tbody tr")).toHaveCount(5);

    // căutare după emailul semnatarului
    await page.getByRole("tab", { name: /Toate/ }).click();
    await page.getByLabel("Caută documente").fill(`p7.${RUN}@`);
    await expect(page).toHaveURL(/q=p7/);
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody tr")).toContainText(`Lot ${RUN} nr. 07`);

    // înapoi → lista filtrată doar pe ciorne
    await page.goBack();
    await expect(page).toHaveURL(/status=draft/);
    await expect(page.locator("tbody tr")).toHaveCount(5);
    await page.goForward();
    await expect(page.locator("tbody tr")).toHaveCount(1);

    // fără rezultate
    await page.getByLabel("Caută documente").fill(`nimic-${RUN}-zzz`);
    await expect(page.getByText(/Nimic pentru/)).toBeVisible();
    await page.getByRole("button", { name: "Elimină filtrele" }).click();
    await expect(page).toHaveURL(/\/app$/);
    expect(errors).toEqual([]);
  });

  test("anulare cu motiv și duplicare din listă", async ({ page, request }) => {
    const env = await createEnvelope(request, {
      title: `De anulat ${RUN}`,
      signers: [{ name: "Ana Test", email: `ana.${RUN}@example.ro` }],
    });
    const errors = watchConsole(page);
    await login(page);
    await page.goto(`/app/envelopes/${env.id}`);
    await page.getByRole("button", { name: "Mai multe" }).click();
    await page.getByRole("menuitem", { name: /Anulează/ }).click();
    await page.getByRole("button", { name: "Anulează documentul" }).click();
    await expect(page.getByText("Scrie un motiv de cel puțin 3 caractere.")).toBeVisible();
    await page.getByLabel("Motivul anulării").fill("Versiune greșită");
    await page.getByRole("button", { name: "Anulează documentul" }).click();
    await expect(page.getByText("Document anulat").first()).toBeVisible();
    await expect(page.getByText(/Versiune greșită/).first()).toBeVisible();
    expect((await apiDetail(page, env.id)).status).toBe("voided");

    await page.goto(`/app?q=${encodeURIComponent(`De anulat ${RUN}`)}`);
    const row = page.locator("tr", { hasText: `De anulat ${RUN}` });
    await expect(row.getByText("Anulat", { exact: true })).toBeVisible();
    await row.getByRole("button", { name: /Acțiuni pentru/ }).click();
    await page.getByRole("menuitem", { name: /Duplică/ }).click();
    await page.waitForURL(/\/app\/new\?draft=env_/);
    await expect(page.getByText(`De anulat ${RUN} (copie)`).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("editare după trimitere: schimbare email și semnatar nou", async ({ page, request }) => {
    const env = await createEnvelope(request, {
      title: `Editare ${RUN}`,
      signers: [
        { name: "Radu Vechi", email: `radu.${RUN}@example.ro` },
        { name: "Elena Doi", email: `elena.${RUN}@example.ro` },
      ],
    });
    const errors = watchConsole(page);
    await login(page);
    await page.goto(`/app/envelopes/${env.id}`);
    await page.getByRole("button", { name: "Acțiuni pentru Radu Vechi" }).click();
    await page.getByRole("menuitem", { name: /Editează datele/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Email").fill(`radu.nou.${RUN}@example.ro`);
    await dialog.getByRole("button", { name: "Salvează" }).click();
    await expect(page.getByText(/Linkul vechi nu mai funcționează/)).toBeVisible();
    await expect(page.getByText(`radu.nou.${RUN}@example.ro`).first()).toBeVisible();

    await page.getByRole("button", { name: "Adaugă destinatar" }).click();
    await dialog.getByLabel("Nume").fill("Mihai Nou");
    await dialog.getByLabel("Email").fill(`mihai.${RUN}@example.ro`);
    await dialog.getByRole("button", { name: "Adaugă" }).click();
    await expect(page.getByText("Mihai Nou").first()).toBeVisible();
    const d = await apiDetail(page, env.id);
    expect(d.signers.map((s) => s.name)).toContain("Mihai Nou");
    expect(d.signers.find((s) => s.name === "Radu Vechi")!.email).toBe(`radu.nou.${RUN}@example.ro`);
    expect(errors).toEqual([]);
  });

  test("șablon: creare (documente → roluri → câmpuri → setări) și folosire", async ({ page }) => {
    const errors = watchConsole(page);
    await login(page);
    await page.goto("/app/templates/new", { waitUntil: "networkidle" });
    const name = `Contract cadru ${RUN}`;
    await page.getByLabel("Numele șablonului").fill(name);
    await page.locator("input[type=file]").setInputFiles(await pdfFile(`Sablon-${RUN}.pdf`, 2));
    await expect(page).toHaveURL(/\/app\/templates\/tpl_/, { timeout: 20_000 });
    const tplId = page.url().split("/").pop()!;
    await page.getByRole("button", { name: /Continuă la roluri/ }).click();
    await page.getByLabel("Numele rolului 1").fill("Client");
    await page.getByRole("button", { name: "Adaugă rol" }).click();
    await page.getByLabel("Numele rolului 2").fill("Reprezentant");
    await page.getByRole("button", { name: /Continuă la câmpuri/ }).click();
    const p2 = page.locator('[data-editor-page][data-page="2"]');
    await expect(p2).toBeVisible({ timeout: 20_000 });
    await page.getByRole("radio", { name: /Client/ }).click();
    await dragFieldTo(page, "signature", p2, 0.3, 0.8);
    await page.getByRole("radio", { name: /Reprezentant/ }).click();
    await dragFieldTo(page, "signature", p2, 0.7, 0.8);
    await expect(page.locator("[data-field-id]")).toHaveCount(2);
    await waitSaved(page);
    await page.getByRole("button", { name: /^Continuă/ }).click();
    await page.getByLabel(/Mesaj implicit/).fill("Vă rugăm să semnați contractul cadru.");
    await page.getByRole("button", { name: "Gata" }).click();
    await page.waitForURL(/\/app\/templates$/);
    const card = page.locator("li", { hasText: name });
    await expect(card).toContainText("2 roluri");
    await expect(card).toContainText("2 câmpuri");

    await card.getByRole("link", { name: "Folosește" }).click();
    await page.waitForURL(`**/app/templates/${tplId}/use`);
    await expect(page.getByLabel("Mesaj")).toHaveValue("Vă rugăm să semnați contractul cadru.");
    await page.getByRole("button", { name: "Trimite la semnat" }).click();
    await expect(page.getByText("Completează numele.").first()).toBeVisible();
    await page.locator("#use-semnatar-name").fill("Client Unu");
    await page.locator("#use-semnatar-email").fill(`client.${RUN}@example.ro`);
    await page.locator("#use-rol_2-name").fill("Repr Doi");
    await page.locator("#use-rol_2-email").fill(`repr.${RUN}@example.ro`);
    await page.getByRole("button", { name: "Trimite la semnat" }).click();
    await expect(page.getByText("Trimis la semnat").first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole("link", { name: "Vezi documentul" }).click();
    await page.waitForURL(/\/app\/envelopes\/env_/);
    const id = page.url().split("/").pop()!;
    const d = await apiDetail(page, id);
    expect(d.templateId).toBe(tplId);
    expect(d.status).toBe("sent");
    expect(d.fields).toHaveLength(2);
    expect(d.signers.map((s) => s.name)).toEqual(["Client Unu", "Repr Doi"]);
    expect(errors).toEqual([]);
  });

  test("pornire din șablon în asistent: ciorna păstrează rolurile", async ({ page, request }) => {
    const errors = watchConsole(page);
    await login(page);
    const r = await request.post(`${BASE_URL}/api/v1/templates`, {
      headers: authHeaders,
      multipart: {
        name: `Șablon rapid ${RUN}`,
        roles: JSON.stringify([{ key: "chirias", label: "Chiriaș" }, { key: "proprietar", label: "Proprietar" }]),
        files: { name: "contract.pdf", mimeType: "application/pdf", buffer: await makePdf(1, "Contract inchiriere") },
      },
    });
    expect(r.status(), await r.text()).toBe(201);
    const tpl = await r.json();
    await page.goto(`/app/new?template=${tpl.id}`);
    await expect(page).toHaveURL(/\/app\/new\?draft=env_/, { timeout: 20_000 });
    await expect(page.getByPlaceholder("Cine e „Chiriaș”?")).toBeVisible();
    await expect(page.getByPlaceholder("Cine e „Proprietar”?")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
