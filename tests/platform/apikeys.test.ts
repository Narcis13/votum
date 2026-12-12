import { describe, expect, it } from "vitest";
import { setupDataDir, makeUser } from "./helpers";

setupDataDir("apikeys");
const auth = await import("@/lib/auth");
const keys = await import("@/lib/apikeys");

const req = (key: string) => new Request("http://localhost/api/v1/templates", { headers: { authorization: `Bearer ${key}` } });

describe("chei API", () => {
  it("creare → autentificare → listare fără secret → revocare", async () => {
    const { ctx, orgId } = await makeUser();
    const created = keys.createApiKey(ctx, { name: "ERP", mode: "live" });
    expect(created.key).toMatch(/^deacord_live_[a-z0-9]{40}$/);
    expect(created.prefix).toBe(created.key.slice(0, 18));

    const viaKey = await auth.getAuthContext(req(created.key));
    expect(viaKey).toMatchObject({ via: "apikey", testMode: false, role: "owner" });
    expect(viaKey!.org.id).toBe(orgId);

    const list = keys.listApiKeys(ctx);
    expect(list).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain(created.key);
    expect(list[0].lastUsedAt).not.toBeNull();

    keys.revokeApiKey(ctx, created.id);
    expect(await auth.getAuthContext(req(created.key))).toBeNull();
    expect(keys.listApiKeys(ctx)).toHaveLength(0);
    expect(keys.listApiKeys(ctx, { includeRevoked: true })[0].revokedAt).not.toBeNull();
  });

  it("cheie test → testMode", async () => {
    const { ctx } = await makeUser();
    const k = keys.createApiKey(ctx, { name: "Sandbox", mode: "test" });
    expect((await auth.getAuthContext(req(k.key)))!.testMode).toBe(true);
  });

  it("cheie invalidă sau falsă → null (fără fallback pe cookie)", async () => {
    expect(await auth.getAuthContext(req("deacord_live_" + "x".repeat(40)))).toBeNull();
  });

  it("organizație din altă parte nu poate revoca cheia (404)", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const k = keys.createApiKey(a.ctx, { name: "a", mode: "live" });
    expect(() => keys.revokeApiKey(b.ctx, k.id)).toThrow(/nu există/);
  });

  it("plan fără API: creare 402, iar cheile existente nu mai autentifică (requireAuth → 402)", async () => {
    const { ctx, orgId } = await makeUser();
    const k = keys.createApiKey(ctx, { name: "x", mode: "live" });
    const { getDb, schema } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    getDb().update(schema.organizations).set({ plan: "business", planStatus: "active" }).where(eq(schema.organizations.id, orgId)).run();
    const ctx2 = auth.contextFor(ctx.user.id, orgId, { via: "session", testMode: false })!;
    expect(() => keys.createApiKey(ctx2, { name: "y", mode: "live" })).toThrow(/API/);
    expect(await auth.getAuthContext(req(k.key))).toBeNull();
    await expect(auth.requireAuth(req(k.key))).rejects.toMatchObject({ status: 402, code: "plan_limit" });
  });

  it("doar adminii gestionează cheile", async () => {
    const { ctx } = await makeUser();
    const member = { ...ctx, role: "member" as const };
    expect(() => keys.listApiKeys(member)).toThrow(/proprietarul sau un administrator/);
  });
});
