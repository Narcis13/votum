import { z } from "zod";
import { apiHandler, parseJson, requireSessionAuth } from "@/lib/auth";
import { transferOwnership } from "@/lib/orgs";

const bodySchema = z.object({ userId: z.string().min(1) });

/** Transferă calitatea de proprietar unui membru; fostul proprietar devine administrator. */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const body = await parseJson(req, bodySchema);
  transferOwnership(ctx, body.userId);
  return Response.json({ ok: true });
});
