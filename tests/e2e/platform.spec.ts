/**
 * E2E — ecranele de cont și platformă: profil, 2FA, echipă, API, webhooks,
 * abonament (mod dev), trimitere în masă, mesaje trimise.
 *   E2E_BASE_URL=http://localhost:3112 npx playwright test tests/e2e/platform.spec.ts
 *
 * Folosește un cont nou la fiecare rulare (nu atinge contul demo). Serverul
 * trebuie să ruleze fără SMTP/Twilio (mesajele sunt doar înregistrate) și cu
 * facturarea în mod dezvoltare (fără Stripe).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";
import { BASE_URL, SAMPLE_PDF } from "./helpers";

/* ------------------------------------------------------------- TOTP (RFC 6238) */

function base32Decode(input: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of input.replace(/[\s=]/g, "").toUpperCase()) {
    const i = alphabet.indexOf(c);
    if (i < 0) throw new Error(`caracter base32 invalid: ${c}`);
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function totpAt(secret: string, counter: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac("sha1", base32Decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 0x0f;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Cod nou, dintr-o fereastră de 30 s încă nefolosită (serverul refuză reutilizarea). */
let lastCounter = 0;
async function freshTotp(secret: string) {
  for (;;) {
    const now = Date.now();
    const counter = Math.floor(now / 30_000);
    const left = (counter + 1) * 30_000 - now;
    if (counter > lastCounter && left > 3_000) {
      lastCounter = counter;
      return totpAt(secret, counter);
    }
    await new Promise((r) => setTimeout(r, left + 250));
  }
}

/* ------------------------------------------------------------------ utilitare */

const RUN = Date.now().toString(36);
const OWNER = { name: "Ioana Pop", email: `e2e-owner-${RUN}@exemplu.ro`, password: `Parola-${RUN}-sigura-7!` };
const MATE = { name: "Mihai Stan", email: `e2e-coleg-${RUN}@exemplu.ro`, password: `Coleg-${RUN}-sigur-7!` };

/** Linkurile din emailuri folosesc APP_URL; le aducem pe serverul testat. */
function local(url: string) {
  const u = new URL(url);
  return `${BASE_URL}${u.pathname}${u.search}`;
}

async function signup(page: Page, user: { name: string; email: string; password: string }, org?: string) {
  await page.getByLabel("Nume și prenume").fill(user.name);
  if (org) await page.getByLabel("Firmă").fill(org);
  const email = page.getByLabel("Email de serviciu");
  if (await email.isEditable()) await email.fill(user.email);
  await page.getByLabel("Parolă", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: /Creează cont/ }).click();
  await page.waitForURL(/\/app(\/|$|\?)/);
}

test.describe.configure({ mode: "serial" });

test("platformă: profil, 2FA, echipă, API, webhooks, plan, bulk, mesaje", async ({ page, browser, playwright }) => {
  test.setTimeout(360_000);
  const consoleErrors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => consoleErrors.push(e.message));

  let totpSecret = "";

  await test.step("cont nou", async () => {
    await page.goto("/signup");
    await signup(page, OWNER, `Firma E2E ${RUN} SRL`);
  });

  await test.step("profil: nume și telefon", async () => {
    await page.goto("/app/settings");
    await expect(page.getByTestId("profile-email")).toContainText(OWNER.email);
    await page.getByLabel("Nume", { exact: true }).fill(`${OWNER.name}-Test`);
    await page.getByLabel("Telefon").fill("0722 123 456");
    await page.getByRole("button", { name: "Salvează profilul" }).click();
    await expect(page.getByText("Profil actualizat").first()).toBeVisible();
    const me = await (await page.request.get("/api/account/me")).json();
    expect(me.user.name).toBe(`${OWNER.name}-Test`);
    expect(me.user.phone).toBe("+40722123456");
  });

  await test.step("activează 2FA cu TOTP generat din secret", async () => {
    await page.getByRole("button", { name: "Activează" }).first().click();
    const setup = page.getByTestId("totp-setup");
    await expect(setup).toBeVisible();
    totpSecret = ((await page.getByTestId("totp-secret").textContent()) ?? "").replace(/\s/g, "");
    expect(totpSecret).toMatch(/^[A-Z2-7]{16,}$/);
    await page.getByLabel("Cod de verificare").fill(await freshTotp(totpSecret)); // se trimite singur la 6 cifre
    const codes = page.getByTestId("recovery-codes");
    await expect(codes).toBeVisible();
    await expect(codes.locator("li")).toHaveCount(10);
    await expect(page.getByTestId("recovery-done")).toBeDisabled();
    await page.getByLabel("Am salvat codurile într-un loc sigur").check();
    await page.getByTestId("recovery-done").click();
    await expect(page.getByTestId("totp-enabled")).toBeVisible();
    await expect(page.getByTestId("totp-enabled")).toContainText("10 coduri de recuperare rămase");
  });

  await test.step("delogare și autentificare cu 2FA", async () => {
    await page.request.post("/api/auth/logout");
    await page.goto("/login");
    await page.getByLabel("Email").fill(OWNER.email);
    await page.getByLabel("Parolă").fill(OWNER.password);
    await page.getByRole("button", { name: "Intră în cont" }).click();
    const code = page.getByLabel("Cod de autentificare");
    await expect(code).toBeVisible();
    await code.fill(await freshTotp(totpSecret));
    await page.waitForURL(/\/app(\/|$|\?)/);
    const me = await (await page.request.get("/api/account/me")).json();
    expect(me.user.totpEnabled).toBe(true);
  });

  let inviteUrl = "";
  await test.step("invită un coleg", async () => {
    await page.goto("/app/team");
    await page.getByTestId("invite-open").click();
    await page.getByRole("dialog").getByLabel("Email").fill(MATE.email);
    await page.getByRole("button", { name: "Trimite invitația" }).click();
    await expect(page.getByTestId(`invitation-${MATE.email}`)).toBeVisible();
  });

  await test.step("linkul de invitație din Mesaje trimise", async () => {
    await page.goto(`/app/outbox?kind=team_invite&recipient=${encodeURIComponent(MATE.email)}`);
    const row = page.getByTestId("message-row").first();
    await expect(row).toBeVisible();
    await expect(row.getByTestId("message-status")).toContainText("Înregistrat");
    await row.click();
    const drawer = page.getByTestId("message-drawer");
    await expect(drawer).toBeVisible();
    await expect(page.getByTestId("email-frame")).toBeVisible();
    const link = drawer.locator('[data-testid="message-link"][data-url*="/invite/"]').first();
    inviteUrl = local((await link.getAttribute("data-url"))!);
    expect(inviteUrl).toContain("/invite/");
    await page.keyboard.press("Escape");
  });

  await test.step("colegul acceptă invitația (alt browser)", async () => {
    const ctx = await browser.newContext();
    const mate = await ctx.newPage();
    await mate.goto(inviteUrl);
    await mate.getByRole("link", { name: "Creează cont și acceptă" }).click();
    await signup(mate, MATE);
    const me = await (await mate.request.get("/api/account/me")).json();
    expect(me.role).toBe("member");
    expect(me.org.name).toBe(`Firma E2E ${RUN} SRL`);
    await ctx.close();
  });

  await test.step("schimbă rolul colegului în administrator", async () => {
    await page.goto("/app/team");
    const row = page.getByTestId(`member-${MATE.email}`);
    await expect(row.getByTestId("member-role")).toHaveText("Membru");
    await row.getByRole("button", { name: /Acțiuni/ }).click();
    await page.getByRole("menuitem", { name: /Fă administrator/ }).click();
    await expect(row.getByTestId("member-role")).toHaveText("Administrator");
    await expect(page.getByTestId(`invitation-${MATE.email}`)).toHaveCount(0);
  });

  let apiKey = "";
  await test.step("cheie API: creare, afișare unică, apel real, revocare", async () => {
    await page.goto("/app/settings/api");
    await page.getByTestId("apikey-create-open").click();
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("Nume").fill("Integrare E2E");
    await dlg.getByRole("button", { name: "Creează cheia" }).click();
    apiKey = ((await page.getByTestId("revealed-secret").textContent()) ?? "").trim();
    expect(apiKey).toMatch(/^deacord_test_/);
    await page.getByTestId("reveal-close").click();
    await expect(page.getByTestId("revealed-secret")).toHaveCount(0);
    const row = page.getByTestId("apikey-Integrare E2E");
    await expect(row).toBeVisible();
    // cheia completă nu mai apare nicăieri în pagină
    expect(await page.content()).not.toContain(apiKey);

    const api = await playwright.request.newContext({ baseURL: BASE_URL });
    const ok = await api.post("/api/v1/envelopes", {
      headers: { Authorization: `Bearer ${apiKey}` },
      multipart: {
        files: { name: "contract.pdf", mimeType: "application/pdf", buffer: fs.readFileSync(SAMPLE_PDF) },
        data: JSON.stringify({ title: `Contract API ${RUN}`, signers: [{ name: "Ana Client", email: `ana-${RUN}@exemplu.ro` }], send: true }),
      },
    });
    expect(ok.status(), await ok.text()).toBe(201);

    await row.getByRole("button", { name: "Revocă" }).click();
    await page.getByRole("button", { name: "Revocă cheia" }).click();
    await expect(page.getByTestId("apikey-Integrare E2E")).toHaveCount(0);
    const denied = await api.get("/api/v1/envelopes", { headers: { Authorization: `Bearer ${apiKey}` } });
    expect(denied.status()).toBe(401);
    await api.dispose();
  });

  await test.step("webhook: creare, livrare de test, semnătură verificată", async () => {
    const received: { headers: http.IncomingHttpHeaders; body: string }[] = [];
    const server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        received.push({ headers: req.headers, body });
        res.writeHead(200, { "content-type": "application/json" });
        res.end('{"ok":true}');
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as AddressInfo).port;
    try {
      await page.getByTestId("webhook-create-open").click();
      const dlg = page.getByRole("dialog");
      await dlg.getByLabel("URL").fill(`http://127.0.0.1:${port}/deacord`);
      await dlg.getByRole("button", { name: "Creează webhook-ul" }).click();
      const secret = ((await page.getByTestId("revealed-secret").textContent()) ?? "").trim();
      expect(secret.length).toBeGreaterThan(20);
      await page.getByTestId("reveal-close").click();

      const hook = page.getByTestId("webhook-row").first();
      await hook.getByRole("button", { name: "Trimite test" }).click();
      await expect.poll(() => received.length, { timeout: 15_000 }).toBeGreaterThan(0);
      const { headers, body } = received[0];
      const sig = String(headers["x-deacord-signature"]);
      const parts = Object.fromEntries(sig.split(",").map((p) => p.split("=") as [string, string]));
      const expected = crypto.createHmac("sha256", secret).update(`${parts.t}.${body}`).digest("hex");
      expect(parts.v1).toBe(expected);
      expect(Math.abs(Date.now() / 1000 - Number(parts.t))).toBeLessThan(300);
      expect(headers["x-deacord-event"]).toBe("ping");

      await expect(hook.getByTestId("webhook-last")).toContainText(/200|Livrat/);
      await hook.getByRole("button", { name: "Livrări" }).click();
      await expect(page.getByTestId("deliveries")).toContainText("Livrat");
      await page.keyboard.press("Escape");
    } finally {
      server.close();
    }
  });

  await test.step("plan: trecere la Business (mod dev) și efectele ei", async () => {
    await page.goto("/app/settings/billing");
    await expect(page.getByText("Mod dezvoltare — fără plată reală")).toBeVisible();
    await expect(page.getByTestId("current-plan-name")).toHaveText("Pro");
    await page.getByTestId("choose-business").click();
    const consequences = page.getByTestId("downgrade-consequences");
    await expect(consequences).toContainText("Trimiterea în masă nu mai e disponibilă.");
    await expect(consequences).toContainText("Cheile API vor răspunde cu 402");
    await page.getByRole("dialog").getByRole("button", { name: "Treci la Business" }).click();
    await expect(page.getByTestId("current-plan-name")).toHaveText("Business");

    await page.goto("/app/bulk");
    await expect(page.getByText("Disponibil în Pro")).toBeVisible();
    await expect(page.getByTestId("bulk-new")).toHaveCount(0);
    await page.goto("/app/settings/api");
    await expect(page.getByText("Disponibil în Pro")).toBeVisible();
    await expect(page.getByTestId("apikey-create-open")).toHaveCount(0);

    await page.goto("/app/settings/billing");
    await page.getByTestId("choose-pro").click();
    await expect(page.getByTestId("current-plan-name")).toHaveText("Pro");
  });

  await test.step("trimitere în masă: CSV cu un rând greșit", async () => {
    const tpl = await page.request.post("/api/v1/templates", {
      data: {
        name: `Contract E2E ${RUN}`,
        documents: [{ fileName: "contract.pdf", contentBase64: fs.readFileSync(SAMPLE_PDF).toString("base64") }],
      },
    });
    expect(tpl.status(), await tpl.text()).toBe(201);
    const template = await tpl.json();

    const csv = [
      "nume;email;telefon;titlu;observatii",
      `Andrei Popescu;andrei-${RUN}@exemplu.ro;;Contract Andrei;client vechi`,
      `Maria Ionescu;maria-${RUN}@exemplu;;;`,
      `Elena Matei;elena-${RUN}@exemplu.ro;0733111222;;`,
    ].join("\n");

    await page.goto(`/app/bulk/new?template=${template.id}`);
    await page.locator('input[type="file"]').setInputFiles({ name: "lista.csv", mimeType: "text/csv", buffer: Buffer.from(`﻿${csv}`) });
    await expect(page.getByTestId("bulk-row")).toHaveCount(3);
    await expect(page.getByText("„observatii”")).toBeVisible();
    await expect(page.getByTestId("bulk-invalid")).toHaveText("1");
    await expect(page.getByTestId("bulk-valid")).toHaveText("2");
    await expect(page.getByTestId("bulk-row-error")).toContainText(`email invalid (maria-${RUN}@exemplu)`);

    // corectăm rândul în tabel → devine valid
    await page.locator('[data-testid="bulk-row"][data-invalid] [data-testid="cell-email"]').fill(`maria-${RUN}@exemplu.ro`);
    await expect(page.getByTestId("bulk-invalid")).toHaveText("0");
    await expect(page.getByTestId("bulk-valid")).toHaveText("3");

    await page.getByTestId("bulk-next-recipients").click();
    await page.getByTestId("bulk-name").fill(`Lot E2E ${RUN}`);
    await page.getByTestId("bulk-send").click();
    await page.waitForURL(/\/app\/bulk\/blk_/);
    await expect(page.getByTestId("bulk-batch")).toHaveAttribute("data-status", "done", { timeout: 60_000 });
    await expect(page.getByTestId("bulk-created")).toHaveText("3");
    await expect(page.getByTestId("bulk-failed")).toHaveText("0");
    const links = page.getByTestId("bulk-envelope-link");
    await expect(links).toHaveCount(3);
    await expect(links.filter({ hasText: "Contract Andrei" })).toHaveCount(1);

    const batchId = page.url().split("/").pop()!;
    const batch = await (await page.request.get(`/api/v1/bulk/${batchId}`)).json();
    for (const e of batch.envelopes) {
      const env = await page.request.get(`/api/v1/envelopes/${e.id}`);
      expect(env.status()).toBe(200);
    }
    await page.goto("/app/bulk");
    await expect(page.getByTestId("bulk-batch-row").filter({ hasText: `Lot E2E ${RUN}` })).toBeVisible();
  });

  await test.step("mesaje trimise: invitații de semnare și de echipă", async () => {
    await page.goto("/app/outbox");
    await expect(page.getByText("Niciun canal de livrare nu este configurat")).toBeVisible();
    await expect(page.locator(`[data-testid="message-row"][data-recipient="andrei-${RUN}@exemplu.ro"][data-kind="invite"]`)).toBeVisible();
    await expect(page.locator(`[data-testid="message-row"][data-recipient="${MATE.email}"][data-kind="team_invite"]`)).toBeVisible();
    await page.getByLabel("Tip").selectOption("team_invite");
    await expect(page).toHaveURL(/kind=team_invite/);
    await expect(page.getByTestId("message-row")).toHaveCount(1);
  });

  // „Blocked script execution in 'about:srcdoc'” vine de la înregistrarea trace-ului Playwright, care
  // injectează scripturi în orice frame — iframe-ul emailului e intenționat fără `allow-scripts`.
  const relevant = consoleErrors.filter(
    (e) => !/Permissions-Policy|favicon|Failed to load resource|Blocked script execution in 'about:srcdoc'/.test(e),
  );
  expect(relevant, relevant.join("\n")).toEqual([]);
});
