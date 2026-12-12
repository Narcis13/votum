import { z } from "zod";
import { ApiError, apiHandler, parseJson, requireSessionAuth, setSessionOrg } from "@/lib/auth";

const bodySchema = z.object({ orgId: z.string().min(1) });

export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const body = await parseJson(req, bodySchema);
  if (!setSessionOrg(ctx.sessionId!, ctx.user.id, body.orgId)) {
    throw new ApiError(404, "Nu ești membru al acestei organizații");
  }
  return Response.json({ ok: true });
});
