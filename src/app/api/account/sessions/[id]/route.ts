import { ApiError, apiHandler, requireSessionAuth, revokeSession } from "@/lib/auth";

export const DELETE = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireSessionAuth(req);
  const { id } = await params;
  if (!revokeSession(ctx.user.id, id)) throw new ApiError(404, "Sesiunea nu există");
  return Response.json({ ok: true, current: id === ctx.sessionId });
});
