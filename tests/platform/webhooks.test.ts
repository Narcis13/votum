import http from "http";
import type { AddressInfo } from "net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupDataDir, makeUser } from "./helpers";

setupDataDir("webhooks");
const wh = await import("@/lib/webhooks");
const { hmac } = await import("@/lib/crypto");

type Received = { headers: http.IncomingHttpHeaders; body: string };
const received: Received[] = [];
let status = 200;
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    received.push({ headers: req.headers, body });
    res.writeHead(status).end("ok");
  });
});
let url = "";
beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`;
});
afterAll(() => server.close());

function verify(secret: string, header: string, body: string) {
  const [t, v1] = header.split(",").map((p) => p.split("=")[1]);
  return hmac(`${t}.${body}`, secret) === v1;
}

describe("semnătura livrărilor", () => {
  it("t=<unix>,v1=HMAC-SHA256(secret, t.body)", () => {
    const sig = wh.signPayload("whsec_test", '{"a":1}', 1700000000);
    expect(sig).toBe(`t=1700000000,v1=${hmac('1700000000.{"a":1}', "whsec_test")}`);
  });
});

describe("protecție SSRF", () => {
  it.each([
    ["127.0.0.1", true],
    ["10.1.2.3", true],
    ["172.16.0.1", true],
    ["172.32.0.1", false],
    ["192.168.1.1", true],
    ["169.254.169.254", true],
    ["100.64.0.1", true],
    ["0.0.0.0", true],
    ["8.8.8.8", false],
    ["::1", true],
    ["::ffff:127.0.0.1", true],
    ["fd00::1", true],
    ["fe80::1", true],
    ["2606:4700::1111", false],
  ])("%s privat=%s", (ip, expected) => {
    expect(wh.isPrivateAddress(ip)).toBe(expected);
  });

  const resolveTo = (ips: string[]) => async () => ips;
  it("respinge localhost / IP-uri private / DNS care duce în rețea privată", async () => {
    const opts = { allowPrivate: false };
    await expect(wh.validateWebhookUrl("http://localhost:3000/x", opts)).rejects.toMatchObject({ status: 400 });
    await expect(wh.validateWebhookUrl("http://127.0.0.1/x", opts)).rejects.toMatchObject({ status: 400 });
    await expect(wh.validateWebhookUrl("http://[::1]/x", opts)).rejects.toMatchObject({ status: 400 });
    await expect(wh.validateWebhookUrl("http://intern.local/x", opts)).rejects.toMatchObject({ status: 400 });
    await expect(
      wh.validateWebhookUrl("https://rebind.exemplu.ro/x", { ...opts, resolve: resolveTo(["93.184.216.34", "10.0.0.5"]) }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      wh.validateWebhookUrl("https://hooks.exemplu.ro/x", { ...opts, resolve: resolveTo(["93.184.216.34"]) }),
    ).resolves.toBe("https://hooks.exemplu.ro/x");
  });
  it("respinge scheme non-http și credențiale în URL", async () => {
    await expect(wh.validateWebhookUrl("ftp://exemplu.ro")).rejects.toMatchObject({ status: 400 });
    await expect(wh.validateWebhookUrl("javascript:alert(1)")).rejects.toMatchObject({ status: 400 });
    await expect(wh.validateWebhookUrl("https://u:p@exemplu.ro")).rejects.toMatchObject({ status: 400 });
  });
  it("în dev (NODE_ENV≠production) localhost este permis", async () => {
    expect(wh.allowPrivateWebhooks()).toBe(true);
    await expect(wh.validateWebhookUrl("http://localhost:4000/h")).resolves.toBe("http://localhost:4000/h");
  });
});

describe("administrare webhook-uri", () => {
  it("CRUD, secret o singură dată, test ping semnat, redeliver, rotire secret", async () => {
    const { ctx } = await makeUser();
    const created = await wh.createWebhook(ctx, { url, events: ["envelope.completed", "envelope.signed"] });
    expect(created.secret).toMatch(/^whsec_/);
    const listed = wh.listWebhooks(ctx);
    expect(JSON.stringify(listed)).not.toContain(created.secret);
    expect(listed[0].events).toEqual(["envelope.completed", "envelope.signed"]);

    const ping = await wh.sendTestDelivery(ctx, created.id);
    expect(ping).toMatchObject({ status: "delivered", responseCode: 200, attempts: 1, event: "ping" });
    const got = received.at(-1)!;
    expect(got.headers["x-deacord-event"]).toBe("ping");
    expect(verify(created.secret, String(got.headers["x-deacord-signature"]), got.body)).toBe(true);

    // eșec → status failed (fără reîncercări pentru ping), apoi redeliver reușit
    status = 500;
    const failed = await wh.sendTestDelivery(ctx, created.id);
    expect(failed).toMatchObject({ status: "failed", responseCode: 500, error: "HTTP 500" });
    status = 200;
    const again = await wh.redeliver(ctx, created.id, failed.id);
    expect(again).toMatchObject({ status: "delivered", attempts: 2 });
    expect(wh.listDeliveries(ctx, created.id)).toHaveLength(2);

    // emitEvent respectă filtrul de evenimente
    const before = received.length;
    wh.emitEvent(ctx.org.id, "envelope.viewed", { id: "env_x" });
    wh.emitEvent(ctx.org.id, "envelope.completed", { id: "env_x" });
    await new Promise((r) => setTimeout(r, 300));
    expect(received.length).toBe(before + 1);
    expect(JSON.parse(received.at(-1)!.body)).toMatchObject({ type: "envelope.completed", data: { id: "env_x" } });

    const rotated = wh.rotateWebhookSecret(ctx, created.id);
    expect(rotated.secret).not.toBe(created.secret);
    await wh.sendTestDelivery(ctx, created.id);
    expect(verify(rotated.secret, String(received.at(-1)!.headers["x-deacord-signature"]), received.at(-1)!.body)).toBe(true);

    const updated = await wh.updateWebhook(ctx, created.id, { active: false, events: ["*"] });
    expect(updated).toMatchObject({ active: false, events: ["*"] });
    wh.deleteWebhook(ctx, created.id);
    expect(wh.listWebhooks(ctx)).toHaveLength(0);
  });

  it("evenimente necunoscute → 400; plan fără webhooks → 402; altă organizație → 404", async () => {
    const a = await makeUser();
    await expect(wh.createWebhook(a.ctx, { url, events: ["envelope.nope"] })).rejects.toMatchObject({ status: 400 });
    const personal = await makeUser({ plan: "personal", planStatus: "free" });
    await expect(wh.createWebhook(personal.ctx, { url })).rejects.toMatchObject({ status: 402 });
    const h = await wh.createWebhook(a.ctx, { url });
    const b = await makeUser();
    expect(() => wh.getWebhook(b.ctx, h.id)).toThrow(/nu există/);
  });
});
