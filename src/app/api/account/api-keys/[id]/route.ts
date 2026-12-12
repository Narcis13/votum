import { apiHandler, requireSessionAuth } from "@/lib/auth";
import { revokeApiKey } from "@/lib/apikeys";

export const DELETE = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireSessionAuth(req);
  const { id } = await params;
  revokeApiKey(ctx, id);
  return Response.json({ ok: true });
});
