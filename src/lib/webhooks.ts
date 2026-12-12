import { lookup } from "dns/promises";
import { isIP } from "net";
import { and, desc, eq, lte } from "drizzle-orm";
import { getDb, schema } from "./db";
import { hmac } from "./crypto";
import { id, webhookSecret } from "./ids";
import { ApiError, requireAdmin, requireFeature, type AuthContext } from "./auth";

/** Evenimentele publice emise către webhook-uri. */
export const WEBHOOK_EVENTS = [
  "envelope.sent",
  "envelope.viewed",
  "envelope.signed",
  "envelope.declined",
  "envelope.completed",
  "envelope.voided",
  "envelope.expired",
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

const MAX_ATTEMPTS = 6;
/** Minute până la următoarea încercare, după a n-a încercare eșuată. */
const BACKOFF_MIN = [1, 5, 30, 120, 720];
export const MAX_WEBHOOKS_PER_ORG = 10;

/**
 * Pune evenimentul în coadă pentru fiecare webhook activ al organizației care
 * îl ascultă și pornește livrarea în fundal. Nu aruncă și nu blochează.
 */
export function emitEvent(orgId: string, event: WebhookEvent, data: Record<string, unknown>) {
  try {
    const db = getDb();
    const hooks = db
      .select()
      .from(schema.webhooks)
      .where(and(eq(schema.webhooks.orgId, orgId), eq(schema.webhooks.active, true)))
      .all();
    const createdAt = new Date();
    for (const hook of hooks) {
      let events: string[] = ["*"];
      try {
        events = JSON.parse(hook.events);
      } catch {}
      if (!events.includes("*") && !events.includes(event)) continue;
      const deliveryId = id("whd");
      const payload = JSON.stringify({
        id: deliveryId,
        type: event,
        createdAt: createdAt.toISOString(),
        data,
      });
      db.insert(schema.webhookDeliveries)
        .values({
          id: deliveryId,
          webhookId: hook.id,
          event,
          payload,
          status: "pending",
          attempts: 0,
          nextAttemptAt: createdAt,
          createdAt,
        })
        .run();
      void deliver(deliveryId);
    }
  } catch (e) {
    console.error("[webhooks] emitEvent", e);
  }
}

/** Semnătura trimisă în antetul X-DeAcord-Signature: `t=<unix>,v1=<hmac_sha256(secret, t + "." + body)>`. */
export function signPayload(secret: string, body: string, timestamp = Math.floor(Date.now() / 1000)) {
  return `t=${timestamp},v1=${hmac(`${timestamp}.${body}`, secret)}`;
}

/* ------------------------------------------------------------ protecție SSRF */

/** Webhook-uri către rețele private: permise doar în afara producției (sau explicit). */
export function allowPrivateWebhooks() {
  return (
    process.env.NODE_ENV !== "production" || process.env.DEACORD_ALLOW_PRIVATE_WEBHOOKS === "1"
  );
}

function ipv4ToInt(ip: string) {
  return ip.split(".").reduce((acc, p) => (acc << 8) + Number(p), 0) >>> 0;
}

function inV4(ip: string, cidr: string) {
  const [base, bitsStr] = cidr.split("/");
  const bits = Number(bitsStr);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const PRIVATE_V4 = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
];

/** true pentru adrese loopback / private / link-local / rezervate (IPv4 și IPv6). */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return PRIVATE_V4.some((c) => inV4(ip, c));
  if (v === 6) {
    const a = ip.toLowerCase().replace(/^\[|\]$/g, "");
    if (a === "::" || a === "::1") return true;
    const mapped = a.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    if (/^::ffff:[0-9a-f]+:[0-9a-f]+$/.test(a)) return true; // IPv4-mapped în formă hex
    const first = parseInt(a.split(":")[0] || "0", 16);
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return true; // multicast
    if (a.startsWith("64:ff9b:")) return true; // NAT64
    if (a.startsWith("2001:db8:")) return true; // documentație
    return false;
  }
  return true;
}

/**
 * Validează URL-ul unui webhook. Întoarce URL-ul normalizat sau aruncă ApiError(400).
 * Cu `allowPrivate: false` respinge numele/adresele care duc în rețele private.
 */
export async function validateWebhookUrl(
  raw: string,
  opts: { allowPrivate?: boolean; resolve?: (host: string) => Promise<string[]> } = {},
): Promise<string> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ApiError(400, "URL invalid");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ApiError(400, "URL-ul trebuie să înceapă cu http:// sau https://");
  }
  if (url.username || url.password) {
    throw new ApiError(400, "URL-ul nu poate conține utilizator sau parolă");
  }
  if (raw.length > 2000) throw new ApiError(400, "URL prea lung");
  const allowPrivate = opts.allowPrivate ?? allowPrivateWebhooks();
  if (!allowPrivate) {
    const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.endsWith(".lan") ||
      !host.includes(".") && !isIP(host)
    ) {
      throw new ApiError(400, "Adresele locale sau din rețele private nu sunt permise");
    }
    let addrs: string[];
    if (isIP(host)) addrs = [host];
    else {
      try {
        addrs = opts.resolve
          ? await opts.resolve(host)
          : (await lookup(host, { all: true, verbatim: true })).map((a) => a.address);
      } catch {
        throw new ApiError(400, `Domeniul ${host} nu poate fi rezolvat`);
      }
    }
    if (!addrs.length || addrs.some(isPrivateAddress)) {
      throw new ApiError(400, "Adresele locale sau din rețele private nu sunt permise");
    }
  }
  return url.toString();
}

/* ---------------------------------------------------------------- livrare */

export async function deliver(deliveryId: string) {
  const db = getDb();
  const delivery = db
    .select()
    .from(schema.webhookDeliveries)
    .where(eq(schema.webhookDeliveries.id, deliveryId))
    .get();
  if (!delivery || delivery.status === "delivered") return;
  const hook = db
    .select()
    .from(schema.webhooks)
    .where(eq(schema.webhooks.id, delivery.webhookId))
    .get();
  if (!hook) return;

  const attempts = delivery.attempts + 1;
  let responseCode: number | null = null;
  let error: string | null = null;
  try {
    // re-verificăm la livrare (DNS se poate schimba după creare)
    if (!allowPrivateWebhooks()) await validateWebhookUrl(hook.url, { allowPrivate: false });
    const res = await fetch(hook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "DeAcord-Webhooks/1",
        "X-DeAcord-Event": delivery.event,
        "X-DeAcord-Delivery": delivery.id,
        "X-DeAcord-Signature": signPayload(hook.secret, delivery.payload),
      },
      body: delivery.payload,
      signal: AbortSignal.timeout(10_000),
      redirect: "manual",
    });
    responseCode = res.status;
    if (res.status < 200 || res.status >= 300) error = `HTTP ${res.status}`;
    try {
      await res.body?.cancel();
    } catch {}
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  const ok = !error;
  const exhausted = attempts >= MAX_ATTEMPTS;
  db.update(schema.webhookDeliveries)
    .set({
      attempts,
      responseCode,
      error,
      status: ok ? "delivered" : exhausted ? "failed" : "pending",
      nextAttemptAt:
        ok || exhausted
          ? null
          : new Date(Date.now() + BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)] * 60_000),
    })
    .where(eq(schema.webhookDeliveries.id, deliveryId))
    .run();
}

/** Reîncearcă livrările restante. Apelat periodic din lib/cron. */
export async function retryPendingDeliveries(limit = 50) {
  const db = getDb();
  const due = db
    .select({ id: schema.webhookDeliveries.id })
    .from(schema.webhookDeliveries)
    .where(
      and(
        eq(schema.webhookDeliveries.status, "pending"),
        lte(schema.webhookDeliveries.nextAttemptAt, new Date()),
      ),
    )
    .limit(limit)
    .all();
  for (const d of due) await deliver(d.id);
  return due.length;
}

/* ------------------------------------------------------------- administrare */

type WebhookRow = typeof schema.webhooks.$inferSelect;
type DeliveryRow = typeof schema.webhookDeliveries.$inferSelect;

function parseEvents(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : ["*"];
  } catch {
    return ["*"];
  }
}

export function serializeWebhook(h: WebhookRow) {
  return {
    id: h.id,
    url: h.url,
    events: parseEvents(h.events),
    active: h.active,
    createdAt: h.createdAt.toISOString(),
  };
}

export function serializeDelivery(d: DeliveryRow, withPayload = false) {
  let payload: unknown = undefined;
  if (withPayload) {
    try {
      payload = JSON.parse(d.payload);
    } catch {
      payload = d.payload;
    }
  }
  return {
    id: d.id,
    webhookId: d.webhookId,
    event: d.event,
    status: d.status as "pending" | "delivered" | "failed",
    responseCode: d.responseCode,
    error: d.error,
    attempts: d.attempts,
    nextAttemptAt: d.nextAttemptAt?.toISOString() ?? null,
    createdAt: d.createdAt.toISOString(),
    ...(withPayload ? { payload } : {}),
  };
}

/** Normalizează lista de evenimente: ["*"] sau o submulțime din WEBHOOK_EVENTS. */
export function normalizeEvents(events: string[] | undefined): string[] {
  if (!events || events.length === 0 || events.includes("*")) return ["*"];
  const invalid = events.filter((e) => !(WEBHOOK_EVENTS as readonly string[]).includes(e));
  if (invalid.length) throw new ApiError(400, `Eveniment necunoscut: ${invalid.join(", ")}`);
  return [...new Set(events)];
}

function getOrgWebhook(orgId: string, webhookId: string) {
  const h = getDb()
    .select()
    .from(schema.webhooks)
    .where(and(eq(schema.webhooks.id, webhookId), eq(schema.webhooks.orgId, orgId)))
    .get();
  if (!h) throw new ApiError(404, "Webhook-ul nu există");
  return h;
}

export function listWebhooks(ctx: AuthContext) {
  requireAdmin(ctx);
  const db = getDb();
  return db
    .select()
    .from(schema.webhooks)
    .where(eq(schema.webhooks.orgId, ctx.org.id))
    .all()
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((h) => {
      const last = db
        .select()
        .from(schema.webhookDeliveries)
        .where(eq(schema.webhookDeliveries.webhookId, h.id))
        .orderBy(desc(schema.webhookDeliveries.createdAt))
        .limit(1)
        .get();
      return {
        ...serializeWebhook(h),
        lastDelivery: last ? serializeDelivery(last) : null,
      };
    });
}

export function getWebhook(ctx: AuthContext, webhookId: string) {
  requireAdmin(ctx);
  return serializeWebhook(getOrgWebhook(ctx.org.id, webhookId));
}

export async function createWebhook(
  ctx: AuthContext,
  input: { url: string; events?: string[]; active?: boolean },
) {
  requireAdmin(ctx);
  requireFeature(ctx, "webhooks");
  const db = getDb();
  const count = db
    .select({ id: schema.webhooks.id })
    .from(schema.webhooks)
    .where(eq(schema.webhooks.orgId, ctx.org.id))
    .all().length;
  if (count >= MAX_WEBHOOKS_PER_ORG) {
    throw new ApiError(400, `Poți avea cel mult ${MAX_WEBHOOKS_PER_ORG} webhook-uri`);
  }
  const url = await validateWebhookUrl(input.url);
  const events = normalizeEvents(input.events);
  const secret = webhookSecret();
  const webhookId = id("whk");
  db.insert(schema.webhooks)
    .values({
      id: webhookId,
      orgId: ctx.org.id,
      url,
      secret,
      events: JSON.stringify(events),
      active: input.active ?? true,
      createdAt: new Date(),
    })
    .run();
  return { ...serializeWebhook(getOrgWebhook(ctx.org.id, webhookId)), secret };
}

export async function updateWebhook(
  ctx: AuthContext,
  webhookId: string,
  patch: { url?: string; events?: string[]; active?: boolean },
) {
  requireAdmin(ctx);
  requireFeature(ctx, "webhooks");
  getOrgWebhook(ctx.org.id, webhookId);
  const set: Partial<typeof schema.webhooks.$inferInsert> = {};
  if (patch.url !== undefined) set.url = await validateWebhookUrl(patch.url);
  if (patch.events !== undefined) set.events = JSON.stringify(normalizeEvents(patch.events));
  if (patch.active !== undefined) set.active = patch.active;
  if (Object.keys(set).length) {
    getDb().update(schema.webhooks).set(set).where(eq(schema.webhooks.id, webhookId)).run();
  }
  return serializeWebhook(getOrgWebhook(ctx.org.id, webhookId));
}

export function deleteWebhook(ctx: AuthContext, webhookId: string) {
  requireAdmin(ctx);
  getOrgWebhook(ctx.org.id, webhookId);
  const db = getDb();
  db.transaction((tx) => {
    tx.delete(schema.webhookDeliveries).where(eq(schema.webhookDeliveries.webhookId, webhookId)).run();
    tx.delete(schema.webhooks).where(eq(schema.webhooks.id, webhookId)).run();
  });
}

/** Secret nou (cel vechi încetează imediat). Întoarce secretul o singură dată. */
export function rotateWebhookSecret(ctx: AuthContext, webhookId: string) {
  requireAdmin(ctx);
  requireFeature(ctx, "webhooks");
  getOrgWebhook(ctx.org.id, webhookId);
  const secret = webhookSecret();
  getDb().update(schema.webhooks).set({ secret }).where(eq(schema.webhooks.id, webhookId)).run();
  return { ...serializeWebhook(getOrgWebhook(ctx.org.id, webhookId)), secret };
}

function getDeliveryRow(deliveryId: string) {
  return getDb()
    .select()
    .from(schema.webhookDeliveries)
    .where(eq(schema.webhookDeliveries.id, deliveryId))
    .get()!;
}

/** Trimite imediat o livrare de test (`ping`), fără reîncercări automate. */
export async function sendTestDelivery(ctx: AuthContext, webhookId: string) {
  requireAdmin(ctx);
  requireFeature(ctx, "webhooks");
  const hook = getOrgWebhook(ctx.org.id, webhookId);
  const db = getDb();
  const deliveryId = id("whd");
  const createdAt = new Date();
  db.insert(schema.webhookDeliveries)
    .values({
      id: deliveryId,
      webhookId: hook.id,
      event: "ping",
      payload: JSON.stringify({
        id: deliveryId,
        type: "ping",
        createdAt: createdAt.toISOString(),
        data: {
          webhookId: hook.id,
          organizationId: ctx.org.id,
          message: "Livrare de test DeAcord. Dacă vezi acest mesaj, webhook-ul funcționează.",
        },
      }),
      status: "pending",
      attempts: 0,
      nextAttemptAt: null,
      createdAt,
    })
    .run();
  await deliver(deliveryId);
  const row = getDeliveryRow(deliveryId);
  if (row.status === "pending") {
    db.update(schema.webhookDeliveries)
      .set({ status: "failed", nextAttemptAt: null })
      .where(eq(schema.webhookDeliveries.id, deliveryId))
      .run();
  }
  return serializeDelivery(getDeliveryRow(deliveryId), true);
}

export function listDeliveries(
  ctx: AuthContext,
  webhookId: string,
  opts: { limit?: number; status?: string } = {},
) {
  requireAdmin(ctx);
  getOrgWebhook(ctx.org.id, webhookId);
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  return getDb()
    .select()
    .from(schema.webhookDeliveries)
    .where(
      opts.status
        ? and(eq(schema.webhookDeliveries.webhookId, webhookId), eq(schema.webhookDeliveries.status, opts.status))
        : eq(schema.webhookDeliveries.webhookId, webhookId),
    )
    .orderBy(desc(schema.webhookDeliveries.createdAt))
    .limit(limit)
    .all()
    .map((d) => serializeDelivery(d, true));
}

/** Retrimite manual o livrare (indiferent de status) și întoarce rezultatul. */
export async function redeliver(ctx: AuthContext, webhookId: string, deliveryId: string) {
  requireAdmin(ctx);
  requireFeature(ctx, "webhooks");
  getOrgWebhook(ctx.org.id, webhookId);
  const db = getDb();
  const d = db
    .select()
    .from(schema.webhookDeliveries)
    .where(and(eq(schema.webhookDeliveries.id, deliveryId), eq(schema.webhookDeliveries.webhookId, webhookId)))
    .get();
  if (!d) throw new ApiError(404, "Livrarea nu există");
  db.update(schema.webhookDeliveries)
    .set({ status: "pending", nextAttemptAt: new Date() })
    .where(eq(schema.webhookDeliveries.id, deliveryId))
    .run();
  await deliver(deliveryId);
  return serializeDelivery(getDeliveryRow(deliveryId), true);
}
