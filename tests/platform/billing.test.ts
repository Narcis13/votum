import { createHmac } from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setupDataDir, makeUser } from "./helpers";

setupDataDir("billing");
vi.stubEnv("STRIPE_PRICE_PRO_MONTHLY", "price_pro_m");
vi.stubEnv("STRIPE_PRICE_PRO_YEARLY", "price_pro_y");
vi.stubEnv("STRIPE_PRICE_BUSINESS_MONTHLY", "price_biz_m");
const billing = await import("@/lib/billing");
const auth = await import("@/lib/auth");
const { getDb, schema } = await import("@/lib/db");
const { eq } = await import("drizzle-orm");

const orgRow = (id: string) => getDb().select().from(schema.organizations).where(eq(schema.organizations.id, id)).get()!;
afterEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("STRIPE_PRICE_PRO_MONTHLY", "price_pro_m");
  vi.stubEnv("STRIPE_PRICE_PRO_YEARLY", "price_pro_y");
  vi.stubEnv("STRIPE_PRICE_BUSINESS_MONTHLY", "price_biz_m");
});

describe("semnătura webhook-ului Stripe", () => {
  const secret = "whsec_stripe_test";
  const body = '{"id":"evt_1"}';
  const sign = (t: number, b = body, s = secret) => createHmac("sha256", s).update(`${t}.${b}`).digest("hex");
  it("acceptă semnătura validă (inclusiv mai multe v1) și respinge restul", () => {
    const now = 1_700_000_000;
    expect(billing.verifyStripeSignature(body, `t=${now},v1=${sign(now)}`, secret, { nowSec: now })).toBe(true);
    expect(billing.verifyStripeSignature(body, `t=${now},v1=deadbeef,v1=${sign(now)},v0=x`, secret, { nowSec: now })).toBe(true);
    expect(billing.verifyStripeSignature(body + " ", `t=${now},v1=${sign(now)}`, secret, { nowSec: now })).toBe(false);
    expect(billing.verifyStripeSignature(body, `t=${now},v1=${sign(now, body, "alt")}`, secret, { nowSec: now })).toBe(false);
    expect(billing.verifyStripeSignature(body, `t=${now},v1=${sign(now)}`, secret, { nowSec: now + 301 })).toBe(false);
    expect(billing.verifyStripeSignature(body, null, secret)).toBe(false);
  });
});

describe("codificare form Stripe", () => {
  it("parantezele pentru obiecte și liste", () => {
    const f = billing.stripeForm({ mode: "subscription", line_items: [{ price: "p", quantity: 3 }], metadata: { orgId: "o", x: undefined }, flag: false });
    expect(f.toString()).toBe("mode=subscription&line_items%5B0%5D%5Bprice%5D=p&line_items%5B0%5D%5Bquantity%5D=3&metadata%5BorgId%5D=o&flag=false");
  });
});

describe("tranziții de stare din evenimente Stripe", () => {
  it("checkout → active, update (locuri, ciclu, perioadă), payment_failed → past_due, deleted → Personal", async () => {
    const { orgId } = await makeUser();
    const periodEnd = 1_900_000_000;
    const sub = {
      id: "sub_1",
      customer: "cus_1",
      status: "active",
      metadata: { orgId },
      items: { data: [{ id: "si_1", quantity: 4, current_period_end: periodEnd, price: { id: "price_pro_y" } }] },
    };
    const r1 = await billing.handleStripeEvent(
      {
        id: "evt_a",
        type: "checkout.session.completed",
        data: { object: { mode: "subscription", client_reference_id: orgId, customer: "cus_1", subscription: "sub_1", metadata: { orgId, plan: "pro", cycle: "yearly", seats: "4" } } },
      },
      { fetchSubscription: async () => sub },
    );
    expect(r1).toEqual({ handled: true, orgId, action: "subscription_started" });
    expect(orgRow(orgId)).toMatchObject({
      plan: "pro",
      planStatus: "active",
      billingCycle: "yearly",
      seats: 4,
      stripeCustomerId: "cus_1",
      stripeSubscriptionId: "sub_1",
      currentPeriodEnd: new Date(periodEnd * 1000),
    });
    // dublura e ignorată
    expect((await billing.handleStripeEvent({ id: "evt_a", type: "checkout.session.completed", data: { object: {} } })).action).toBe("duplicate");

    await billing.handleStripeEvent({
      id: "evt_b",
      type: "customer.subscription.updated",
      data: { object: { ...sub, metadata: {}, items: { data: [{ ...sub.items.data[0], quantity: 7, price: { id: "price_biz_m" } }] } } },
    });
    expect(orgRow(orgId)).toMatchObject({ plan: "business", billingCycle: "monthly", seats: 7 });

    await billing.handleStripeEvent({ id: "evt_c", type: "invoice.payment_failed", data: { object: { customer: "cus_1", subscription: "sub_1" } } });
    expect(orgRow(orgId).planStatus).toBe("past_due");
    expect(auth.effectivePlan(orgRow(orgId)).id).toBe("business"); // perioadă de grație
    await billing.handleStripeEvent({ id: "evt_c2", type: "invoice.paid", data: { object: { customer: "cus_1" } } });
    expect(orgRow(orgId).planStatus).toBe("active");

    await billing.handleStripeEvent({ id: "evt_d", type: "customer.subscription.deleted", data: { object: { id: "sub_1", customer: "cus_1" } } });
    expect(orgRow(orgId)).toMatchObject({ plan: "personal", planStatus: "free", seats: 1, stripeSubscriptionId: null });
    expect(auth.effectivePlan(orgRow(orgId)).id).toBe("personal");
  });

  it("eveniment pentru o organizație necunoscută nu modifică nimic", async () => {
    expect(await billing.handleStripeEvent({ id: "evt_z", type: "invoice.payment_failed", data: { object: { customer: "cus_nimeni" } } })).toEqual({
      handled: false,
      action: "org_not_found",
    });
  });
});

describe("schimbare plan", () => {
  it("mod dev: aplicat instant; locuri < membri → 400; Enterprise → contact", async () => {
    const { ctx, orgId } = await makeUser();
    expect(billing.billingMode()).toBe("dev");
    const res = await billing.changePlan(ctx, { plan: "business", cycle: "yearly", seats: 3 });
    expect(res).toMatchObject({ ok: true, mode: "dev", org: { plan: "business", planStatus: "active", billingCycle: "yearly", seats: 3 } });
    expect(orgRow(orgId).currentPeriodEnd!.getTime()).toBeGreaterThan(Date.now() + 360 * 86400000);
    await expect(billing.changePlan(ctx, { plan: "enterprise" })).rejects.toMatchObject({ status: 400, code: "contact_sales" });
    // 1 membru + 1 invitație în așteptare → minim 2 locuri
    getDb().insert(schema.invitations).values({ id: "inv_t", orgId, email: "x@ex.ro", role: "member", token: "h", invitedBy: ctx.user.id, createdAt: new Date(), expiresAt: new Date(Date.now() + 86400000) }).run();
    await expect(billing.changePlan(ctx, { plan: "pro", seats: 1 })).rejects.toMatchObject({ status: 400, code: "seats_below_members" });
  });

  it("trecerea la Personal e permisă mereu (și în producție fără Stripe)", async () => {
    const { ctx, orgId } = await makeUser();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEACORD_SECRET", "test-secret");
    expect(billing.billingMode()).toBe("disabled");
    await expect(billing.changePlan(ctx, { plan: "pro" })).rejects.toMatchObject({ status: 503, code: "billing_unavailable" });
    const r = await billing.changePlan(ctx, { plan: "personal" });
    expect(r).toMatchObject({ ok: true, downgraded: true });
    expect(orgRow(orgId)).toMatchObject({ plan: "personal", planStatus: "free" });
  });

  it("doar adminii pot schimba planul", async () => {
    const { ctx } = await makeUser();
    await expect(billing.changePlan({ ...ctx, role: "member" }, { plan: "pro" })).rejects.toMatchObject({ status: 403 });
  });

  it("anulare în dev → Personal imediat", async () => {
    const { ctx, orgId } = await makeUser();
    await billing.changePlan(ctx, { plan: "pro", seats: 2 });
    const r = await billing.cancelSubscription(ctx);
    expect(r).toMatchObject({ ok: true, mode: "dev", cancelAtPeriodEnd: false });
    expect(orgRow(orgId).plan).toBe("personal");
  });
});
