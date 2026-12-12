/**
 * Facturare: catalog din plans.ts, schimbare plan/ciclu/locuri, anulare.
 *
 * Moduri:
 *  - "stripe": STRIPE_SECRET_KEY setat → Checkout / Billing Portal / webhook.
 *  - "dev":    fără Stripe, în afara producției → schimbările se aplică instant.
 *  - "disabled": fără Stripe în producție → 503 (doar trecerea la Personal merge).
 *
 * Integrarea Stripe folosește API-ul REST direct (fetch, form-urlencoded).
 */
import { createHmac } from "crypto";
import { eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import { safeEqual } from "./crypto";
import { appUrl } from "./paths";
import { ApiError, requireAdmin, type AuthContext, type Organization } from "./auth";
import { getPlan, PLAN_ORDER, PLANS, type PlanId } from "./plans";
import { memberCount, pendingInvitationCount } from "./usage";

export type BillingMode = "stripe" | "dev" | "disabled";
export type BillingCycle = "monthly" | "yearly";
export type PaidPlan = "business" | "pro";

export function billingMode(): BillingMode {
  if (process.env.STRIPE_SECRET_KEY) return "stripe";
  return process.env.NODE_ENV === "production" ? "disabled" : "dev";
}

export function contactEmail() {
  return process.env.CONTACT_EMAIL || "contact@deacord.eu";
}

export function billingDisabledError() {
  return new ApiError(
    503,
    `Plata online nu este configurată încă. Scrie-ne la ${contactEmail()} și activăm abonamentul manual.`,
    "billing_unavailable",
  );
}

export const MAX_SEATS = 500;

/* ------------------------------------------------------------ prețuri Stripe */

const PRICE_ENV: Record<PaidPlan, Record<BillingCycle, string>> = {
  business: { monthly: "STRIPE_PRICE_BUSINESS_MONTHLY", yearly: "STRIPE_PRICE_BUSINESS_YEARLY" },
  pro: { monthly: "STRIPE_PRICE_PRO_MONTHLY", yearly: "STRIPE_PRICE_PRO_YEARLY" },
};

export function stripePriceId(plan: PaidPlan, cycle: BillingCycle) {
  return process.env[PRICE_ENV[plan][cycle]] || null;
}

/** Inversul: ID de preț Stripe → plan + ciclu. */
export function planForPrice(priceId: string | null | undefined): { plan: PaidPlan; cycle: BillingCycle } | null {
  if (!priceId) return null;
  for (const plan of ["business", "pro"] as const) {
    for (const cycle of ["monthly", "yearly"] as const) {
      if (stripePriceId(plan, cycle) === priceId) return { plan, cycle };
    }
  }
  return null;
}

/* ---------------------------------------------------------------- catalog */

export function catalog() {
  return PLAN_ORDER.map((id) => PLANS[id]);
}

export function serializeBilling(org: Organization) {
  return {
    plan: org.plan,
    planStatus: org.planStatus,
    billingCycle: org.billingCycle,
    seats: org.seats,
    trialEndsAt: org.trialEndsAt?.toISOString() ?? null,
    currentPeriodEnd: org.currentPeriodEnd?.toISOString() ?? null,
    hasSubscription: Boolean(org.stripeSubscriptionId),
    hasCustomer: Boolean(org.stripeCustomerId),
  };
}

/* -------------------------------------------------------- tranziții de stare */

function getOrgRow(orgId: string) {
  const org = getDb().select().from(schema.organizations).where(eq(schema.organizations.id, orgId)).get();
  if (!org) throw new ApiError(404, "Organizația nu există");
  return org;
}

function updateOrg(orgId: string, set: Partial<typeof schema.organizations.$inferInsert>) {
  getDb().update(schema.organizations).set(set).where(eq(schema.organizations.id, orgId)).run();
  return getOrgRow(orgId);
}

function addPeriod(from: Date, cycle: BillingCycle) {
  const d = new Date(from);
  if (cycle === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}

/** Locuri minime = membri + invitații în așteptare. */
export function minSeats(orgId: string) {
  return Math.max(1, memberCount(orgId) + pendingInvitationCount(orgId));
}

/** Trecerea la Personal (gratuit) — permisă mereu, în orice mod. */
export function applyDowngradeToPersonal(orgId: string) {
  return updateOrg(orgId, {
    plan: "personal",
    planStatus: "free",
    seats: 1,
    currentPeriodEnd: null,
    stripeSubscriptionId: null,
  });
}

/** Mod dev: aplică instant planul plătit. */
export function applyDevPlanChange(orgId: string, plan: PaidPlan, cycle: BillingCycle, seats: number, now = new Date()) {
  return updateOrg(orgId, {
    plan,
    planStatus: "active",
    billingCycle: cycle,
    seats,
    currentPeriodEnd: addPeriod(now, cycle),
  });
}

/* ------------------------------------------------------------- Stripe REST */

type FormValue = string | number | boolean | null | undefined | FormObject | FormValue[];
interface FormObject {
  [k: string]: FormValue;
}

/** Codificare form-urlencoded cu paranteze, ca în API-ul Stripe (a[b][0][c]=…). */
export function stripeForm(params: FormObject, prefix = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) {
      v.forEach((item, i) => {
        if (item && typeof item === "object" && !Array.isArray(item)) stripeForm(item, `${key}[${i}]`, out);
        else if (item !== undefined && item !== null) out.append(`${key}[${i}]`, String(item));
      });
    } else if (typeof v === "object") stripeForm(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}

export async function stripeRequest<T = Record<string, unknown>>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  params?: FormObject,
): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw billingDisabledError();
  const body = params && method !== "GET" ? stripeForm(params).toString() : undefined;
  const qs = params && method === "GET" ? `?${stripeForm(params).toString()}` : "";
  const res = await fetch(`https://api.stripe.com/v1${path}${qs}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(process.env.STRIPE_API_VERSION ? { "Stripe-Version": process.env.STRIPE_API_VERSION } : {}),
    },
    body,
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } } & T;
  if (!res.ok) {
    console.error("[stripe]", method, path, res.status, json?.error?.message);
    throw new ApiError(502, "Procesatorul de plăți a refuzat cererea. Încearcă din nou sau scrie-ne.", "stripe_error");
  }
  return json;
}

type StripeSubscription = {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end?: boolean;
  current_period_end?: number;
  metadata?: Record<string, string>;
  items: {
    data: Array<{ id: string; quantity?: number; current_period_end?: number; price: { id: string } }>;
  };
};

async function ensureCustomer(org: Organization, email: string) {
  if (org.stripeCustomerId) return org.stripeCustomerId;
  const customer = await stripeRequest<{ id: string }>("POST", "/customers", {
    name: org.name,
    email,
    metadata: { orgId: org.id, cui: org.cui ?? undefined },
  });
  updateOrg(org.id, { stripeCustomerId: customer.id });
  return customer.id;
}

/* ---------------------------------------------------------------- operații */

export type ChangePlanInput = {
  plan: PlanId;
  cycle?: BillingCycle;
  seats?: number;
};

export type ChangePlanResult =
  | { ok: true; mode: "dev"; org: ReturnType<typeof serializeBilling> }
  | { ok: true; mode: "stripe"; url: string }
  | { ok: true; mode: "stripe"; updated: true; org: ReturnType<typeof serializeBilling> }
  | { ok: true; mode: BillingMode; downgraded: true; org: ReturnType<typeof serializeBilling> };

export async function changePlan(ctx: AuthContext, input: ChangePlanInput): Promise<ChangePlanResult> {
  requireAdmin(ctx);
  const org = getOrgRow(ctx.org.id);
  const mode = billingMode();

  if (input.plan === "enterprise") {
    throw new ApiError(
      400,
      `Planul Enterprise se configurează împreună cu echipa noastră. Scrie-ne la ${contactEmail()}.`,
      "contact_sales",
    );
  }

  if (input.plan === "personal") {
    if (org.stripeSubscriptionId && mode === "stripe") {
      await stripeRequest("DELETE", `/subscriptions/${org.stripeSubscriptionId}`);
    }
    const updated = applyDowngradeToPersonal(org.id);
    return { ok: true, mode, downgraded: true, org: serializeBilling(updated) };
  }

  const plan = input.plan as PaidPlan;
  const cycle: BillingCycle = input.cycle ?? (org.billingCycle as BillingCycle) ?? "monthly";
  const min = minSeats(org.id);
  const seats = input.seats ?? Math.max(org.seats, min);
  if (!Number.isInteger(seats) || seats < 1 || seats > MAX_SEATS) {
    throw new ApiError(400, `Numărul de locuri trebuie să fie între 1 și ${MAX_SEATS}`);
  }
  if (seats < min) {
    throw new ApiError(
      400,
      `Ai ${min} ${min === 1 ? "membru" : "membri"} (inclusiv invitațiile în așteptare). Alege cel puțin ${min} locuri sau elimină membri.`,
      "seats_below_members",
    );
  }

  if (mode === "disabled") throw billingDisabledError();

  if (mode === "dev") {
    const updated = applyDevPlanChange(org.id, plan, cycle, seats);
    return { ok: true, mode: "dev", org: serializeBilling(updated) };
  }

  const price = stripePriceId(plan, cycle);
  if (!price) {
    throw new ApiError(503, `Prețul Stripe pentru ${getPlan(plan).name} (${cycle === "yearly" ? "anual" : "lunar"}) nu este configurat.`, "billing_unavailable");
  }

  // abonament existent → actualizăm articolul (preț + cantitate) cu proratare
  if (org.stripeSubscriptionId && org.planStatus !== "canceled") {
    const sub = await stripeRequest<StripeSubscription>("GET", `/subscriptions/${org.stripeSubscriptionId}`);
    const item = sub.items.data[0];
    const updatedSub = await stripeRequest<StripeSubscription>("POST", `/subscriptions/${sub.id}`, {
      items: [{ id: item.id, price, quantity: seats }],
      proration_behavior: "create_prorations",
      cancel_at_period_end: false,
      metadata: { orgId: org.id, plan, cycle },
    });
    const updated = applySubscription(org.id, updatedSub);
    return { ok: true, mode: "stripe", updated: true, org: serializeBilling(updated) };
  }

  const customer = await ensureCustomer(org, ctx.user.email);
  const session = await stripeRequest<{ id: string; url: string }>("POST", "/checkout/sessions", {
    mode: "subscription",
    customer,
    client_reference_id: org.id,
    line_items: [{ price, quantity: seats }],
    success_url: `${appUrl()}/app/settings/billing?checkout=success`,
    cancel_url: `${appUrl()}/app/settings/billing?checkout=cancel`,
    allow_promotion_codes: true,
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    customer_update: { name: "auto", address: "auto" },
    metadata: { orgId: org.id, plan, cycle, seats },
    subscription_data: { metadata: { orgId: org.id, plan, cycle } },
    locale: "ro",
  });
  return { ok: true, mode: "stripe", url: session.url };
}

export async function createPortalSession(ctx: AuthContext) {
  requireAdmin(ctx);
  const mode = billingMode();
  if (mode !== "stripe") {
    if (mode === "disabled") throw billingDisabledError();
    throw new ApiError(400, "Portalul de facturare nu este disponibil în modul de dezvoltare.", "dev_mode");
  }
  const org = getOrgRow(ctx.org.id);
  if (!org.stripeCustomerId) throw new ApiError(400, "Organizația nu are încă un abonament plătit.");
  const session = await stripeRequest<{ url: string }>("POST", "/billing_portal/sessions", {
    customer: org.stripeCustomerId,
    return_url: `${appUrl()}/app/settings/billing`,
    locale: "ro",
  });
  return { url: session.url };
}

/** Anulare: în Stripe la finalul perioadei plătite; în dev imediat (→ Personal). */
export async function cancelSubscription(ctx: AuthContext) {
  requireAdmin(ctx);
  const org = getOrgRow(ctx.org.id);
  const mode = billingMode();
  if (mode === "stripe" && org.stripeSubscriptionId) {
    const sub = await stripeRequest<StripeSubscription>("POST", `/subscriptions/${org.stripeSubscriptionId}`, {
      cancel_at_period_end: true,
    });
    const updated = applySubscription(org.id, sub);
    return { ok: true as const, mode, cancelAtPeriodEnd: true, org: serializeBilling(updated) };
  }
  const updated = applyDowngradeToPersonal(org.id);
  return { ok: true as const, mode, cancelAtPeriodEnd: false, org: serializeBilling(updated) };
}

/* ----------------------------------------------------------- webhook Stripe */

/** Verifică antetul Stripe-Signature (t=…,v1=…) cu toleranță de 5 minute. */
export function verifyStripeSignature(
  payload: string,
  header: string | null,
  secret: string,
  opts: { toleranceSec?: number; nowSec?: number } = {},
) {
  if (!header) return false;
  let t: number | null = null;
  const v1: string[] = [];
  for (const part of header.split(",")) {
    const [k, v] = part.split("=", 2);
    if (k?.trim() === "t") t = Number(v);
    else if (k?.trim() === "v1" && v) v1.push(v.trim());
  }
  if (!t || !Number.isFinite(t) || !v1.length) return false;
  const now = opts.nowSec ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - t) > (opts.toleranceSec ?? 300)) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`, "utf8").digest("hex");
  return v1.some((sig) => safeEqual(sig, expected));
}

function mapStatus(status: string): string {
  switch (status) {
    case "active":
      return "active";
    case "trialing":
      return "trialing";
    case "past_due":
    case "unpaid":
    case "incomplete":
      return "past_due";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    default:
      return "active";
  }
}

/** Aplică starea unui abonament Stripe pe organizație. */
export function applySubscription(orgId: string, sub: StripeSubscription) {
  const item = sub.items?.data?.[0];
  const mapped = planForPrice(item?.price?.id) ??
    (sub.metadata?.plan === "business" || sub.metadata?.plan === "pro"
      ? { plan: sub.metadata.plan as PaidPlan, cycle: (sub.metadata.cycle as BillingCycle) || "monthly" }
      : null);
  const periodEnd = sub.current_period_end ?? item?.current_period_end;
  const status = mapStatus(sub.status);
  if (status === "canceled") return applyDowngradeToPersonal(orgId);
  return updateOrg(orgId, {
    ...(mapped ? { plan: mapped.plan, billingCycle: mapped.cycle } : {}),
    planStatus: status,
    seats: Math.max(1, item?.quantity ?? 1),
    stripeSubscriptionId: sub.id,
    stripeCustomerId: typeof sub.customer === "string" ? sub.customer : undefined,
    currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : undefined,
  });
}

function findOrgForStripe(obj: { metadata?: Record<string, string>; customer?: unknown; id?: string; subscription?: unknown; client_reference_id?: string | null }) {
  const db = getDb();
  const byId = (id?: string | null) =>
    id ? db.select().from(schema.organizations).where(eq(schema.organizations.id, id)).get() : undefined;
  const candidate =
    byId(obj.client_reference_id) ??
    byId(obj.metadata?.orgId) ??
    (typeof obj.subscription === "string"
      ? db.select().from(schema.organizations).where(eq(schema.organizations.stripeSubscriptionId, obj.subscription)).get()
      : undefined) ??
    (obj.id?.startsWith("sub_")
      ? db.select().from(schema.organizations).where(eq(schema.organizations.stripeSubscriptionId, obj.id)).get()
      : undefined) ??
    (typeof obj.customer === "string"
      ? db.select().from(schema.organizations).where(eq(schema.organizations.stripeCustomerId, obj.customer)).get()
      : undefined);
  return candidate ?? null;
}

export type StripeEvent = { id: string; type: string; data: { object: Record<string, unknown> } };

const processedEvents = (() => {
  const g = globalThis as unknown as { __deacordStripeEvents?: Set<string> };
  if (!g.__deacordStripeEvents) g.__deacordStripeEvents = new Set();
  return g.__deacordStripeEvents;
})();

/**
 * Tratează un eveniment Stripe deja verificat. Întoarce ce s-a întâmplat
 * (pentru jurnal / teste). `fetchSubscription` permite completarea detaliilor
 * după checkout (implicit: GET /subscriptions/:id dacă Stripe e configurat).
 */
export async function handleStripeEvent(
  event: StripeEvent,
  opts: { fetchSubscription?: (id: string) => Promise<StripeSubscription | null> } = {},
): Promise<{ handled: boolean; orgId?: string; action?: string }> {
  if (processedEvents.has(event.id)) return { handled: false, action: "duplicate" };
  const obj = event.data.object as Record<string, unknown> & {
    metadata?: Record<string, string>;
    customer?: string;
    subscription?: string;
    client_reference_id?: string | null;
    id?: string;
  };
  const org = findOrgForStripe(obj);
  if (!org) return { handled: false, action: "org_not_found" };
  const fetchSub =
    opts.fetchSubscription ??
    (async (id: string) =>
      process.env.STRIPE_SECRET_KEY ? stripeRequest<StripeSubscription>("GET", `/subscriptions/${id}`) : null);

  let action = "ignored";
  switch (event.type) {
    case "checkout.session.completed": {
      if (obj.mode !== "subscription") break;
      const meta = obj.metadata ?? {};
      const plan = meta.plan === "business" || meta.plan === "pro" ? (meta.plan as PaidPlan) : null;
      updateOrg(org.id, {
        stripeCustomerId: typeof obj.customer === "string" ? obj.customer : org.stripeCustomerId,
        stripeSubscriptionId: typeof obj.subscription === "string" ? obj.subscription : org.stripeSubscriptionId,
        planStatus: "active",
        ...(plan ? { plan } : {}),
        ...(meta.cycle === "monthly" || meta.cycle === "yearly" ? { billingCycle: meta.cycle } : {}),
        ...(meta.seats && Number(meta.seats) > 0 ? { seats: Number(meta.seats) } : {}),
      });
      if (typeof obj.subscription === "string") {
        const sub = await fetchSub(obj.subscription).catch(() => null);
        if (sub) applySubscription(org.id, sub);
      }
      action = "subscription_started";
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      applySubscription(org.id, obj as unknown as StripeSubscription);
      action = "subscription_updated";
      break;
    }
    case "customer.subscription.deleted": {
      if (!org.stripeSubscriptionId || org.stripeSubscriptionId === obj.id) {
        applyDowngradeToPersonal(org.id);
        action = "subscription_deleted";
      }
      break;
    }
    case "invoice.payment_failed": {
      updateOrg(org.id, { planStatus: "past_due" });
      action = "payment_failed";
      break;
    }
    case "invoice.paid":
    case "invoice.payment_succeeded": {
      if (org.planStatus === "past_due") updateOrg(org.id, { planStatus: "active" });
      action = "payment_succeeded";
      break;
    }
  }
  processedEvents.add(event.id);
  if (processedEvents.size > 5000) processedEvents.clear();
  return { handled: action !== "ignored", orgId: org.id, action };
}
