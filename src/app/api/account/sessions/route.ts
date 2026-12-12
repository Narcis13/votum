import { apiHandler, listSessions, requireSessionAuth, revokeAllSessions } from "@/lib/auth";

export const GET = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  return Response.json({ data: listSessions(ctx.user.id, ctx.sessionId) });
});

/** Închide toate celelalte sesiuni (păstrează sesiunea curentă). */
export const DELETE = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const revoked = revokeAllSessions(ctx.user.id, ctx.sessionId);
  return Response.json({ ok: true, revoked });
});
