/**
 * E2E — experiența semnatarului (/sign/[token]).
 *   E2E_BASE_URL=http://localhost:3113 E2E_DATA_DIR=./data-sign npx playwright test tests/e2e/sign.spec.ts
 * E2E_DATA_DIR (opțional) = directorul de date al serverului; permite testul „expirat”.
 * E2E_ARTIFACTS (opțional) = unde salvăm PDF-ul sigilat pentru inspecție vizuală.
 */
import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  BASE_URL,
  SAMPLE_PDF,
  authHeaders,
  createEnvelope,
  makePdf,
  signPath,
  stampPng,
  tokenOf,
} from "./helpers";

const mobile = {
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
};

const ARTIFACTS = process.env.E2E_ARTIFACTS;

/** Trăsături reale de deget (CDP Input.dispatchTouchEvent → pointer events de tip touch). */
async function drawWithFinger(page: Page) {
  const canvas = page.getByTestId("ink-canvas");
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const client = await page.context().newCDPSession(page);
  const strokes: Array<Array<[number, number]>> = [
    Array.from({ length: 24 }, (_, i) => [0.12 + i * 0.03, 0.55 - Math.sin(i / 3) * 0.18] as [number, number]),
    Array.from({ length: 12 }, (_, i) => [0.45 + i * 0.03, 0.35 + i * 0.03] as [number, number]),
  ];
  for (const s of strokes) {
    const pts = s.map(([x, y]) => ({ x: box.x + x * box.width, y: box.y + y * box.height }));
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pts[0]] });
    for (const p of pts.slice(1)) {
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [p] });
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  await client.detach();
}

/** Același lucru cu mouse-ul (desktop). */
async function drawWithMouse(page: Page) {
  const box = (await page.getByTestId("ink-canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.6);
  await page.mouse.down();
  for (let i = 0; i < 25; i++) {
    await page.mouse.move(box.x + box.width * (0.15 + i * 0.028), box.y + box.height * (0.6 - Math.sin(i / 4) * 0.2), { steps: 2 });
  }
  await page.mouse.up();
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text());
    if (/hydrat/i.test(m.text())) errors.push(m.text());
  });
  return errors;
}

async function verifySealed(page: Page, url: string) {
  const res = await page.request.get(`${BASE_URL}${url}`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/pdf");
  const pdf = await res.body();
  const v = await page.request.post(`${BASE_URL}/api/v1/verify`, {
    multipart: { file: { name: "semnat.pdf", mimeType: "application/pdf", buffer: pdf } },
  });
  expect(v.status()).toBe(200);
  const report = await v.json();
  expect(["valid", "valid_untrusted"]).toContain(report.verdict);
  return pdf;
}

const ALL_FIELDS = [
  { documentIndex: 0, signerIndex: 0, type: "name", page: 1, x: 10, y: 70, width: 30, height: 4 },
  { documentIndex: 0, signerIndex: 0, type: "date", page: 1, x: 60, y: 70, width: 20, height: 4 },
  { documentIndex: 0, signerIndex: 0, type: "text", page: 1, x: 10, y: 76, width: 40, height: 4, label: "Funcția", required: true },
  { documentIndex: 0, signerIndex: 0, type: "checkbox", page: 1, x: 60, y: 76, width: 4, height: 3, label: "Accept termenii", required: true },
  { documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 82, width: 30, height: 8 },
  { documentIndex: 0, signerIndex: 0, type: "initials", page: 1, x: 60, y: 82, width: 12, height: 6 },
  { documentIndex: 0, signerIndex: 0, type: "stamp", page: 1, x: 75, y: 82, width: 15, height: 10, required: false },
  { documentIndex: 0, signerIndex: 0, type: "attachment", page: 1, x: 10, y: 92, width: 30, height: 4, label: "Copie CI", required: true },
];

test.describe("semnatar pe telefon", () => {
  test.use(mobile);

  test("toate tipurile de câmpuri → desen cu degetul → sigilat → verificat", async ({ page, request }) => {
    const errors = collectErrors(page);
    const env = await createEnvelope(request, {
      title: "Contract de prestări servicii — Ștefan Țărnă",
      message: "Bună ziua, vă rog să semnați contractul până vineri.",
      signers: [{ name: "Ana-Maria Ionescu", email: "ana@example.com" }],
      fields: ALL_FIELDS,
    });
    await page.goto(signPath(env.signers[0].signUrl));

    // Sosirea: cine, ce, cât de mult
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Ștefan Țărnă/);
    await expect(page.getByText("Ana Demo · Demo SRL")).toBeVisible();
    await expect(page.getByTestId("todo-summary")).toContainText("5 câmpuri de completat");
    await expect(page.locator('[data-pageno="1"] canvas')).toHaveCount(1);
    await expect(page).toHaveTitle(/^Semnează documentul/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    const primary = page.getByTestId("primary-action");
    await expect(primary).toHaveText(/Începe/);
    await primary.click();

    // 1) text (numele e precompletat → sărit)
    const dock = page.getByTestId("field-dock");
    await expect(dock).toHaveAttribute("data-field-type", "text");
    await page.getByTestId("dock-input").fill("Director general — Știință");
    await primary.click();

    // 2) bifă
    await expect(dock).toHaveAttribute("data-field-type", "checkbox");
    await page.getByTestId("dock-checkbox").check();
    await primary.click();

    // 3) semnătura: foaia se deschide singură, desenăm cu degetul
    const sheet = page.getByTestId("signature-sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("tab", { name: "Desenează" })).toHaveAttribute("aria-selected", "true");
    await drawWithFinger(page);
    await expect(sheet.getByText("2 linii")).toBeVisible();
    await sheet.getByRole("button", { name: "Anulează linia" }).click();
    await expect(sheet.getByText("1 linie")).toBeVisible();
    await drawWithFinger(page);
    await page.getByTestId("adopt-signature").click();
    await expect(sheet).toBeHidden();
    await expect(page.locator('[data-type="signature"] img')).toHaveCount(1);
    await primary.click();

    // 4) inițialele: tastate (sugerate din nume)
    await expect(sheet).toBeVisible();
    await sheet.getByRole("tab", { name: "Tastează" }).click();
    await expect(page.getByTestId("typed-name")).toHaveValue("AMI");
    await page.getByTestId("adopt-signature").click();
    await expect(sheet).toBeHidden();
    await primary.click();

    // 5) ștampila (opțională): imagine cu fundal alb
    await expect(dock).toHaveAttribute("data-field-type", "stamp");
    await page.getByTestId("stamp-upload").setInputFiles({ name: "stampila.png", mimeType: "image/png", buffer: stampPng() });
    await expect(page.locator('[data-type="stamp"] img')).toHaveCount(1);
    await primary.click();

    // 6) anexa: încărcare cu progres
    await expect(dock).toHaveAttribute("data-field-type", "attachment");
    await page.getByTestId("attachment-upload").setInputFiles(SAMPLE_PDF);
    await expect(page.getByTestId("attachment-name")).toContainText("sample-contract.pdf");
    await expect(page.getByTestId("progress")).toContainText("6 din 6");
    await expect(primary).toHaveText("Semnează");
    await primary.click();

    // Final: acord + semnare
    const finish = page.getByTestId("finish-sheet");
    await expect(finish).toBeVisible();
    await expect(page.getByTestId("submit-sign")).toBeDisabled();
    await page.getByTestId("consent").check();
    await page.getByTestId("submit-sign").click();

    await expect(page.getByTestId("state-done")).toBeVisible();
    await expect(page.getByText("Toate părțile au semnat")).toBeVisible();
    const href = await page.getByTestId("download-sealed").getAttribute("href");
    expect(href).toContain("/download");
    const pdf = await verifySealed(page, href!);
    if (ARTIFACTS) {
      fs.mkdirSync(ARTIFACTS, { recursive: true });
      fs.writeFileSync(path.join(ARTIFACTS, "sealed-all-fields.pdf"), pdf);
    }

    // Plicul e finalizat și în API
    const detail = await (await request.get(`${BASE_URL}/api/v1/envelopes/${env.id}`, { headers: authHeaders })).json();
    expect(detail.status).toBe("completed");
    expect(errors).toEqual([]);
  });

  test("semnătură tastată, fără câmpuri de semnătură pe pagină", async ({ page, request }) => {
    const env = await createEnvelope(request, {
      title: "Acord de confidențialitate",
      signers: [{ name: "Ion Popescu", email: "ion@example.com" }],
      fields: [{ documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 55, y: 82, width: 30, height: 8 }],
    });
    await page.goto(signPath(env.signers[0].signUrl));
    await page.getByTestId("primary-action").click();
    const sheet = page.getByTestId("signature-sheet");
    await sheet.getByRole("tab", { name: "Tastează" }).click();
    await expect(page.getByTestId("typed-name")).toHaveValue("Ion Popescu");
    await page.getByTestId("typed-name").fill("Ion Popescu-Țăran");
    await sheet.getByRole("radio").nth(1).check();
    await page.getByTestId("adopt-signature").click();
    await page.getByTestId("primary-action").click();
    await expect(page.getByTestId("final-signature")).toBeVisible();
    await page.getByTestId("consent").check();
    await page.getByTestId("submit-sign").click();
    await expect(page.getByTestId("state-done")).toBeVisible();
    const href = await page.getByTestId("download-sealed").getAttribute("href");
    await verifySealed(page, href!);
  });

  test("semnătură avansată: cod greșit, apoi codul corect", async ({ page, request }) => {
    const env = await createEnvelope(request, {
      title: "Contract de împrumut",
      signatureLevel: "advanced",
      signers: [{ name: "Maria Enache", phone: "+40722111222", channel: "sms", otpChannel: "sms" }],
      fields: [{ documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 82, width: 30, height: 8 }],
    });
    await page.goto(signPath(env.signers[0].signUrl));
    await expect(page.getByText(/confirmi cu un cod primit prin SMS/)).toBeVisible();
    await page.getByTestId("primary-action").click();
    await drawWithFinger(page);
    await page.getByTestId("adopt-signature").click();
    await page.getByTestId("primary-action").click();

    const otp = page.getByTestId("otp-step");
    await expect(otp).toContainText("Expeditorul a cerut confirmarea identității prin cod");
    await expect(otp).toContainText("prin SMS");
    await page.getByTestId("otp-send").click();
    const dev = page.getByTestId("otp-dev-code");
    await expect(dev).toBeVisible();
    const code = (await dev.locator(".mono").textContent())!.trim();
    expect(code).toMatch(/^\d{6}$/);
    await expect(page.getByTestId("otp-resend")).toContainText(/Retrimite în 0:\d\d/);

    const wrong = code === "000000" ? "111111" : "000000";
    await page.getByTestId("otp-input").fill(wrong);
    await expect(otp).toContainText("Cod incorect. Mai ai 4 încercări.");
    await page.getByTestId("otp-input").fill(code);
    await expect(page.getByTestId("otp-verified")).toBeVisible();
    await page.getByTestId("consent").check();
    await page.getByTestId("submit-sign").click();
    await expect(page.getByTestId("state-done")).toBeVisible();
  });

  test("ordine secvențială: aștepți, apoi îți vine rândul", async ({ page, request }) => {
    const env = await createEnvelope(request, {
      title: "Proces-verbal de predare",
      signingOrder: "sequential",
      signers: [
        { name: "Primul Semnatar", email: "p1@example.com" },
        { name: "Al Doilea", email: "p2@example.com" },
      ],
      fields: [
        { documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 82, width: 30, height: 8 },
        { documentIndex: 0, signerIndex: 1, type: "signature", page: 1, x: 60, y: 82, width: 30, height: 8 },
      ],
    });
    const [first, second] = env.signers;
    await page.goto(signPath(second.signUrl));
    await expect(page.getByTestId("state-waiting")).toBeVisible();
    await expect(page.getByText("Primul Semnatar").first()).toBeVisible();
    await expect(page.getByText("Înaintea ta")).toBeVisible();

    // Primul semnează (direct prin API-ul public de semnare)
    const res = await request.post(`${BASE_URL}/api/sign/${tokenOf(first.signUrl)}/sign`, {
      data: { signature: { type: "typed", typedName: "Primul Semnatar" }, fields: {}, consent: true },
    });
    expect(res.status()).toBe(200);

    await page.reload();
    await expect(page.getByTestId("arrival")).toBeVisible();
    // Doar câmpurile proprii sunt vizibile
    await expect(page.locator("[data-field]")).toHaveCount(1);
    await page.getByTestId("primary-action").click();
    await drawWithFinger(page);
    await page.getByTestId("adopt-signature").click();
    await page.getByTestId("primary-action").click();
    await page.getByTestId("consent").check();
    await page.getByTestId("submit-sign").click();
    await expect(page.getByTestId("state-done")).toBeVisible();
    await expect(page.getByText("Toate părțile au semnat")).toBeVisible();
  });

  test("refuz cu motiv și confirmare", async ({ page, request }) => {
    const env = await createEnvelope(request, {
      title: "Anexă la contract",
      signers: [{ name: "Dan Radu", email: "dan@example.com" }],
      fields: [{ documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 82, width: 30, height: 8 }],
    });
    await page.goto(signPath(env.signers[0].signUrl));
    await page.getByTestId("open-decline").filter({ visible: true }).first().click();
    await expect(page.getByTestId("decline-continue")).toBeDisabled();
    await page.getByTestId("decline-reason").fill("Suma din contract nu este cea stabilită.");
    await page.getByTestId("decline-continue").click();
    await page.getByTestId("decline-confirm").click();
    await expect(page.getByTestId("state-declined")).toBeVisible();
    await expect(page.getByText("Ai refuzat să semnezi")).toBeVisible();
    await expect(page.getByText("Suma din contract nu este cea stabilită.")).toBeVisible();
    const detail = await (await request.get(`${BASE_URL}/api/v1/envelopes/${env.id}`, { headers: authHeaders })).json();
    expect(detail.status).toBe("declined");
  });

  test("stări: anulat, expirat, copie (cc), link invalid", async ({ page, request }) => {
    // anulat
    const voided = await createEnvelope(request, {
      title: "Ofertă retrasă",
      signers: [{ name: "Ana Vlad", email: "ana.v@example.com" }],
    });
    const v = await request.post(`${BASE_URL}/api/v1/envelopes/${voided.id}/void`, {
      headers: authHeaders,
      data: { reason: "Am trimis versiunea greșită a documentului." },
    });
    expect(v.status()).toBe(200);
    await page.goto(signPath(voided.signers[0].signUrl));
    await expect(page.getByTestId("state-voided")).toBeVisible();
    await expect(page.getByText("Am trimis versiunea greșită a documentului.")).toBeVisible();

    // cc
    const cc = await createEnvelope(request, {
      title: "Contract cu copie",
      signers: [
        { name: "Semnatar Unu", email: "s1@example.com" },
        { name: "Contabil", email: "cc@example.com", role: "cc" },
      ],
    });
    const ccSigner = cc.signers.find((s) => s.role === "cc")!;
    // API-ul nu expune linkul destinatarilor în copie; îl citim din baza serverului (dacă avem acces).
    const dataDir = process.env.E2E_DATA_DIR;
    if (dataDir) {
      const Database = (await import("better-sqlite3")).default;
      const db = new Database(path.join(path.resolve(dataDir), "deacord.db"), { readonly: true });
      const row = db.prepare("SELECT token FROM signers WHERE id = ?").get(ccSigner.id) as { token: string };
      db.close();
      await page.goto(`/sign/${row.token}`);
      await expect(page.getByTestId("state-cc")).toBeVisible();
      await expect(page.getByText("Nu ai nimic de semnat")).toBeVisible();
    }

    // expirat (necesită acces la baza de date a serverului)
    if (dataDir) {
      const expired = await createEnvelope(request, {
        title: "Termen depășit",
        expiresInDays: 1,
        signers: [{ name: "Ion Ion", email: "ion.ion@example.com" }],
      });
      const Database = (await import("better-sqlite3")).default;
      const db = new Database(path.join(path.resolve(dataDir), "deacord.db"));
      db.prepare("UPDATE envelopes SET expires_at = ? WHERE id = ?").run(Date.now() - 60_000, expired.id);
      db.close();
      await page.goto(signPath(expired.signers[0].signUrl));
      await expect(page.getByTestId("state-expired")).toBeVisible();
    }

    // invalid
    const res = await page.goto("/sign/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    expect(res?.status()).toBe(404);
    await expect(page.getByTestId("state-invalid")).toBeVisible();
    await expect(page.getByText("Linkul de semnare nu mai funcționează")).toBeVisible();
  });

  test("reîncărcarea paginii păstrează ce ai completat", async ({ page, request }) => {
    const env = await createEnvelope(request, {
      title: "Cerere de concediu",
      signers: [{ name: "Elena Matei", email: "elena@example.com" }],
      fields: [
        { documentIndex: 0, signerIndex: 0, type: "text", page: 1, x: 10, y: 76, width: 40, height: 4, label: "Perioada", required: true },
        { documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 82, width: 30, height: 8 },
      ],
    });
    await page.goto(signPath(env.signers[0].signUrl));
    await page.getByTestId("primary-action").click();
    await page.getByTestId("dock-input").fill("1–14 august, în țară");
    await page.getByTestId("primary-action").click();
    await drawWithFinger(page);
    await page.getByTestId("adopt-signature").click();
    await expect(page.locator('[data-type="signature"] img')).toHaveCount(1);
    await page.waitForTimeout(400); // salvarea ciornei (debounce)

    await page.reload();
    await expect(page.locator('[data-type="text"]')).toHaveAttribute("aria-label", /1–14 august, în țară/);
    await expect(page.locator('[data-type="signature"] img')).toHaveCount(1);
    await expect(page.getByTestId("primary-action")).toHaveText("Semnează");
  });

  test("redirectUrl după semnare (doar http/https)", async ({ page, request }) => {
    const env = await createEnvelope(request, {
      title: "Formular de înscriere",
      redirectUrl: "https://example.com/multumim",
      signers: [{ name: "Vlad Stan", email: "vlad@example.com" }],
      fields: [{ documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 82, width: 30, height: 8 }],
    });
    await page.route("https://example.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Mulțumim</h1>" }),
    );
    await page.goto(signPath(env.signers[0].signUrl));
    await page.getByTestId("primary-action").click();
    await drawWithFinger(page);
    await page.getByTestId("adopt-signature").click();
    await page.getByTestId("primary-action").click();
    await page.getByTestId("consent").check();
    await page.getByTestId("submit-sign").click();
    await expect(page.getByTestId("redirect-notice")).toContainText("example.com");
    await expect(page.getByTestId("redirect-now")).toHaveAttribute("href", "https://example.com/multumim");
    await page.waitForURL("https://example.com/multumim", { timeout: 15_000 });
  });

  test("429 și conexiune întreruptă la trimitere: datele rămân, reîncerci", async ({ page, request, context }) => {
    const env = await createEnvelope(request, {
      title: "Contract de colaborare",
      signers: [{ name: "Irina Pop", email: "irina@example.com" }],
      fields: [{ documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 82, width: 30, height: 8 }],
    });
    await page.goto(signPath(env.signers[0].signUrl));
    await page.getByTestId("primary-action").click();
    await drawWithFinger(page);
    await page.getByTestId("adopt-signature").click();
    await page.getByTestId("primary-action").click();
    await page.getByTestId("consent").check();

    let calls = 0;
    await page.route("**/api/sign/*/sign", (route) => {
      calls++;
      return route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({ error: "Prea multe cereri.", code: "rate_limited", retryAfter: 2 }),
      });
    });
    await page.getByTestId("submit-sign").click();
    await expect(page.getByTestId("submit-error")).toContainText("Prea multe încercări");
    await expect(page.getByTestId("submit-sign")).toBeDisabled();
    await expect(page.getByTestId("submit-sign")).toBeEnabled({ timeout: 5000 });
    expect(calls).toBe(1);
    await page.unroute("**/api/sign/*/sign");

    await context.setOffline(true);
    await expect(page.getByText("Ești offline")).toBeVisible();
    await page.getByTestId("submit-sign").click();
    await expect(page.getByTestId("submit-error")).toContainText("conexiunea pare întreruptă");
    await context.setOffline(false);
    await page.getByTestId("submit-sign").click();
    await expect(page.getByTestId("state-done")).toBeVisible();
  });

  test("document lung (60 de pagini) + mai multe documente: randare leneșă", async ({ page, request }) => {
    const long = await makePdf(60, "Regulament intern");
    const env = await createEnvelope(request, {
      title: "Dosar de angajare",
      documents: [
        { fileName: "contract.pdf", buffer: fs.readFileSync(SAMPLE_PDF) },
        { fileName: "regulament-intern.pdf", buffer: long },
      ],
      signers: [{ name: "Andrei Dobre", email: "andrei@example.com" }],
      fields: [
        { documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 82, width: 30, height: 8 },
        { documentIndex: 1, signerIndex: 0, type: "initials", page: 60, x: 70, y: 88, width: 15, height: 5 },
      ],
    });
    await page.goto(signPath(env.signers[0].signUrl));
    await expect(page.getByTestId("doc-switcher")).toBeVisible();
    await expect(page.locator("[data-pageno]")).toHaveCount(61);
    await page.getByTestId("doc-switcher").selectOption({ index: 1 });
    await expect(page.getByTestId("page-indicator")).toContainText("/ 60");
    // Câmpul de pe ultima pagină: navigatorul ne duce acolo
    await page.getByTestId("primary-action").click(); // semnătura (doc 1)
    await drawWithFinger(page);
    await page.getByTestId("adopt-signature").click();
    await page.getByTestId("primary-action").click(); // inițialele (doc 2, pag. 60)
    await expect(page.getByTestId("signature-sheet")).toBeVisible();
    await page.getByTestId("signature-sheet").getByRole("tab", { name: "Tastează" }).click();
    await page.getByTestId("adopt-signature").click();
    await expect(page.getByTestId("page-indicator")).toContainText("60 / 60");
    await expect(page.locator('[data-doc][data-pageno="60"] canvas')).toHaveCount(1, { timeout: 20_000 });
    // Doar paginile din apropiere au canvas (memorie limitată)
    const canvases = await page.locator("[data-pageno] canvas").count();
    expect(canvases).toBeLessThan(15);
  });

  test("funcționează într-un iframe și cu pdf.js „legacy”", async ({ page, request }) => {
    const env = await createEnvelope(request, {
      title: "Contract încorporat",
      signers: [{ name: "Paul Iordache", email: "paul@example.com" }],
    });
    // Browser fără API-urile noi → build-ul legacy al pdf.js
    await page.addInitScript(() => {
      delete (Map.prototype as unknown as Record<string, unknown>).getOrInsertComputed;
    });
    await page.goto("/sign/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA").catch(() => {});
    await page.setContent(
      `<html><body style="margin:0"><iframe src="${BASE_URL}${signPath(env.signers[0].signUrl)}" style="width:100%;height:800px;border:0"></iframe></body></html>`,
    );
    const frame = page.frameLocator("iframe");
    await expect(frame.getByTestId("arrival")).toBeVisible();
    await expect(frame.locator('[data-pageno="1"] canvas')).toHaveCount(1, { timeout: 20_000 });
  });
});

test.describe("semnatar pe desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("tastatură + mouse: desen, acord, semnare", async ({ page, request }) => {
    const env = await createEnvelope(request, {
      title: "Contract de închiriere",
      signers: [{ name: "Radu Georgescu", email: "radu@example.com" }],
      fields: [
        { documentIndex: 0, signerIndex: 0, type: "text", page: 1, x: 10, y: 76, width: 40, height: 4, label: "Adresa", required: true },
        { documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 82, width: 30, height: 8 },
      ],
    });
    await page.goto(signPath(env.signers[0].signUrl));
    await page.getByTestId("primary-action").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("dock-input")).toBeFocused();
    await page.keyboard.type("Str. Ștefan cel Mare 12, Iași");
    await page.keyboard.press("Enter"); // → următorul câmp (semnătura)
    const sheet = page.getByTestId("signature-sheet");
    await expect(sheet).toBeVisible();
    await drawWithMouse(page);
    await page.getByTestId("adopt-signature").click();
    await page.getByTestId("primary-action").click();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("finish-sheet")).toBeHidden();
    await page.getByTestId("primary-action").click();
    await page.getByTestId("consent").check();
    await page.getByTestId("submit-sign").click();
    await expect(page.getByTestId("state-done")).toBeVisible();
  });
});
