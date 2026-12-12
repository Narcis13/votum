/** Chei API: listare (fără secret), creare (cheia în clar o singură dată), revocare. */
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "./db";
import { apiKeyPlain, id } from "./ids";
import { hashApiKey } from "./crypto";
import { ApiError, requireAdmin, requireFeature, type AuthContext } from "./auth";

export const MAX_ACTIVE_KEYS = 25;

function serialize(k: typeof schema.apiKeys.$inferSelect, creatorName?: string | null) {
  return {
    id: k.id,
    name: k.name,
    mode: k.mode as "live" | "test",
    prefix: k.keyPrefix,
    createdBy: k.userId,
    createdByName: creatorName ?? null,
    createdAt: k.createdAt.toISOString(),
    lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    revokedAt: k.revokedAt?.toISOString() ?? null,
  };
}

export function listApiKeys(ctx: AuthContext, opts: { includeRevoked?: boolean } = {}) {
  requireAdmin(ctx);
  return getDb()
    .select({ k: schema.apiKeys, creatorName: schema.users.name })
    .from(schema.apiKeys)
    .leftJoin(schema.users, eq(schema.users.id, schema.apiKeys.userId))
    .where(
      opts.includeRevoked
        ? eq(schema.apiKeys.orgId, ctx.org.id)
        : and(eq(schema.apiKeys.orgId, ctx.org.id), isNull(schema.apiKeys.revokedAt)),
    )
    .all()
    .map((r) => serialize(r.k, r.creatorName))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createApiKey(ctx: AuthContext, input: { name: string; mode: "live" | "test" }) {
  requireAdmin(ctx);
  requireFeature(ctx, "api");
  const db = getDb();
  const active = db
    .select({ id: schema.apiKeys.id })
    .from(schema.apiKeys)
    .where(and(eq(schema.apiKeys.orgId, ctx.org.id), isNull(schema.apiKeys.revokedAt)))
    .all().length;
  if (active >= MAX_ACTIVE_KEYS) {
    throw new ApiError(400, `Poți avea cel mult ${MAX_ACTIVE_KEYS} chei active. Revocă una nefolosită.`);
  }
  const key = apiKeyPlain(input.mode);
  const keyId = id("key");
  db.insert(schema.apiKeys)
    .values({
      id: keyId,
      orgId: ctx.org.id,
      userId: ctx.user.id,
      name: input.name.trim(),
      mode: input.mode,
      keyHash: hashApiKey(key),
      keyPrefix: key.slice(0, 18),
      createdAt: new Date(),
    })
    .run();
  const row = db.select().from(schema.apiKeys).where(eq(schema.apiKeys.id, keyId)).get()!;
  return { ...serialize(row, ctx.user.name), key };
}

export function revokeApiKey(ctx: AuthContext, keyId: string) {
  requireAdmin(ctx);
  const db = getDb();
  const row = db
    .select()
    .from(schema.apiKeys)
    .where(and(eq(schema.apiKeys.id, keyId), eq(schema.apiKeys.orgId, ctx.org.id)))
    .get();
  if (!row) throw new ApiError(404, "Cheia API nu există");
  if (!row.revokedAt) {
    db.update(schema.apiKeys).set({ revokedAt: new Date() }).where(eq(schema.apiKeys.id, row.id)).run();
  }
}
