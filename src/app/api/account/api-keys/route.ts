import { z } from "zod";
import { apiHandler, parseJson, requireSessionAuth } from "@/lib/auth";
import { createApiKey, listApiKeys } from "@/lib/apikeys";

export const GET = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const includeRevoked = new URL(req.url).searchParams.get("includeRevoked") === "1";
  return Response.json({ data: listApiKeys(ctx, { includeRevoked }), apiEnabled: ctx.plan.features.api });
});

const bodySchema = z.object({
  name: z.string().trim().min(1, "Dă un nume cheii (ex. „Integrare ERP”)").max(80),
  mode: z.enum(["live", "test"]).default("live"),
});

/** Creează o cheie API. Cheia în clar (`key`) este întoarsă DOAR acum. */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const body = await parseJson(req, bodySchema);
  return Response.json(createApiKey(ctx, body), { status: 201 });
});
